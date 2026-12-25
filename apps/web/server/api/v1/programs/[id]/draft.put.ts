import { programDraftSchema } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { program } from '../../../../db/schema.ts'

/** Salvataggio automatico. Se la bozza è cambiata altrove risponde 409: non si sovrascrive nulla. */
export default coachHandler({ params: idParams, body: z.object({ baseRev: z.int().min(1), draft: programDraftSchema, endsOn: z.iso.date().nullable() }) }, async ({ tx, organizationId }, { params, body }) => {
  const own = and(eq(program.organizationId, organizationId), eq(program.id, params.id))
  const updated = await tx.update(program).set({ draft: { ...body.draft, exercises: [] }, name: body.draft.name, endsOn: body.endsOn, draftRev: body.baseRev + 1, updatedAt: new Date() })
    .where(and(own, eq(program.draftRev, body.baseRev))).returning({ rev: program.draftRev })
  if (updated.length) return updated[0]!
  const [existing] = await tx.select({ rev: program.draftRev }).from(program).where(own)
  if (!existing) throw notFound()
  throw conflict('draft_changed')
})
