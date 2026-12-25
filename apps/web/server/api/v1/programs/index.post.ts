import type { ProgramContent } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { program } from '../../../db/schema.ts'

/** Crea una scheda vuota o ne copia una: da modello a cliente, da cliente a modello, da cliente a cliente. */
export default coachHandler({ body: z.object({ name: z.string().trim().min(1).max(120), clientId: z.uuid().nullable(), copyOf: z.uuid().optional() }) }, async (context, { body }) => {
  const { tx, organizationId } = context
  if (body.clientId) await findClient(context, body.clientId, { active: true })
  let draft: ProgramContent = { name: body.name, exercises: [], days: [] }
  if (body.copyOf) {
    const [source] = await tx.select({ draft: program.draft }).from(program).where(and(eq(program.organizationId, organizationId), eq(program.id, body.copyOf)))
    if (!source) throw notFound()
    draft = { ...source.draft, name: body.name }
  }
  const [created] = await tx.insert(program).values({ organizationId, clientId: body.clientId, name: body.name, draft }).returning({ id: program.id })
  return created!
})
