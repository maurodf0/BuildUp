import { z } from 'zod'
import { decimalSchema } from './program.ts'
import { dailySchema } from './progress.ts'
import type { Daily } from './progress.ts'

/** Dati letti da Health Connect: peso, attività e totali giornalieri di passi, sonno e calorie. Mai battito, percorsi, pasti o titoli scritti a mano. */
export const activityKinds = ['strength', 'walking', 'running', 'cycling', 'swimming', 'hiit', 'yoga', 'pilates', 'rowing', 'elliptical', 'stairs', 'hiking', 'dancing', 'skiing', 'climbing', 'team', 'racket', 'martial', 'stretching', 'other'] as const
export const activityKindSchema = z.enum(activityKinds)
export type ActivityKind = z.infer<typeof activityKindSchema>

const instant = z.int().min(Date.UTC(2000, 0, 1)).max(Date.UTC(2100, 0, 1))
export const activitySchema = z.object({
  /** Identificativo di Health Connect: rende ripetibile l'importazione. */
  externalId: z.string().min(1).max(200),
  kind: activityKindSchema,
  startedAt: instant,
  endedAt: instant,
  source: z.string().min(1).max(200),
}).refine(a => a.endedAt > a.startedAt)
export type Activity = z.infer<typeof activitySchema>

export const importedWeightSchema = z.object({ measuredOn: z.iso.date(), value: decimalSchema.refine(v => Number(v) >= 20 && Number(v) <= 500) })
export type ImportedWeight = z.infer<typeof importedWeightSchema>

export const HEALTH_BATCH = 500
export const healthImportSchema = z.object({ weights: z.array(importedWeightSchema).max(HEALTH_BATCH), activities: z.array(activitySchema).max(HEALTH_BATCH), daily: z.array(dailySchema).max(HEALTH_BATCH).default([]) })
export type HealthImport = z.infer<typeof healthImportSchema>

export interface HealthReading {
  weights: { at: number, kg: number }[]
  sessions: { id: string, kind: string, start: number, end: number, source: string }[]
  /** Totali per giorno, già senza doppioni tra app: li calcola Health Connect. */
  daily?: { day: string, steps?: number, burned?: number, eaten?: number }[]
  /** `awake`: millisecondi svegli a letto, da non contare. */
  sleeps?: { start: number, end: number, source: string, awake?: number }[]
}

/** Minuti di sonno per giorno di risveglio. Se due app registrano la stessa notte vale quella che ha misurato di più, non la somma. */
export function sleepByDay(sleeps: { start: number, end: number, source: string, awake?: number }[]): Daily[] {
  const days = new Map<string, Map<string, { until: number, ms: number }>>()
  for (const s of [...sleeps].sort((a, b) => a.start - b.start)) {
    if (s.end <= s.start) continue
    const day = localDay(s.end)
    const sources = days.get(day) ?? new Map<string, { until: number, ms: number }>()
    const known = sources.get(s.source) ?? { until: 0, ms: 0 }
    known.ms += Math.max(0, s.end - Math.max(s.start, known.until) - (s.awake ?? 0))
    known.until = Math.max(known.until, s.end)
    sources.set(s.source, known)
    days.set(day, sources)
  }
  return [...days].map(([day, sources]) => ({ day, kind: 'sleep' as const, value: Math.round(Math.max(...[...sources.values()].map(x => x.ms)) / 60_000) }))
}

const localDay = (at: number) => {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Un peso al giorno, l'ultimo. Ciò che non è plausibile si scarta: non deve bloccare tutto il resto. */
export function prepareHealthImport(reading: HealthReading): HealthImport[] {
  const byDay = new Map<string, ImportedWeight>()
  for (const w of [...reading.weights].sort((a, b) => a.at - b.at)) {
    const parsed = importedWeightSchema.safeParse({ measuredOn: localDay(w.at), value: String(Math.round(w.kg * 100) / 100) })
    if (parsed.success) byDay.set(parsed.data.measuredOn, parsed.data)
  }
  const activities = reading.sessions.flatMap((s) => {
    const kind = activityKindSchema.safeParse(s.kind)
    const parsed = activitySchema.safeParse({ externalId: s.id, kind: kind.success ? kind.data : 'other', startedAt: s.start, endedAt: s.end, source: s.source })
    return parsed.success ? [parsed.data] : []
  })
  const daily = [
    ...(reading.daily ?? []).flatMap(d => (['steps', 'burned', 'eaten'] as const).flatMap(kind => d[kind] ? [{ day: d.day, kind, value: Math.round(d[kind]) }] : [])),
    ...sleepByDay(reading.sleeps ?? []),
  ].filter(d => dailySchema.safeParse(d).success)
  const weights = [...byDay.values()]
  const batches: HealthImport[] = []
  for (let i = 0; i < Math.max(weights.length, activities.length, daily.length); i += HEALTH_BATCH) batches.push({ weights: weights.slice(i, i + HEALTH_BATCH), activities: activities.slice(i, i + HEALTH_BATCH), daily: daily.slice(i, i + HEALTH_BATCH) })
  return batches
}

const APPS: Record<string, string> = {
  'com.google.android.apps.fitness': 'Google Fit', 'com.sec.android.app.shealth': 'Samsung Health', 'com.fitbit.FitbitMobile': 'Fitbit', 'com.strava': 'Strava',
  'com.garmin.android.apps.connectmobile': 'Garmin Connect', 'com.xiaomi.wearable': 'Mi Fitness', 'com.huami.watch.hmwatchmanager': 'Zepp', 'com.withings.wiscale2': 'Withings',
}
/** Nome leggibile dell'app di origine. Per quelle che non conosciamo resta l'identificativo, senza inventare. */
export const sourceName = (source: string): string => APPS[source] ?? source
