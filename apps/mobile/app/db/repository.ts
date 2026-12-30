import { addedBlock, bestSet, circuitRunSchema, compareBest, daySlots, daySnapshotSchema, newId, nextDay, programContentSchema, snapshotDay, syncOperationSchema, withExercise, withoutSlot, withSets } from '@buildup/shared'
import type { CheckAnswers, CircuitRun, Day, DaySnapshot, Exercise, LoggedSet, Pain, ProgramContent, RestTimer, SetExtra, SyncOperation, SyncOutcome, WeekSession } from '@buildup/shared'
import type { SqlDriver, Statement } from './driver'
import { extrasOf } from './remote'
import type { RemoteCheck, RemoteState } from './remote'

export interface SessionSummary { id: string, dayId: string, snapshot: DaySnapshot, startedAt: number, endedAt: number | null, status: string }
export interface Draft { weight: string, amount: string }
export interface SlotState { note: string, substituteId: string | null }
export interface SessionDetail extends SessionSummary {
  /** Nato fuori da una scheda. */
  free: boolean
  currentSlotId: string
  sets: LoggedSet[]
  drafts: Record<string, Draft>
  slots: Record<string, SlotState>
  timer: RestTimer | null
  /** Blocco a tempo in corso, o finito e ancora da registrare. */
  circuit: CircuitRun | null
}
export interface PastPerformance { sessionId: string, startedAt: number, sets: LoggedSet[] }
export interface OwnProgram { versionId: string, programId: string, content: ProgramContent, publishedAt: number }
export interface Today {
  /** Vuoto se non c'è una scheda, ma solo un allenamento libero aperto. */
  programVersionId: string | null
  content: ProgramContent
  day: Day
  /** Serie registrate per ogni posto della scheda. */
  active: { id: string, done: Record<string, number> } | null
  last: SessionSummary | null
  /** Serie migliore dell'ultima volta, per esercizio. */
  bests: Record<string, LoggedSet>
}

export interface PendingOperation { seq: number, opId: string, operation: unknown, attempts: number, nextAttemptAt: number }
export interface SyncCounts { pending: number, conflicts: number, rejected: number }
/** Una serie corretta altrove nel frattempo: il cliente sceglie quale valore tenere. */
export interface Conflict { set: LoggedSet, sessionId: string, exerciseName: string, startedAt: number, deletedHere: boolean, theirs: Extract<SyncOutcome, { status: 'conflict' }>['current'] }
export interface Lift { exerciseId: string, name: string, points: { at: number, value: number }[], best: LoggedSet, bestAt: number }

const UNCONTESTED = `entity_id NOT IN (SELECT entity_id FROM outbox WHERE state = 'conflict')`

interface SessionRow { program_version_id: string, id: string, day_id: string, snapshot: string, started_at: number, ended_at: number | null, status: string, current_slot_id: string }
interface SetRow { id: string, session_id: string, slot_id: string, exercise_id: string, set_index: number, weight_kg: string | null, amount: number, performed_at: number, rev: number, rir: number | null, extra: string }

const SET_COLUMNS = 's.id, s.session_id, s.slot_id, s.exercise_id, s.set_index, s.weight_kg, s.amount, s.performed_at, s.rev, s.rir, s.extra'
const toSet = (r: SetRow): LoggedSet => ({
  id: r.id, slotId: r.slot_id, exerciseId: r.exercise_id, setIndex: r.set_index,
  weightKg: r.weight_kg, amount: r.amount, performedAt: r.performed_at, rev: r.rev,
  ...(r.rir === null ? {} : { rir: r.rir }), ...(r.extra === '[]' ? {} : { extra: JSON.parse(r.extra) as SetExtra[] }),
})
const toSummary = (r: SessionRow): SessionSummary => ({
  id: r.id, dayId: r.day_id, snapshot: daySnapshotSchema.parse(JSON.parse(r.snapshot)),
  startedAt: r.started_at, endedAt: r.ended_at, status: r.status,
})

/** L'operazione da inviare nasce nella stessa transazione del dato: mai uno senza l'altra. */
function enqueue(operation: SyncOperation): Statement {
  const op = syncOperationSchema.parse(operation)
  return {
    sql: 'INSERT INTO outbox (op_id, kind, entity_id, operation, created_at, session_id) VALUES (?, ?, ?, ?, ?, ?)',
    params: [op.opId, op.kind, op.entityId, JSON.stringify(op), op.createdAt, op.kind.startsWith('session.') ? op.entityId : (op.payload as { sessionId?: string | null }).sessionId ?? null],
  }
}

const timerStatement = (timer: RestTimer | null): Statement => timer
  ? {
      sql: `INSERT INTO rest_timer (id, session_id, ends_at, duration_seconds) VALUES (1, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET session_id = excluded.session_id, ends_at = excluded.ends_at, duration_seconds = excluded.duration_seconds`,
      params: [timer.sessionId, timer.endsAt, timer.durationSeconds],
    }
  : { sql: 'DELETE FROM rest_timer WHERE id = 1' }

/** `apiUrl` si salva solo nelle versioni di prova, senza un indirizzo fissato in compilazione. */
export type MetaKey = 'mode' | 'user' | 'clientId' | 'coach' | 'apiUrl' | 'remote' | 'syncedAt' | 'healthReadAt' | 'healthScope' | 'intake' | 'daily' | 'pushToken' | 'bar' | 'programDraft' | 'reminder' | 'circuit'
const metaStatement = (key: MetaKey, value: string): Statement => ({ sql: 'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', params: [key, value] })

const circuitStatement = (run: CircuitRun | null) => metaStatement('circuit', run ? JSON.stringify(run) : '')
const insertSet = (sessionId: string, set: Omit<LoggedSet, 'rev'>): Statement[] => {
  const { id, slotId, exerciseId, setIndex, weightKg, amount, performedAt } = set
  return [
    {
      sql: `INSERT INTO set_log (id, session_id, slot_id, exercise_id, set_index, weight_kg, amount, performed_at, rev)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      params: [id, sessionId, slotId, exerciseId, setIndex, weightKg, amount, performedAt],
    },
    enqueue({ kind: 'set.put', opId: newId(), entityId: id, createdAt: performedAt, baseRev: 0, payload: { sessionId, slotId, exerciseId, setIndex, weightKg, amount, performedAt } }),
    { sql: 'DELETE FROM input_draft WHERE session_id = ? AND slot_id = ? AND set_index = ?', params: [sessionId, slotId, setIndex] },
  ]
}

export function createRepository(db: SqlDriver) {
  const openSession = (id: string, programVersionId: string, snapshot: DaySnapshot, now: number): Statement[] => [
    {
      sql: `INSERT INTO workout_session (id, program_version_id, day_id, snapshot, started_at, status, current_slot_id)
        VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      params: [id, programVersionId, snapshot.day.id, JSON.stringify(snapshot), now, snapshot.day.blocks[0]!.slots[0]!.id],
    },
    enqueue({ kind: 'session.start', opId: newId(), entityId: id, createdAt: now, payload: { programVersionId, startedAt: now, snapshot } }),
  ]
  /** Riga che soddisfa solo il riferimento: non compare mai come scheda, perché non ha una data di pubblicazione. */
  const placeholder = (id: string, snapshot: DaySnapshot): Statement => ({
    sql: 'INSERT OR IGNORE INTO program_version (id, program_id, number, content, published_at) VALUES (?, ?, 0, ?, 0)',
    params: [id, '', JSON.stringify({ name: snapshot.day.name, exercises: snapshot.exercises, days: [snapshot.day] })],
  })
  async function snapshotOf(sessionId: string): Promise<DaySnapshot> {
    const [row] = await db.query<{ snapshot: string }>('SELECT snapshot FROM workout_session WHERE id = ?', [sessionId])
    return daySnapshotSchema.parse(JSON.parse(row!.snapshot))
  }
  const saveSnapshot = (sessionId: string, snapshot: DaySnapshot): Statement => ({ sql: 'UPDATE workout_session SET snapshot = ? WHERE id = ?', params: [JSON.stringify(snapshot), sessionId] })

  async function setsOf(sessionId: string): Promise<LoggedSet[]> {
    const rows = await db.query<SetRow>(
      `SELECT ${SET_COLUMNS} FROM set_log s WHERE s.session_id = ? AND s.deleted_at IS NULL ORDER BY s.performed_at, s.id`, [sessionId])
    return rows.map(toSet)
  }

  return {
    async today(): Promise<Today | null> {
      const [program] = await db.query<{ id: string, content: string }>('SELECT id, content FROM program_version WHERE published_at > 0 ORDER BY published_at DESC, number DESC LIMIT 1')
      const [last] = await db.query<SessionRow>(`SELECT * FROM workout_session WHERE status = 'completed' ORDER BY ended_at DESC LIMIT 1`)
      const [active] = await db.query<SessionRow>(`SELECT * FROM workout_session WHERE status = 'active'`)
      if (!program && !active) return null
      const content = program ? programContentSchema.parse(JSON.parse(program.content)) : { name: '', exercises: [], days: [] }
      // Un allenamento libero, o di un'altra scheda, non sposta la sequenza.
      const [step] = await db.query<{ day_id: string }>(
        `SELECT day_id FROM workout_session WHERE status = 'completed' AND day_id IN (SELECT value FROM json_each(?)) ORDER BY ended_at DESC LIMIT 1`, [JSON.stringify(content.days.map(d => d.id))])
      const open = active && toSummary(active).snapshot
      const done = active
        ? await db.query<{ slot_id: string, n: number }>('SELECT slot_id, count(*) AS n FROM set_log WHERE session_id = ? AND deleted_at IS NULL GROUP BY slot_id', [active.id])
        : []
      const day = open?.day ?? nextDay(content, step?.day_id)
      const bests: Record<string, LoggedSet> = {}
      for (const { exerciseId } of daySlots(day)) {
        const [past] = await this.history(exerciseId, active?.started_at ?? Date.now(), 1)
        const best = past && bestSet(past.sets)
        if (best) bests[exerciseId] = best
      }
      return {
        programVersionId: program?.id ?? null,
        content: open ? { ...content, exercises: [...content.exercises, ...open.exercises.filter(e => !content.exercises.some(x => x.id === e.id))] } : content,
        bests,
        day,
        active: active ? { id: active.id, done: Object.fromEntries(done.map(d => [d.slot_id, d.n])) } : null,
        last: last ? toSummary(last) : null,
      }
    },

    async startSession(programVersionId: string, content: ProgramContent, dayId: string, now: number): Promise<string> {
      const id = newId()
      await db.transaction(openSession(id, programVersionId, snapshotDay(content, dayId), now))
      return id
    },
    /** Senza scheda: al posto della versione c'è l'id dell'allenamento stesso. */
    async startFree(snapshot: DaySnapshot, now: number): Promise<string> {
      const id = newId()
      await db.transaction([placeholder(id, snapshot), ...openSession(id, id, snapshot, now)])
      return id
    },

    /** Esercizi fuori scheda, in fondo. Si riparte dal primo aggiunto. */
    async addExercises(sessionId: string, exercises: Exercise[], now: number): Promise<void> {
      let snapshot = await snapshotOf(sessionId)
      const blocks = exercises.map(addedBlock)
      for (const [i, block] of blocks.entries()) snapshot = withExercise(snapshot, block, exercises[i]!)
      await db.transaction([
        saveSnapshot(sessionId, snapshot),
        { sql: 'UPDATE workout_session SET current_slot_id = ? WHERE id = ?', params: [blocks[0]!.slots[0]!.id, sessionId] },
        ...blocks.map((block, i) => enqueue({ kind: 'session.add', opId: newId(), entityId: sessionId, createdAt: now, payload: { block, exercise: exercises[i]! } })),
      ])
    },
    async changeSets(sessionId: string, slotId: string, sets: number, now: number): Promise<void> {
      const [logged] = await db.query<{ last: number | null }>('SELECT max(set_index) AS last FROM set_log WHERE session_id = ? AND slot_id = ? AND deleted_at IS NULL', [sessionId, slotId])
      const snapshot = withSets(await snapshotOf(sessionId), slotId, sets, logged?.last == null ? 0 : logged.last + 1)
      const count = daySlots(snapshot.day).find(s => s.id === slotId)!.sets
      await db.transaction([saveSnapshot(sessionId, snapshot), enqueue({ kind: 'session.sets', opId: newId(), entityId: sessionId, createdAt: now, payload: { slotId, sets: count } })])
    },
    /** Toglie un esercizio aggiunto per sbaglio, se non ha serie. */
    async removeSlot(sessionId: string, slotId: string, now: number): Promise<void> {
      const before = await snapshotOf(sessionId)
      const snapshot = withoutSlot(before, slotId)
      if (snapshot === before) return
      const at = daySlots(before.day).findIndex(s => s.id === slotId)
      const slots = daySlots(snapshot.day)
      await db.transaction([
        saveSnapshot(sessionId, snapshot),
        { sql: 'UPDATE workout_session SET current_slot_id = ? WHERE id = ?', params: [slots[Math.min(at, slots.length - 1)]!.id, sessionId] },
        { sql: 'DELETE FROM input_draft WHERE session_id = ? AND slot_id = ?', params: [sessionId, slotId] },
        enqueue({ kind: 'session.remove', opId: newId(), entityId: sessionId, createdAt: now, payload: { slotId } }),
      ])
    },

    /** Schede di chi si allena da solo, ognuna nell'ultima versione. La prima è quella in uso. */
    async programs(): Promise<OwnProgram[]> {
      const rows = await db.query<{ id: string, program_id: string, content: string, published_at: number }>(
        `SELECT id, program_id, content, published_at FROM program_version WHERE published_at > 0 AND program_id <> '' ORDER BY published_at DESC, number DESC`)
      return [...new Map(rows.toReversed().map(r => [r.program_id, r])).values()].sort((a, b) => b.published_at - a.published_at)
        .map(r => ({ versionId: r.id, programId: r.program_id, content: programContentSchema.parse(JSON.parse(r.content)), publishedAt: r.published_at }))
    },
    /** Ogni salvataggio è una versione nuova: gli allenamenti fatti con le precedenti non cambiano. */
    async saveProgram(programId: string, content: ProgramContent, now: number): Promise<void> {
      const id = newId()
      const [last] = await db.query<{ number: number | null, at: number | null }>('SELECT max(number) AS number, max(published_at) AS at FROM program_version')
      // Anche se l'orologio del telefono torna indietro, l'ultima salvata resta la più recente.
      const at = Math.max(now, (last?.at ?? 0) + 1)
      await db.transaction([
        { sql: 'INSERT INTO program_version (id, program_id, number, content, published_at) VALUES (?, ?, ?, ?, ?)', params: [id, programId, (last?.number ?? 0) + 1, JSON.stringify(content), at] },
        enqueue({ kind: 'program.put', opId: newId(), entityId: id, createdAt: at, payload: { programId, content } }),
      ])
    },
    removeProgram: (programId: string, now: number) => db.transaction([
      { sql: 'UPDATE program_version SET published_at = 0 WHERE program_id = ?', params: [programId] },
      enqueue({ kind: 'program.remove', opId: newId(), entityId: programId, createdAt: now, payload: {} }),
    ]),

    /** Tutti gli esercizi già visti su questo telefono, dal più recente: anche quelli scritti a mano da chi si allena. */
    async knownExercises(): Promise<Exercise[]> {
      const rows = await db.query<{ data: string }>(`SELECT snapshot AS data, started_at AS at FROM workout_session
        UNION ALL SELECT content AS data, published_at AS at FROM program_version WHERE published_at > 0 ORDER BY at DESC`)
      const found = new Map<string, Exercise>()
      for (const { data } of rows) for (const e of (JSON.parse(data) as { exercises: Exercise[] }).exercises) if (!found.has(e.id)) found.set(e.id, e)
      return [...found.values()]
    },
    async recentExerciseIds(limit: number): Promise<string[]> {
      const rows = await db.query<{ id: string }>('SELECT exercise_id AS id FROM set_log WHERE deleted_at IS NULL GROUP BY exercise_id ORDER BY max(performed_at) DESC LIMIT ?', [limit])
      return rows.map(r => r.id)
    },

    async session(id: string): Promise<SessionDetail | null> {
      const [row] = await db.query<SessionRow>('SELECT * FROM workout_session WHERE id = ?', [id])
      if (!row) return null
      const drafts = await db.query<{ slot_id: string, set_index: number } & Draft>('SELECT * FROM input_draft WHERE session_id = ?', [id])
      const slots = await db.query<{ slot_id: string, note: string, substitute_id: string | null }>('SELECT * FROM slot_state WHERE session_id = ?', [id])
      const [timer] = await db.query<{ ends_at: number, duration_seconds: number }>('SELECT * FROM rest_timer WHERE session_id = ?', [id])
      const running = await this.meta('circuit')
      const run = running ? circuitRunSchema.parse(JSON.parse(running)) : null
      const summary = toSummary(row)
      const places = daySlots(summary.snapshot.day)
      return {
        ...summary,
        free: row.program_version_id === row.id,
        // Il posto può essere stato tolto da un altro telefono.
        currentSlotId: places.some(s => s.id === row.current_slot_id) ? row.current_slot_id : places[0]!.id,
        sets: await setsOf(id),
        drafts: Object.fromEntries(drafts.map(d => [`${d.slot_id}:${d.set_index}`, { weight: d.weight, amount: d.amount }])),
        slots: Object.fromEntries(slots.map(s => [s.slot_id, { note: s.note, substituteId: s.substitute_id }])),
        timer: timer ? { sessionId: id, endsAt: timer.ends_at, durationSeconds: timer.duration_seconds } : null,
        circuit: run?.sessionId === id && summary.snapshot.day.blocks.some(b => b.id === run.blockId && b.timer) ? run : null,
      }
    },

    /** Serie, posizione, timer e coda in una sola transazione. */
    async logSet(sessionId: string, set: Omit<LoggedSet, 'rev'>, next: { slotId: string, timer: RestTimer | null }): Promise<void> {
      await db.transaction([
        ...insertSet(sessionId, set),
        { sql: 'UPDATE workout_session SET current_slot_id = ? WHERE id = ?', params: [next.slotId, sessionId] },
        timerStatement(next.timer),
      ])
    },

    setCircuit: (run: CircuitRun | null) => db.transaction([circuitStatement(run), timerStatement(null)]),
    /** Uno o più giri di un blocco a tempo: serie, numero di giri e stato del timer insieme, o niente. */
    async logRounds(sessionId: string, sets: Omit<LoggedSet, 'rev'>[], counts: Record<string, number>, now: number, next: { slotId: string, run: CircuitRun | null }): Promise<void> {
      const known = new Set((await setsOf(sessionId)).map(s => `${s.slotId}:${s.setIndex}`))
      const fresh = sets.filter(s => !known.has(`${s.slotId}:${s.setIndex}`))
      let snapshot = await snapshotOf(sessionId)
      const changes: Statement[] = []
      for (const [slotId, wanted] of Object.entries(counts)) {
        const before = daySlots(snapshot.day).find(s => s.id === slotId)!.sets
        snapshot = withSets(snapshot, slotId, wanted, 0)
        const count = daySlots(snapshot.day).find(s => s.id === slotId)!.sets
        if (count !== before) changes.push(enqueue({ kind: 'session.sets', opId: newId(), entityId: sessionId, createdAt: now, payload: { slotId, sets: count } }))
      }
      await db.transaction([
        ...fresh.flatMap(s => insertSet(sessionId, s)), saveSnapshot(sessionId, snapshot), ...changes,
        { sql: 'UPDATE workout_session SET current_slot_id = ? WHERE id = ?', params: [next.slotId, sessionId] },
        circuitStatement(next.run),
      ])
    },

    async editSet(sessionId: string, set: LoggedSet, now: number): Promise<void> {
      const { id, slotId, exerciseId, setIndex, weightKg, amount, performedAt, rev } = set
      await db.transaction([
        { sql: 'UPDATE set_log SET weight_kg = ?, amount = ?, rev = rev + 1 WHERE id = ?', params: [weightKg, amount, id] },
        enqueue({ kind: 'set.put', opId: newId(), entityId: id, createdAt: now, baseRev: rev, payload: { sessionId, slotId, exerciseId, setIndex, weightKg, amount, performedAt } }),
      ])
    },

    /** Sforzo e mini-serie. Con `next` si salva anche dove si riprende e il recupero che parte. */
    async saveDetail(sessionId: string, set: LoggedSet, detail: { rir: number | null, extra: SetExtra[] }, now: number, next?: { slotId: string, timer: RestTimer | null }): Promise<void> {
      const operation = enqueue({ kind: 'set.detail', opId: newId(), entityId: set.id, createdAt: now, payload: { sessionId, ...detail } })
      await db.transaction([
        { sql: 'UPDATE set_log SET rir = ?, extra = ? WHERE id = ?', params: [detail.rir, JSON.stringify(detail.extra), set.id] },
        operation,
        ...next ? [{ sql: 'UPDATE workout_session SET current_slot_id = ? WHERE id = ?', params: [next.slotId, sessionId] }, timerStatement(next.timer)] : [],
      ])
    },
    moveOn: (sessionId: string, next: { slotId: string, timer: RestTimer | null }) =>
      db.transaction([{ sql: 'UPDATE workout_session SET current_slot_id = ? WHERE id = ?', params: [next.slotId, sessionId] }, timerStatement(next.timer)]),

    async reportPain(pain: Pain): Promise<void> {
      const id = newId()
      await db.transaction([
        { sql: 'INSERT INTO pain_report (id, session_id, data) VALUES (?, ?, ?)', params: [id, pain.sessionId, JSON.stringify(pain)] },
        enqueue({ kind: 'pain.put', opId: newId(), entityId: id, createdAt: pain.at, payload: pain }),
      ])
    },
    async painsIn(sessionId: string): Promise<Pain[]> {
      const rows = await db.query<{ data: string }>('SELECT data FROM pain_report WHERE session_id = ?', [sessionId])
      return rows.map(r => JSON.parse(r.data) as Pain).sort((a, b) => a.at - b.at)
    },

    /** La riga resta, segnata come eliminata: il server deve sapere che cosa è successo. */
    async deleteSet(sessionId: string, set: LoggedSet, now: number): Promise<void> {
      await db.transaction([
        { sql: 'UPDATE set_log SET deleted_at = ?, rev = rev + 1 WHERE id = ?', params: [now, set.id] },
        enqueue({ kind: 'set.delete', opId: newId(), entityId: set.id, createdAt: now, baseRev: set.rev, payload: { sessionId } }),
      ])
    },

    saveDraft: (sessionId: string, slotId: string, setIndex: number, draft: Draft) => db.transaction([{
      sql: `INSERT INTO input_draft (session_id, slot_id, set_index, weight, amount) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (session_id, slot_id, set_index) DO UPDATE SET weight = excluded.weight, amount = excluded.amount`,
      params: [sessionId, slotId, setIndex, draft.weight, draft.amount],
    }]),

    setPosition: (sessionId: string, slotId: string) =>
      db.transaction([{ sql: 'UPDATE workout_session SET current_slot_id = ? WHERE id = ?', params: [slotId, sessionId] }]),

    setTimer: (timer: RestTimer | null) => db.transaction([timerStatement(timer)]),

    async saveNote(sessionId: string, slotId: string, text: string, now: number): Promise<void> {
      await db.transaction([
        {
          sql: `INSERT INTO slot_state (session_id, slot_id, note) VALUES (?, ?, ?)
            ON CONFLICT (session_id, slot_id) DO UPDATE SET note = excluded.note`,
          params: [sessionId, slotId, text],
        },
        enqueue({ kind: 'session.note', opId: newId(), entityId: sessionId, createdAt: now, payload: { slotId, text } }),
      ])
    },

    /** Cambia solo le serie future: quelle già registrate tengono il loro esercizio. */
    async substitute(sessionId: string, slotId: string, exerciseId: string, now: number): Promise<void> {
      await db.transaction([
        {
          sql: `INSERT INTO slot_state (session_id, slot_id, substitute_id) VALUES (?, ?, ?)
            ON CONFLICT (session_id, slot_id) DO UPDATE SET substitute_id = excluded.substitute_id`,
          params: [sessionId, slotId, exerciseId],
        },
        { sql: 'DELETE FROM input_draft WHERE session_id = ? AND slot_id = ?', params: [sessionId, slotId] },
        enqueue({ kind: 'session.substitute', opId: newId(), entityId: sessionId, createdAt: now, payload: { slotId, exerciseId } }),
      ])
    },

    async finish(sessionId: string, status: 'completed' | 'discarded', now: number): Promise<void> {
      await db.transaction([
        { sql: 'UPDATE workout_session SET status = ?, ended_at = ? WHERE id = ?', params: [status, now, sessionId] },
        { sql: 'DELETE FROM input_draft WHERE session_id = ?', params: [sessionId] },
        timerStatement(null),
        circuitStatement(null),
        enqueue({ kind: 'session.finish', opId: newId(), entityId: sessionId, createdAt: now, payload: { endedAt: now, status } }),
      ])
    },

    /** Ultime sessioni concluse in cui l'esercizio è stato svolto, dalla più recente. */
    async history(exerciseId: string, before: number, limit: number): Promise<PastPerformance[]> {
      const rows = await db.query<SetRow & { started_at: number }>(
        `SELECT ${SET_COLUMNS}, w.started_at FROM set_log s JOIN workout_session w ON w.id = s.session_id
         WHERE s.exercise_id = ? AND s.deleted_at IS NULL AND s.session_id IN (
           SELECT DISTINCT p.id FROM workout_session p JOIN set_log q ON q.session_id = p.id
           WHERE q.exercise_id = ? AND q.deleted_at IS NULL AND p.status = 'completed' AND p.started_at < ?
           ORDER BY p.started_at DESC LIMIT ?)
         ORDER BY w.started_at DESC, s.set_index`, [exerciseId, exerciseId, before, limit])
      const bySession = new Map<string, PastPerformance>()
      for (const row of rows) {
        const past = bySession.get(row.session_id) ?? { sessionId: row.session_id, startedAt: row.started_at, sets: [] }
        past.sets.push(toSet(row))
        bySession.set(row.session_id, past)
      }
      return [...bySession.values()]
    },

    async counts(): Promise<SyncCounts> {
      const rows = await db.query<{ state: string, n: number }>(`SELECT state, count(*) AS n FROM outbox WHERE state <> 'pending' OR ${UNCONTESTED} GROUP BY state`)
      const of = (state: string) => rows.find(r => r.state === state)?.n ?? 0
      const [conflicts] = await db.query<{ n: number }>(`SELECT count(DISTINCT entity_id) AS n FROM outbox WHERE state = 'conflict'`)
      return { pending: of('pending'), conflicts: conflicts!.n, rejected: of('rejected') }
    },

    /**
     * Le operazioni più vecchie, nell'ordine in cui sono state fatte. Mai due volte la stessa serie in un invio, e nessuna
     * finché ha un conflitto aperto: la correzione successiva parte dalla revisione locale e, se quella del server
     * coincidesse per caso, sovrascriverebbe in silenzio il valore altrui.
     */
    async nextOperations(limit: number): Promise<PendingOperation[]> {
      const rows = await db.query<{ seq: number, op_id: string, kind: string, entity_id: string, operation: string, attempts: number, next_attempt_at: number }>(
        `SELECT seq, op_id, kind, entity_id, operation, attempts, next_attempt_at FROM outbox WHERE state = 'pending' AND ${UNCONTESTED} ORDER BY seq LIMIT ?`, [limit])
      const seen = new Set<string>()
      const end = rows.findIndex((r) => {
        if (r.kind !== 'set.put' && r.kind !== 'set.delete') return false
        const again = seen.has(r.entity_id)
        seen.add(r.entity_id)
        return again
      })
      return (end < 0 ? rows : rows.slice(0, end)).map(r => ({ seq: r.seq, opId: r.op_id, operation: JSON.parse(r.operation), attempts: r.attempts, nextAttemptAt: r.next_attempt_at }))
    },

    /** Si toglie dalla coda solo ciò che il server ha confermato. Il resto rimane, con il motivo. */
    settle: (results: { opId: string, outcome: SyncOutcome }[]) => db.transaction(results.map(({ opId, outcome }) => outcome.status === 'applied'
      ? { sql: 'DELETE FROM outbox WHERE op_id = ?', params: [opId] }
      : { sql: 'UPDATE outbox SET state = ?, outcome = ? WHERE op_id = ?', params: [outcome.status, JSON.stringify(outcome), opId] })),

    /** Nuovo tentativo sempre più distante. Vale per tutta la coda, che resta in ordine. */
    postpone: (seq: number, nextAttemptAt: number, attempts: number) =>
      db.transaction([{ sql: 'UPDATE outbox SET attempts = ?, next_attempt_at = ? WHERE seq = ?', params: [attempts, nextAttemptAt, seq] }]),

    retryRejected: () => db.transaction([{ sql: `UPDATE outbox SET state = 'pending', outcome = NULL, attempts = 0, next_attempt_at = 0 WHERE state = 'rejected'` }]),

    async conflicts(): Promise<Conflict[]> {
      const rows = await db.query<SetRow & { deleted_at: number | null, outcome: string, snapshot: string, started_at: number }>(
        `SELECT ${SET_COLUMNS}, s.deleted_at, o.outcome, w.snapshot, w.started_at
         FROM set_log s JOIN workout_session w ON w.id = s.session_id
         JOIN outbox o ON o.seq = (SELECT max(seq) FROM outbox WHERE entity_id = s.id AND state = 'conflict')
         ORDER BY o.seq`)
      return rows.map((row) => {
        const { current } = JSON.parse(row.outcome) as Extract<SyncOutcome, { status: 'conflict' }>
        const { exercises } = daySnapshotSchema.parse(JSON.parse(row.snapshot))
        return { set: toSet(row), sessionId: row.session_id, exerciseName: exercises.find(e => e.id === row.exercise_id)?.name ?? '', startedAt: row.started_at, deletedHere: row.deleted_at !== null, theirs: current }
      })
    },

    /** La scelta parte dalla revisione del server, quindi viene accettata; il valore scartato resta nello storico del server. */
    async resolveConflict(conflict: Conflict, keep: 'mine' | 'theirs', now: number): Promise<void> {
      const { set, sessionId, theirs, deletedHere } = conflict
      // Sforzo e mini-serie non sono contesi: restano in coda e partono dopo la scelta.
      const clear: Statement = { sql: `DELETE FROM outbox WHERE entity_id = ? AND kind <> 'set.detail'`, params: [set.id] }
      if (keep === 'theirs') {
        await db.transaction([clear, {
          sql: 'UPDATE set_log SET weight_kg = ?, amount = ?, rev = ?, deleted_at = ? WHERE id = ?',
          params: [theirs.weightKg, theirs.amount, theirs.rev, theirs.deleted ? now : null, set.id],
        }])
        return
      }
      const { id: entityId, slotId, exerciseId, setIndex, weightKg, amount, performedAt } = set
      const base = { opId: newId(), entityId, createdAt: now, baseRev: theirs.rev }
      await db.transaction([
        clear,
        { sql: 'UPDATE set_log SET rev = ? WHERE id = ?', params: [theirs.rev + 1, set.id] },
        enqueue(deletedHere
          ? { kind: 'set.delete', ...base, payload: { sessionId } }
          : { kind: 'set.put', ...base, payload: { sessionId, slotId, exerciseId, setIndex, weightKg, amount, performedAt } }),
      ])
    },

    /**
     * Porta sul telefono lo stato del server. Una sessione con operazioni ancora in coda non si tocca:
     * il controllo sta dentro le istruzioni SQL, così vale anche se una serie viene registrata proprio adesso.
     */
    async merge(state: RemoteState): Promise<void> {
      const free = 'NOT EXISTS (SELECT 1 FROM outbox WHERE session_id = ?)'
      const statements: Statement[] = []
      for (const p of [...state.program ? [state.program] : [], ...state.programs]) {
        statements.push({ sql: 'INSERT OR IGNORE INTO program_version (id, program_id, number, content, published_at) VALUES (?, ?, ?, ?, ?)', params: [p.id, p.programId, p.number, JSON.stringify(p.content), p.publishedAt] })
      }
      for (const s of state.sessions) {
        statements.push(placeholder(s.programVersionId, s.snapshot))
        statements.push({
          sql: `INSERT OR IGNORE INTO workout_session (id, program_version_id, day_id, snapshot, started_at, ended_at, status, current_slot_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          params: [s.id, s.programVersionId, s.dayId, JSON.stringify(s.snapshot), s.startedAt, s.endedAt, s.status, daySlots(s.snapshot.day)[0]!.id],
        })
        const known = 'EXISTS (SELECT 1 FROM workout_session WHERE id = ?)'
        // Esercizi e serie aggiunti da un altro telefono.
        statements.push({ sql: `UPDATE workout_session SET snapshot = ? WHERE id = ? AND snapshot <> ? AND ${free}`, params: [JSON.stringify(s.snapshot), s.id, JSON.stringify(s.snapshot), s.id] })
        // Una sessione conclusa altrove si chiude anche qui; una conclusa qui non si riapre.
        if (s.status === 'completed') statements.push({ sql: `UPDATE workout_session SET status = 'completed', ended_at = ? WHERE id = ? AND status = 'active' AND ${free}`, params: [s.endedAt, s.id, s.id] })
        statements.push({
          sql: `UPDATE set_log SET deleted_at = ? WHERE session_id = ? AND deleted_at IS NULL AND id NOT IN (SELECT value FROM json_each(?)) AND ${free}`,
          params: [Date.now(), s.id, JSON.stringify(s.sets.map(x => x.id)), s.id],
        })
        for (const x of s.sets) {
          statements.push({
            sql: `INSERT OR IGNORE INTO set_log (id, session_id, slot_id, exercise_id, set_index, weight_kg, amount, performed_at, rev)
              SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${known} AND ${free}`,
            params: [x.id, s.id, x.slotId, x.exerciseId, x.setIndex, x.weightKg, x.amount, x.performedAt, x.rev, s.id, s.id],
          }, {
            sql: `UPDATE set_log SET weight_kg = ?, amount = ?, rev = ?, deleted_at = NULL WHERE id = ? AND rev < ? AND ${free}`,
            params: [x.weightKg, x.amount, x.rev, x.id, x.rev, s.id],
          }, {
            sql: `UPDATE set_log SET rir = ?, extra = ? WHERE id = ? AND (rir IS NOT ? OR extra IS NOT ?) AND ${free}`,
            params: [x.rir, JSON.stringify(x.extra), x.id, x.rir, JSON.stringify(x.extra), s.id],
          })
        }
        for (const [slotId, slot] of Object.entries(s.slots)) {
          statements.push({
            sql: `INSERT INTO slot_state (session_id, slot_id, note, substitute_id) SELECT ?, ?, ?, ? WHERE ${known} AND ${free}
              ON CONFLICT (session_id, slot_id) DO UPDATE SET note = excluded.note, substitute_id = excluded.substitute_id`,
            params: [s.id, slotId, slot.note ?? '', slot.substituteId ?? null, s.id, s.id],
          })
        }
      }
      statements.push({ sql: 'DELETE FROM remote_check' })
      for (const c of state.checks) statements.push({ sql: 'INSERT INTO remote_check (id, data) VALUES (?, ?)', params: [c.id, JSON.stringify(c)] })
      statements.push(metaStatement('remote', JSON.stringify(extrasOf(state))), metaStatement('syncedAt', String(Date.now())))
      await db.transaction(statements)
    },

    async meta(key: MetaKey): Promise<string | null> {
      const [row] = await db.query<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])
      return row?.value ?? null
    },
    setMeta: (values: Partial<Record<MetaKey, string>>) => db.transaction(Object.entries(values).map(([k, v]) => metaStatement(k as MetaKey, v))),

    async checks(): Promise<RemoteCheck[]> {
      const rows = await db.query<{ data: string }>('SELECT data FROM remote_check')
      return rows.map(r => JSON.parse(r.data) as RemoteCheck).sort((a, b) => b.dueOn.localeCompare(a.dueOn))
    },
    async checkDraft(id: string): Promise<CheckAnswers> {
      const [row] = await db.query<{ answers: string }>('SELECT answers FROM check_draft WHERE check_id = ?', [id])
      return row ? JSON.parse(row.answers) as CheckAnswers : {}
    },
    saveCheckDraft: (id: string, answers: CheckAnswers | null) => db.transaction([answers
      ? { sql: 'INSERT INTO check_draft (check_id, answers) VALUES (?, ?) ON CONFLICT (check_id) DO UPDATE SET answers = excluded.answers', params: [id, JSON.stringify(answers)] }
      : { sql: 'DELETE FROM check_draft WHERE check_id = ?', params: [id] }]),

    /** La serie migliore di ogni allenamento concluso, per ogni esercizio con carico. */
    async lifts(): Promise<Lift[]> {
      const rows = await db.query<SetRow & { started_at: number }>(
        `SELECT ${SET_COLUMNS}, w.started_at FROM set_log s JOIN workout_session w ON w.id = s.session_id
         WHERE s.deleted_at IS NULL AND s.weight_kg IS NOT NULL AND w.status = 'completed' ORDER BY w.started_at`)
      const names = new Map<string, string>()
      for (const { snapshot } of await db.query<{ snapshot: string }>('SELECT snapshot FROM workout_session ORDER BY started_at')) {
        for (const e of (JSON.parse(snapshot) as DaySnapshot).exercises) names.set(e.id, e.name)
      }
      const lifts = new Map<string, Lift>()
      for (const [key, sets] of Map.groupBy(rows, r => `${r.exercise_id}\n${r.session_id}`)) {
        const [exerciseId] = key.split('\n') as [string]
        const best = bestSet(sets.map(toSet))!
        const at = sets[0]!.started_at
        const lift = lifts.get(exerciseId) ?? { exerciseId, name: names.get(exerciseId) ?? exerciseId, points: [], best, bestAt: at }
        lift.points.push({ at, value: Number(best.weightKg) })
        // A parità di risultato il record resta quello raggiunto per primo.
        const change = compareBest([best], [lift.best])
        if (change?.direction === 'up') Object.assign(lift, { best, bestAt: at })
        lifts.set(exerciseId, lift)
      }
      return [...lifts.values()].sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name))
    },
    /** Tutte le serie degli allenamenti conclusi, per volume e massimale stimato. */
    /** Allenamenti conclusi con durata e nomi degli esercizi, per il riepilogo della settimana. */
    async recapSessions(): Promise<WeekSession[]> {
      const rows = await db.query<{ id: string, started_at: number, ended_at: number | null, snapshot: string }>(
        `SELECT id, started_at, ended_at, snapshot FROM workout_session WHERE status = 'completed' ORDER BY started_at`)
      const sets = Map.groupBy(await db.query<SetRow>(`SELECT ${SET_COLUMNS} FROM set_log s WHERE s.deleted_at IS NULL`), s => s.session_id)
      return rows.map(r => ({ startedAt: r.started_at, endedAt: r.ended_at, status: 'completed', snapshot: JSON.parse(r.snapshot) as DaySnapshot, sets: (sets.get(r.id) ?? []).map(toSet) }))
    },

    async doneSets(from = 0): Promise<{ startedAt: number, status: string, sets: LoggedSet[] }[]> {
      const rows = await db.query<SetRow & { started_at: number }>(
        `SELECT ${SET_COLUMNS}, w.started_at FROM set_log s JOIN workout_session w ON w.id = s.session_id
         WHERE s.deleted_at IS NULL AND w.status = 'completed' AND w.started_at >= ? ORDER BY w.started_at`, [from])
      return [...Map.groupBy(rows, r => r.session_id).values()].map(list => ({ startedAt: list[0]!.started_at, status: 'completed', sets: list.map(toSet) }))
    },
    /** Quando sono iniziati gli allenamenti conclusi, dal più vecchio. */
    async completedAt(since: number): Promise<number[]> {
      const rows = await db.query<{ at: number }>(`SELECT started_at AS at FROM workout_session WHERE status = 'completed' AND started_at >= ? ORDER BY started_at`, [since])
      return rows.map(r => r.at)
    },

    /** Uscita dall'account o dall'esempio: sul telefono non resta nulla. */
    wipe: () => db.transaction(['set_log', 'pain_report', 'slot_state', 'input_draft', 'rest_timer', 'outbox', 'workout_session', 'program_version', 'remote_check', 'check_draft', 'meta'].map(t => ({ sql: `DELETE FROM ${t}` }))),
    driver: db,
  }
}
export type Repository = ReturnType<typeof createRepository>
