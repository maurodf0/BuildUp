import { estimateMinutes, programContentSchema, usedExerciseIds } from '@buildup/shared'
import { and, eq, inArray, isNull, max, or } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { exercise, program, programVersion } from '../db/schema.ts'
import { notify } from './notify.ts'

/** Congela la bozza in una nuova versione. Le precedenti e gli allenamenti già iniziati non cambiano. */
export async function publishProgram(tx: Tx, organizationId: string, id: string): Promise<{ number: number, rev: number }> {
  const [found] = await tx.select().from(program).where(and(eq(program.organizationId, organizationId), eq(program.id, id))).for('update')
  if (!found) throw notFound()
  if (!found.clientId) throw conflict('template_not_publishable')
  const ids = usedExerciseIds(found.draft)
  const known = ids.length ? await tx.select().from(exercise).where(and(inArray(exercise.id, ids), or(isNull(exercise.organizationId), eq(exercise.organizationId, organizationId)))) : []
  const parsed = programContentSchema.safeParse({
    name: found.draft.name,
    exercises: known.map(e => ({ id: e.id, name: e.name, measure: e.measure, loaded: e.loaded, step: String(Number(e.step)), equipment: e.equipment, ...(e.loadNote ? { loadNote: e.loadNote } : {}), ...(videoLink(e) ? { videoUrl: videoLink(e) } : {}) })),
    days: found.draft.days.map(d => ({ ...d, estimatedMinutes: d.blocks.length ? estimateMinutes(d.blocks) : 1 })),
  })
  if (!parsed.success) throw createError({ statusCode: 422, statusMessage: 'program_incomplete', data: { fields: parsed.error.issues.map(i => i.path.join('.')) } })
  const [previous] = await tx.select({ number: max(programVersion.number) }).from(programVersion).where(and(eq(programVersion.organizationId, organizationId), eq(programVersion.programId, found.id)))
  const number = (previous?.number ?? 0) + 1
  await tx.insert(programVersion).values({ organizationId, clientId: found.clientId, programId: found.id, number, content: parsed.data })
  await tx.update(program).set({ publishedRev: found.draftRev }).where(and(eq(program.organizationId, organizationId), eq(program.id, found.id)))
  await notify(organizationId, found.clientId, 'program')
  return { number, rev: found.draftRev }
}
