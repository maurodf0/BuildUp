import Stripe from 'stripe'
import { recordSubscription } from '../../../services/billing.ts'

export default defineEventHandler(async (event) => {
  const { stripe } = useRuntimeConfig()
  if (!stripe.webhookSecret) throw createError({ statusCode: 503, statusMessage: 'billing_not_configured' })
  const body = await readRawBody(event)
  let received: Stripe.Event
  try {
    received = Stripe.webhooks.constructEvent(body ?? '', getRequestHeader(event, 'stripe-signature') ?? '', stripe.webhookSecret)
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'bad_signature' })
  }
  if (received.type === 'customer.subscription.created' || received.type === 'customer.subscription.updated' || received.type === 'customer.subscription.deleted') {
    await recordSubscription(useDatabase(), received.data.object)
  }
  return { ok: true }
})
