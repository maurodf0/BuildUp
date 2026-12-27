import { z } from 'zod'

/** Persone interessate, prima che diventino clienti. */
export const LEAD_STATES = ['new', 'contacted', 'trial', 'won', 'lost'] as const
export type LeadState = typeof LEAD_STATES[number]
export const sourceSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{1,30}$/)

export const requestSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().regex(/^(?:\+?[\d ().-]{6,30})?$/).default(''),
  email: z.union([z.literal(''), z.email().max(200)]).default(''),
  goal: z.string().trim().max(120).default(''),
  message: z.string().trim().max(1000).default(''),
}).refine(r => r.phone || r.email, { path: ['phone'] })

/** Numero per wa.me: senza prefisso si intende italiano. */
export function whatsappNumber(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, '')
  if (!digits) return null
  const full = digits.startsWith('+') ? digits.slice(1) : digits.startsWith('00') ? digits.slice(2) : `39${digits}`
  return /^\d{9,15}$/.test(full) ? full : null
}
export const whatsappLink = (phone: string, text: string): string | null => {
  const number = whatsappNumber(phone)
  return number && `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}
/** Sostituisce {nome} e simili. Un segnaposto senza valore resta visibile, così ci si accorge prima di inviare. */
export const fillMessage = (text: string, values: Record<string, string>): string => text.replace(/\[(\w+)\]/g, (all, key: string) => values[key] || all)
