import { daySlots } from '@buildup/shared'
import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm'
import { exercise, program } from '../../../db/schema.ts'

const SHOWN = 3
/** Modelli riutilizzabili. Le schede dei clienti si leggono dal cliente. */
export default coachHandler({}, async ({ tx, organizationId }) => {
  const rows = await tx.select({ id: program.id, name: program.name, updatedAt: program.updatedAt, draft: program.draft })
    .from(program).where(and(eq(program.organizationId, organizationId), isNull(program.clientId))).orderBy(desc(program.updatedAt), program.name)
  // Solo la prima settimana: le altre ripetono gli stessi giorni.
  const first = rows.map(({ draft }) => draft.days.filter(d => (d.week ?? 1) === (draft.days[0]?.week ?? 1)))
  const ids = [...new Set(first.flat().flatMap(d => daySlots(d).slice(0, SHOWN).map(s => s.exerciseId)))]
  const names = new Map(ids.length
    ? (await tx.select({ id: exercise.id, name: exercise.name }).from(exercise)
        .where(and(inArray(exercise.id, ids), or(isNull(exercise.organizationId), eq(exercise.organizationId, organizationId))))).map(e => [e.id, e.name])
    : [])
  return rows.map(({ draft, ...p }, i) => ({
    ...p, days: draft.days.length,
    outline: first[i]!.map((d) => {
      const slots = daySlots(d)
      const exercises = slots.slice(0, SHOWN).flatMap(s => names.get(s.exerciseId) ?? [])
      return { id: d.id, name: d.name, exercises, more: slots.length - exercises.length }
    }),
  }))
})
