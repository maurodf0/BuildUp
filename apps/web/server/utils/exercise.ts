import { decimalSchema, measureSchema } from '@buildup/shared'
import { z } from 'zod'

export const exerciseBody = z.object({
  name: z.string().trim().min(1).max(120),
  muscle: z.string().trim().min(1).max(40),
  equipment: z.string().trim().min(1).max(40),
  measure: measureSchema,
  loaded: z.boolean(),
  step: decimalSchema.refine(v => Number(v) > 0 && Number(v) <= 50),
  loadNote: z.enum(['each']).nullable(),
  videoUrl: z.url({ protocol: /^https$/ }).max(500).nullable(),
})
