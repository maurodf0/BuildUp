/** Sei esercizi, le prime serie già fatte: la pila della schermata di ingresso. */
export const accessDay = {
  blocks: ([[4, 6], [4, 8], [3, 8], [3, 10], [3, 10], [3, 15]] as const).map(([sets, max], i) => ({
    id: String(i), restSeconds: 90, slots: [{ id: String(i), exerciseId: '', sets, target: { min: max, max }, alternatives: [] }],
  })),
}
