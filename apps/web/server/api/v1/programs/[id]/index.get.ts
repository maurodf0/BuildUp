import { and, eq } from 'drizzle-orm'
import { client, program } from '../../../../db/schema.ts'
import { sessionsOf } from '../../../../services/history.ts'
import { maxesOf } from '../../../../services/maxes.ts'

export default coachHandler({ params: idParams }, async ({ tx, organizationId }, { params }) => {
  const [found] = await tx.select({ program, clientName: client.name, person: client.person, limits: client.limits }).from(program)
    .leftJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, program.clientId)))
    .where(and(eq(program.organizationId, organizationId), eq(program.id, params.id)))
  if (!found) throw notFound()
  // Ultimi risultati accanto a ogni esercizio: la sessione più recente in cui compare.
  const last: Record<string, { startedAt: number, sets: { weightKg: string | null, amount: number }[] }> = {}
  for (const s of found.program.clientId ? await sessionsOf(tx, organizationId, found.program.clientId, 40) : []) {
    for (const [exerciseId, sets] of Map.groupBy(s.sets, l => l.exerciseId)) {
      last[exerciseId] ??= { startedAt: s.startedAt, sets: sets.map(({ weightKg, amount }) => ({ weightKg, amount })) }
    }
  }
  const { organizationId: _, ...rest } = found.program
  const maxes = found.program.clientId ? await maxesOf(tx, organizationId, found.program.clientId) : []
  return { ...rest, maxes: Object.fromEntries(maxes.map(m => [m.exerciseId, m.weightKg])), clientName: found.clientName, person: found.person, limits: found.limits, last }
})
