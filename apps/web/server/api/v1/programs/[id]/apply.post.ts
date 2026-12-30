import { mergeTemplate } from '@buildup/shared'
import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { client, program } from '../../../../db/schema.ts'
import { publishProgram } from '../../../../services/programs.ts'

/** Porta un modello su più clienti: chi ha già la scheda nata da qui la vede aggiornata, gli altri ne ricevono una nuova. Tutti, o nessuno. */
export default coachHandler({ params: idParams, body: z.object({ clientIds: z.array(z.uuid()).min(1).max(100), publish: z.boolean(), keepLoads: z.boolean().default(true) }) }, async ({ tx, organizationId }, { params, body }) => {
  const [template] = await tx.select().from(program).where(and(eq(program.organizationId, organizationId), eq(program.id, params.id), isNull(program.clientId)))
  if (!template) throw notFound()
  const ids = [...new Set(body.clientIds)]
  const people = await tx.select({ id: client.id }).from(client).where(and(eq(client.organizationId, organizationId), inArray(client.id, ids), isNull(client.archivedAt)))
  if (people.length !== ids.length) throw notFound()
  let updated = 0
  for (const clientId of ids) {
    const [own] = await tx.select().from(program).where(and(eq(program.organizationId, organizationId), eq(program.clientId, clientId), eq(program.templateId, params.id))).orderBy(desc(program.updatedAt)).limit(1).for('update')
    let id = own?.id
    if (own) {
      const days = body.keepLoads ? mergeTemplate(template.draft.days, own.draft.days) : template.draft.days
      await tx.update(program).set({ draft: { ...own.draft, days }, draftRev: own.draftRev + 1, updatedAt: new Date() }).where(and(eq(program.organizationId, organizationId), eq(program.id, own.id)))
      updated++
    }
    else {
      const [created] = await tx.insert(program).values({ organizationId, clientId, templateId: params.id, name: template.name, draft: template.draft }).returning({ id: program.id })
      id = created!.id
    }
    if (body.publish) await publishProgram(tx, organizationId, id!)
  }
  return { updated, created: ids.length - updated }
})
