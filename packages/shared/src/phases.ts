import { z } from 'zod'
import { fromHundredths, toHundredths } from './decimal.ts'
import type { Day } from './program.ts'

export const PHASE_KINDS = ['base', 'volume', 'intensity', 'deload', 'test'] as const
export type PhaseKind = typeof PHASE_KINDS[number]
export const phaseSchema = z.object({ id: z.string().min(1).max(40), kind: z.enum(PHASE_KINDS), weeks: z.int().min(1).max(16), note: z.string().trim().max(300).default('') })
export type Phase = z.infer<typeof phaseSchema>
/** Le fasi sono in fila: basta la data di inizio, le altre si ricavano. */
export const phasePlanSchema = z.object({ startsOn: z.iso.date(), phases: z.array(phaseSchema).min(1).max(16) }).refine(p => p.phases.reduce((n, x) => n + x.weeks, 0) <= 52)
export type PhasePlan = z.infer<typeof phasePlanSchema>

const DAY = 86_400_000
const shift = (day: string, days: number) => new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10)
export interface DatedPhase extends Phase { startsOn: string, /** Ultimo giorno compreso. */ endsOn: string }
export function datedPhases(plan: PhasePlan): DatedPhase[] {
  let from = plan.startsOn
  return plan.phases.map((p) => {
    const startsOn = from
    from = shift(from, p.weeks * 7)
    return { ...p, startsOn, endsOn: shift(from, -1) }
  })
}
/** Fase in corso, con la settimana a cui si è arrivati e la fase che segue. */
export function phaseOn(plan: PhasePlan | null | undefined, day: string): { phase: DatedPhase, week: number, next?: DatedPhase } | undefined {
  if (!plan) return undefined
  const all = datedPhases(plan)
  const index = all.findIndex(p => p.startsOn <= day && day <= p.endsOn)
  if (index < 0) return undefined
  const phase = all[index]!
  const week = Math.floor((Date.parse(day) - Date.parse(phase.startsOn)) / DAY / 7) + 1
  return { phase, week, ...(all[index + 1] ? { next: all[index + 1]! } : {}) }
}

/** Settimana di scarico: circa il 60% delle serie e il 90% dei carichi, senza tecniche né aumenti automatici. */
export const lightenWeek = (days: Day[], week: number, stepOf: (exerciseId: string) => string | undefined): Day[] => days.map(d => d.week !== week
  ? d
  : { ...d, blocks: d.blocks.map(b => ({ ...b, slots: b.slots.map(({ technique: _, progression: __, ...slot }) => {
      const unit = Math.max(1, toHundredths(stepOf(slot.exerciseId) ?? '2.5'))
      const load = slot.load && Math.floor(toHundredths(slot.load) * 0.9 / unit) * unit
      return { ...slot, sets: Math.max(1, Math.round(slot.sets * 0.6)), ...(load ? { load: fromHundredths(load) } : {}), ...(slot.percent ? { percent: Math.max(20, slot.percent - 10) } : {}) }
    }) })) })

export interface Attendance { /** Allenamenti a settimana negli ultimi 14 giorni. */ recent: number, /** Nei 28 giorni precedenti. */ before: number, planned: number | null, slowing: boolean }
/** Chi rallenta si vede dal confronto con le proprie abitudini, non con quelle degli altri. */
export function attendance(times: number[], planned: number | null, now = Date.now()): Attendance {
  const between = (from: number, to: number) => times.filter(t => t > now - from * DAY && t <= now - to * DAY).length
  const recent = between(14, 0) / 2
  const before = between(42, 14) / 4
  // Servono almeno quattro allenamenti per conoscere l'abitudine di una persona.
  return { recent, before, planned, slowing: before >= 1 && (recent <= before * 0.6 || (planned !== null && before >= planned * 0.7 && recent <= planned * 0.5)) }
}
