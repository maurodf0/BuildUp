import { withCircuit } from './circuit.ts'
import type { Circuit } from './circuit.ts'
import { formatDecimal, parseDecimal, stepDecimal } from './decimal.ts'
import { newId } from './ids.ts'
import type { Block, Day, Progression, Slot } from './program.ts'

/**
 * Operazioni dell'editor schede. Ognuna riceve i giorni e ne restituisce di nuovi, senza toccare gli originali:
 * annulla e ripeti sono semplicemente gli stati precedenti e successivi.
 */
export type Days = Day[]
type Edit = (days: Days) => void
const edit = (days: Days, change: Edit): Days => {
  const copy = JSON.parse(JSON.stringify(days)) as Days
  change(copy)
  return copy
}
const freshBlocks = (blocks: Block[]): Block[] => blocks.map(b => ({ ...b, id: newId(), slots: b.slots.map(s => ({ ...s, id: newId() })) }))
const freshDay = (day: Day, over: Partial<Day> = {}): Day => ({ ...day, id: newId(), blocks: freshBlocks(day.blocks), ...over })
const locate = (days: Days, slotId: string) => {
  for (const day of days) {
    for (const [index, block] of day.blocks.entries()) if (block.slots.some(s => s.id === slotId)) return { day, block, index }
  }
  return undefined
}
const prune = (days: Days) => {
  for (const day of days) day.blocks = day.blocks.filter(b => b.slots.length)
}

export const addDay = (days: Days, week: number): Days => edit(days, (d) => {
  const count = d.filter(x => x.week === week).length
  const last = d.findLastIndex(x => x.week <= week)
  d.splice(last + 1, 0, { id: newId(), name: `Giorno ${count + 1}`, week, estimatedMinutes: 1, blocks: [] })
})
export const updateDay = (days: Days, id: string, patch: Partial<Pick<Day, 'name'>>): Days => edit(days, d => void Object.assign(d.find(x => x.id === id) ?? {}, patch))
export const removeDay = (days: Days, id: string): Days => renumber(days.filter(d => d.id !== id))
export const duplicateDay = (days: Days, id: string): Days => edit(days, (d) => {
  const index = d.findIndex(x => x.id === id)
  if (index >= 0) d.splice(index + 1, 0, freshDay(d[index]!, { name: `${d[index]!.name} (copia)` }))
})
export const moveDay = (days: Days, id: string, direction: 1 | -1): Days => edit(days, (d) => {
  const from = d.findIndex(x => x.id === id)
  const to = from + direction
  if (from < 0 || !d[to] || d[to].week !== d[from]!.week) return
  d.splice(to, 0, ...d.splice(from, 1))
})

/** Le settimane restano consecutive anche dopo averne tolta una. */
function renumber(days: Days): Days {
  const weeks = [...new Set(days.map(d => d.week))].sort((a, b) => a - b)
  return days.map(d => ({ ...d, week: weeks.indexOf(d.week) + 1 }))
}
export const weekCount = (days: Days): number => Math.max(1, ...days.map(d => d.week))
/** Copia una settimana subito dopo l'originale: quelle seguenti scorrono avanti. */
export const duplicateWeek = (days: Days, week: number): Days => {
  const shifted = days.map(d => d.week > week ? { ...d, week: d.week + 1 } : d)
  const last = shifted.findLastIndex(d => d.week <= week)
  return shifted.toSpliced(last + 1, 0, ...days.filter(d => d.week === week).map(d => freshDay(d, { week: week + 1 })))
}
export const removeWeek = (days: Days, week: number): Days => renumber(days.filter(d => d.week !== week))

/** La riga nuova eredita serie, ripetizioni e recupero da quella sopra: di solito sono gli stessi. */
export function addSlot(days: Days, dayId: string, exerciseId: string, afterSlotId?: string, patch: SlotPatch = {}): { days: Days, slotId: string } {
  const slotId = newId()
  const next = edit(days, (d) => {
    const day = d.find(x => x.id === dayId)
    if (!day) return
    const at = afterSlotId ? day.blocks.findIndex(b => b.slots.some(s => s.id === afterSlotId)) : day.blocks.length - 1
    const model = day.blocks[at]
    const like = model?.slots.at(-1)
    day.blocks.splice(at + 1, 0, {
      id: newId(), restSeconds: model?.restSeconds ?? 90,
      slots: [{ id: slotId, exerciseId, sets: like?.sets ?? 3, target: like ? { ...like.target } : { min: 8, max: 10 }, ...(like?.rir !== undefined ? { rir: like.rir } : {}), alternatives: [], ...patch as Partial<Slot> }],
    })
  })
  return { days: next, slotId }
}
export type SlotPatch = { [K in keyof Omit<Slot, 'id'>]?: Slot[K] | undefined }
/** Applica la stessa modifica a tutte le righe selezionate. `undefined` svuota il campo. */
export const updateSlots = (days: Days, slotIds: string[], patch: SlotPatch): Days => edit(days, (d) => {
  for (const slot of d.flatMap(x => x.blocks).flatMap(b => b.slots)) if (slotIds.includes(slot.id)) Object.assign(slot, patch)
})
export const updateRest = (days: Days, slotIds: string[], restSeconds: number): Days => edit(days, (d) => {
  for (const block of d.flatMap(x => x.blocks)) if (block.slots.some(s => slotIds.includes(s.id))) block.restSeconds = restSeconds
})
export const removeSlots = (days: Days, slotIds: string[]): Days => edit(days, (d) => {
  for (const block of d.flatMap(x => x.blocks)) block.slots = block.slots.filter(s => !slotIds.includes(s.id))
  prune(d)
})

/** I blocchi delle righe selezionate, solo con quelle righe: è anche il formato degli appunti. */
export const pickBlocks = (days: Days, slotIds: string[]): Block[] => days.flatMap(d => d.blocks)
  .map(b => ({ ...b, slots: b.slots.filter(s => slotIds.includes(s.id)) })).filter(b => b.slots.length)
export function insertBlocks(days: Days, blocks: Block[], dayId: string, afterSlotId?: string): { days: Days, slotIds: string[] } {
  const fresh = freshBlocks(blocks)
  return {
    slotIds: fresh.flatMap(b => b.slots).map(s => s.id),
    days: edit(days, (d) => {
      const day = d.find(x => x.id === dayId)
      if (!day) return
      const at = afterSlotId ? day.blocks.findIndex(b => b.slots.some(s => s.id === afterSlotId)) : day.blocks.length - 1
      day.blocks.splice(at + 1, 0, ...JSON.parse(JSON.stringify(fresh)) as Block[])
    }),
  }
}

/** Sposta le righe prima del blocco indicato, o in fondo al giorno. */
export const moveSlots = (days: Days, slotIds: string[], dayId: string, beforeBlockId: string | null): Days => edit(days, (d) => {
  const moving = pickBlocks(d, slotIds)
  const target = d.find(x => x.id === dayId)
  if (!target || !moving.length) return
  // Il punto di arrivo si calcola prima di togliere le righe: il blocco indicato può essere tra quelle.
  let anchor = beforeBlockId
  while (anchor && moving.some(m => m.id === anchor) && target.blocks.find(b => b.id === anchor)!.slots.every(s => slotIds.includes(s.id))) {
    anchor = target.blocks[target.blocks.findIndex(b => b.id === anchor) + 1]?.id ?? null
  }
  for (const block of d.flatMap(x => x.blocks)) block.slots = block.slots.filter(s => !slotIds.includes(s.id))
  const survivors = new Set(d.flatMap(x => x.blocks).filter(b => b.slots.length).map(b => b.id))
  prune(d)
  const at = anchor ? target.blocks.findIndex(b => b.id === anchor) : target.blocks.length
  target.blocks.splice(at < 0 ? target.blocks.length : at, 0, ...moving.map(b => survivors.has(b.id) ? { ...b, id: newId() } : b))
})
/** Su e giù di una posizione, da tastiera. */
export function nudgeSlots(days: Days, slotIds: string[], direction: 1 | -1): Days {
  const place = slotIds[0] && locate(days, slotIds[0])
  const last = slotIds.at(-1) && locate(days, slotIds.at(-1)!)
  if (!place || !last || place.day !== last.day) return days
  // Dentro una superserie si cambia l'ordine degli esercizi, non quello dei blocchi.
  if (place.block === last.block && place.block.slots.length > slotIds.length) {
    return edit(days, (d) => {
      const slots = locate(d, slotIds[0]!)!.block.slots
      const from = slots.findIndex(s => s.id === slotIds[0])
      const to = from + direction
      if (to >= 0 && to + slotIds.length <= slots.length) slots.splice(to, 0, ...slots.splice(from, slotIds.length))
    })
  }
  const whole = place.day.blocks.slice(place.index, last.index + 1).flatMap(b => b.slots).map(s => s.id)
  if (direction === -1) return place.index === 0 ? days : moveSlots(days, whole, place.day.id, place.day.blocks[place.index - 1]!.id)
  return last.index === place.day.blocks.length - 1 ? days : moveSlots(days, whole, place.day.id, place.day.blocks[last.index + 2]?.id ?? null)
}

/** Unisce le righe in una superserie. Con una riga sola, la unisce a quella sopra. */
export const groupSlots = (days: Days, slotIds: string[]): Days => edit(days, (d) => {
  const first = slotIds[0] && locate(d, slotIds[0])
  if (!first) return
  const blocks = first.day.blocks
  const touched = blocks.filter(b => b.slots.some(s => slotIds.includes(s.id)))
  const target = touched.length > 1 ? touched[0]! : blocks[first.index - 1]
  if (!target) return
  for (const block of touched) if (block !== target) target.slots.push(...block.slots.splice(0))
  prune(d)
})
export const ungroupSlots = (days: Days, slotIds: string[]): Days => edit(days, (d) => {
  for (const day of d) {
    day.blocks = day.blocks.flatMap(b => b.slots.length > 1 && b.slots.some(s => slotIds.includes(s.id))
      ? b.slots.map((slot, i) => ({ ...b, id: i ? newId() : b.id, slots: [slot] }))
      : [b])
  }
})

/** Righe della settimana senza carico, per cui si conosce l'ultimo usato dal cliente. */
export const emptyLoads = (days: Days, week: number, loadOf: (exerciseId: string) => string | undefined): Slot[] =>
  days.filter(d => d.week === week).flatMap(d => d.blocks).flatMap(b => b.slots).filter(s => s.load === undefined && s.percent === undefined && !s.test && loadOf(s.exerciseId) !== undefined)
/** Riempie solo i carichi vuoti: ciò che il coach ha già scritto non si tocca. */
export const fillLoads = (days: Days, week: number, loadOf: (exerciseId: string) => string | undefined): Days => edit(days, (d) => {
  for (const slot of emptyLoads(d, week, loadOf)) slot.load = loadOf(slot.exerciseId)!
})
/** Aumenta ogni carico della settimana del passo proprio dell'esercizio, e ogni percentuale di 2,5 punti. */
export const raiseLoads = (days: Days, week: number, stepOf: (exerciseId: string) => string | undefined): Days => edit(days, (d) => {
  for (const slot of d.filter(x => x.week === week).flatMap(x => x.blocks).flatMap(b => b.slots)) {
    const step = stepOf(slot.exerciseId)
    if (slot.percent !== undefined) slot.percent = Math.min(120, slot.percent + 2.5)
    else if (slot.load !== undefined && step) slot.load = stepDecimal(slot.load, step, 1)
  }
})

/** Stessa regola di progressione su ogni esercizio con carico, con il passo proprio di ognuno. Senza `when` la toglie. */
export const ruleAll = (days: Days, when: Progression['when'] | undefined, stepOf: (exerciseId: string) => string | undefined): Days => edit(days, (d) => {
  for (const slot of d.flatMap(x => x.blocks).flatMap(b => b.slots)) {
    const step = stepOf(slot.exerciseId)
    if (when && step && slot.percent === undefined && !slot.test) slot.progression = { step: slot.progression?.step ?? step, when }
    else delete slot.progression
  }
})

/* Celle: ciò che il coach scrive e ciò che legge. `null` = testo non valido. */
export function parseTarget(text: string): Slot['target'] | null {
  const match = /^\s*(\d{1,4})\s*(?:[-–/]\s*(\d{1,4}))?\s*$/.exec(text)
  if (!match) return null
  const min = Number(match[1])
  const max = Number(match[2] ?? match[1])
  return min >= 1 && max >= min ? { min, max } : null
}
export const formatTarget = (t: Slot['target']): string => t.min === t.max ? String(t.max) : `${t.min}-${t.max}`
/** "90", "1:30", "1'30" e "2'" valgono tutti. Fino a 10 si intendono minuti. */
export function parseRest(text: string): number | null {
  const clean = text.trim().replace(/["”s]$/, '')
  const parts = /^(\d{1,2})[:'’](\d{1,2})?$/.exec(clean)
  const seconds = parts ? Number(parts[1]) * 60 + Number(parts[2] ?? 0) : /^\d{1,3}$/.test(clean) ? Number(clean) * (Number(clean) > 0 && Number(clean) <= 10 ? 60 : 1) : Number.NaN
  return seconds >= 0 && seconds <= 900 && Number(parts?.[2] ?? 0) < 60 ? seconds : null
}
/** "2" vale nella misura scelta; "RIR 2", "RPE 8" e "@8" la indicano da soli. */
export function parseEffort(text: string, unit: 'rir' | 'rpe'): { rir: number | undefined, rpe: number | undefined } | null {
  const match = /^\s*(rir|rpe|@)?\s*(\d{1,2}(?:[.,]5)?)\s*$/i.exec(text)
  if (!match) return null
  const kind = match[1] ? (match[1].toLowerCase() === 'rir' ? 'rir' : 'rpe') : unit
  const value = Number(match[2]!.replace(',', '.'))
  if (kind === 'rir') return Number.isInteger(value) && value <= 10 ? { rir: value, rpe: undefined } : null
  return value >= 1 && value <= 10 ? { rir: undefined, rpe: value } : null
}
export const formatEffort = (slot: Pick<Slot, 'rir' | 'rpe'>, locale: string): string =>
  slot.rpe !== undefined ? `RPE ${formatDecimal(String(slot.rpe), locale)}` : slot.rir !== undefined ? `RIR ${slot.rir}` : ''

/** "panca piana 4x8-10 80" aggiunge l'esercizio già compilato. */
export function parseQuickAdd(text: string): { query: string, patch: SlotPatch } {
  const match = /^(.*?)\s+(\d{1,2})\s*[x×*]\s*(\d{1,4}(?:\s*[-–]\s*\d{1,4})?)(?:\s+(?:al(?:l')?\s*)?(\d+(?:[.,]\d+)?)\s*(kg|%)?)?\s*$/i.exec(text)
  const target = match && parseTarget(match[3]!)
  const sets = Number(match?.[2])
  if (!match || !target || sets < 1 || sets > 20) return { query: text.trim(), patch: {} }
  const load = match[4] ? parseDecimal(match[4]) : undefined
  if (load?.ok && match[5] === '%') {
    const percent = Math.round(Number(load.value) * 2) / 2
    return { query: match[1]!.trim(), patch: { sets, target, ...(percent >= 20 && percent <= 120 ? { percent, load: undefined } : {}) } }
  }
  return { query: match[1]!.trim(), patch: { sets, target, ...(load?.ok ? { load: load.value, percent: undefined } : {}) } }
}
/** Blocco scandito dal tempo, o di nuovo dai recuperi. */
export const setCircuit = (days: Days, blockId: string, timer: Circuit | undefined, rounds: number, isTimed: (exerciseId: string) => boolean): Days =>
  days.map(d => ({ ...d, blocks: d.blocks.map(b => b.id === blockId ? withCircuit(b, timer, rounds, isTimed) : b) }))
/** Volume settimanale: serie per gruppo muscolare. */
export function setsByMuscle(days: Days, muscleOf: (exerciseId: string) => string | undefined): [muscle: string, sets: number][] {
  const totals = new Map<string, number>()
  for (const slot of days.flatMap(d => d.blocks).flatMap(b => b.slots)) {
    const muscle = muscleOf(slot.exerciseId)
    if (muscle) totals.set(muscle, (totals.get(muscle) ?? 0) + slot.sets)
  }
  return [...totals].sort((a, b) => b[1] - a[1])
}
export const describeSet = (set: { weightKg: string | null, amount: number }, locale: string): string =>
  set.weightKg === null ? String(set.amount) : `${formatDecimal(set.weightKg, locale)} × ${set.amount}`

/** Il modello aggiornato con i carichi che il cliente aveva già: prima quelli dello stesso giorno, poi quelli dello stesso esercizio altrove. */
export function mergeTemplate(template: Days, current: Days): Days {
  const loads = (days: Days) => new Map(days.flatMap(d => d.blocks).flatMap(b => b.slots).filter(s => s.load !== undefined).map(s => [s.exerciseId, s.load!]))
  const anywhere = loads(current)
  return edit(template, (days) => {
    for (const [i, day] of days.entries()) {
      const same = current.find(d => d.id === day.id) ?? current[i]
      const here = same ? loads([same]) : anywhere
      for (const slot of day.blocks.flatMap(b => b.slots)) {
        const load = here.get(slot.exerciseId) ?? anywhere.get(slot.exerciseId)
        // Una percentuale vale per tutti: è il massimale a cambiare da persona a persona.
        if (load !== undefined && slot.percent === undefined && !slot.test) slot.load = load
      }
    }
  })
}
