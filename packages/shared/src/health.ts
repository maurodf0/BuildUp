import { z } from 'zod'
import { decimalSchema } from './program.ts'

/** Dati letti da Health Connect. Solo peso e attività: niente calorie, battito, percorsi o titoli scritti a mano. */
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
export const healthImportSchema = z.object({ weights: z.array(importedWeightSchema).max(HEALTH_BATCH), activities: z.array(activitySchema).max(HEALTH_BATCH) })
export type HealthImport = z.infer<typeof healthImportSchema>

export interface HealthReading {
  weights: { at: number, kg: number }[]
  sessions: { id: string, kind: string, start: number, end: number, source: string }[]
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
  const weights = [...byDay.values()]
  const batches: HealthImport[] = []
  for (let i = 0; i < Math.max(weights.length, activities.length); i += HEALTH_BATCH) batches.push({ weights: weights.slice(i, i + HEALTH_BATCH), activities: activities.slice(i, i + HEALTH_BATCH) })
  return batches
}

const APPS: Record<string, string> = {
  'com.google.android.apps.fitness': 'Google Fit', 'com.sec.android.app.shealth': 'Samsung Health', 'com.fitbit.FitbitMobile': 'Fitbit', 'com.strava': 'Strava',
  'com.garmin.android.apps.connectmobile': 'Garmin Connect', 'com.xiaomi.wearable': 'Mi Fitness', 'com.huami.watch.hmwatchmanager': 'Zepp', 'com.withings.wiscale2': 'Withings',
}
/** Nome leggibile dell'app di origine. Per quelle che non conosciamo resta l'identificativo, senza inventare. */
export const sourceName = (source: string): string => APPS[source] ?? source
