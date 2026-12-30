import { and, desc, eq, isNull } from 'drizzle-orm'
import { program } from '../../../db/schema.ts'

/** Modelli riutilizzabili. Le schede dei clienti si leggono dal cliente. */
export default coachHandler({}, async ({ tx, organizationId }) => (await tx.select({
  id: program.id, name: program.name, updatedAt: program.updatedAt, draft: program.draft,
}).from(program).where(and(eq(program.organizationId, organizationId), isNull(program.clientId))).orderBy(desc(program.updatedAt), program.name)).map(({ draft, ...p }) => ({
  ...p, days: draft.days.length,
  // Solo ciò che serve a disegnare l'anteprima della prima settimana.
  outline: draft.days.filter(d => (d.week ?? 1) === (draft.days[0]?.week ?? 1)).map(d => ({ id: d.id, name: d.name, blocks: d.blocks.map(b => ({ id: b.id, slots: b.slots.map(s => ({ id: s.id, sets: s.sets, target: s.target })) })) })),
})))
