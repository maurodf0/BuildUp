import { decimalSchema, measurementKindSchema } from '@buildup/shared'
import { z } from 'zod'
import { measurement } from '../../../db/schema.ts'

export default clientHandler({ body: z.object({ id: z.uuid(), kind: measurementKindSchema, value: decimalSchema.refine(v => Number(v) > 0 && Number(v) < 1000), measuredOn: z.iso.date() }) }, async (context, { body }) => {
  await requireConsent(context, 'health')
  const { tx, organizationId, clientId } = context
  await tx.insert(measurement).values({ organizationId, clientId, ...body })
    .onConflictDoUpdate({ target: [measurement.clientId, measurement.kind, measurement.measuredOn], set: { value: body.value, source: null } })
  return { ok: true }
})
