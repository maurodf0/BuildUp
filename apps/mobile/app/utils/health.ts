import type { HealthReading } from '@buildup/shared'
import { Capacitor, registerPlugin } from '@capacitor/core'

export interface HealthStatus { available: 'yes' | 'update' | 'no', weight: boolean, sessions: boolean, steps: boolean, sleep: boolean, burned: boolean, eaten: boolean, history: boolean, historySupported: boolean }
interface HealthHistoryPlugin {
  status: () => Promise<HealthStatus>
  connect: () => Promise<HealthStatus>
  read: (options: { from: number }) => Promise<HealthReading>
  openSettings: () => Promise<void>
}

/** Ponte verso Health Connect: vedi HealthHistoryPlugin.kt. Esiste solo su Android. */
export const HealthHistory = registerPlugin<HealthHistoryPlugin>('HealthHistory')
export const hasHealth = () => Capacitor.isPluginAvailable('HealthHistory')
