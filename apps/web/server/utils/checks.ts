import { checkQuestionsSchema } from '@buildup/shared'
import { z } from 'zod'

export const checkTemplateBody = z.object({ name: z.string().trim().min(1).max(80), questions: checkQuestionsSchema })
