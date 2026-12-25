const TONES = 5

/** Il colore è quello della posizione nella settimana: lo stesso giorno lo mantiene da una settimana all'altra. */
function toneOf(id: string): number {
  const days = useWorkoutStore().today?.content.days ?? []
  const day = days.find(d => d.id === id)
  return days.filter(d => d.week === day?.week).findIndex(d => d.id === id) % TONES
}

/** Tinge tutta l'app con il colore del giorno. Sta sulla radice, così vale anche per i pannelli. */
export function useTone(dayId: () => string | undefined) {
  watchEffect(() => {
    const id = dayId()
    if (id) document.documentElement.dataset.tone = String(Math.max(0, toneOf(id)))
  })
}
