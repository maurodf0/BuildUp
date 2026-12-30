import { createSign } from 'node:crypto'
import { z } from 'zod'

/** Notifiche Android con Firebase Cloud Messaging, API HTTP v1. La chiave è il file JSON dell'account di servizio, in una sola variabile. */
const keySchema = z.object({ project_id: z.string(), client_email: z.string(), private_key: z.string(), token_uri: z.url() })
let access: { token: string, until: number } | undefined

export const hasPush = () => !!useRuntimeConfig().firebase.key
function serviceKey() {
  const { key } = useRuntimeConfig().firebase
  // Nitro trasforma da solo in oggetto le variabili in formato JSON.
  return keySchema.parse(typeof key === 'string' ? JSON.parse(key.trimStart().startsWith('{') ? key : Buffer.from(key, 'base64').toString()) : key)
}
async function accessToken(key: z.infer<typeof keySchema>): Promise<string> {
  if (access && access.until > Date.now() + 60_000) return access.token
  const now = Math.floor(Date.now() / 1000)
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const claim = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: key.token_uri, iat: now, exp: now + 3600 })}`
  const assertion = `${claim}.${createSign('RSA-SHA256').update(claim).sign(key.private_key, 'base64url')}`
  const reply = await $fetch<{ access_token: string, expires_in: number }>(key.token_uri, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) })
  access = { token: reply.access_token, until: Date.now() + reply.expires_in * 1000 }
  return access.token
}

/** false: il telefono non esiste più e va dimenticato. Ogni altro errore si solleva, così il lavoro riprova. */
export async function sendPush(token: string, message: { title: string, body: string, open: string }): Promise<boolean> {
  const key = serviceKey()
  const response = await fetch(`${useRuntimeConfig().firebase.endpoint}/v1/projects/${key.project_id}/messages:send`, {
    method: 'POST', signal: AbortSignal.timeout(15_000),
    headers: { 'authorization': `Bearer ${await accessToken(key)}`, 'content-type': 'application/json' },
    body: JSON.stringify({ message: { token, notification: { title: message.title, body: message.body }, data: { open: message.open }, android: { priority: 'HIGH', notification: { channel_id: 'coach', tag: message.open } } } }),
  })
  if (response.ok) return true
  const text = await response.text()
  if (response.status === 404 || text.includes('UNREGISTERED')) return false
  throw new Error(`push_${response.status}`)
}
