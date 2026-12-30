import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { organization, user } from '../../../db/schema.ts'
import { useStripe } from '../../../services/billing.ts'

/** Apre il pagamento, o la gestione se l'abbonamento esiste già. */
export default coachHandler({ owner: true, always: true, body: z.object({ plan: z.enum(['pro', 'studio']).default('pro') }).default({ plan: 'pro' }) }, async ({ tx, organizationId, userId }, { body }) => {
  const stripe = useStripe()
  const config = useRuntimeConfig()
  const price = body.plan === 'studio' ? config.stripe.studioPriceId : config.stripe.priceId
  if (!price) throw createError({ statusCode: 503, statusMessage: 'billing_not_configured' })
  const back = `${config.publicUrl}/impostazioni`
  const [found] = await tx.select().from(organization).where(eq(organization.id, organizationId)).for('update')
  if (found!.subscriptionStatus && found!.subscriptionStatus !== 'canceled') {
    return { url: (await stripe.billingPortal.sessions.create({ customer: found!.stripeCustomerId!, return_url: back })).url }
  }
  let customer = found!.stripeCustomerId
  if (!customer) {
    const [owner] = await useDatabase().select({ email: user.email }).from(user).where(eq(user.id, userId))
    customer = (await stripe.customers.create({ email: owner!.email, name: found!.name }, { idempotencyKey: `customer-${organizationId}` })).id
    await tx.update(organization).set({ stripeCustomerId: customer }).where(eq(organization.id, organizationId))
  }
  const session = await stripe.checkout.sessions.create({ mode: 'subscription', customer, line_items: [{ price, quantity: 1 }], success_url: back, cancel_url: back, locale: 'it' })
  return { url: session.url! }
})
