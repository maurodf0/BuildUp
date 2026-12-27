import type { Brand, Contact, PublicPage } from '@buildup/shared'
import { eq } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { organization, profile } from '../db/schema.ts'

type Organization = typeof organization.$inferSelect
/** Il marchio nell'app è del piano Studio. La prova comprende tutto, così si vede prima di scegliere. */
export const canBrand = (o: Organization): boolean => isWritable(o) && (o.plan === 'studio' || !o.subscriptionStatus)

const EMPTY_CONTACT: Contact = { phone: '', email: '', instagram: '', website: '' }
const EMPTY_PAGE: Omit<PublicPage, 'slug' | 'published'> = { headline: '', bio: '', city: '', online: false, services: [], privacyUrl: '' }

export interface Profile { brand: Brand, contact: Contact, page: PublicPage | null, draft: Omit<PublicPage, 'slug' | 'published'>, organization: Organization }
export async function profileOf(tx: Tx, organizationId: string): Promise<Profile> {
  const [found] = await tx.select().from(organization).leftJoin(profile, eq(profile.organizationId, organization.id)).where(eq(organization.id, organizationId))
  const { organization: o, profile: p } = found!
  const page = { ...EMPTY_PAGE, ...p?.page }
  return {
    brand: { name: p?.name ?? o.name, accent: p?.accent ?? null, logo: p?.logo ?? null },
    contact: { ...EMPTY_CONTACT, ...p?.contact },
    page: p?.slug ? { ...page, slug: p.slug, published: p.published } : null, draft: page, organization: o,
  }
}
/** Ciò che vede il cliente: contatti sempre, marchio solo con il piano giusto. */
export async function appBrandOf(tx: Tx, organizationId: string) {
  const { brand, contact, organization: o } = await profileOf(tx, organizationId)
  return { brand: canBrand(o) && (brand.logo || brand.accent) ? brand : null, contact }
}
