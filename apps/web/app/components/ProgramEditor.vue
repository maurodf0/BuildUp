<script setup lang="ts">
import {
  addDay, addSlot, bestEstimate, bestSet, daySlots, duplicateDay, duplicateWeek, emptyLoads, estimateMinutes, fillLoads, formatClock, formatEffort, formatTarget, groupSlots, hasEquipment, lightenWeek, limitFor, insertBlocks, missingMaxes, moveDay, moveSlots, nudgeSlots,
  parseEffort, parseLoad, parseQuickAdd, percentLoad, setCircuit, parseRest, parseTarget, pickBlocks, raiseLoads, removeDay, removeSlots, removeWeek, ruleAll, slugify, ungroupSlots, updateDay, updateRest, updateSlots, weekCount,
} from '@buildup/shared'
import { useElementSize } from '@vueuse/core'
import type { Block, Circuit, Day, Days, Slot, SlotPatch } from '@buildup/shared'
import type { SavedBlock } from './BlockPicker.vue'

const props = defineProps<{ program: ProgramData }>()
const emit = defineEmits<{ reload: [] }>()
const { t } = useI18n()
const { language, decimal, relative, sets: setsText } = useWhen()
const { attempt, show } = useErrors()
const toast = useToast()
const { exercises, byId, refresh: refreshLibrary } = useExercises()
const editor = useProgramEditor(props.program)
const { state, save } = editor
const days = computed(() => state.value.days)

async function pdf() {
  await editor.flush()
  // Il PDF parte dalla copia del server: se non è aggiornata, l'avviso di salvataggio è già in vista.
  if (save.value !== 'saved') return
  await attempt(() => downloadPdf(`/api/v1/programs/${props.program.id}/pdf`, slugify(state.value.name) || 'scheda'))
}

/* Testata e striscia dei giorni restano in vista: la loro altezza cambia con la larghezza della finestra. */
const bar = useTemplateRef<HTMLElement>('bar')
const strip = useTemplateRef<HTMLElement>('strip')
const { height: barHeight } = useElementSize(bar, undefined, { box: 'border-box' })
const { height: stripHeight } = useElementSize(strip, undefined, { box: 'border-box' })
function jump(day: Day) {
  lastDay.value = day.id
  grid.value?.querySelector(`[data-day="${day.id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

/* Settimane */
const week = ref(1)
const weeks = computed(() => weekCount(days.value))
watchEffect(() => { if (week.value > weeks.value) week.value = weeks.value })
const shown = computed(() => days.value.filter(d => d.week === week.value))

/** Ciò che il coach sa del cliente, ricordato mentre scrive. Avvisa, non impedisce. */
const describeTechnique = useTechnique()
const flag = (e: { id: string, name: string, equipment: string } | undefined): string | undefined => {
  if (!e) return
  const limit = limitFor(e, props.program.limits)
  if (limit?.avoid) return t('editor.flag.avoid')
  if (limit) return t('editor.flag.area', { areas: limit.areas.map(a => t(`area.${a}`).toLowerCase()).join(', ') })
  return hasEquipment(e.equipment, props.program.person) ? undefined : t('editor.flag.equipment', { name: e.equipment })
}
const owned = computed(() => props.program.person?.equipment.length ? (e: LibraryExercise) => hasEquipment(e.equipment, props.program.person) : undefined)

/* Riga attiva e selezione */
const activeId = ref<string>()
const selected = ref(new Set<string>())
const anchor = ref<string>()
const order = computed(() => shown.value.flatMap(daySlots).map(s => s.id))
const active = computed(() => shown.value.flatMap(daySlots).find(s => s.id === activeId.value))
const activeDay = computed(() => shown.value.findIndex(d => daySlots(d).some(s => s.id === activeId.value)))
useState('nav-section').value = props.program.clientId ? '/clienti' : '/schede'
useRootTone(() => activeDay.value < 0 ? 0 : activeDay.value)
watch(order, (ids) => { if ([...selected.value].some(id => !ids.includes(id))) selected.value = new Set([...selected.value].filter(id => ids.includes(id))) })
/** Le azioni valgono per la selezione se la riga attiva ne fa parte, altrimenti per la sola riga attiva. */
const selection = () => order.value.filter(id => selected.value.has(id))
const targets = (slotId = activeId.value): string[] => slotId === undefined || selected.value.has(slotId) ? selection() : [slotId]
function toggle(id: string, range = false) {
  const next = new Set(range ? [] : selected.value)
  if (range) {
    const [a, b] = [order.value.indexOf(anchor.value ?? id), order.value.indexOf(id)].sort((x, y) => x - y) as [number, number]
    for (const x of order.value.slice(Math.max(0, a), b + 1)) next.add(x)
  }
  else {
    if (!next.delete(id)) next.add(id)
    anchor.value = id
  }
  selected.value = next
}

/* Modifiche */
const change = (next: Days) => editor.commit({ days: next })
const patch = (slotId: string, value: SlotPatch) => { change(updateSlots(days.value, targets(slotId), value)); return true }
const effortUnit = useState<'rir' | 'rpe'>('effort-unit', () => days.value.flatMap(daySlots).some(s => s.rpe !== undefined) ? 'rpe' : 'rir')
const cells = {
  // Nella cella delle serie si può scrivere tutto insieme: "4x8-10 80".
  sets: (s: Slot) => (v: string) => { const all = parseQuickAdd(`x ${v.trim()}`).patch; if (all.target) return patch(s.id, all); const n = Number(v.trim()); return /^\d+$/.test(v.trim()) && n >= 1 && n <= 20 && patch(s.id, { sets: n }) },
  reps: (s: Slot) => (v: string) => { const target = parseTarget(v); return !!target && !(s.test && ![1, 3, 5].includes(target.max)) && patch(s.id, s.test ? { target: { min: target.max, max: target.max }, test: target.max as 1 | 3 | 5 } : { target }) },
  load: (s: Slot) => (v: string) => {
    const parsed = parseLoad(v)
    // Un carico scritto a mano chiude il test: i tentativi li propone l'app.
    return !!parsed && patch(s.id, { ...parsed, ...(v.trim() ? { test: undefined } : {}), ...(parsed.percent ? { progression: undefined } : {}) })
  },
  effort: (s: Slot) => (v: string) => {
    if (!v.trim()) return patch(s.id, { rir: undefined, rpe: undefined })
    const parsed = parseEffort(v, effortUnit.value)
    return !!parsed && patch(s.id, parsed)
  },
  tempo: (s: Slot) => (v: string) => v.trim().length <= 20 && patch(s.id, { tempo: v.trim() || undefined }),
  note: (s: Slot) => (v: string) => v.length <= 1000 && patch(s.id, { note: v.trim() || undefined }),
  rest: (s: Slot) => (v: string) => { const seconds = parseRest(v); if (seconds === null) return false; change(updateRest(days.value, targets(s.id), seconds)); return true },
}
const problems = ref(new Set<string>())
function setProblem(key: string, bad: boolean) {
  if (bad === problems.value.has(key)) return
  const next = new Set(problems.value)
  if (bad) next.add(key)
  else next.delete(key)
  problems.value = next
}

const grid = useTemplateRef<HTMLElement>('grid')
const focusCell = (row: string, col = 'sets') => nextTick(() => (grid.value?.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${col}"]`) ?? grid.value?.querySelector<HTMLElement>(`[data-row="${row}"][data-col="sets"]`))?.focus())
function add(day: Day, exercise: LibraryExercise, value: SlotPatch) {
  const added = addSlot(days.value, day.id, exercise.id, undefined, value)
  change(added.days)
}
/* Aggiunta con un tocco, dalla libreria accanto. Va nel giorno su cui si stava lavorando. */
const side = ref<'library' | 'blocks' | 'details'>('library')
const browsing = ref(false)
const lastDay = ref<string>()
const targetDay = computed({ get: () => (shown.value.find(d => d.id === lastDay.value) ?? shown.value.find(d => !d.blocks.length) ?? shown.value[0])?.id, set: (v) => { lastDay.value = v } })
function newDay() {
  const next = addDay(days.value, week.value)
  change(next)
  lastDay.value = next.findLast(d => d.week === week.value)!.id
}
function addFromLibrary(exercise: LibraryExercise) {
  if (!targetDay.value) newDay()
  const day = days.value.find(d => d.id === targetDay.value)!
  const added = addSlot(days.value, day.id, exercise.id)
  change(added.days)
  void nextTick(() => grid.value?.querySelector(`[data-row="${added.slotId}"]`)?.scrollIntoView({ block: 'nearest' }))
}
/* Blocchi pronti */
const { data: savedBlocks, refresh: refreshBlocks } = useFetch<SavedBlock[]>('/api/v1/blocks', { key: 'blocks', default: () => [] })
const blockName = ref('')
const naming = ref(false)
const nameOf = (exerciseId: string) => byId.value.get(exerciseId)?.name ?? t('editor.unknown')
const saveBlock = () => attempt(async () => {
  await $fetch('/api/v1/blocks', { method: 'POST', body: { name: blockName.value.trim(), blocks: pickBlocks(days.value, selection()) } })
  await refreshBlocks()
  naming.value = false
  selected.value = new Set()
  toast.add({ title: t('blocks.saved'), icon: 'i-lucide-bookmark-check' })
})
const removeBlock = (b: SavedBlock) => attempt(async () => { await $fetch(`/api/v1/blocks/${b.id}` as string, { method: 'DELETE' }); await refreshBlocks() })
function addSaved(b: SavedBlock) {
  if (!targetDay.value) newDay()
  const added = insertBlocks(days.value, b.blocks, targetDay.value!)
  change(added.days)
  void nextTick(() => grid.value?.querySelector(`[data-row="${added.slotIds[0]}"]`)?.scrollIntoView({ block: 'nearest' }))
}
const usedIn = computed(() => new Set(days.value.find(d => d.id === targetDay.value)?.blocks.flatMap(b => b.slots).map(s => s.exerciseId)))

/* Carichi: l'ultimo usato dal cliente è un suggerimento, e un tocco li compila tutti. */
const lastLoad = (exerciseId: string) => { const last = props.program.last[exerciseId]; return last && byId.value.get(exerciseId)?.loaded !== false ? bestSet(last.sets)?.weightKg ?? undefined : undefined }
const fillable = computed(() => emptyLoads(days.value, week.value, lastLoad).length)
const hasLoads = computed(() => shown.value.flatMap(daySlots).some(s => s.load !== undefined || s.percent !== undefined))

/* Percentuali: i chili si leggono sotto la cella, calcolati sul massimale del cliente. */
const describeCircuit = useCircuit()
const maxes = ref(props.program.maxes)
const share = (v: number) => `${new Intl.NumberFormat(language.value, { maximumFractionDigits: 1 }).format(v)}%`
const loadText = (s: Slot) => s.test ? t('max.testShort') : s.percent !== undefined ? share(s.percent) : s.load ? decimal(s.load) : ''
const percentKg = (s: Slot) => {
  const max = maxes.value[s.exerciseId]
  return s.percent !== undefined && max ? `${decimal(percentLoad(s.percent, max, byId.value.get(s.exerciseId)?.step ?? '2.5'))} kg` : undefined
}
const unknownMaxes = computed(() => props.program.clientId ? missingMaxes(days.value, id => maxes.value[id]) : [])
const maxRow = (id: string) => {
  const last = props.program.last[id]
  const estimate = last && bestEstimate(last.sets.map(s => ({ ...s })))
  return { id, name: nameOf(id), value: maxes.value[id], estimate: estimate === undefined ? undefined : String(estimate) }
}
const maxRows = ref<ReturnType<typeof maxRow>[]>([])
const writingMax = ref(false)
function writeMax(ids: string[]) { maxRows.value = ids.map(maxRow); writingMax.value = true }
const scheming = ref(false)
function planned(next: Days, n: number) {
  change(next)
  toast.add({ title: t('scheme.done', { n }, n), icon: 'i-lucide-circle-check' })
}
const setTimer = (blockId: string, timer: Circuit | undefined, rounds: number) => change(setCircuit(days.value, blockId, timer, rounds, id => byId.value.get(id)?.measure === 'seconds'))

/** Sforzo, tempo e note restano nascosti finché non servono. Se la scheda li usa, si vedono sempre. */
const wantsMore = ref(false)
const usesMore = computed(() => days.value.flatMap(daySlots).some(s => s.rir !== undefined || s.rpe !== undefined || s.tempo || s.note))
const more = computed(() => wantsMore.value || usesMore.value)
const replacing = ref<string>()
function replace(exercise: LibraryExercise, value: SlotPatch) {
  const id = replacing.value!
  replacing.value = undefined
  patch(id, { ...value, exerciseId: exercise.id })
  void focusCell(id)
}
function duplicate(ids: string[]) {
  const day = days.value.find(d => daySlots(d).some(s => s.id === ids.at(-1)))
  if (!day) return
  const result = insertBlocks(days.value, pickBlocks(days.value, ids), day.id, ids.at(-1))
  change(result.days)
  selected.value = ids.length > 1 ? new Set(result.slotIds) : new Set()
  void focusCell(result.slotIds[0]!)
}
function remove(ids: string[]) {
  const next = order.value.find((id, i) => i > order.value.indexOf(ids.at(-1)!) && !ids.includes(id)) ?? order.value.findLast(id => !ids.includes(id))
  change(removeSlots(days.value, ids))
  selected.value = new Set()
  if (next) void focusCell(next)
}
function nudge(direction: 1 | -1) {
  const ids = targets()
  const col = (document.activeElement as HTMLElement | null)?.dataset.col
  change(nudgeSlots(days.value, ids, direction))
  if (activeId.value) void focusCell(activeId.value, col)
}

/* Tastiera: le celle si comportano come in un foglio di calcolo. */
function onGridKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement
  const { row, col } = el.dataset
  const mod = e.ctrlKey || e.metaKey
  const arrow = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
  const done = () => { e.preventDefault(); e.stopPropagation() }
  // Conferma la cella prima di agire sulla riga, altrimenti la modifica andrebbe persa.
  const commitCell = () => { if (el instanceof HTMLInputElement && el.dataset.dirty) el.dispatchEvent(new Event('change')) }
  if (e.key === 'Escape' && selected.value.size) { selected.value = new Set(); return done() }
  if (!row) {
    if (arrow === -1 && col === 'add' && !(el as HTMLInputElement).value) {
      const day = days.value.find(d => d.id === el.closest<HTMLElement>('[data-day]')?.dataset.day)
      const last = day && daySlots(day).at(-1)
      if (last) { void focusCell(last.id); done() }
    }
    return
  }
  if (e.altKey && arrow) { commitCell(); nudge(arrow); return done() }
  if (mod && e.key.toLowerCase() === 'd') { commitCell(); duplicate(targets(row)); return done() }
  if (mod && e.key.toLowerCase() === 'g') {
    commitCell()
    change((e.shiftKey ? ungroupSlots : groupSlots)(days.value, targets(row)))
    void focusCell(row, col)
    return done()
  }
  if ((mod && e.key === 'Backspace') || (e.key === 'Delete' && selected.value.has(row))) { remove(targets(row)); return done() }
  if (e.shiftKey && e.key === ' ') { toggle(row); return done() }
  if (e.shiftKey && arrow) {
    const next = order.value[order.value.indexOf(row) + arrow]
    if (next) {
      if (!selected.value.size) anchor.value = row
      toggle(next, true)
      void focusCell(next, col)
    }
    return done()
  }
  const vertical = arrow || (e.key === 'Enter' && el instanceof HTMLInputElement ? (e.shiftKey ? -1 : 1) : 0)
  if (vertical && !mod) {
    const day = days.value.find(d => daySlots(d).some(s => s.id === row))!
    // Le righe senza questa colonna si saltano: chi scrive carichi non deve finire nelle serie.
    const column = [...grid.value!.querySelectorAll<HTMLElement>(`[data-row][data-col="${col}"]`)]
    const next = column[column.indexOf(el) + vertical]
    const sameDay = next && daySlots(day).some(s => s.id === next.dataset.row)
    // Finito il giorno si arriva all'aggiunta di un esercizio.
    if (vertical === 1 && !sameDay) grid.value?.querySelector<HTMLElement>(`[data-day="${day.id}"] [data-col="add"]`)?.focus()
    else next?.focus()
    return done()
  }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !mod && !e.shiftKey) {
    const forward = e.key === 'ArrowRight'
    if (el instanceof HTMLInputElement) {
      const all = el.selectionStart === 0 && el.selectionEnd === el.value.length
      if (!all && (forward ? el.selectionStart !== el.value.length : el.selectionEnd !== 0)) return
    }
    const line = [...grid.value!.querySelectorAll<HTMLElement>(`[data-row="${row}"][data-col]`)]
    const next = line[line.indexOf(el) + (forward ? 1 : -1)]
    if (next) { next.focus(); done() }
  }
}
function onWindowKey(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || document.querySelector('[role="dialog"]')) return
  const key = e.key.toLowerCase()
  // In una cella modificata a metà, Ctrl Z annulla prima la scrittura.
  const writing = document.activeElement as HTMLElement | null
  const native = writing?.dataset.dirty !== undefined || writing instanceof HTMLTextAreaElement || (writing?.dataset.col === 'add' && !!(writing as HTMLInputElement).value)
  if ((key === 'z' && !e.shiftKey) && !native) editor.undo()
  else if ((key === 'y' || (key === 'z' && e.shiftKey)) && !native) editor.redo()
  else if (key === 's') void editor.flush()
  else return
  e.preventDefault()
}

/* Copia e incolla usano gli appunti del sistema: funzionano anche tra schede diverse. */
const CLIPBOARD = 'buildup-clipboard'
const plainText = (blocks: Block[]) => blocks.flatMap(b => b.slots).map(s => `${byId.value.get(s.exerciseId)?.name ?? ''} ${s.sets}x${formatTarget(s.target)}${s.percent ? ` ${s.percent}%` : s.load ? ` ${s.load} kg` : ''}`).join('\n')
function onCopy(e: ClipboardEvent, cut = false) {
  if (!selected.value.size || document.querySelector('[role="dialog"]')) return
  const ids = selection()
  const blocks = pickBlocks(days.value, ids)
  const text = plainText(blocks)
  e.clipboardData?.setData('text/plain', text)
  localStorage.setItem(CLIPBOARD, JSON.stringify({ text, blocks }))
  e.preventDefault()
  if (cut) remove(ids)
  else toast.add({ title: t('editor.copied', { n: ids.length }, ids.length), icon: 'i-lucide-copy', duration: 2000 })
}
function onPaste(e: ClipboardEvent) {
  if (document.querySelector('[role="dialog"]')) return
  const text = e.clipboardData?.getData('text/plain').replace(/\r\n/g, '\n')
  const stored = JSON.parse(localStorage.getItem(CLIPBOARD) ?? 'null') as { text: string, blocks: Block[] } | null
  if (!stored || stored.text !== text) return
  const holder = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-day]')?.dataset.day
  const dayId = holder ?? shown.value.at(-1)?.id
  if (!dayId) return
  const after = (document.activeElement as HTMLElement | null)?.dataset.row
  const result = insertBlocks(days.value, stored.blocks, dayId, after)
  change(result.days)
  selected.value = new Set(result.slotIds)
  void focusCell(result.slotIds[0]!)
  e.preventDefault()
}

/* Trascinamento */
const dragging = ref<string[]>([])
const drop = ref<{ dayId: string, before: string | null }>()
function onDragStart(e: DragEvent, slotId: string) {
  dragging.value = targets(slotId)
  e.dataTransfer!.effectAllowed = 'move'
  e.dataTransfer!.setData('text/plain', '')
}
function onDragOver(e: DragEvent, day: Day, index: number) {
  if (!dragging.value.length) return
  e.preventDefault()
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const at = index + (e.clientY > box.top + box.height / 2 ? 1 : 0)
  drop.value = { dayId: day.id, before: day.blocks[at]?.id ?? null }
}
function onDrop() {
  if (drop.value && dragging.value.length) change(moveSlots(days.value, dragging.value, drop.value.dayId, drop.value.before))
  dragging.value = []
  drop.value = undefined
}

/* Menu */
const rowMenu = (slot: Slot, block: Block) => {
  const ids = () => targets(slot.id)
  return [[
    { label: t('editor.replace'), icon: 'i-lucide-replace', onSelect: () => { replacing.value = slot.id } },
    { label: t('editor.duplicate'), icon: 'i-lucide-copy-plus', kbds: ['Ctrl', 'D'], onSelect: () => duplicate(ids()) },
    { label: t('action.moveUp'), icon: 'i-lucide-arrow-up', kbds: ['Alt', '↑'], onSelect: () => change(nudgeSlots(days.value, ids(), -1)) },
    { label: t('action.moveDown'), icon: 'i-lucide-arrow-down', kbds: ['Alt', '↓'], onSelect: () => change(nudgeSlots(days.value, ids(), 1)) },
    block.slots.length > 1
      ? { label: t('editor.ungroup'), icon: 'i-lucide-ungroup', onSelect: () => change(ungroupSlots(days.value, ids())) }
      : { label: t('editor.group'), icon: 'i-lucide-group', kbds: ['Ctrl', 'G'], onSelect: () => change(groupSlots(days.value, ids())) },
    { label: t('editor.details'), icon: 'i-lucide-panel-right', onSelect: () => { activeId.value = slot.id; panel.value = true }, class: 'xl:hidden' },
  ], [{ label: t('editor.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => remove(ids()) }]]
}
const dayMenu = (day: Day) => [[
  { label: t('editor.duplicateDay'), icon: 'i-lucide-copy-plus', onSelect: () => change(duplicateDay(days.value, day.id)) },
  { label: t('action.moveUp'), icon: 'i-lucide-arrow-up', disabled: shown.value[0]?.id === day.id, onSelect: () => change(moveDay(days.value, day.id, -1)) },
  { label: t('action.moveDown'), icon: 'i-lucide-arrow-down', disabled: shown.value.at(-1)?.id === day.id, onSelect: () => change(moveDay(days.value, day.id, 1)) },
], [{ label: t('editor.removeDay'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => change(removeDay(days.value, day.id)) }]]
const weekMenu = computed(() => [[
  { label: t('scheme.menu', { n: week.value }), icon: 'i-lucide-chart-no-axes-column-increasing', disabled: !shown.value.some(d => d.blocks.length), onSelect: () => { scheming.value = true } },
  { label: t('editor.duplicateWeek', { n: week.value }), icon: 'i-lucide-copy-plus', disabled: !shown.value.length || weeks.value >= 52, onSelect: () => { change(duplicateWeek(days.value, week.value)); week.value++ } },
  { label: t('editor.raiseWeek', { n: week.value }), icon: 'i-lucide-trending-up', disabled: !hasLoads.value || weeks.value >= 52, onSelect: () => { change(raiseLoads(duplicateWeek(days.value, week.value), week.value + 1, id => byId.value.get(id)?.step)); week.value++ } },
  { label: t('editor.lightWeek', { n: week.value }), icon: 'i-lucide-feather', disabled: !shown.value.length || weeks.value >= 52, onSelect: () => { change(lightenWeek(duplicateWeek(days.value, week.value), week.value + 1, id => byId.value.get(id)?.step)); week.value++ } },
  { label: t('editor.emptyWeek'), icon: 'i-lucide-plus', disabled: weeks.value >= 52, onSelect: () => { change(addDay(days.value, weeks.value + 1)); week.value = weeks.value } },
], [{ label: t('editor.removeWeek', { n: week.value }), icon: 'i-lucide-trash-2', color: 'error' as const, disabled: weeks.value === 1, onSelect: () => change(removeWeek(days.value, week.value)) }]])

/* Pubblicazione e uscita */
const missing = computed(() => {
  if (!days.value.length) return t('editor.needDay')
  const empty = days.value.find(d => !d.blocks.length)
  if (empty) return t('editor.emptyDay', { day: empty.name, week: empty.week })
  const unnamed = days.value.find(d => !d.name.trim())
  return unnamed ? t('editor.unnamedDay', { week: unnamed.week }) : problems.value.size ? t('editor.fixCells') : undefined
})
const isPublished = computed(() => editor.publishedRev.value === editor.rev.value && !['saving', 'offline'].includes(save.value))
const unpublished = computed(() => !!props.program.clientId && editor.publishedRev.value !== null && !isPublished.value)
const publishing = ref(false)
async function publish() {
  if (missing.value) { toast.add({ title: missing.value, color: 'error', icon: 'i-lucide-triangle-alert' }); return }
  publishing.value = true
  try { if (await editor.publish()) toast.add({ title: t('editor.publishedTo', { name: props.program.clientName }), icon: 'i-lucide-circle-check' }) }
  catch (e) { show(e) }
  finally { publishing.value = false }
}
async function copyAs(clientId: string | null, name: string) {
  await editor.flush()
  await attempt(async () => {
    await $fetch('/api/v1/programs', { method: 'POST', body: { name, clientId, copyOf: props.program.id } })
    toast.add({ title: t('editor.templateSaved'), icon: 'i-lucide-circle-check' })
  })
}
/** In caso di conflitto il lavoro locale diventa una scheda nuova: non si perde nessuna delle due. */
const rescue = () => attempt(async () => {
  const name = `${state.value.name} ${t('editor.copySuffix')}`
  const { id } = await $fetch<{ id: string }>('/api/v1/programs', { method: 'POST', body: { name, clientId: props.program.clientId } })
  await $fetch(`/api/v1/programs/${id}/draft` as string, { method: 'PUT', body: { baseRev: 1, draft: { name, days: days.value }, endsOn: state.value.endsOn } })
  editor.close()
  leaving = true
  await navigateTo(`/schede/${id}`)
})
let leaving = false
onBeforeRouteLeave(async () => {
  if (leaving || !editor.isDirty()) return
  await Promise.race([editor.flush(), new Promise(r => setTimeout(r, 3000))])

  return !editor.isDirty() || window.confirm(t('editor.leave'))
})
const onUnload = (e: BeforeUnloadEvent) => { if (editor.isDirty()) e.preventDefault() }
const onCut = (e: ClipboardEvent) => onCopy(e, true)
const listeners = [['keydown', onWindowKey], ['copy', onCopy], ['cut', onCut], ['paste', onPaste], ['beforeunload', onUnload]] as [string, EventListener][]
onMounted(() => { for (const [name, fn] of listeners) window.addEventListener(name, fn) })
onBeforeUnmount(() => { for (const [name, fn] of listeners) window.removeEventListener(name, fn); editor.close() })

function onFocus(e: FocusEvent) {
  const el = e.target as HTMLElement
  lastDay.value = el.closest<HTMLElement>('[data-day]')?.dataset.day ?? lastDay.value
  if (!el.dataset.row) return
  activeId.value = el.dataset.row
  side.value = 'details'
}
const panel = ref(false)
const help = ref(false)
const assigning = ref(false)
const applying = ref(false)
async function apply() { await editor.flush(); if (save.value === 'saved') applying.value = true }
const letter = (i: number) => String.fromCharCode(65 + i % 26)
const code = (block: Block, blockIndex: number, slotIndex: number) => block.slots.length > 1 ? `${letter(blockIndex)}${slotIndex + 1}` : letter(blockIndex)
const lastText = (exerciseId: string) => {
  const last = props.program.last[exerciseId]
  return last && t('editor.last', { sets: setsText(last.sets), when: relative(last.startedAt) })
}
const cols = computed(() => more.value
  ? '@min-[54rem]:grid-cols-[2.25rem_minmax(9rem,1.5fr)_3.25rem_4.5rem_5rem_5.25rem_4.5rem_4.75rem_minmax(6rem,1fr)_2.25rem]'
  : '@min-[40rem]:grid-cols-[2.25rem_minmax(11rem,1fr)_4.5rem_6rem_6.5rem_5.5rem_2.25rem]')
const base = computed(() => more.value ? 'grid-cols-[2.25rem_repeat(3,minmax(0,1fr))_2.25rem] @min-[34rem]:grid-cols-[2.25rem_repeat(6,minmax(0,1fr))_2.25rem]' : 'grid-cols-[2.25rem_repeat(4,minmax(0,1fr))_2.25rem]')
const shortcuts = computed(() => ([
  ['↑ ↓ ← →', 'move'], ['Enter', 'enter'], ['Shift ↑ ↓', 'extend'], ['Shift Spazio', 'select'], ['Alt ↑ ↓', 'nudge'], ['Ctrl C / X / V', 'clipboard'], ['Ctrl D', 'duplicate'],
  ['Ctrl G', 'group'], ['Ctrl Shift G', 'ungroup'], ['Ctrl Backspace', 'remove'], ['Ctrl Z', 'undo'], ['Ctrl Shift Z', 'redo'], ['Ctrl K', 'command'],
] as const).map(([keys, id]) => ({ keys, text: t(`shortcut.${id}`) })))
</script>

<template>
  <div class="tone-halo min-h-dvh" :style="{ '--bar': `${barHeight}px`, '--head': `${barHeight + stripHeight}px` }">
    <header ref="bar" class="sticky top-0 z-20 bg-(--ui-bg) border-b border-default px-4 md:px-6 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
      <UButton :to="program.clientId ? `/clienti/${program.clientId}` : '/schede'" variant="ghost" color="neutral" icon="i-lucide-arrow-left" :aria-label="t('editor.back')" class="-ml-2" />
      <div class="min-w-0 flex-1 basis-56">
        <input :value="state.name" :aria-label="t('editor.name')" maxlength="120" class="w-full bg-transparent font-bold text-lg text-highlighted truncate rounded-md px-1 -mx-1 hover:bg-muted" @change="editor.commit({ name: ($event.target as HTMLInputElement).value.trim() || state.name })" @keydown.enter="($event.target as HTMLInputElement).blur()">
        <p class="flex flex-wrap items-center gap-x-3 text-sm text-muted">
          <NuxtLink v-if="program.clientId" :to="`/clienti/${program.clientId}`" class="hover:underline underline-offset-4">{{ program.clientName }}</NuxtLink><span v-else>{{ t('editor.template') }}</span>
          <SaveStatus :state="save === 'saved' ? 'saved' : save === 'saving' ? 'saving' : 'error'" :label="t(`save.${save}`)" />
          <span v-if="unpublished && save === 'saved'" class="font-medium text-(--selected-text)">{{ t('editor.unpublished', { name: program.clientName }) }}</span>
        </p>
      </div>
      <div class="flex items-center gap-1">
        <UTooltip :text="t('editor.undo')" :kbds="['Ctrl', 'Z']"><UButton variant="ghost" color="neutral" icon="i-lucide-undo-2" :disabled="!editor.canUndo.value" :aria-label="t('editor.undo')" @click="editor.undo()" /></UTooltip>
        <UTooltip :text="t('editor.redo')" :kbds="['Ctrl', 'Shift', 'Z']"><UButton variant="ghost" color="neutral" icon="i-lucide-redo-2" :disabled="!editor.canRedo.value" :aria-label="t('editor.redo')" @click="editor.redo()" /></UTooltip>
        <UButton variant="ghost" color="neutral" icon="i-lucide-keyboard" class="max-md:hidden" :aria-label="t('editor.shortcuts')" @click="help = true" />
        <UTooltip :text="t('editor.pdf')"><UButton variant="ghost" color="neutral" icon="i-lucide-file-down" :aria-label="t('editor.pdf')" loading-auto @click="pdf" /></UTooltip>
        <UButton v-if="program.clientId" variant="ghost" color="neutral" icon="i-lucide-bookmark-plus" class="max-lg:hidden" @click="copyAs(null, state.name)">{{ t('editor.saveTemplate') }}</UButton>
        <UButton v-if="program.clientId" :loading="publishing" :disabled="isPublished" :icon="isPublished ? 'i-lucide-check' : 'i-lucide-send'" :variant="isPublished ? 'soft' : 'solid'" :color="isPublished ? 'neutral' : 'primary'" class="ml-1 disabled:opacity-100" @click="publish">{{ t(isPublished ? 'program.published' : 'editor.publish') }}</UButton>
        <UButton v-if="!program.clientId" variant="ghost" color="neutral" icon="i-lucide-users" @click="apply"><span class="max-md:hidden">{{ t('apply.short') }}</span></UButton>
        <UButton v-if="!program.clientId" class="ml-1" @click="assigning = true">{{ t('templates.assignAction') }}</UButton>
      </div>
    </header>

    <div v-if="save === 'conflict'" role="alert" class="bg-(--rest) text-(--rest-text) px-4 md:px-6 py-3 flex flex-wrap items-center gap-3">
      <p class="flex-1 min-w-64 font-medium">{{ t('editor.conflict') }}</p>
      <UButton color="neutral" class="bg-(--rest-text) text-white hover:bg-(--rest-text)/85" @click="rescue">{{ t('editor.keepMine') }}</UButton>
      <UButton color="neutral" variant="outline" class="ring-(--rest-text) text-(--rest-text) hover:bg-black/10" @click="editor.close(); emit('reload')">{{ t('editor.useOther') }}</UButton>
    </div>

    <nav v-if="shown.length" ref="strip" :aria-label="t('editor.days')" class="md:sticky md:top-(--bar) z-10 bg-(--ui-bg) border-b border-default">
      <ul class="flex gap-1.5 overflow-x-auto px-4 md:px-6 py-2 [scrollbar-width:thin]">
        <li v-for="(day, di) in shown" :key="day.id" :data-tone="di % 5" class="shrink-0">
          <button type="button" :aria-current="targetDay === day.id ? 'true' : undefined" class="flex items-center gap-2.5 h-12 pl-2 pr-4 rounded-full text-left transition-colors duration-100" :class="targetDay === day.id ? 'tone-button text-white' : 'bg-(--ui-bg-muted) text-highlighted hover:bg-(--selected)'" @click="jump(day)">
            <span class="num grid place-items-center size-8 shrink-0 rounded-full font-bold" :class="targetDay === day.id ? 'bg-white text-(--tone-deep)' : 'bg-(--tone) text-white'">{{ di + 1 }}</span>
            <span class="leading-tight"><span class="block max-w-52 truncate font-semibold">{{ day.name }}</span><span class="num block text-[0.8125rem]">{{ t('editor.exerciseCount', daySlots(day).length) }}<template v-if="day.blocks.length">, {{ t('editor.minutes', { n: estimateMinutes(day.blocks) }) }}</template></span></span>
          </button>
        </li>
      </ul>
    </nav>

    <div class="xl:grid xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div ref="grid" class="@container px-4 md:px-6 pt-4 pb-40 min-w-0" @keydown="onGridKey" @focusin="onFocus">
        <div class="flex flex-wrap items-center gap-x-3 sm:gap-x-6 gap-y-2 mb-4">
          <div class="flex items-center gap-1 min-w-0">
            <span class="text-sm text-muted mr-1">{{ t('editor.week') }}</span>
            <button v-for="n in weeks" :key="n" type="button" :aria-pressed="n === week" :aria-label="t('editor.weekN', { n })" class="num min-w-9 h-9 px-2 rounded-full font-semibold transition-colors duration-100" :class="n === week ? 'tone-button text-white' : 'text-toned hover:bg-muted'" @click="week = n; selected = new Set()">{{ n }}</button>
            <UDropdownMenu :items="weekMenu"><UButton variant="ghost" color="neutral" icon="i-lucide-ellipsis" :aria-label="t('editor.weekMenu')" /></UDropdownMenu>
          </div>
          <label v-if="program.clientId" class="flex items-center gap-2 text-sm text-muted">{{ t('editor.endsOn') }}
            <input type="date" :value="state.endsOn ?? ''" class="h-9 px-2 rounded-md bg-transparent text-highlighted hover:bg-muted" @change="editor.commit({ endsOn: ($event.target as HTMLInputElement).value || null })">
          </label>
          <UButton v-if="unknownMaxes.length" size="sm" variant="soft" icon="i-lucide-weight" @click="writeMax(unknownMaxes)">{{ t('max.askMissing', { n: unknownMaxes.length }, unknownMaxes.length) }}</UButton>
          <UButton v-if="fillable" size="sm" variant="soft" icon="i-lucide-wand-sparkles" @click="change(fillLoads(days, week, lastLoad))">{{ t('editor.fillLoads', { n: fillable }, fillable) }}</UButton>
          <label class="flex items-center gap-2 text-sm text-toned sm:ml-auto"><USwitch :model-value="more" :disabled="usesMore" @update:model-value="wantsMore = $event" />{{ t('editor.more') }}</label>
          <div v-if="more" role="group" :aria-label="t('editor.effort')" class="flex items-center text-sm">
            <span class="text-muted mr-2">{{ t('editor.effort') }}</span>
            <button v-for="u in ['rir', 'rpe'] as const" :key="u" type="button" :aria-pressed="effortUnit === u" class="h-8 px-3 rounded-full font-semibold uppercase" :class="effortUnit === u ? 'bg-(--selected) text-(--selected-text)' : 'text-muted hover:bg-muted'" @click="effortUnit = u">{{ u }}</button>
          </div>
        </div>

        <EmptyState v-if="!shown.length" :title="t('editor.emptyTitle')" :text="t('editor.emptyText')" />

        <section v-for="(day, di) in shown" :key="day.id" :data-tone="di % 5" :data-day="day.id" class="mb-7 text-(--ui-text) scroll-mt-[calc(var(--head)+0.75rem)]" :aria-label="day.name">
          <div class="tone-button text-white rounded-xl flex items-center gap-3 pl-3 pr-1.5 min-h-12">
            <input :value="day.name" :aria-label="t('editor.dayName', { n: di + 1 })" maxlength="80" class="min-w-0 flex-1 bg-transparent font-bold text-[1.0625rem] rounded-md px-1 h-9 focus-visible:outline-white" @change="change(updateDay(days, day.id, { name: ($event.target as HTMLInputElement).value.trim() || day.name }))" @keydown.enter="($event.target as HTMLInputElement).blur()">
            <p v-if="day.blocks.length" class="num text-sm font-medium shrink-0"><span class="max-sm:hidden">{{ t('editor.setCount', { n: daySlots(day).reduce((n, s) => n + s.sets, 0) }) }}, </span>{{ t('editor.minutes', { n: estimateMinutes(day.blocks) }) }}</p>
            <UDropdownMenu :items="dayMenu(day)"><UButton variant="ghost" icon="i-lucide-ellipsis" class="text-white hover:bg-white/15 focus-visible:outline-white" :aria-label="t('editor.dayMenu', { name: day.name })" /></UDropdownMenu>
          </div>

          <div v-if="day.blocks.length" aria-hidden="true" class="hidden gap-x-1 px-1 pt-2 pb-1 text-xs font-medium text-muted" :class="[cols, more ? '@min-[54rem]:grid' : '@min-[40rem]:grid']">
            <span /><span class="px-2">{{ t('editor.exercise') }}</span><span class="text-center">{{ t('editor.sets') }}</span><span class="text-center">{{ t('editor.reps') }}</span><span class="text-center">{{ t('editor.load') }}</span><span v-if="more" class="text-center">{{ t('editor.effort') }}</span><span class="text-center">{{ t('editor.rest') }}</span><span v-if="more" class="text-center">{{ t('editor.tempo') }}</span><span v-if="more" class="px-2">{{ t('editor.note') }}</span><span />
          </div>

          <div
            v-for="(block, bi) in day.blocks" :key="block.id" class="relative border-b border-default" :class="{ 'bg-(--selected)/45 rounded-lg my-1 border-transparent': block.slots.length > 1 || block.timer }"
            @dragover="onDragOver($event, day, bi)" @drop.prevent="onDrop"
          >
            <span v-if="drop?.dayId === day.id && drop.before === block.id" class="absolute inset-x-0 -top-0.5 h-1 rounded-full bg-(--ui-primary) z-10" />
            <p v-if="block.timer" class="num flex items-center gap-1.5 px-3 pt-1.5 text-sm font-semibold text-(--selected-text)"><UIcon name="i-lucide-timer" class="size-4 shrink-0" />{{ describeCircuit(block) }}</p>
            <p v-else-if="block.slots.length > 1" class="px-3 pt-1.5 text-xs font-semibold text-(--selected-text)">{{ t(block.slots.length > 2 ? 'editor.circuit' : 'editor.superset') }}</p>
            <div
              v-for="(slot, si) in block.slots" :key="slot.id" class="group/row grid gap-x-1 px-1 py-1 items-start rounded-lg"
              :class="[base, cols, selected.has(slot.id) ? 'bg-(--selected)' : activeId === slot.id ? 'bg-(--ui-bg-muted)/60' : '', { 'opacity-40': dragging.includes(slot.id) }]"
            >
              <button
                type="button" draggable="true" :data-row="slot.id" data-col="handle" :aria-pressed="selected.has(slot.id)" :aria-label="t('editor.selectRow', { name: byId.get(slot.exerciseId)?.name })"
                class="num h-9 rounded-md text-sm font-bold cursor-grab active:cursor-grabbing text-(--selected-text) hover:bg-(--selected)"
                @click="toggle(slot.id, $event.shiftKey)" @dragstart="onDragStart($event, slot.id)" @dragend="dragging = []; drop = undefined"
              >
                <UIcon v-if="selected.has(slot.id)" name="i-lucide-check" class="size-4 align-middle" /><template v-else>{{ code(block, bi, si) }}</template>
              </button>

              <div class="min-w-0" :class="more ? 'col-span-3 @min-[34rem]:col-span-6 @min-[54rem]:col-span-1' : 'col-span-4 @min-[40rem]:col-span-1'">
                <ExerciseInput v-if="replacing === slot.id" autofocus :flag="flag" :exercises="exercises" :label="t('editor.replace')" :placeholder="byId.get(slot.exerciseId)?.name ?? ''" @pick="replace" @created="refreshLibrary()" @cancel="replacing = undefined; focusCell(slot.id, 'exercise')" />
                <button v-else type="button" :data-row="slot.id" data-col="exercise" class="w-full text-left min-h-9 px-2 py-1.5 rounded-md hover:bg-(--ui-bg-muted)" :title="t('editor.replace')" @click="replacing = slot.id">
                  <span class="block font-semibold text-highlighted leading-snug">{{ byId.get(slot.exerciseId)?.name ?? t('editor.unknown') }}</span>
                  <span class="flex flex-wrap gap-x-3 text-[0.8125rem] leading-snug"><span v-if="lastText(slot.exerciseId)" class="num text-muted">{{ lastText(slot.exerciseId) }}</span>
                    <span v-if="slot.technique" class="num flex items-start gap-1 font-medium text-(--selected-text)"><UIcon name="i-lucide-zap" class="mt-0.5 size-3.5 shrink-0" />{{ describeTechnique(slot.technique) }}</span>
                    <span v-if="slot.percent !== undefined && unknownMaxes.includes(slot.exerciseId)" class="flex items-start gap-1 font-medium text-highlighted"><UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-3.5 shrink-0" />{{ t('max.missing') }}</span>
                    <span v-if="flag(byId.get(slot.exerciseId))" class="flex items-start gap-1 font-medium text-highlighted"><UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-3.5 shrink-0" />{{ flag(byId.get(slot.exerciseId)) }}</span></span>
                </button>
              </div>
              <UDropdownMenu :items="rowMenu(slot, block)" :class="more ? '@min-[54rem]:order-last' : '@min-[40rem]:order-last'"><UButton variant="ghost" color="neutral" icon="i-lucide-ellipsis" :aria-label="t('editor.rowMenu', { name: byId.get(slot.exerciseId)?.name })" /></UDropdownMenu>

              <EditCell :class="['col-start-2', more ? '@min-[54rem]:col-start-auto' : '@min-[40rem]:col-start-auto']" :wide="!more" :row="slot.id" col="sets" :label="t('editor.sets')" :value="String(slot.sets)" :commit="cells.sets(slot)" :invalid="t('invalid.sets')" align="center" numeric @problem="setProblem" />
              <EditCell :wide="!more" :row="slot.id" col="reps" :label="t(byId.get(slot.exerciseId)?.measure === 'seconds' ? 'editor.seconds' : 'editor.reps')" :value="formatTarget(slot.target)" :commit="cells.reps(slot)" :invalid="t('invalid.reps')" align="center" @problem="setProblem" />
              <EditCell v-if="byId.get(slot.exerciseId)?.loaded !== false" :wide="!more" :row="slot.id" col="load" :label="t('editor.load')" :value="loadText(slot)" :hint="percentKg(slot)" :commit="cells.load(slot)" :invalid="t('invalid.load')" :placeholder="lastLoad(slot.exerciseId) ? decimal(lastLoad(slot.exerciseId)!) : 'kg'" align="center" numeric @problem="setProblem" />
              <span v-else class="h-9 self-end px-2 flex items-center text-sm text-muted" :class="more ? '@min-[54rem]:self-start @min-[54rem]:justify-center' : '@min-[40rem]:self-start justify-center'">{{ t('editor.body') }}</span>
              <EditCell v-if="more" class="col-start-2 @min-[34rem]:col-start-auto" :row="slot.id" col="effort" :label="t('editor.effort')" :value="formatEffort(slot, language)" :commit="cells.effort(slot)" :invalid="t(`invalid.${effortUnit}`)" :placeholder="effortUnit.toUpperCase()" align="center" @problem="setProblem" />
              <EditCell v-if="si === block.slots.length - 1 && !block.timer" :wide="!more" :row="slot.id" col="rest" :label="t('editor.rest')" :value="formatClock(block.restSeconds)" :commit="cells.rest(slot)" :invalid="t('invalid.rest')" align="center" @problem="setProblem" />
              <span v-else class="h-9 self-end @min-[54rem]:self-start px-2 flex items-center @min-[54rem]:justify-center text-dimmed" :title="t('editor.noRest')">–</span>
              <EditCell v-if="more" :row="slot.id" col="tempo" :label="t('editor.tempo')" :value="slot.tempo ?? ''" :commit="cells.tempo(slot)" :invalid="t('invalid.tempo')" placeholder="3-1-1" align="center" @problem="setProblem" />
              <EditCell v-if="more" class="col-start-2 col-span-3 @min-[34rem]:col-span-6 @min-[34rem]:col-start-2 @min-[54rem]:!block @min-[54rem]:col-start-auto @min-[54rem]:col-span-1" :class="{ hidden: !slot.note && activeId !== slot.id }" :row="slot.id" col="note" :label="t('editor.note')" :value="slot.note ?? ''" :commit="cells.note(slot)" :invalid="t('invalid.note')" @problem="setProblem" />
            </div>
          </div>
          <div class="relative pt-1 pl-1" @dragover="onDragOver($event, day, day.blocks.length)" @drop.prevent="onDrop">
            <span v-if="drop?.dayId === day.id && drop.before === null" class="absolute inset-x-0 -top-0.5 h-1 rounded-full bg-(--ui-primary)" />
            <div class="flex items-center gap-2">
              <ExerciseInput class="flex-1" :flag="flag" :exercises="exercises" :label="t('editor.addTo', { day: day.name })" :placeholder="t('editor.addExercise')" @pick="(e, p) => add(day, e, p)" @created="refreshLibrary()" />
              <UButton class="xl:hidden" size="sm" variant="soft" icon="i-lucide-library" @click="lastDay = day.id; browsing = true">{{ t('editor.browse') }}</UButton>
            </div>
          </div>
        </section>
        <UButton variant="soft" icon="i-lucide-plus" @click="newDay">{{ t('editor.addDay') }}</UButton>
      </div>

      <aside class="hidden xl:block border-l border-default" :aria-label="t('editor.details')">
        <div class="sticky top-(--head) h-[calc(100dvh-var(--head))] flex flex-col p-4">
          <div role="group" :aria-label="t('editor.side')" class="mb-4 flex p-1 rounded-full bg-muted">
            <button v-for="s in ['library', 'blocks', 'details'] as const" :key="s" type="button" :aria-pressed="side === s" class="flex-1 min-h-9 rounded-full font-medium" :class="side === s ? 'tone-button text-white' : 'text-toned'" @click="side = s">{{ t(`editor.sides.${s}`) }}</button>
          </div>
          <ExercisePicker v-if="side === 'library'" v-model:day="targetDay" class="flex-1 min-h-0" :exercises="exercises" :days="shown" :used="usedIn" :flag="flag" :owned="owned" @pick="addFromLibrary" />
          <BlockPicker v-else-if="side === 'blocks'" v-model:day="targetDay" class="flex-1 min-h-0" :saved="savedBlocks" :days="shown" :name="nameOf" @pick="addSaved" @remove="removeBlock" />
          <EditorPanel v-else :flag="flag" class="flex-1 min-h-0 overflow-y-auto px-1" :slot-data="active" :exercises="exercises" :by-id="byId" :last="active && program.last[active.exerciseId]" :has-client="!!program.clientId" :days="shown" :goals="state.volume" :max="active && maxes[active.exerciseId]" @timer="setTimer" @goals="volume => editor.commit({ volume })" @max="active && writeMax([active.exerciseId])" @patch="p => active && patch(active.id, p)" @rule-all="when => change(ruleAll(days, when, x => { const e = byId.get(x); return e?.loaded ? e.step : undefined }))" />
        </div>
      </aside>
    </div>

    <div v-if="selected.size" role="toolbar" :aria-label="t('editor.selection')" class="fixed z-30 bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-0.5 rounded-full bg-(--ui-bg-elevated) ring ring-default shadow-xl shadow-black/20 pl-4 pr-1.5 h-12">
      <span class="num font-semibold text-highlighted text-sm whitespace-nowrap mr-2" role="status">{{ t('editor.selected', { n: selected.size }, selected.size) }}</span>
      <UButton variant="ghost" color="neutral" icon="i-lucide-copy-plus" :aria-label="t('editor.duplicate')" @click="duplicate(selection())" />
      <UButton variant="ghost" color="neutral" icon="i-lucide-group" :aria-label="t('editor.group')" @click="change(groupSlots(days, selection()))" />
      <UButton variant="ghost" color="neutral" icon="i-lucide-ungroup" :aria-label="t('editor.ungroup')" @click="change(ungroupSlots(days, selection()))" />
      <UTooltip :text="t('blocks.save')"><UButton variant="ghost" color="neutral" icon="i-lucide-bookmark-plus" :aria-label="t('blocks.save')" @click="blockName = ''; naming = true" /></UTooltip>
      <UButton variant="ghost" color="error" icon="i-lucide-trash-2" :aria-label="t('editor.remove')" @click="remove(selection())" />
      <UButton variant="ghost" color="neutral" icon="i-lucide-x" :aria-label="t('editor.clear')" @click="selected = new Set()" />
    </div>

    <USlideover v-model:open="browsing" side="right" :title="t('editor.browse')" :description="t('editor.browseText')">
      <template #body>
        <div role="group" :aria-label="t('editor.side')" class="mb-4 flex p-1 rounded-full bg-muted">
          <button v-for="s in ['library', 'blocks'] as const" :key="s" type="button" :aria-pressed="(side === 'blocks') === (s === 'blocks')" class="flex-1 min-h-11 rounded-full font-medium" :class="(side === 'blocks') === (s === 'blocks') ? 'tone-button text-white' : 'text-toned'" @click="side = s">{{ t(`editor.sides.${s}`) }}</button>
        </div>
        <BlockPicker v-if="side === 'blocks'" v-model:day="targetDay" :saved="savedBlocks" :days="shown" :name="nameOf" @pick="addSaved" @remove="removeBlock" />
        <ExercisePicker v-else v-model:day="targetDay" class="h-[calc(100%-4rem)]" :exercises="exercises" :days="shown" :used="usedIn" :flag="flag" :owned="owned" @pick="addFromLibrary" />
      </template>
    </USlideover>
    <USlideover v-model:open="panel" side="right" :title="t('editor.details')">
      <template #body><EditorPanel :flag="flag" :slot-data="active" :exercises="exercises" :by-id="byId" :last="active && program.last[active.exerciseId]" :has-client="!!program.clientId" :days="shown" :goals="state.volume" :max="active && maxes[active.exerciseId]" @timer="setTimer" @goals="volume => editor.commit({ volume })" @max="active && writeMax([active.exerciseId])" @patch="p => active && patch(active.id, p)" @rule-all="when => change(ruleAll(days, when, x => { const e = byId.get(x); return e?.loaded ? e.step : undefined }))" /></template>
    </USlideover>
    <UModal v-model:open="help" :title="t('editor.shortcuts')" :description="t('editor.shortcutsText')">
      <template #body><dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2"><template v-for="s in shortcuts" :key="s.keys"><dt><kbd class="num font-sans font-semibold text-highlighted">{{ s.keys }}</kbd></dt><dd>{{ s.text }}</dd></template></dl></template>
    </UModal>
    <UModal v-model:open="naming" :title="t('blocks.save')" :description="t('blocks.saveText')">
      <template #body><form id="save-block" @submit.prevent="saveBlock"><UFormField :label="t('blocks.name')"><UInput v-model="blockName" required maxlength="80" autofocus class="w-full" :placeholder="t('blocks.nameHint')" /></UFormField></form></template>
      <template #footer><UButton variant="ghost" color="neutral" @click="naming = false">{{ t('action.cancel') }}</UButton><UButton type="submit" form="save-block">{{ t('action.save') }}</UButton></template>
    </UModal>
    <SchemeDialog v-model:open="scheming" :days="days" :week="week" :by-id="byId" @done="planned" />
    <MaxDialog v-if="program.clientId" v-model:open="writingMax" :client-id="program.clientId" :client-name="program.clientName ?? ''" :rows="maxRows" :exercises="exercises" @saved="m => { maxes = { ...maxes, ...m } }" />
    <ApplyDialog v-if="applying" v-model:open="applying" :source="{ id: program.id, name: state.name }" />
    <NewProgramDialog v-if="assigning" v-model:open="assigning" :source="{ id: program.id, name: state.name }" />
  </div>
</template>
