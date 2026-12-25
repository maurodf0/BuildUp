import { z } from 'zod'
import { programDraftSchema } from './program.ts'

/** Ciò che il visitatore ha scritto sul sito e ritrova nel pannello. */
const handoffSchema = z.object({ email: z.email().max(200).optional(), draft: programDraftSchema.optional() })
export type Handoff = z.infer<typeof handoffSchema>

const encode = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const decode = (text: string) => new TextDecoder().decode(Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)))

export const writeHandoff = (value: Handoff): string => value.email || value.draft ? `#sito=${encode(JSON.stringify(value))}` : ''
export function readHandoff(hash: string): Handoff | null {
  const match = /^#sito=([\w-]{1,20000})$/.exec(hash)
  if (!match) return null
  try { return handoffSchema.parse(JSON.parse(decode(match[1]!))) }
  catch { return null }
}
