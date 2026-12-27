import { eq } from 'drizzle-orm'
import Stripe from 'stripe'
import type { Database } from '../db/client.ts'
import { organization } from '../db/schema.ts'

export function useStripe() {
  const { stripe } = useRuntimeConfig()
  if (!stripe.secretKey || !stripe.priceId) throw createError({ statusCode: 503, statusMessage: 'billing_not_configured' })
  return new Stripe(stripe.secretKey)
}

/** Lo stato arriva solo da Stripe, tramite webhook firmato. Rieseguire lo stesso evento non cambia nulla. */
export async function recordSubscription(db: Database, subscription: Stripe.Subscription): Promise<void> {
  const customer = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id
  const price = subscription.items.data[0]?.price?.id
  const plan = price && price === useRuntimeConfig().stripe.studioPriceId ? 'studio' as const : 'pro' as const
  const end = subscription.items.data[0]?.current_period_end
  await db.update(organization).set({ subscriptionStatus: subscription.status, plan, subscriptionEndsAt: end ? new Date(end * 1000) : null }).where(eq(organization.stripeCustomerId, customer))
}
