import { fromHundredths, toHundredths } from './decimal.ts'
import { weekStart } from './insight.ts'
import type { Day, Slot } from './program.ts'
import { blockOf, daySlots } from './session.ts'

/** Cosa si può fare con un carico fermo. Propone BUILDUP, decide il coach. */
export const STALL_CHOICES = ['raise', 'deload', 'reps', 'variant'] as const
export type StallChoice = typeof STALL_CHOICES[number]
export interface StallSet { weightKg: string | null, amount: number, performedAt: number, rir?: number | null }
export interface Stall { /** Settimane di allenamento senza un miglioramento. */ weeks: number, best: { weightKg: string, amount: number }, /** Carico più alto dell'ultima settimana. */ weightKg: string, /** Massimale stimato. */ score: number, /** Margine medio delle ultime due settimane. */ rir: number | null }

const WEEKS = 4
/** Serve solo a confrontare serie con ripetizioni diverse: oltre le 12 non è una stima del massimale. */
const scoreOf = (s: StallSet) => Number(s.weightKg) * (s.amount === 1 ? 1 : 1 + s.amount / 30)
/**
 * Il meglio di ogni settimana, confrontato con quello di tre settimane prima: così un giorno leggero e uno pesante non si confondono.
 * Contano solo le settimane in cui l'esercizio è stato fatto.
 */
export function findStall(sets: StallSet[], now = Date.now()): Stall | undefined {
  const loaded = sets.filter(s => s.weightKg !== null && Number(s.weightKg) > 0 && s.amount > 0)
  const byWeek = new Map<number, StallSet[]>()
  for (const s of loaded) byWeek.set(weekStart(s.performedAt), [...byWeek.get(weekStart(s.performedAt)) ?? [], s])
  const weeks = [...byWeek].sort((a, b) => a[0] - b[0]).map(([at, list]) => ({ at, list, best: list.reduce((a, b) => scoreOf(b) > scoreOf(a) ? b : a) }))
  const last = weeks.at(-1)
  if (weeks.length < WEEKS || !last || now - last.at > 21 * 86_400_000) return undefined
  const recent = weeks.slice(-WEEKS)
  const first = scoreOf(recent[0]!.best)
  // Mezzo punto percentuale è un arrotondamento, non un progresso.
  if (recent.slice(1).some(w => scoreOf(w.best) > first * 1.005)) return undefined
  const top = Math.max(...weeks.map(w => scoreOf(w.best)))
  const since = weeks.findIndex(w => scoreOf(w.best) >= top / 1.005)
  const best = weeks[since]!.best
  const efforts = weeks.slice(-2).flatMap(w => w.list).flatMap(s => s.rir === null || s.rir === undefined ? [] : [s.rir])
  return {
    weeks: weeks.length - since, best: { weightKg: best.weightKg!, amount: best.amount }, score: Math.round(first * 10) / 10,
    weightKg: fromHundredths(Math.max(...last.list.map(s => toHundredths(s.weightKg!)))),
    rir: efforts.length ? Math.round(efforts.reduce((a, b) => a + b, 0) / efforts.length * 10) / 10 : null,
  }
}
/** Con margine si può salire; al limite conviene scaricare; nel mezzo si cambia lo stimolo. Senza lo sforzo segnato si va sul prudente. */
export const stallAdvice = (rir: number | null): StallChoice => rir === null ? 'deload' : rir >= 3 ? 'raise' : rir <= 1 ? 'deload' : 'reps'

/** Righe da cambiare: dalla settimana dopo quella in corso, oppure tutte se la scheda si ripete. Percentuali, test e blocchi a tempo seguono altre regole. */
export function stallSlots(days: Day[], exerciseId: string, lastDayId?: string): Slot[] {
  const week = days.find(d => d.id === lastDayId)?.week ?? 0
  const later = days.filter(d => d.week > week)
  return (later.length ? later : days).flatMap(d => daySlots(d).filter(s => s.exerciseId === exerciseId && s.percent === undefined && !s.test && !blockOf(d, s.id)?.timer))
}
export type StallPatch = Partial<Pick<Slot, 'load' | 'target' | 'progression' | 'exerciseId'>>
export function stallPatch(choice: StallChoice, slot: Slot, stall: Pick<Stall, 'weightKg' | 'score'>, step: string, variantId?: string): StallPatch {
  const unit = Math.max(1, toHundredths(step))
  const round = (hundredths: number) => fromHundredths(Math.max(unit, Math.round(hundredths / unit) * unit))
  const now = toHundredths(slot.load ?? stall.weightKg)
  if (choice === 'raise') return { load: fromHundredths(now + unit) }
  // Dopo lo scarico si risale: se il coach non ha già una regola, se ne aggiunge una prudente.
  if (choice === 'deload') return { load: round(Math.min(now - unit, now * 0.9)), ...(slot.progression ? {} : { progression: { step, when: 'top' as const } }) }
  if (choice === 'reps') {
    const target = slot.target.max >= 8 ? { min: 4, max: 6 } : { min: 8, max: 10 }
    // Due ripetizioni di margine rispetto al massimo dell'intervallo.
    return { target, load: round(stall.score * 100 / (1 + (target.max + 2) / 30)) }
  }
  return variantId ? { exerciseId: variantId, load: undefined } : {}
}
export function applyStall(days: Day[], patches: Map<string, StallPatch>): Day[] {
  return days.map(d => ({ ...d, blocks: d.blocks.map(b => ({ ...b, slots: b.slots.map((s) => {
    const patch = patches.get(s.id)
    if (!patch) return s
    const next = { ...s, ...patch }
    if ('load' in patch && patch.load === undefined) delete next.load
    return next
  }) })) }))
}
