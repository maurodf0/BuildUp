import type { HealthReading } from '@buildup/shared'
import { Capacitor, registerPlugin } from '@capacitor/core'

export interface HealthStatus { available: 'yes' | 'update' | 'no', weight: boolean, sessions: boolean, steps: boolean, sleep: boolean, burned: boolean, eaten: boolean, heart?: boolean, history: boolean, historySupported: boolean }
/** Misurato da altre app durante un allenamento. Manca ciò che nessuna ha registrato. */
export interface DuringWorkout { burned?: number, steps?: number, heartAvg?: number, heartMax?: number, sources: string[] }
interface HealthHistoryPlugin {
  status: () => Promise<HealthStatus>
  connect: () => Promise<HealthStatus>
  read: (options: { from: number }) => Promise<HealthReading>
  during: (options: { from: number, to: number, heart: boolean }) => Promise<DuringWorkout>
  openSettings: () => Promise<void>
}

/** Ponte verso Health Connect: vedi HealthHistoryPlugin.kt. Esiste solo su Android. */
export const HealthHistory = registerPlugin<HealthHistoryPlugin>('HealthHistory')
export const hasHealth = () => Capacitor.isPluginAvailable('HealthHistory')
