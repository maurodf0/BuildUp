import { Capacitor, registerPlugin } from '@capacitor/core'

const Screen = registerPlugin<{ keepOn: (options: { on: boolean }) => Promise<void> }>('Screen')

/** Tiene lo schermo acceso finché serve. Se non si può, il blocco a tempo va avanti lo stesso. */
export function useAwake(on: () => boolean) {
  let lock: WakeLockSentinel | undefined
  async function set(value: boolean) {
    if (Capacitor.getPlatform() === 'android') return Screen.keepOn({ on: value })
    if (value && document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen')
    else { await lock?.release(); lock = undefined }
  }
  const apply = (value: boolean) => void set(value).catch(() => undefined)
  // Il sistema rilascia il blocco quando l'app va in secondo piano: al ritorno si richiede.
  const again = () => apply(on())
  watch(on, apply, { immediate: true })
  onMounted(() => document.addEventListener('visibilitychange', again))
  onBeforeUnmount(() => { document.removeEventListener('visibilitychange', again); apply(false) })
}
