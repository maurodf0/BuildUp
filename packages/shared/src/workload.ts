import { addDays, weekStart } from './insight.ts'
import type { TrainingRecord } from './insight.ts'
import { workoutMinutes } from './history.ts'
import { volumeOf } from './progress.ts'

export interface LoadWeek { at: number, workouts: number, sets: number, volume: number, minutes: number, /** Margine medio dichiarato. Null se non l'ha segnato. */ rir: number | null }
type Session = Omit<TrainingRecord, 'sets'> & { sets: (TrainingRecord['sets'][number] & { rir?: number | null })[] }
/** Carico di lavoro settimana per settimana, dalla più vecchia a quella in corso. Un allenamento vale per il giorno in cui è cominciato. */
export function loadWeeks(sessions: Session[], weeks: number, now = Date.now()): LoadWeek[] {
  return Array.from({ length: weeks }, (_, i) => {
    const at = addDays(weekStart(now), (i - weeks + 1) * 7)
    const own = sessions.filter(s => s.status === 'completed' && s.startedAt >= at && s.startedAt < addDays(at, 7))
    const efforts = own.flatMap(s => s.sets).flatMap(s => s.rir === null || s.rir === undefined ? [] : [s.rir])
    return {
      at, workouts: own.length, sets: own.reduce((n, s) => n + s.sets.length, 0), volume: own.reduce((n, s) => n + volumeOf(s.sets, s.snapshot?.exercises), 0),
      minutes: Math.round(own.reduce((n, s) => n + (workoutMinutes(s) ?? 0), 0)),
      rir: efforts.length ? Math.round(efforts.reduce((a, b) => a + b, 0) / efforts.length * 10) / 10 : null,
    }
  })
}

export interface LoadJump { at: number, kind: 'sets' | 'volume', value: number, usual: number }
/** Di quanto deve salire, e di quanto come minimo: da 4 a 6 serie è il 50% in più ma non vuol dire nulla. */
const JUMPS = { sets: { share: 1.4, least: 8 }, volume: { share: 1.5, least: 1500 } }
/**
 * Una settimana molto più carica delle quattro precedenti. Si guarda quella in corso e quella appena finita.
 * È un segnale da leggere, non una previsione di infortunio. Con meno di tre settimane di confronto si tace.
 */
export function loadJump(weeks: Pick<LoadWeek, 'at' | 'sets' | 'volume'>[]): LoadJump | undefined {
  for (const index of [weeks.length - 1, weeks.length - 2]) {
    const week = weeks[index]
    const before = weeks.slice(Math.max(0, index - 4), Math.max(0, index)).filter(w => w.sets > 0)
    if (!week || before.length < 3) continue
    for (const kind of ['sets', 'volume'] as const) {
      const usual = Math.round(before.reduce((n, w) => n + w[kind], 0) / before.length)
      if (usual > 0 && week[kind] >= usual * JUMPS[kind].share && week[kind] - usual >= JUMPS[kind].least) return { at: week.at, kind, value: week[kind], usual }
    }
  }
  return undefined
}
