import { sourceSchema } from '@buildup/shared'
import { and, desc, eq, isNotNull } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { withOrganization } from '../db/client.ts'
import { member, profile, review } from '../db/schema.ts'
import type { PageData } from '../services/coach-page.ts'
import { canBrand, profileOf } from '../services/profile.ts'

export const addressOf = (event: H3Event) => getRequestHeader(event, useRuntimeConfig().ipHeader) ?? getRequestIP(event) ?? 'unknown'

/** La pagina pubblicata con quell'indirizzo. Se è una bozza la vede solo il suo coach, in anteprima. */
export async function publicPage(event: H3Event): Promise<{ organizationId: string, preview: boolean, data: PageData } | undefined> {
  // In anteprima la pagina si vede dentro il pannello, che ha lo stesso indirizzo. Altrove mai in una cornice.
  const framed = getQuery(event).anteprima !== undefined
  setResponseHeaders(event, {
    'x-frame-options': framed ? 'SAMEORIGIN' : 'DENY',
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
    'content-security-policy': `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors ${framed ? '\'self\'' : '\'none\''}`,
  })
  const slug = getRouterParam(event, 'slug') ?? ''
  const db = useDatabase()
  const [found] = await db.select({ organizationId: profile.organizationId }).from(profile).where(eq(profile.slug, slug))
  if (!found) return undefined
  const { organizationId } = found
  const all = await withOrganization(db, organizationId, tx => profileOf(tx, organizationId))
  if (!all.page) return undefined
  const reviews = await withOrganization(db, organizationId, tx => tx.select({ text: review.text, name: review.shownName }).from(review)
    .where(and(eq(review.organizationId, organizationId), isNotNull(review.publishedAt))).orderBy(desc(review.publishedAt)).limit(12))
  let preview = false
  if (getQuery(event).anteprima !== undefined) {
    const session = await useAuth().api.getSession({ headers: event.headers })
    const [own] = session ? await db.select({ id: member.organizationId }).from(member).where(eq(member.userId, session.user.id)) : []
    preview = own?.id === organizationId
  }
  if (!preview && (!all.page.published || !isWritable(all.organization))) return undefined
  const source = sourceSchema.safeParse(getQuery(event).da)
  return { organizationId, preview, data: { ...all.brand, contact: all.contact, page: all.page, reviews: reviews.flatMap(r => r.text && r.name ? [{ text: r.text, name: r.name }] : []), url: `${useRuntimeConfig().publicUrl}/c/${slug}`, source: source.success ? source.data : 'diretto', branded: canBrand(all.organization) } }
}
