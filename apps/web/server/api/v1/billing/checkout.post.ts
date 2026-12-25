import { eq } from 'drizzle-orm'
import { organization, user } from '../../../db/schema.ts'
import { useStripe } from '../../../services/billing.ts'

/** Apre il pagamento, o la gestione se l'abbonamento esiste già. */
export default coachHandler({ always: true }, async ({ tx, organizationId, userId }) => {
  const stripe = useStripe()
  const config = useRuntimeConfig()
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
  const session = await stripe.checkout.sessions.create({ mode: 'subscription', customer, line_items: [{ price: config.stripe.priceId, quantity: 1 }], success_url: back, cancel_url: back, locale: 'it' })
  return { url: session.url! }
})
