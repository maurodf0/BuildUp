import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { check, checkTemplate } from '../../../../db/schema.ts'
import { notifyCheck } from '../../../../services/notify.ts'

export default coachHandler({ params: idParams, body: z.object({ templateId: z.uuid(), dueOn: z.iso.date(), everyDays: z.int().min(1).max(180).nullable() }) }, async (context, { params, body }) => {
  const { tx, organizationId } = context
  await findClient(context, params.id, { active: true })
  const [template] = await tx.select().from(checkTemplate).where(and(eq(checkTemplate.organizationId, organizationId), eq(checkTemplate.id, body.templateId)))
  if (!template) throw notFound()
  const [created] = await tx.insert(check).values({ organizationId, clientId: params.id, name: template.name, questions: template.questions, dueOn: body.dueOn, everyDays: body.everyDays }).returning({ id: check.id })
  await notifyCheck(organizationId, params.id, created!.id, body.dueOn)
  return created!
})
