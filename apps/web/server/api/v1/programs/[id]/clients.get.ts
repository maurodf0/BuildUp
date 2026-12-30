import { and, asc, desc, eq, isNull } from 'drizzle-orm'
import { client, program } from '../../../../db/schema.ts'

/** Per ogni cliente attivo: la scheda nata da questo modello, se c'è, e se ha modifiche non ancora pubblicate. */
export default coachHandler({ params: idParams }, async ({ tx, organizationId }, { params }) => {
  const [template] = await tx.select({ id: program.id }).from(program).where(and(eq(program.organizationId, organizationId), eq(program.id, params.id), isNull(program.clientId)))
  if (!template) throw notFound()
  const people = await tx.select({ id: client.id, name: client.name, tags: client.tags }).from(client).where(and(eq(client.organizationId, organizationId), isNull(client.archivedAt))).orderBy(asc(client.name))
  const used = await tx.select().from(program).where(and(eq(program.organizationId, organizationId), eq(program.templateId, params.id))).orderBy(desc(program.updatedAt))
  return people.map((p) => {
    const own = used.find(u => u.clientId === p.id)
    return { ...p, program: own ? { id: own.id, name: own.name, updatedAt: own.updatedAt, pending: own.publishedRev !== null && own.publishedRev !== own.draftRev } : null }
  })
})
