const TONES = 5

/** Tinge tutta l'app con il colore del giorno. Sta sulla radice, così vale anche per i pannelli. */
export function useTone(dayId: () => string | undefined) {
  const store = useWorkoutStore()
  watchEffect(() => {
    const id = dayId()
    const index = store.today?.content.days.findIndex(d => d.id === id) ?? -1
    if (id) document.documentElement.dataset.tone = String(Math.max(0, index) % TONES)
  })
}
