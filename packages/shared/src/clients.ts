import { z } from 'zod'

/** Elenco di clienti incollato da un foglio di calcolo. Si legge ciò che si riconosce e si dice cosa no. */
export const importClientSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().regex(/^(?:\+?[\d ().-]{6,30})?$/).default(''),
  goal: z.string().trim().max(500).default(''),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(30)).max(10).default([]),
  renewsOn: z.iso.date().nullable().default(null),
  privateNote: z.string().trim().max(10_000).default(''),
})
export type ImportClient = z.infer<typeof importClientSchema>
export const MAX_IMPORT = 200

type Column = 'name' | 'surname' | 'phone' | 'goal' | 'tags' | 'renewsOn' | 'note'
const HEADERS: Record<Column, string[]> = {
  name: ['nome', 'cliente', 'nominativo', 'nome e cognome', 'nome cognome', 'cognome e nome', 'cognome nome', 'atleta', 'name', 'full name', 'first name'],
  surname: ['cognome', 'surname', 'last name'],
  phone: ['telefono', 'cellulare', 'tel', 'cell', 'numero', 'numero di telefono', 'whatsapp', 'phone', 'mobile'],
  goal: ['obiettivo', 'obiettivi', 'goal'],
  tags: ['etichette', 'etichetta', 'tag', 'tags', 'gruppo', 'categoria'],
  renewsOn: ['scadenza', 'fine', 'rinnovo', 'scade', 'data scadenza', 'fine percorso', 'scadenza abbonamento'],
  note: ['note', 'nota', 'appunti', 'notes'],
}
const plain = (v: string) => v.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()

/** Testo in celle: tabulazioni da Excel, oppure CSV con virgola o punto e virgola e valori tra virgolette. */
export function splitTable(text: string): string[][] {
  const first = text.split('\n', 1)[0]!
  const separator = first.includes('\t') ? '\t' : first.split(';').length >= first.split(',').length && first.includes(';') ? ';' : ','
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  const close = () => { rows.at(-1)!.push(cell.trim()); cell = '' }
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!
    if (quoted) {
      if (c !== '"') cell += c
      else if (source[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = '' }
    else if (c === separator) close()
    else if (c === '\n') { close(); rows.push([]) }
    else cell += c
  }
  close()
  return rows.filter(r => r.some(Boolean))
}

/** "31/12/2026", "31-12-26", "2026-12-31" oppure il numero di giorni con cui Excel conserva le date. */
export function parseDay(value: string): string | null {
  const v = value.trim()
  const serial = /^\d{5}(?:\.\d+)?$/.test(v) ? Number(v) : undefined
  if (serial) return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000).toISOString().slice(0, 10)
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v)
  const it = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(v)
  const [y, m, d] = iso ? [iso[1]!, iso[2]!, iso[3]!] : it ? [it[3]!.length === 2 ? `20${it[3]}` : it[3]!, it[2]!, it[1]!] : ['', '', '']
  const day = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  return z.iso.date().safeParse(day).success ? day : null
}

export type ImportProblem = 'name' | 'phone' | 'date' | 'duplicate'
export interface ImportRow { client: ImportClient, /** Ciò che non è entrato, con il testo di partenza. */ problems: { kind: ImportProblem, value: string }[] }
export interface ImportTable { rows: ImportRow[], /** Colonne con un titolo che non si usa. */ ignored: string[] }

export function readClients(table: string[][], existing: string[] = []): ImportTable {
  const known = new Set(existing.map(plain))
  const titles = table[0]?.map(plain) ?? []
  const columnOf = (title: string) => (Object.keys(HEADERS) as Column[]).find(c => HEADERS[c].includes(title))
  const headed = titles.some(x => columnOf(x) === 'name' || columnOf(x) === 'surname')
  const body = headed ? table.slice(1) : table
  const columns: (Column | undefined)[] = headed
    ? titles.map((x, i) => { const c = columnOf(x); return c && titles.findIndex(y => columnOf(y) === c) === i ? c : undefined })
    // Senza titoli: il nome è la prima colonna, e un telefono si riconosce da sé.
    : (table[0] ?? []).map((_, i) => i === 0 ? 'name' : body.every(r => !r[i] || /^\+?[\d ().-]{6,30}$/.test(r[i]!)) && body.some(r => r[i]) ? 'phone' : undefined)
        .map((c, i, all) => c === 'phone' && all.indexOf('phone') !== i ? undefined : c as Column | undefined)
  const rows = body.map((cells) => {
    const at = (c: Column) => cells[columns.indexOf(c)] ?? ''
    const problems: ImportRow['problems'] = []
    const name = [at('name'), at('surname')].filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 80)
    if (!name) problems.push({ kind: 'name', value: cells.filter(Boolean).join(', ') })
    else if (known.has(plain(name))) problems.push({ kind: 'duplicate', value: name })
    known.add(plain(name))
    // Excel toglie lo zero e il più davanti: un numero intero resta un numero di telefono valido.
    const phone = importClientSchema.shape.phone.safeParse(at('phone'))
    if (!phone.success) problems.push({ kind: 'phone', value: at('phone') })
    const renewsOn = parseDay(at('renewsOn'))
    if (at('renewsOn') && !renewsOn) problems.push({ kind: 'date', value: at('renewsOn') })
    return {
      problems,
      client: {
        name, phone: phone.success ? phone.data : '', goal: at('goal').slice(0, 500), renewsOn, privateNote: at('note').slice(0, 10_000),
        tags: [...new Set(at('tags').split(/[,;/]/).map(x => x.trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 10),
      },
    }
  })
  return { rows, ignored: headed ? table[0]!.filter((x, i) => x && !columns[i]) : [] }
}
/** Si importano solo le righe con un nome che non c'è già. Un telefono o una data illeggibili non bloccano la persona. */
export const importable = (row: ImportRow): boolean => !row.problems.some(p => p.kind === 'name' || p.kind === 'duplicate')

/** Recensione: testo e nome li scrive il cliente. */
export const reviewInputSchema = z.object({ text: z.string().trim().min(10).max(600), shownName: z.string().trim().min(1).max(60) })
export interface Review { askedAt: string, text: string | null, shownName: string | null, sentAt: string | null, publishedAt: string | null }
export const REVIEW_CONSENT = '1'
