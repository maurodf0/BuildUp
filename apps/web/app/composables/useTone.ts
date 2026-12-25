const TONES = 5
/** Ogni persona ha un colore stabile, ricavato dal suo id. */
export const toneOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % TONES

/** Ritinge il pannello finché la pagina è aperta. */
export function useRootTone(tone: () => number | undefined) {
  watchEffect(() => { document.documentElement.dataset.tone = String((tone() ?? 0) % TONES) })
  onScopeDispose(() => { document.documentElement.dataset.tone = '0' })
}
