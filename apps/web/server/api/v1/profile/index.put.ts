import { brandSchema, contactSchema, pageSchema } from '@buildup/shared'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { organization, profile } from '../../../db/schema.ts'
import { profileOf } from '../../../services/profile.ts'

const body = z.object({ brand: brandSchema, contact: contactSchema, page: pageSchema }).partial()
/** Aggiorna solo le parti inviate: marchio, contatti o pagina. */
export default coachHandler({ owner: true, body }, async ({ tx, organizationId }, { body }) => {
  const [locked] = await tx.select().from(organization).where(eq(organization.id, organizationId)).for('update')
  const old = await profileOf(tx, organizationId)
  // Chi lascia il piano Studio conserva logo e colore, ma non può cambiarli.
  const restyled = body.brand && ((body.brand.logo && body.brand.logo !== old.brand.logo) || (body.brand.accent && body.brand.accent !== old.brand.accent))
  if (restyled && !canUseStudio(locked!)) throw createError({ statusCode: 403, statusMessage: 'studio_required' })
  const brand = body.brand ?? old.brand
  const { slug = null, published = false, ...page } = body.page ?? old.page ?? old.draft as Partial<NonNullable<typeof old.page>>
  const values = { ...brand, contact: body.contact ?? old.contact, slug, published, page: { ...old.draft, ...page }, updatedAt: new Date() }
  try {
    await tx.insert(profile).values({ organizationId, ...values }).onConflictDoUpdate({ target: profile.organizationId, set: values })
  }
  catch (e) {
    if (((e as Error).cause as { code?: string } | undefined)?.code === '23505') throw conflict('address_taken')
    throw e
  }
  // Il nome del marchio è anche quello che compare negli inviti e nell'app.
  if (body.brand) await tx.update(organization).set({ name: brand.name }).where(eq(organization.id, organizationId))
  return { ok: true }
})
