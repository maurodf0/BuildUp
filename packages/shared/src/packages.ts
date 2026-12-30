import { z } from 'zod'
import { fromHundredths, toHundredths } from './decimal.ts'
import { decimalSchema } from './program.ts'

/** Accordo tra coach e cliente: sedute, scadenza e quanto è stato pagato. È un registro: qui non passano soldi. */
export const PAY_METHODS = ['cash', 'transfer', 'card', 'other'] as const
export const packageSchema = z.object({
  title: z.string().trim().min(1).max(80),
  /** Vuoto se è a tempo e non a sedute. */
  sessions: z.int().min(1).max(500).nullable(),
  price: decimalSchema.nullable(),
  paid: decimalSchema.default('0'),
  method: z.enum(PAY_METHODS).nullable().default(null),
  startsOn: z.iso.date(),
  endsOn: z.iso.date().nullable(),
  note: z.string().trim().max(500).default(''),
}).refine(p => !p.endsOn || p.endsOn >= p.startsOn, { path: ['endsOn'] })
export type PackageInput = z.infer<typeof packageSchema>
export interface PackageState { left: number | null, due: string, state: 'open' | 'ending' | 'finished' }

/** Finisce quando terminano le sedute o passa la scadenza. "ending": resta una seduta, o meno di una settimana. */
export function packageState(p: Pick<PackageInput, 'sessions' | 'price' | 'paid' | 'endsOn'> & { uses: string[] }, today: string): PackageState {
  const left = p.sessions === null ? null : Math.max(0, p.sessions - p.uses.length)
  const due = p.price === null ? '0' : fromHundredths(Math.max(0, toHundredths(p.price) - toHundredths(p.paid)))
  const days = p.endsOn ? Math.round((Date.parse(p.endsOn) - Date.parse(today)) / 86_400_000) : Infinity
  const state = left === 0 || days < 0 ? 'finished' : left === 1 || days <= 7 ? 'ending' : 'open'
  return { left, due, state }
}
