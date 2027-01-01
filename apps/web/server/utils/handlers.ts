import { and, eq, isNull } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { withOrganization } from '../db/client.ts'
import type { Tx } from '../db/client.ts'
import { client, member, organization } from '../db/schema.ts'

export interface CoachContext { event: H3Event, tx: Tx, userId: string, organizationId: string, isOwner: boolean }
export interface ClientContext extends Omit<CoachContext, 'isOwner'> { clientId: string }
type Input<P extends z.ZodType, B extends z.ZodType, Q extends z.ZodType> = { params: z.infer<P>, body: z.infer<B>, query: z.infer<Q> }
interface Options<P extends z.ZodType, B extends z.ZodType, Q extends z.ZodType> { params?: P, body?: B, query?: Q }

export const idParams = z.object({ id: z.uuid() })
export const notFound = () => createError({ statusCode: 404, statusMessage: 'not_found' })
export const conflict = (reason: string) => createError({ statusCode: 409, statusMessage: reason })

export async function requireUser(event: H3Event): Promise<{ id: string, name: string, email: string, emailVerified: boolean }> {
  const session = await useAuth().api.getSession({ headers: event.headers })
  if (!session) throw createError({ statusCode: 401, statusMessage: 'unauthenticated' })
  limit(`user:${session.user.id}`, 600, 60_000)
  return session.user
}

/** Ogni ingresso è validato. I messaggi indicano il campo, mai il valore ricevuto. */
export async function readInput<P extends z.ZodType, B extends z.ZodType, Q extends z.ZodType>(event: H3Event, options: Options<P, B, Q>): Promise<Input<P, B, Q>> {
  const check = (schema: z.ZodType | undefined, value: unknown, statusCode: number) => {
    if (!schema) return undefined
    const parsed = schema.safeParse(value)
    if (parsed.success) return parsed.data
    throw createError({ statusCode, statusMessage: statusCode === 404 ? 'not_found' : 'invalid_input', data: { fields: parsed.error.issues.map(i => i.path.join('.')) } })
  }
  return {
    params: check(options.params, getRouterParams(event), 404),
    query: check(options.query, getQuery(event), 400),
    body: options.body ? check(options.body, await readBody(event).catch(() => undefined), 400) : undefined,
  } as Input<P, B, Q>
}

export const isWritable = (o: Pick<typeof organization.$inferSelect, 'trialEndsAt' | 'subscriptionStatus' | 'subscriptionEndsAt'>) =>
  o.trialEndsAt > new Date() || ['active', 'trialing', 'past_due'].includes(o.subscriptionStatus ?? '') || (!!o.subscriptionEndsAt && o.subscriptionEndsAt > new Date())

/** Marchio nell'app e collaboratori sono del piano Studio. La prova comprende tutto, così si vede prima di scegliere. */
export const canUseStudio = (o: Pick<typeof organization.$inferSelect, 'trialEndsAt' | 'subscriptionStatus' | 'subscriptionEndsAt' | 'plan'>): boolean => isWritable(o) && (o.plan === 'studio' || !o.subscriptionStatus)

export function coachHandler<R, P extends z.ZodType = z.ZodUndefined, B extends z.ZodType = z.ZodUndefined, Q extends z.ZodType = z.ZodUndefined>(
  options: Options<P, B, Q> & { always?: boolean, owner?: boolean },
  job: (context: CoachContext, input: Input<P, B, Q>) => Promise<R>,
) {
  return defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const db = useDatabase()
    const [found] = await db.select({ organization, role: member.role }).from(member).innerJoin(organization, eq(organization.id, member.organizationId)).where(eq(member.userId, user.id))
    if (!found) throw createError({ statusCode: 403, statusMessage: 'coach_only' })
    const isOwner = found.role === 'owner'
    if (options.owner && !isOwner) throw createError({ statusCode: 403, statusMessage: 'owner_only' })
    // Abbonamento scaduto: il coach legge tutto ma non modifica. Il cliente non è mai toccato.
    if (event.method !== 'GET' && !options.always && !isWritable(found.organization)) throw createError({ statusCode: 402, statusMessage: 'subscription_required' })
    // I collaboratori sono del piano Studio. Se il titolare lo lascia, leggono e non modificano.
    if (event.method !== 'GET' && !options.always && !isOwner && !canUseStudio(found.organization)) throw createError({ statusCode: 402, statusMessage: 'studio_required' })
    const input = await readInput(event, options)
    return withOrganization(db, found.organization.id, tx => job({ event, tx, userId: user.id, organizationId: found.organization.id, isOwner }, input), isOwner ? '' : user.id)
  })
}

export async function requireClient(event: H3Event): Promise<Pick<ClientContext, 'userId' | 'organizationId' | 'clientId'>> {
  const user = await requireUser(event)
  const [found] = await useDatabase().select({ id: client.id, organizationId: client.organizationId }).from(client).where(eq(client.userId, user.id))
  if (!found) throw createError({ statusCode: 403, statusMessage: 'client_only' })
  return { userId: user.id, organizationId: found.organizationId, clientId: found.id }
}

export function clientHandler<R, P extends z.ZodType = z.ZodUndefined, B extends z.ZodType = z.ZodUndefined, Q extends z.ZodType = z.ZodUndefined>(
  options: Options<P, B, Q>,
  job: (context: ClientContext, input: Input<P, B, Q>) => Promise<R>,
) {
  return defineEventHandler(async (event) => {
    const scope = await requireClient(event)
    const input = await readInput(event, options)
    return withOrganization(useDatabase(), scope.organizationId, tx => job({ event, tx, ...scope }, input))
  })
}

export async function requireSolo({ tx, organizationId }: ClientContext): Promise<void> {
  const [found] = await tx.select({ kind: organization.kind }).from(organization).where(eq(organization.id, organizationId))
  if (found?.kind !== 'solo') throw createError({ statusCode: 403, statusMessage: 'coach_decides' })
}

/** Cliente dell'organizzazione corrente, oppure 404: non si rivela che l'id esiste altrove. */
export async function findClient({ tx, organizationId }: CoachContext, id: string, options: { active?: boolean } = {}) {
  const [found] = await tx.select().from(client).where(and(
    eq(client.organizationId, organizationId), eq(client.id, id), options.active ? isNull(client.archivedAt) : undefined))
  if (!found) throw notFound()
  return found
}
