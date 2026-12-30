import { randomUUID } from 'node:crypto'
import { measureSchema, programDraftSchema, usedExerciseIds } from '@buildup/shared'
import type { ProgramContent } from '@buildup/shared'
import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import { z } from 'zod'
import { exercise, program } from '../../../db/schema.ts'

const body = z.object({
  name: z.string().trim().min(1).max(120),
  clientId: z.uuid().nullable(),
  copyOf: z.uuid().optional(),
  /** Da "Incolla la scheda": i giorni e gli esercizi che mancano in libreria, con un id provvisorio usato nei giorni. */
  days: programDraftSchema.shape.days.optional(),
  newExercises: z.array(z.object({ id: z.string().regex(/^nuovo:\d{1,3}$/), name: z.string().trim().min(1).max(120), measure: measureSchema })).max(200).default([]),
})

/** Crea una scheda vuota, ne copia una o ne salva una incollata. Esercizi e scheda nascono insieme, o per niente. */
export default coachHandler({ body }, async (context, { body }) => {
  const { tx, organizationId } = context
  if (body.clientId) await findClient(context, body.clientId, { active: true })
  let draft: ProgramContent = { name: body.name, exercises: [], days: [] }
  let templateId: string | null = null
  if (body.copyOf) {
    const [source] = await tx.select({ draft: program.draft, clientId: program.clientId, templateId: program.templateId }).from(program).where(and(eq(program.organizationId, organizationId), eq(program.id, body.copyOf)))
    if (!source) throw notFound()
    draft = { ...source.draft, name: body.name }
    if (body.clientId) templateId = source.clientId ? source.templateId : body.copyOf
  }
  if (body.days) {
    const ids = new Map(body.newExercises.map(e => [e.id, randomUUID() as string]))
    if (ids.size) await tx.insert(exercise).values(body.newExercises.map(e => ({ id: ids.get(e.id)!, organizationId, name: e.name, muscle: 'corpo intero', equipment: 'attrezzi vari', measure: e.measure, loaded: true, step: '2.5' })))
    const days = body.days.map(d => ({ ...d, blocks: d.blocks.map(b => ({ ...b, slots: b.slots.map(s => ({ ...s, exerciseId: ids.get(s.exerciseId) ?? s.exerciseId })) })) }))
    const used = usedExerciseIds({ days })
    const known = used.length ? await tx.select({ id: exercise.id }).from(exercise).where(and(inArray(exercise.id, used), or(isNull(exercise.organizationId), eq(exercise.organizationId, organizationId)))) : []
    if (known.length !== used.length) throw createError({ statusCode: 422, statusMessage: 'unknown_exercise' })
    draft = { ...draft, days }
  }
  const [created] = await tx.insert(program).values({ organizationId, clientId: body.clientId, templateId, name: body.name, draft }).returning({ id: program.id })
  return created!
})
