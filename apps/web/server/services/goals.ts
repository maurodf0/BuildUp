import { currentValue, goalPoint, goalProgress } from '@buildup/shared'
import type { GoalInput, GoalPoint, GoalView } from '@buildup/shared'
import { and, asc, eq, gte, inArray, isNull, ne } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { clientGoal, exercise, measurement, setLog, workoutSession } from '../db/schema.ts'

const DAY = 86_400_000
interface Lifted { exerciseId: string, weightKg: string | null, amount: number, performedAt: number }
const liftedSince = async (tx: Tx, organizationId: string, clientId: string, ids: string[], since: number): Promise<Lifted[]> => ids.length
  ? (await tx.select({ exerciseId: setLog.exerciseId, weightKg: setLog.weightKg, amount: setLog.amount, performedAt: setLog.performedAt }).from(setLog)
      .innerJoin(workoutSession, and(eq(workoutSession.organizationId, organizationId), eq(workoutSession.id, setLog.sessionId), ne(workoutSession.status, 'discarded')))
      .where(and(eq(setLog.organizationId, organizationId), eq(setLog.clientId, clientId), inArray(setLog.exerciseId, ids), isNull(setLog.deletedAt), gte(setLog.performedAt, new Date(since)))).orderBy(asc(setLog.performedAt)))
      .map(s => ({ ...s, performedAt: s.performedAt.getTime() }))
  : []
const weights = async (tx: Tx, organizationId: string, clientId: string): Promise<GoalPoint[]> =>
  (await tx.select({ value: measurement.value, on: measurement.measuredOn }).from(measurement).where(and(eq(measurement.organizationId, organizationId), eq(measurement.clientId, clientId), eq(measurement.kind, 'weight'))).orderBy(asc(measurement.measuredOn)))
    .map(m => ({ at: Date.parse(`${m.on}T12:00:00Z`), value: Number(m.value) }))
const pointsOf = (sets: Lifted[], reps: number): GoalPoint[] => sets.flatMap(s => goalPoint(s, reps) ?? [])

/** Obiettivi del cliente con il punto a cui è arrivato, il più vicino per primo. */
export async function goalsOf(tx: Tx, organizationId: string, clientId: string): Promise<GoalView[]> {
  const rows = await tx.select({ goal: clientGoal, name: exercise.name }).from(clientGoal).leftJoin(exercise, eq(exercise.id, clientGoal.exerciseId))
    .where(and(eq(clientGoal.organizationId, organizationId), eq(clientGoal.clientId, clientId))).orderBy(asc(clientGoal.dueOn))
  if (!rows.length) return []
  const lifts = rows.filter(r => r.goal.kind === 'lift')
  const sets = await liftedSince(tx, organizationId, clientId, lifts.map(r => r.goal.exerciseId!), Math.min(...lifts.map(r => Date.parse(r.goal.startsOn))) - 42 * DAY)
  const body = lifts.length < rows.length ? await weights(tx, organizationId, clientId) : []
  return rows.map(({ goal, name }) => {
    const [target, start] = [Number(goal.target), goal.start === null ? null : Number(goal.start)]
    const own = sets.filter(s => s.exerciseId === goal.exerciseId)
    const points = goal.kind === 'lift' ? pointsOf(own, goal.reps) : body
    const begin = Date.parse(goal.startsOn)
    const from = start ?? points.find(p => p.at >= begin)?.value
    // Un carico vale quando è stato sollevato davvero: la stima dice solo se si è vicini.
    const reached = goal.kind === 'lift'
      ? own.find(s => s.performedAt >= begin && Number(s.weightKg ?? 0) >= target && s.amount >= goal.reps)?.performedAt
      : from === undefined ? undefined : points.find(p => p.at >= begin && (target >= from ? p.value >= target : p.value <= target))?.at
    return { id: goal.id, kind: goal.kind, name: name ?? '', reps: goal.reps, target, startsOn: goal.startsOn, dueOn: goal.dueOn, ...goalProgress({ kind: goal.kind, startsOn: goal.startsOn, dueOn: goal.dueOn, target, start }, points, reached ?? null, utcDay()) }
  })
}

export async function addGoal(tx: Tx, organizationId: string, clientId: string, goal: GoalInput): Promise<{ id: string }> {
  if (goal.dueOn <= utcDay()) throw createError({ statusCode: 422, statusMessage: 'goal_past' })
  const existing = await tx.select({ id: clientGoal.id }).from(clientGoal).where(and(eq(clientGoal.organizationId, organizationId), eq(clientGoal.clientId, clientId))).for('update')
  if (existing.length >= 10) throw conflict('too_many')
  const target = Number(goal.target)
  let start: number | null
  if (goal.kind === 'lift') {
    const sets = await liftedSince(tx, organizationId, clientId, [goal.exerciseId!], Date.now() - 42 * DAY)
    const done = Math.max(0, ...sets.filter(s => s.amount >= goal.reps).map(s => Number(s.weightKg ?? 0)))
    if (done >= target) throw createError({ statusCode: 422, statusMessage: 'goal_reached' })
    start = currentValue('lift', pointsOf(sets, goal.reps), Date.now())
    // Se la stima dice che ce la farebbe già, si parte da ciò che ha sollevato.
    if (start !== null && start >= target) start = done || null
  }
  else {
    start = currentValue('weight', await weights(tx, organizationId, clientId), Date.now() + DAY)
    if (start === target) throw createError({ statusCode: 422, statusMessage: 'goal_reached' })
  }
  const [created] = await tx.insert(clientGoal).values({ ...goal, exerciseId: goal.kind === 'lift' ? goal.exerciseId : null, reps: goal.kind === 'lift' ? goal.reps : 1, start: start === null ? null : String(start), organizationId, clientId }).returning({ id: clientGoal.id })
  return created!
}
export async function removeGoal(tx: Tx, organizationId: string, clientId: string, id: string): Promise<{ ok: true }> {
  const gone = await tx.delete(clientGoal).where(and(eq(clientGoal.organizationId, organizationId), eq(clientGoal.clientId, clientId), eq(clientGoal.id, id))).returning({ id: clientGoal.id })
  if (!gone.length) throw notFound()
  return { ok: true }
}
