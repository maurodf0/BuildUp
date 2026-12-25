import { newId, programContentSchema, snapshotDay, stepDecimal } from '@buildup/shared'
import type { ProgramContent } from '@buildup/shared'
import type { SqlDriver, Statement } from './driver'

/** Scheda e storico di esempio della demo. In fase 5 arrivano dal server e questo file sparisce. */
export const sampleProgram: ProgramContent = programContentSchema.parse({
  name: 'Forza di base, 3 giorni',
  exercises: [
    { id: 'panca-piana', name: 'Panca piana con bilanciere', measure: 'reps', loaded: true, step: '2.5' },
    { id: 'panca-inclinata', name: 'Panca inclinata con manubri', measure: 'reps', loaded: true, step: '2.5', loadNote: 'each' },
    { id: 'chest-press', name: 'Chest press', measure: 'reps', loaded: true, step: '5' },
    { id: 'panca-inclinata-multipower', name: 'Panca inclinata al multipower', measure: 'reps', loaded: true, step: '2.5' },
    { id: 'alzate-laterali', name: 'Alzate laterali', measure: 'reps', loaded: true, step: '1', loadNote: 'each' },
    { id: 'croci-cavi', name: 'Croci ai cavi', measure: 'reps', loaded: true, step: '2.5' },
    { id: 'tricipiti-cavo', name: 'Estensioni tricipiti al cavo', measure: 'reps', loaded: true, step: '2.5' },
    { id: 'dip', name: 'Dip alle parallele', measure: 'reps', loaded: false, step: '1' },
    { id: 'plank', name: 'Plank', measure: 'seconds', loaded: false, step: '1' },
    { id: 'trazioni', name: 'Trazioni alla sbarra', measure: 'reps', loaded: false, step: '1' },
    { id: 'lat-machine', name: 'Lat machine presa larga', measure: 'reps', loaded: true, step: '5' },
    { id: 'rematore', name: 'Rematore con bilanciere', measure: 'reps', loaded: true, step: '2.5' },
    { id: 'pulley', name: 'Pulley basso', measure: 'reps', loaded: true, step: '5' },
    { id: 'curl', name: 'Curl con manubri', measure: 'reps', loaded: true, step: '1', loadNote: 'each' },
    { id: 'face-pull', name: 'Face pull', measure: 'reps', loaded: true, step: '2.5' },
    { id: 'squat', name: 'Squat con bilanciere', measure: 'reps', loaded: true, step: '2.5' },
    { id: 'stacco-rumeno', name: 'Stacco rumeno', measure: 'reps', loaded: true, step: '2.5' },
    { id: 'leg-press', name: 'Pressa a 45 gradi', measure: 'reps', loaded: true, step: '10' },
    { id: 'leg-curl', name: 'Leg curl sdraiato', measure: 'reps', loaded: true, step: '5' },
    { id: 'calf', name: 'Calf in piedi', measure: 'reps', loaded: true, step: '5' },
  ],
  days: [
    {
      id: 'spinta', name: 'Spinta', estimatedMinutes: 60, blocks: [
        { id: 's1', restSeconds: 150, slots: [{ id: 's1a', exerciseId: 'panca-piana', sets: 4, target: { min: 6, max: 8 }, rir: 2, note: 'Scapole addotte e piedi fermi. Fermo breve al petto.', alternatives: ['chest-press'] }] },
        { id: 's2', restSeconds: 120, slots: [{ id: 's2a', exerciseId: 'panca-inclinata', sets: 3, target: { min: 8, max: 10 }, rir: 2, alternatives: ['panca-inclinata-multipower', 'chest-press'] }] },
        { id: 's3', restSeconds: 75, slots: [
          { id: 's3a', exerciseId: 'alzate-laterali', sets: 3, target: { min: 12, max: 15 }, rir: 1 },
          { id: 's3b', exerciseId: 'croci-cavi', sets: 3, target: { min: 12, max: 15 }, rir: 1 },
        ] },
        { id: 's4', restSeconds: 90, slots: [{ id: 's4a', exerciseId: 'dip', sets: 3, target: { min: 8, max: 12 }, note: 'Scendi finché la spalla resta comoda.', alternatives: ['tricipiti-cavo'] }] },
        { id: 's5', restSeconds: 60, slots: [{ id: 's5a', exerciseId: 'tricipiti-cavo', sets: 3, target: { min: 10, max: 12 }, tempo: '3-0-1' }] },
        { id: 's6', restSeconds: 45, slots: [{ id: 's6a', exerciseId: 'plank', sets: 2, target: { min: 45, max: 60 } }] },
      ],
    },
    {
      id: 'trazione', name: 'Trazione', estimatedMinutes: 55, blocks: [
        { id: 't1', restSeconds: 150, slots: [{ id: 't1a', exerciseId: 'trazioni', sets: 4, target: { min: 5, max: 8 }, rir: 2, alternatives: ['lat-machine'] }] },
        { id: 't2', restSeconds: 120, slots: [{ id: 't2a', exerciseId: 'rematore', sets: 4, target: { min: 6, max: 8 }, rir: 2, note: 'Busto fermo, tira verso l\'ombelico.', alternatives: ['pulley'] }] },
        { id: 't3', restSeconds: 90, slots: [{ id: 't3a', exerciseId: 'pulley', sets: 3, target: { min: 10, max: 12 } }] },
        { id: 't4', restSeconds: 60, slots: [
          { id: 't4a', exerciseId: 'curl', sets: 3, target: { min: 10, max: 12 } },
          { id: 't4b', exerciseId: 'face-pull', sets: 3, target: { min: 12, max: 15 } },
        ] },
      ],
    },
    {
      id: 'gambe', name: 'Gambe', estimatedMinutes: 65, blocks: [
        { id: 'g1', restSeconds: 180, slots: [{ id: 'g1a', exerciseId: 'squat', sets: 4, target: { min: 5, max: 6 }, rir: 2, alternatives: ['leg-press'] }] },
        { id: 'g2', restSeconds: 150, slots: [{ id: 'g2a', exerciseId: 'stacco-rumeno', sets: 3, target: { min: 8, max: 10 }, rir: 2, tempo: '3-1-1' }] },
        { id: 'g3', restSeconds: 120, slots: [{ id: 'g3a', exerciseId: 'leg-press', sets: 3, target: { min: 10, max: 12 } }] },
        { id: 'g4', restSeconds: 75, slots: [{ id: 'g4a', exerciseId: 'leg-curl', sets: 3, target: { min: 10, max: 12 } }] },
        { id: 'g5', restSeconds: 60, slots: [{ id: 'g5a', exerciseId: 'calf', sets: 4, target: { min: 12, max: 15 } }] },
      ],
    },
  ],
})

const startingLoads: Record<string, string> = {
  'panca-piana': '57.5', 'panca-inclinata': '20', 'alzate-laterali': '8', 'croci-cavi': '12.5', 'tricipiti-cavo': '25',
  'rematore': '50', 'pulley': '45', 'curl': '11', 'face-pull': '20', 'squat': '75', 'stacco-rumeno': '65', 'leg-press': '140', 'leg-curl': '35', 'calf': '60',
}
const HOUR = 3_600_000
const past: [day: string, daysAgo: number, week: number][] = [
  ['spinta', 16, 0], ['trazione', 14, 0], ['gambe', 12, 0], ['spinta', 9, 1], ['trazione', 7, 1], ['gambe', 4, 1],
]

export async function seedSample(db: SqlDriver, now: number): Promise<void> {
  const [existing] = await db.query('SELECT id FROM program_version LIMIT 1')
  if (existing) return
  const versionId = newId()
  const statements: Statement[] = [{
    sql: 'INSERT INTO program_version (id, program_id, number, content, published_at) VALUES (?, ?, 1, ?, ?)',
    params: [versionId, newId(), JSON.stringify(sampleProgram), now - 20 * 24 * HOUR],
  }]
  for (const [dayId, daysAgo, week] of past) {
    const id = newId()
    const startedAt = new Date(now - daysAgo * 24 * HOUR).setHours(18, 10, 0, 0)
    const snapshot = snapshotDay(sampleProgram, dayId)
    let at = startedAt
    const sets: Statement[] = []
    for (const slot of snapshot.day.blocks.flatMap(b => b.slots)) {
      const exercise = snapshot.exercises.find(e => e.id === slot.exerciseId)!
      const start = startingLoads[slot.exerciseId]
      const weight = start ? (week ? stepDecimal(start, exercise.step, 1) : start) : null
      for (let i = 0; i < slot.sets; i++) {
        at += 150_000
        const drop = exercise.measure === 'seconds' ? i * 5 : Math.floor(i / 1.5)
        sets.push({
          sql: `INSERT INTO set_log (id, session_id, slot_id, exercise_id, set_index, weight_kg, amount, performed_at, rev)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          params: [newId(), id, slot.id, slot.exerciseId, i, weight, Math.max(slot.target.min - 1, slot.target.max - drop - (week ? 0 : 1)), at],
        })
      }
    }
    statements.push({
      sql: `INSERT INTO workout_session (id, program_version_id, day_id, snapshot, started_at, ended_at, status, current_slot_id)
        VALUES (?, ?, ?, ?, ?, ?, 'completed', ?)`,
      params: [id, versionId, dayId, JSON.stringify(snapshot), startedAt, at + 60_000, snapshot.day.blocks[0]!.slots[0]!.id],
    }, ...sets)
  }
  await db.transaction(statements)
}
