import { bestSet, daySlots, daySnapshotSchema, newId, nextDay, programContentSchema, snapshotDay, syncOperationSchema } from '@buildup/shared'
import type { Day, DaySnapshot, LoggedSet, ProgramContent, RestTimer, SyncOperation } from '@buildup/shared'
import type { SqlDriver, Statement } from './driver'

export interface SessionSummary { id: string, dayId: string, snapshot: DaySnapshot, startedAt: number, endedAt: number | null, status: string }
export interface Draft { weight: string, amount: string }
export interface SlotState { note: string, substituteId: string | null }
export interface SessionDetail extends SessionSummary {
  currentSlotId: string
  sets: LoggedSet[]
  drafts: Record<string, Draft>
  slots: Record<string, SlotState>
  timer: RestTimer | null
}
export interface PastPerformance { sessionId: string, startedAt: number, sets: LoggedSet[] }
export interface Today {
  programVersionId: string
  content: ProgramContent
  day: Day
  /** Serie registrate per ogni posto della scheda. */
  active: { id: string, done: Record<string, number> } | null
  last: SessionSummary | null
  /** Serie migliore dell'ultima volta, per esercizio. */
  bests: Record<string, LoggedSet>
}

interface SessionRow { id: string, day_id: string, snapshot: string, started_at: number, ended_at: number | null, status: string, current_slot_id: string }
interface SetRow { id: string, session_id: string, slot_id: string, exercise_id: string, set_index: number, weight_kg: string | null, amount: number, performed_at: number, rev: number }

const SET_COLUMNS = 's.id, s.session_id, s.slot_id, s.exercise_id, s.set_index, s.weight_kg, s.amount, s.performed_at, s.rev'
const toSet = (r: SetRow): LoggedSet => ({
  id: r.id, slotId: r.slot_id, exerciseId: r.exercise_id, setIndex: r.set_index,
  weightKg: r.weight_kg, amount: r.amount, performedAt: r.performed_at, rev: r.rev,
})
const toSummary = (r: SessionRow): SessionSummary => ({
  id: r.id, dayId: r.day_id, snapshot: daySnapshotSchema.parse(JSON.parse(r.snapshot)),
  startedAt: r.started_at, endedAt: r.ended_at, status: r.status,
})

/** L'operazione da inviare nasce nella stessa transazione del dato: mai uno senza l'altra. */
function enqueue(operation: SyncOperation): Statement {
  const op = syncOperationSchema.parse(operation)
  return {
    sql: 'INSERT INTO outbox (op_id, kind, entity_id, operation, created_at) VALUES (?, ?, ?, ?, ?)',
    params: [op.opId, op.kind, op.entityId, JSON.stringify(op), op.createdAt],
  }
}

const timerStatement = (timer: RestTimer | null): Statement => timer
  ? {
      sql: `INSERT INTO rest_timer (id, session_id, ends_at, duration_seconds) VALUES (1, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET session_id = excluded.session_id, ends_at = excluded.ends_at, duration_seconds = excluded.duration_seconds`,
      params: [timer.sessionId, timer.endsAt, timer.durationSeconds],
    }
  : { sql: 'DELETE FROM rest_timer WHERE id = 1' }

export function createRepository(db: SqlDriver) {
  async function setsOf(sessionId: string): Promise<LoggedSet[]> {
    const rows = await db.query<SetRow>(
      `SELECT ${SET_COLUMNS} FROM set_log s WHERE s.session_id = ? AND s.deleted_at IS NULL ORDER BY s.performed_at, s.id`, [sessionId])
    return rows.map(toSet)
  }

  return {
    async today(): Promise<Today> {
      const [program] = await db.query<{ id: string, content: string }>('SELECT id, content FROM program_version ORDER BY published_at DESC, number DESC LIMIT 1')
      if (!program) throw new Error('Nessuna scheda sul telefono')
      const content = programContentSchema.parse(JSON.parse(program.content))
      const [last] = await db.query<SessionRow>(`SELECT * FROM workout_session WHERE status = 'completed' ORDER BY ended_at DESC LIMIT 1`)
      const [active] = await db.query<SessionRow>(`SELECT * FROM workout_session WHERE status = 'active'`)
      const done = active
        ? await db.query<{ slot_id: string, n: number }>('SELECT slot_id, count(*) AS n FROM set_log WHERE session_id = ? AND deleted_at IS NULL GROUP BY slot_id', [active.id])
        : []
      const day = active ? toSummary(active).snapshot.day : nextDay(content, last?.day_id)
      const bests: Record<string, LoggedSet> = {}
      for (const { exerciseId } of daySlots(day)) {
        const [past] = await this.history(exerciseId, active?.started_at ?? Date.now(), 1)
        const best = past && bestSet(past.sets)
        if (best) bests[exerciseId] = best
      }
      return {
        programVersionId: program.id,
        content,
        bests,
        day,
        active: active ? { id: active.id, done: Object.fromEntries(done.map(d => [d.slot_id, d.n])) } : null,
        last: last ? toSummary(last) : null,
      }
    },

    async startSession(programVersionId: string, content: ProgramContent, dayId: string, now: number): Promise<string> {
      const id = newId()
      const snapshot = snapshotDay(content, dayId)
      await db.transaction([
        {
          sql: `INSERT INTO workout_session (id, program_version_id, day_id, snapshot, started_at, status, current_slot_id)
            VALUES (?, ?, ?, ?, ?, 'active', ?)`,
          params: [id, programVersionId, dayId, JSON.stringify(snapshot), now, snapshot.day.blocks[0]!.slots[0]!.id],
        },
        enqueue({ kind: 'session.start', opId: newId(), entityId: id, createdAt: now, payload: { programVersionId, startedAt: now, snapshot } }),
      ])
      return id
    },

    async session(id: string): Promise<SessionDetail | null> {
      const [row] = await db.query<SessionRow>('SELECT * FROM workout_session WHERE id = ?', [id])
      if (!row) return null
      const drafts = await db.query<{ slot_id: string, set_index: number } & Draft>('SELECT * FROM input_draft WHERE session_id = ?', [id])
      const slots = await db.query<{ slot_id: string, note: string, substitute_id: string | null }>('SELECT * FROM slot_state WHERE session_id = ?', [id])
      const [timer] = await db.query<{ ends_at: number, duration_seconds: number }>('SELECT * FROM rest_timer WHERE session_id = ?', [id])
      return {
        ...toSummary(row),
        currentSlotId: row.current_slot_id,
        sets: await setsOf(id),
        drafts: Object.fromEntries(drafts.map(d => [`${d.slot_id}:${d.set_index}`, { weight: d.weight, amount: d.amount }])),
        slots: Object.fromEntries(slots.map(s => [s.slot_id, { note: s.note, substituteId: s.substitute_id }])),
        timer: timer ? { sessionId: id, endsAt: timer.ends_at, durationSeconds: timer.duration_seconds } : null,
      }
    },

    /** Serie, posizione, timer e coda in una sola transazione. */
    async logSet(sessionId: string, set: Omit<LoggedSet, 'rev'>, next: { slotId: string, timer: RestTimer | null }): Promise<void> {
      const { id, slotId, exerciseId, setIndex, weightKg, amount, performedAt } = set
      await db.transaction([
        {
          sql: `INSERT INTO set_log (id, session_id, slot_id, exercise_id, set_index, weight_kg, amount, performed_at, rev)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          params: [id, sessionId, slotId, exerciseId, setIndex, weightKg, amount, performedAt],
        },
        enqueue({ kind: 'set.put', opId: newId(), entityId: id, createdAt: performedAt, baseRev: 0, payload: { sessionId, slotId, exerciseId, setIndex, weightKg, amount, performedAt } }),
        { sql: 'DELETE FROM input_draft WHERE session_id = ? AND slot_id = ? AND set_index = ?', params: [sessionId, slotId, setIndex] },
        { sql: 'UPDATE workout_session SET current_slot_id = ? WHERE id = ?', params: [next.slotId, sessionId] },
        timerStatement(next.timer),
      ])
    },

    async editSet(sessionId: string, set: LoggedSet, now: number): Promise<void> {
      const { id, slotId, exerciseId, setIndex, weightKg, amount, performedAt, rev } = set
      await db.transaction([
        { sql: 'UPDATE set_log SET weight_kg = ?, amount = ?, rev = rev + 1 WHERE id = ?', params: [weightKg, amount, id] },
        enqueue({ kind: 'set.put', opId: newId(), entityId: id, createdAt: now, baseRev: rev, payload: { sessionId, slotId, exerciseId, setIndex, weightKg, amount, performedAt } }),
      ])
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

    async pendingOperations(): Promise<number> {
      const [row] = await db.query<{ n: number }>(`SELECT count(*) AS n FROM outbox WHERE state = 'pending'`)
      return row!.n
    },
  }
}
export type Repository = ReturnType<typeof createRepository>
