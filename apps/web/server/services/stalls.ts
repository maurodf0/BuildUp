import { daySlots, findStall, phaseOn, stallAdvice, stallPatch, stallSlots } from '@buildup/shared'
import type { Stall, StallChoice, StallPatch } from '@buildup/shared'
import { and, desc, eq, gte, inArray, isNull, like } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { client, progressionDecision, setLog, workoutSession } from '../db/schema.ts'
import { lastVersions } from './increases.ts'
import type { Increase } from './increases.ts'

const DAY = 86_400_000
export const stallKey = (exerciseId: string) => `stallo:${exerciseId}`
export interface StallProposal extends Stall { clientId: string, client: string, programId: string, sessionId: string, exerciseId: string, exercise: string, step: string, slotIds: string[], advice: StallChoice, previews: Record<Exclude<StallChoice, 'variant'>, StallPatch> }

/**
 * Carichi fermi con una proposta per sbloccarli. Dopo una decisione del coach si ricomincia a contare da lì.
 * Nelle settimane di scarico o di test non si cerca: lì un carico più basso è voluto.
 */
export async function stallsOf(tx: Tx, organizationId: string, increases: Increase[], clientId?: string): Promise<StallProposal[]> {
  const people = new Map((await tx.select({ id: client.id, name: client.name, phases: client.phases }).from(client)
    .where(and(eq(client.organizationId, organizationId), isNull(client.archivedAt), clientId ? eq(client.id, clientId) : undefined))).map(p => [p.id, p]))
  const versions = (await lastVersions(tx, organizationId, clientId)).filter((v) => {
    const phase = people.has(v.clientId) ? phaseOn(people.get(v.clientId)!.phases, utcDay())?.phase.kind : 'deload'
    return phase !== 'deload' && phase !== 'test'
  })
  if (!versions.length) return []
  const exercises = [...new Set(versions.flatMap(v => v.content.days.flatMap(daySlots).map(s => s.exerciseId)))]
  if (!exercises.length) return []
  const rows = await tx.select({ clientId: setLog.clientId, exerciseId: setLog.exerciseId, weightKg: setLog.weightKg, amount: setLog.amount, rir: setLog.rir, performedAt: setLog.performedAt, sessionId: setLog.sessionId, dayId: workoutSession.dayId }).from(setLog)
    .innerJoin(workoutSession, and(eq(workoutSession.organizationId, organizationId), eq(workoutSession.id, setLog.sessionId), eq(workoutSession.status, 'completed')))
    .where(and(eq(setLog.organizationId, organizationId), inArray(setLog.clientId, versions.map(v => v.clientId)), inArray(setLog.exerciseId, exercises), isNull(setLog.deletedAt), gte(setLog.performedAt, new Date(Date.now() - 84 * DAY))))
    .orderBy(desc(setLog.performedAt))
  const decisions = await tx.select({ clientId: progressionDecision.clientId, slotId: progressionDecision.slotId, at: progressionDecision.createdAt }).from(progressionDecision)
    .where(and(eq(progressionDecision.organizationId, organizationId), clientId ? eq(progressionDecision.clientId, clientId) : undefined, like(progressionDecision.slotId, 'stallo:%'))).orderBy(progressionDecision.createdAt)
  const decided = new Map(decisions.map(d => [`${d.clientId} ${d.slotId}`, d.at.getTime()]))
  const byExercise = Map.groupBy(rows, r => `${r.clientId} ${r.exerciseId}`)
  return versions.flatMap((v) => {
    const lastDay = rows.find(r => r.clientId === v.clientId && v.content.days.some(d => d.id === r.dayId))?.dayId
    return v.content.exercises.filter(e => e.loaded && e.measure === 'reps').flatMap((e) => {
      const since = decided.get(`${v.clientId} ${stallKey(e.id)}`) ?? 0
      const sets = (byExercise.get(`${v.clientId} ${e.id}`) ?? []).filter(s => s.performedAt.getTime() > since)
      const slots = stallSlots(v.content.days, e.id, lastDay)
      // Un aumento già proposto dalla regola del coach viene prima.
      if (!sets.length || !slots.length || increases.some(i => i.clientId === v.clientId && i.exerciseId === e.id)) return []
      const stall = findStall(sets.map(s => ({ ...s, weightKg: s.weightKg === null ? null : String(Number(s.weightKg)), performedAt: s.performedAt.getTime() })))
      if (!stall) return []
      const preview = (choice: StallChoice) => stallPatch(choice, slots[0]!, stall, e.step)
      return [{ ...stall, clientId: v.clientId, client: people.get(v.clientId)!.name, programId: v.programId, sessionId: sets[0]!.sessionId, exerciseId: e.id, exercise: e.name, step: e.step, slotIds: slots.map(s => s.id),
        advice: stallAdvice(stall.rir), previews: { raise: preview('raise'), deload: preview('deload'), reps: preview('reps') } }]
    })
  })
}
