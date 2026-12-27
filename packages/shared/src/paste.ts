import { parseDecimal } from './decimal.ts'
import { parseRest } from './editor.ts'
import { newId } from './ids.ts'
import type { Day, Slot } from './program.ts'

/**
 * Legge una scheda copiata da un'altra app, da Excel o da un messaggio.
 * Regola: ciò che non è scritto non si indovina in silenzio. Finisce in `assumed` o in `ignored`, e il coach lo vede.
 */
export interface PastedRow {
  /** Il testo da cui viene la riga, per il controllo a occhio. */
  source: string
  query: string
  sets: number
  target: Slot['target']
  load?: string
  rir?: number
  rpe?: number
  tempo?: string
  note?: string
  restSeconds?: number
  /** Le ripetizioni erano secondi. */
  seconds: boolean
  /** Serie o ripetizioni mancavano: i valori sono di partenza. */
  assumed: boolean
  /** Righe vicine con lo stesso numero formano una superserie. */
  group: number | null
}
export interface PastedDay { name: string, week: number, rows: PastedRow[] }
export interface PastedProgram { title: string, days: PastedDay[], ignored: string[] }

type Draft = Partial<Omit<PastedRow, 'source' | 'query' | 'group'>> & { notes: string[] }
interface Fields { name: string, draft: Draft, group: string | null }

const DEFAULTS = { sets: 3, target: { min: 8, max: 10 } }
const NUMBERS = String.raw`\d{1,4}(?:\s*[-–/]\s*\d{1,4})*`
const MAX_REPS = String.raw`max|amrap|cedimento|esaurimento`
const WEEK = /^\W*(?:settimana|week|sett\.?|microciclo)\s*(\d{1,2})\b[\s:.–-]*/i
const DAY_WORDS = String.raw`(?:giorno|day|seduta|sessione|allenamento|workout|scheda|training)\b|(?:luned|marted|mercoled|gioved|venerd)[iì]['’]?(?=\W|$)|sabato\b|domenica\b`
const DAY = new RegExp(String.raw`^\W*(?:${DAY_WORDS})`, 'i')
const SPLIT = /^\W*(?:push|pull|legs?|upper|lower|full\s?body|total body|petto|dorso|schiena|gambe|spalle|braccia|glutei|addome|parte (?:alta|bassa))(?:\s*(?:day|[a-d]|\d|[,/+&-]|e|push|pull|legs?|petto|dorso|schiena|gambe|spalle|braccia|bicipiti|tricipiti|glutei|addome|core))*\W*$/i
const SUPERSET = /^\W*(?:super\s?set|super\s?serie|tri\s?set|giant\s?set|circuito|jump\s?set)\b[\s:.–-]*/i

const seconds = (text: string, unit = ''): number | undefined => {
  const clean = text.trim()
  if (/^m/i.test(unit) && /^\d{1,2}$/.test(clean)) return Number(clean) * 60 <= 900 ? Number(clean) * 60 : undefined
  if (/^(?:s|"|'')/i.test(unit) && /^\d{1,3}$/.test(clean)) return Number(clean)
  return parseRest(clean) ?? undefined
}
/** "8-10", "12/10/8": gli estremi, e se sono più di due anche il testo originale. */
function reps(text: string): { target: Slot['target'], list: number[] } | null {
  const list = text.split(/[-–/]/).map(n => Number(n.trim()))
  const min = Math.min(...list)
  return min >= 1 ? { target: { min, max: Math.max(...list) }, list } : null
}
function setReps(draft: Draft, setsText: string, repsText: string, unit = ''): boolean {
  const sets = Number(setsText)
  if (sets < 1 || sets > 20) return false
  if (new RegExp(`^(?:${MAX_REPS})$`, 'i').test(repsText)) {
    draft.sets = sets
    draft.notes.push('A cedimento')
    return true
  }
  const found = reps(repsText)
  if (!found) return false
  draft.sets = sets
  draft.target = found.target
  if (found.list.length > 2 || (found.list.length === 2 && found.list[0]! > found.list[1]! && sets === 2)) draft.notes.push(`Ripetizioni: ${found.list.join(', ')}`)
  if (/^(?:s|"|'')/i.test(unit)) draft.seconds = true
  return true
}
function setLoad(draft: Draft, text: string): void {
  const load = parseDecimal(text)
  if (load.ok && Number(load.value) > 0) draft.load = load.value
}
function setEffort(draft: Draft, kind: string, text: string): void {
  const value = Number(text.replace(',', '.'))
  if (/rir/i.test(kind) && Number.isInteger(value) && value <= 10) draft.rir = value
  else if (!/rir/i.test(kind) && value >= 1 && value <= 10) draft.rpe = value
}

/** Toglie dalla riga ciò che riconosce, un dato alla volta. Ciò che resta è il nome. */
function readLine(raw: string): Fields {
  const draft: Draft = { notes: [] }
  let text = ` ${raw} `
  const take = (pattern: RegExp, use: (m: RegExpExecArray) => unknown) => {
    const m = pattern.exec(text)
    if (m && use(m) !== false) text = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`
  }
  let group: string | null = null
  take(/^\s*([A-H])\s?(\d)\s*[).:–-]?\s+(?=\S)/, (m) => { group = m[1]! })
  take(/^\s*(?:\d{1,2}\s*[).°]|[-–•*·▪➢>]|\d{1,2}\s+[-–])\s*(?=\D)/, () => undefined)
  take(/\b(?:note?|n\.b\.|commento|indicazioni)\s*[:=]\s*(.+)$/i, (m) => { draft.notes.push(m[1]!.trim()) })
  take(/\b(?:tempo|tut|ritmo|cadenza)\s*[:=]?\s*([\dx]{1,2}(?:[-/.][\dx]{1,2}){2,3}|[\dx]{4})(?=\W)/i, (m) => { draft.tempo = m[1]!.length === 4 ? [...m[1]!].join('-') : m[1]!.replace(/[/.]/g, '-') })
  take(/\b(rir|rpe)\s*[:=]?\s*(\d{1,2}(?:[.,]5)?)(?:\s*[-–]\s*\d{1,2})?/i, m => setEffort(draft, m[1]!, m[2]!))
  take(/\b(?:rec(?:upero|uperi)?|rest|riposo|pausa|pause)\b\.?\s*[:=]?\s*(\d{1,3}(?:[:'’]\d{0,2})?)\s*(min(?:uti|uto)?\b|m\b|sec(?:ondi)?\b|s\b|"|'')?["'”]*/i, (m) => { draft.restSeconds = seconds(m[1]!, m[2]) })
  const unit = String.raw`(\s*(?:rip(?:etizioni)?\b\.?|reps?\b\.?|colpi\b|sec(?:ondi)?\b\.?|s\b|"|''))?`
  take(new RegExp(String.raw`(?<![\d.,])(\d{1,2})\s*(?:serie|sets?|giri|rounds?)?\s*(?:x|\*|da|di|per|of)\s*(${NUMBERS}|${MAX_REPS})${unit}(?![\d.,]*\s*kg)`, 'i'), m => setReps(draft, m[1]!, m[2]!, m[3]?.trim()))
  // "10-8-6-4" senza altro: una serie per ogni numero.
  if (!draft.sets) take(/(?<![\d.,-])(\d{1,3}(?:\s*[-–/]\s*\d{1,3}){2,9})(?![\d'"]|\s*kg)/i, m => setReps(draft, String(m[1]!.split(/[-–/]/).length), m[1]!))
  if (!draft.sets) {
    take(/\b(?:serie|sets?)\s*[:=]\s*(\d{1,2})\b/i, (m) => { if (Number(m[1]) >= 1 && Number(m[1]) <= 20) draft.sets = Number(m[1]) })
    take(/(?<!\d)(\d{1,2})\s*(?:serie|sets?)\b/i, (m) => { if (Number(m[1]) >= 1 && Number(m[1]) <= 20) draft.sets = Number(m[1]) })
  }
  if (!draft.target) {
    take(new RegExp(String.raw`\b(?:rip(?:etizioni)?|reps?)\b\.?\s*[:=]\s*(${NUMBERS})`, 'i'), (m) => { draft.target = reps(m[1]!)?.target })
    take(new RegExp(String.raw`(?<!\d)(${NUMBERS})\s*(?:rip(?:etizioni)?|reps?)\b`, 'i'), (m) => { draft.target = reps(m[1]!)?.target })
  }
  take(/(?:\b(?:carico|peso|load)\s*[:=]?\s*|@\s*)?(?<![\d.,])(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:kg|chili|kili)\b\.?/i, m => setLoad(draft, m[1]!))
  if (!draft.load) take(/\b(?:carico|peso|load)\s*[:=]\s*(\d{1,4}(?:[.,]\d{1,2})?)/i, m => setLoad(draft, m[1]!))
  take(/@?\s*\d{1,3}(?:[-–]\d{1,3})?\s*%(?:\s*(?:1\s?rm|rm|del massimale))?/i, (m) => { draft.notes.push(m[0].replace('@', '').trim()) })
  take(/@\s*(\d{1,2}(?:[.,]5)?)(?=\s)/, m => setEffort(draft, 'rpe', m[1]!))
  if (draft.restSeconds === undefined) take(/(?<![\d.,])(\d{1,2}[:'’]\d{2}|\d{1,2}['’]|\d{2,3}(?=\s*(?:"|''|sec|s\b)))\s*(?:"|''|sec(?:ondi)?\b\.?|s\b)?/i, (m) => { draft.restSeconds = seconds(m[1]!) })
  // Come nell'editor: dopo serie e ripetizioni, un numero da solo è il carico.
  if (draft.sets && !draft.load) take(/(?<=\s)(\d{1,4}(?:[.,]\d{1,2})?)\s*$/, m => setLoad(draft, m[1]!))
  take(/\(([^()]{2,})\)/, (m) => { draft.notes.push(m[1]!.trim()) })
  const name = text.replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:.|–—-]+|[\s,;:.|+@–—-]+$/g, '')
  return { name: /\p{L}{2}/u.test(name) ? name : '', draft, group }
}
const hasData = (d: Draft) => d.sets !== undefined || d.target !== undefined || d.load !== undefined || d.restSeconds !== undefined || d.rir !== undefined || d.rpe !== undefined || d.tempo !== undefined

/* Tabelle: le colonne si riconoscono dall'intestazione o, se manca, dall'ordine più comune. */
type Column = 'name' | 'sets' | 'reps' | 'load' | 'rest' | 'rir' | 'rpe' | 'tempo' | 'note' | 'setsReps'
const COLUMNS: [Column, RegExp][] = [
  ['setsReps', /^(?:serie|sets?)\s*[x×*/e&]+\s*(?:rip|rep)/i], ['name', /^(?:eserciz|exercise|movimento|nome)/i], ['sets', /^(?:serie|sets?|n\.?\s*serie)\b/i], ['reps', /^(?:rip|reps?\b|colpi)/i],
  ['load', /^(?:caric|peso|kg|load|weight)/i], ['rest', /^(?:rec|rest|riposo|pausa)/i], ['rir', /^rir\b/i], ['rpe', /^rpe\b/i], ['tempo', /^(?:tempo|tut|cadenza|ritmo)/i], ['note', /^(?:not[ea]|indicaz|commen)/i],
]
function readHeader(cells: string[]): Map<number, Column> | null {
  const found = new Map<number, Column>()
  for (const [i, cell] of cells.entries()) {
    const column = COLUMNS.find(([, pattern]) => pattern.test(cell.trim()))?.[0]
    if (column && ![...found.values()].includes(column)) found.set(i, column)
  }
  return found.size >= 2 && [...found.values()].some(c => c === 'sets' || c === 'reps' || c === 'setsReps') ? found : null
}
function readCells(cells: string[], header: Map<number, Column> | null): Fields {
  let columns = header
  if (!columns) {
    const name = cells.findIndex(c => /\p{L}{3}/u.test(c))
    const rest = cells.map((_, i) => i).filter(i => i > name)
    const joined = rest[0] !== undefined && /\d\s*x\s*\d/i.test(cells[rest[0]]!)
    columns = new Map([[name, 'name' as const], ...rest.map((i, n) => [i, (joined ? ['setsReps', 'load', 'rest', 'note'] as const : ['sets', 'reps', 'load', 'rest', 'note'] as const)[n] ?? 'note'] as const)])
  }
  const draft: Draft = { notes: [] }
  let base: Fields = { name: '', draft, group: null }
  const get = (c: Column) => cells[[...columns].find(([, v]) => v === c)?.[0] ?? -1]?.trim() ?? ''
  // La cella del nome può contenere altro, per esempio "A1. Curl (presa stretta)".
  if (get('name')) base = readLine(get('name'))
  const merged: Draft = { ...base.draft, notes: [...base.draft.notes] }
  if (get('setsReps')) Object.assign(merged, { ...readLine(get('setsReps')).draft, notes: merged.notes })
  const target = get('reps')
  if (/^\d{1,2}$/.test(get('sets')) || merged.sets) {
    const m = new RegExp(`^(${NUMBERS}|${MAX_REPS})\\s*(.*)$`, 'i').exec(target)
    if (get('sets') && !(m && setReps(merged, get('sets'), m[1]!, m[2]))) merged.sets = Math.min(20, Math.max(1, Number(get('sets'))))
  }
  else if (target) Object.assign(merged, { ...readLine(target).draft, notes: merged.notes })
  const load = /^(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:kg)?\.?$/i.exec(get('load'))
  if (load) setLoad(merged, load[1]!)
  else if (/\w/.test(get('load'))) merged.notes.push(get('load'))
  const rest = /^(\d{1,3}(?:[:'’]\d{0,2})?)\s*(min|m|sec|s|"|'')?/i.exec(get('rest'))
  if (rest) merged.restSeconds = seconds(rest[1]!, rest[2])
  if (get('rir')) setEffort(merged, 'rir', get('rir'))
  if (get('rpe')) setEffort(merged, 'rpe', get('rpe'))
  if (/\d/.test(get('tempo'))) merged.tempo = get('tempo').slice(0, 20)
  for (const [i, c] of columns) if (c === 'note' && cells[i]?.trim()) merged.notes.push(cells[i].trim())
  return { name: base.name, draft: merged, group: base.group }
}

const clean = (text: string) => text.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u00A0\u2007\u202F]/g, ' ').replace(/[×✕✖]/g, 'x').replace(/[“”″]/g, '"').replace(/[‘’′]/g, '\'').replace(/\*\*|__/g, '').replace(/(?<=\d)\s*X\s*(?=\d)/g, 'x')
const dayName = (line: string) => line.trim().replace(/^[\s#*•–-]+|[\s:.,;*–-]+$/g, '').slice(0, 80)

export function parsePaste(input: string, isExercise: (name: string) => boolean = () => false): PastedProgram {
  const lines = clean(input).split('\n').map(l => l.trimEnd())
  const days: PastedDay[] = []
  const ignored: string[] = []
  let title = ''
  let week = 1
  let header: Map<number, Column> | null = null
  /** Superserie dichiarata da una riga d'intestazione: dura fino alla prima riga vuota o al giorno successivo. */
  let declared = 0
  let groups = 0
  let letter = null as { of: string, id: number } | null
  let last: PastedRow | null = null
  const written = new Map<PastedRow, { sets: boolean, target: boolean }>()
  const today = () => {
    if (!days.length) days.push({ name: 'Giorno 1', week, rows: [] })
    return days.at(-1)!
  }
  const start = (name: string) => {
    days.push({ name: name || `Giorno ${days.filter(d => d.week === week).length + 1}`, week, rows: [] })
    declared = 0
    letter = null
    last = null
  }
  const apply = (row: PastedRow, d: Draft) => {
    const { notes, ...values } = d
    for (const [key, value] of Object.entries(values)) if (value !== undefined) Object.assign(row, { [key]: value })
    const seen = written.get(row) ?? { sets: false, target: false }
    written.set(row, { sets: seen.sets || d.sets !== undefined, target: seen.target || d.target !== undefined || notes.includes('A cedimento') })
    row.assumed = !(written.get(row)!.sets && written.get(row)!.target)
    if (notes.length) row.note = [row.note, ...notes].filter(Boolean).join('. ').slice(0, 1000)
  }
  const add = (f: Fields, source: string, group: number | null) => {
    const row: PastedRow = { source: source.trim(), query: f.name.slice(0, 120), ...DEFAULTS, seconds: false, assumed: true, group }
    apply(row, f.draft)
    today().rows.push(row)
    last = row
  }
  const next = (from: number) => lines.slice(from + 1).find(l => l.trim())

  for (const [i, line] of lines.entries()) {
    if (!line.trim()) {
      declared = 0
      continue
    }
    const separator = line.includes('\t') ? '\t' : line.split(';').length > 2 ? ';' : line.split('|').length > 2 ? '|' : null
    const cells = separator ? line.split(separator).map(c => c.trim()) : [line.trim()]
    const filled = cells.filter(Boolean)
    // Righe di separazione delle tabelle, come "---|---".
    if (filled.every(c => /^[-:=_\s]+$/.test(c))) continue
    if (filled.length > 1) {
      const found = readHeader(cells)
      if (found) {
        // "Giorno A | Serie | Ripetizioni": la prima cella è il nome del giorno.
        const first = cells[0] ?? ''
        if (DAY.test(first) || SPLIT.test(first)) {
          start(dayName(first))
          if (![...found.values()].includes('name')) found.set(0, 'name')
        }
        else if (![...found.values()].includes('name')) found.set(0, 'name')
        header = found
        continue
      }
      const fields = readCells(cells, header)
      if (fields.name) {
        if (fields.group && letter?.of !== fields.group) letter = { of: fields.group, id: ++groups }
        if (!fields.group) letter = null
        add(fields, filled.join('  '), fields.group ? letter!.id : declared || null)
        continue
      }
      if (last && hasData(fields.draft)) {
        apply(last, fields.draft)
        continue
      }
    }
    let text = filled.join(' ')
    const inWeek = WEEK.exec(text)
    if (inWeek) {
      week = Math.min(52, Math.max(1, Number(inWeek[1])))
      text = text.slice(inWeek[0].length)
      last = null
      if (!text.trim()) continue
      if (!DAY.test(text) && !SPLIT.test(text)) continue
    }
    const superset = SUPERSET.exec(text)
    if (superset) {
      declared = ++groups
      text = text.slice(superset[0].length)
      if (!/\p{L}{3}/u.test(text)) continue
    }
    const fields = readLine(text)
    if (!fields.draft.sets && !superset && (DAY.test(text) || (SPLIT.test(text) && !isExercise(text.trim())))) {
      start(dayName(text))
      continue
    }
    // "Curl 3x10 + French press 3x10": due esercizi nello stesso giro.
    const parts = text.split(/\s+\+\s+/)
    if (parts.length > 1 && parts.every(p => readLine(p).name)) {
      const id = declared || ++groups
      let before: Draft | null = null
      for (const part of parts) {
        const f = readLine(part)
        if (!f.draft.sets && before?.sets) Object.assign(f.draft, { sets: before.sets, target: f.draft.target ?? before.target })
        add(f, part, id)
        before = f.draft
      }
      // Se le serie sono scritte solo in fondo valgono per tutti.
      const rows = today().rows.slice(-parts.length)
      const model = rows.at(-1)!
      if (!model.assumed) for (const r of rows) if (r.assumed) Object.assign(r, { sets: model.sets, target: { ...model.target }, assumed: false })
      continue
    }
    if (fields.name) {
      const upcoming = next(i)
      const follow = upcoming ? readLine(upcoming) : null
      const described = !!follow && !follow.name && hasData(follow.draft)
      if (hasData(fields.draft) || described || isExercise(fields.name) || fields.group) {
        if (fields.group && letter?.of !== fields.group) letter = { of: fields.group, id: ++groups }
        if (!fields.group) letter = null
        add(fields, text, fields.group ? letter!.id : declared || null)
        continue
      }
      if (/:\s*$/.test(line) || (line === line.toUpperCase() && line.trim().split(/\s+/).length <= 6 && days.length > 0)) {
        start(dayName(text))
        continue
      }
      if (!title && !days.length) title = dayName(text)
      else ignored.push(line.trim())
      continue
    }
    if (last && (hasData(fields.draft) || fields.draft.notes.length)) {
      apply(last, fields.draft)
      ;(last as PastedRow).source += `  ${line.trim()}`
      continue
    }
    if (/\p{L}/u.test(line)) ignored.push(line.trim())
  }
  // Un gruppo con un solo esercizio non è una superserie.
  for (const day of days) for (const row of day.rows) if (row.group !== null && day.rows.filter(r => r.group === row.group).length < 2) row.group = null
  return { title, days: days.filter(d => d.rows.length), ignored }
}

/* Abbinamento con la libreria */
const plain = (v: string) => v.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
const FILLER = new Set(['con', 'il', 'lo', 'la', 'le', 'i', 'gli', 'al', 'ai', 'alla', 'alle', 'allo', 'di', 'da', 'del', 'della', 'dei', 'in', 'su', 'sul', 'sulla', 'a', 'e', 'per', 'the', 'with', 'on'])
const PHRASES: [RegExp, string][] = [
  [/\bincline (?:bench|dumbbell|db) press\b/g, 'panca inclinata'], [/\bbench press\b/g, 'panca piana'], [/\bdistensioni su panca\b/g, 'panca'], [/\bromanian deadlift\b|\brdl\b/g, 'stacco rumeno'], [/\bdeadlift\b/g, 'stacco da terra'],
  [/\blat pull ?down\b/g, 'lat machine'], [/\bpull ?ups?\b/g, 'trazioni sbarra'], [/\bchin ?ups?\b/g, 'trazioni supina'], [/\bpush ?ups?\b/g, 'piegamenti terra'], [/\bmilitary press\b|\boverhead press\b/g, 'lento avanti bilanciere'],
  [/\blateral raises?\b/g, 'alzate laterali'], [/\bfront raises?\b/g, 'alzate frontali'], [/\bleg press\b/g, 'pressa'], [/\bseated row\b/g, 'pulley basso'], [/\b(?:barbell )?row\b/g, 'rematore'], [/\blunges?\b/g, 'affondi'], [/\bcalf raises?\b/g, 'calf'],
  [/\bpush ?down\b/g, 'pushdown'], [/\bdumbbells?\b|\bdb\b|\bman\b/g, 'manubri'], [/\bbarbell\b|\bbb\b|\bbil\b/g, 'bilanciere'], [/\bcables?\b/g, 'cavi'],
]
/** Senza la desinenza "manubrio" e "manubri", "cavo" e "cavi" coincidono. */
const stem = (word: string) => word.length > 3 ? word.replace(/[aeiou]+$/, '') : word
function words(name: string): Set<string> {
  let text = plain(name)
  for (const [pattern, italian] of PHRASES) text = text.replace(pattern, italian)
  return new Set(text.split(/[^a-z0-9]+/).filter(w => w && !FILLER.has(w)).map(stem))
}
export interface ExerciseMatch<T> { best: T | undefined, sure: boolean, others: T[] }
/** Il più simile per parole in comune. `sure` solo se è quasi identico e nessun altro gli è vicino. */
export function matchExercise<T extends { name: string }>(list: T[], query: string): ExerciseMatch<T> {
  const wanted = words(query)
  if (!wanted.size) return { best: undefined, sure: false, others: [] }
  const ranked = list.map((e) => {
    const has = words(e.name)
    const common = [...wanted].filter(w => has.has(w)).length
    return { e, score: 2 * common / (wanted.size + has.size), exact: plain(e.name) === plain(query.trim()), starts: plain(e.name).startsWith(plain(query.trim())) }
  }).filter(r => r.score >= 0.45).sort((a, b) => Number(b.exact) - Number(a.exact) || (Math.abs(b.score - a.score) < 0.15 ? Number(b.starts) - Number(a.starts) : 0) || b.score - a.score)
  const [first, second] = ranked
  return { best: first?.e, sure: !!first && (first.exact || (first.score > 0.85 && (!second || first.score - second.score > 0.05))), others: ranked.slice(1, 6).map(r => r.e) }
}

/** Giorni pronti per l'editor. Le righe senza esercizio restano fuori. */
export function pasteToDays(program: PastedProgram, exerciseOf: (row: PastedRow) => { id: string, measure: 'reps' | 'seconds', loaded: boolean } | undefined): Day[] {
  return program.days.map((day) => {
    const blocks: Day['blocks'] = []
    let open: number | null = null
    for (const row of day.rows) {
      const exercise = exerciseOf(row)
      if (!exercise) continue
      const note = row.seconds && exercise.measure === 'reps' ? ['Il numero indica i secondi', row.note].filter(Boolean).join('. ') : row.note
      const slot: Slot = {
        id: newId(), exerciseId: exercise.id, sets: row.sets, target: row.target, alternatives: [],
        ...(row.load && exercise.loaded ? { load: row.load } : {}), ...(row.rir !== undefined ? { rir: row.rir } : row.rpe !== undefined ? { rpe: row.rpe } : {}),
        ...(row.tempo ? { tempo: row.tempo.slice(0, 20) } : {}), ...(note ? { note: note.slice(0, 1000) } : {}),
      }
      if (row.group !== null && row.group === open) {
        const block = blocks.at(-1)!
        block.slots.push(slot)
        // Nella superserie si recupera a fine giro: vale l'ultimo recupero scritto.
        if (row.restSeconds !== undefined) block.restSeconds = row.restSeconds
      }
      else blocks.push({ id: newId(), restSeconds: row.restSeconds ?? blocks.at(-1)?.restSeconds ?? 90, slots: [slot] })
      open = row.group
    }
    return { id: newId(), name: day.name, week: day.week, estimatedMinutes: 1, blocks }
  }).filter(d => d.blocks.length)
}
