import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

let fields = 0
/** Su una testata colorata orologio e batteria del telefono restano chiari. Si contano: passando da una pagina all'altra l'ordine non è garantito. */
export function useLightBars() {
  if (!Capacitor.isNativePlatform()) return
  const apply = () => void SystemBars.setStyle({ style: fields > 0 ? SystemBarsStyle.Dark : SystemBarsStyle.Default })
  onMounted(() => { fields++; apply() })
  onBeforeUnmount(() => { fields--; apply() })
}
