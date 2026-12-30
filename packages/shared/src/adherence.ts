import { plannedSets } from './free.ts'
import { addDays, weekStart } from './insight.ts'
import { targetFor, weekdayOf } from './nutrition.ts'
import type { NutritionTarget } from './nutrition.ts'
import type { Daily, Habit, HabitGoals } from './progress.ts'
import { HABITS } from './progress.ts'
import type { Day } from './program.ts'
import { daySlots } from './session.ts'

/**
 * Quanto un cliente segue ciò che il coach gli ha chiesto. Conta solo ciò che è stato chiesto davvero:
 * senza un obiettivo di calorie, le calorie non abbassano nulla. È un conteggio, non un giudizio sulla persona.
 */
export const ADHERENCE_AREAS = ['workouts', 'sets', 'calories', 'checks', 'habits'] as const
export type AdherenceArea = typeof ADHERENCE_AREAS[number]
/** Gli allenamenti pesano più di tutto. I pesi si ridistribuiscono tra le voci presenti. */
export const ADHERENCE_WEIGHTS: Record<AdherenceArea, number> = { workouts: 40, sets: 20, calories: 20, checks: 10, habits: 10 }
/** Un giorno è in linea se resta entro il 10% delle calorie chieste. */
export const KCAL_MARGIN = 0.1

export interface AdherenceSession { day: Day, free: boolean, startedAt: number, status: string, sets: { slotId: string, setIndex: number, rir?: number | null }[] }
export interface AdherenceData {
  /** Allenamenti a settimana chiesti. Null: nessuna scheda pubblicata. */
  perWeek: number | null
  /** Da quando contare gli allenamenti: il primo registrato, o la prima scheda pubblicata. */
  since: number | null
  sessions: AdherenceSession[]
  targets: (NutritionTarget & { since: number, until: number | null })[]
  daily: Daily[]
  habits: HabitGoals | null
  habitsSince: number | null
  checks: { dueOn: string, submittedAt: number | null }[]
  /** Giorni con un peso scritto o importato. */
  weightDays: string[]
  hasPerson: boolean
}
/** Fatto su chiesto. */
export interface Part { done: number, of: number }
export interface AdherenceWeek { at: number, current: boolean, workouts: Part, extra: number, sets: Part, calories: Part, logged: number, checks: Part, habits: Part }
export interface Adherence {
  from: number
  to: number
  /** Da 0 a 100. Assente finché non c'è almeno una settimana intera da contare. */
  score?: number
  areas: Partial<Record<AdherenceArea, Part>>
  skipped: number
  /** Allenamenti liberi: si vedono, ma non sostituiscono quelli della scheda. */
  extra: number
  lateChecks: number
  /** Ciò che il cliente scrive, a prescindere dal risultato. */
  filled: { effort?: Part, calories?: Part, habits?: Part, checks?: Part, weight: Part, person: boolean }
  weeks: AdherenceWeek[]
}

const DAY = 86_400_000
const isoOf = (at: number) => new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
const noon = (day: string) => new Date(`${day}T12:00`).getTime()
const add = (a: Part, b: Part): Part => ({ done: a.done + b.done, of: a.of + b.of })
const zero = (): Part => ({ done: 0, of: 0 })
export const shareOf = (p: Part): number => p.of ? Math.min(1, p.done / p.of) : 0

/** `now` escluso: con l'inizio di un periodo si ottiene quello precedente. */
export function adherence(data: AdherenceData, weeks: number, now = Date.now()): Adherence {
  const thisWeek = weekStart(now)
  const from = addDays(thisWeek, -7 * weeks)
  const today = isoOf(now)
  const eaten = new Map(data.daily.filter(d => d.kind === 'eaten').map(d => [d.day, d.value]))
  const logs = new Map(data.daily.map(d => [`${d.kind} ${d.day}`, d.value]))
  const completed = data.sessions.filter(s => s.status === 'completed' && s.startedAt >= from && s.startedAt < now)
  const trained = new Set(completed.map(s => isoOf(s.startedAt)))
  const goals = HABITS.filter(h => data.habits?.[h])
  const effort = zero()
  let lateChecks = 0

  const rows: AdherenceWeek[] = Array.from({ length: weeks + 1 }, (_, i) => {
    const at = addDays(from, i * 7)
    const end = addDays(at, 7)
    const current = at === thisWeek
    const own = completed.filter(s => s.startedAt >= at && s.startedAt < end)
    const planned = own.filter(s => !s.free)
    // La prima settimana può cominciare a metà: si chiede solo la parte che restava.
    const available = data.since === null ? 0 : Math.min(7, Math.max(0, Math.ceil((end - Math.max(at, new Date(data.since).setHours(0, 0, 0, 0))) / DAY)))
    const row: AdherenceWeek = {
      at, current, extra: own.length - planned.length, logged: 0,
      workouts: { done: planned.length, of: Math.round((data.perWeek ?? 0) * available / 7) },
      sets: zero(), calories: zero(), checks: zero(), habits: zero(),
    }
    for (const s of planned) {
      const slots = daySlots(s.day)
      for (const slot of slots) {
        const asked = plannedSets(slot)
        row.sets = add(row.sets, { done: Math.min(asked, new Set(s.sets.filter(x => x.slotId === slot.id).map(x => x.setIndex)).size), of: asked })
      }
    }
    for (const s of own) {
      effort.of += s.sets.length
      effort.done += s.sets.filter(x => x.rir !== null && x.rir !== undefined).length
    }
    // Oggi non è finito: si contano solo i giorni interi.
    for (let day = at; day < end && isoOf(day) < today; day = addDays(day, 1)) {
      const iso = isoOf(day)
      const middle = noon(iso)
      const target = data.targets.find(x => isoOf(x.since) <= iso && (x.until === null || x.until > middle))
      if (target) {
        row.calories.of++
        const value = eaten.get(iso)
        if (value !== undefined) {
          row.logged++
          const { kcal } = targetFor(target, weekdayOf(middle), trained.has(iso))
          if (Math.abs(value - kcal) <= kcal * KCAL_MARGIN) row.calories.done++
        }
      }
      if (goals.length && data.habitsSince !== null && isoOf(data.habitsSince) <= iso) {
        for (const h of goals) row.habits = add(row.habits, { done: (logs.get(`${h} ${iso}`) ?? 0) >= data.habits![h]! ? 1 : 0, of: 1 })
      }
    }
    for (const c of data.checks) {
      const due = noon(c.dueOn)
      const sent = c.submittedAt !== null && c.submittedAt < now
      if (due < at || due >= end || (!sent && c.dueOn >= today)) continue
      row.checks = add(row.checks, { done: sent ? 1 : 0, of: 1 })
      if (sent && c.submittedAt! > due + 2.5 * DAY) lateChecks++
    }
    return row
  })

  const total = (key: AdherenceArea, list = rows): Part => list.reduce((sum, w) => add(sum, w[key]), zero())
  // La settimana in corso si vede, ma non pesa: gli allenamenti che mancano si possono ancora fare.
  const closed = rows.filter(w => !w.current)
  // Una settimana con un allenamento in più non compensa quella saltata.
  const workouts = closed.reduce((sum, w) => add(sum, { done: Math.min(w.workouts.done, w.workouts.of), of: w.workouts.of }), zero())
  const all: Record<AdherenceArea, Part> = { workouts, sets: total('sets'), calories: total('calories'), checks: total('checks'), habits: total('habits') }
  const areas = Object.fromEntries(ADHERENCE_AREAS.filter(a => all[a].of).map(a => [a, all[a]])) as Adherence['areas']
  const present = ADHERENCE_AREAS.filter(a => areas[a])
  const weight = present.reduce((n, a) => n + ADHERENCE_WEIGHTS[a], 0)
  // Completare le serie vale solo per gli allenamenti fatti: chi ne salta metà non può riavere quei punti da qui.
  const points = (a: AdherenceArea) => shareOf(areas[a]!) * (a === 'sets' && areas.workouts ? shareOf(areas.workouts) : 1) * ADHERENCE_WEIGHTS[a]
  const habitDays = rows.reduce((n, w) => n + w.habits.of, 0)
  const counted = rows.filter(w => w.at + 7 * DAY > (data.since ?? now) && w.at < now)
  return {
    from, to: now, areas, lateChecks,
    ...(areas.workouts ? { score: Math.round(present.reduce((n, a) => n + points(a), 0) / weight * 100) } : {}),
    skipped: workouts.of - workouts.done, extra: rows.reduce((n, w) => n + w.extra, 0),
    filled: {
      ...(effort.of ? { effort } : {}),
      ...(areas.calories ? { calories: { done: rows.reduce((n, w) => n + w.logged, 0), of: areas.calories.of } } : {}),
      ...(habitDays ? { habits: { done: loggedHabits(data, goals, from, today), of: habitDays } } : {}),
      ...(areas.checks ? { checks: areas.checks } : {}),
      weight: { done: counted.filter(w => data.weightDays.some(d => d >= isoOf(w.at) && d < isoOf(addDays(w.at, 7)) && d <= today)).length, of: counted.length },
      person: data.hasPerson,
    },
    weeks: rows,
  }
}
function loggedHabits(data: AdherenceData, goals: Habit[], from: number, today: string): number {
  const first = [isoOf(from), isoOf(data.habitsSince!)].sort()[1]!
  return data.daily.filter(d => (goals as string[]).includes(d.kind) && d.day >= first && d.day < today).length
}
/** Tre fasce, per ordinare e colorare. Le soglie sono una convenzione: decide sempre il coach. */
export const adherenceBand = (score: number): 'high' | 'mid' | 'low' => score >= 80 ? 'high' : score >= 55 ? 'mid' : 'low'
