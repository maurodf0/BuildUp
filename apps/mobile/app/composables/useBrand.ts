import { brandTones, toneStyle } from '@buildup/shared'

/** Marchio del coach: se c'è un colore, vale per tutta l'app al posto dei colori dei giorni. */
export function useBrand() {
  const account = useAccountStore()
  const brand = computed(() => account.mode === 'account' ? account.extras?.brand ?? null : null)
  const contact = computed(() => account.mode === 'account' ? account.extras?.contact ?? null : null)
  return { brand, contact }
}
/** Si attiva una volta sola, alla radice dell'app. */
export function applyBrand() {
  const { brand } = useBrand()
  const KEYS = ['--tone', '--tone-glow', '--tone-deep', '--tone-soft']
  watchEffect(() => {
    const root = document.documentElement.style
    const style = brand.value?.accent ? toneStyle(brandTones(brand.value.accent)) : undefined
    for (const key of KEYS) if (style) root.setProperty(key, style[key]!); else root.removeProperty(key)
  })
}
