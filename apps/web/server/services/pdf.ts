import type { Circuit, Technique } from '@buildup/shared'
import PDFDocument from 'pdfkit'
import type { Profile } from './profile.ts'

const PAGE = { left: 42, right: 553, bottom: 790 }
export const INK = '#17181c'
export const MUTED = '#5a5d66'
const LINE = '#d9dbe1'
const DEFAULT_ACCENT = '#2443f5'
export interface Column { title: string, width: number, align?: 'left' | 'right' }

/** Un documento con il marchio del coach. Tutto il testo passa da qui, così margini e salti di pagina sono gli stessi ovunque. */
export async function createPdf(profile: Profile, title: string, lines: string[]) {
  const accent = profile.brand.accent ?? DEFAULT_ACCENT
  const doc = new PDFDocument({ size: 'A4', margins: { top: 42, bottom: 0, left: PAGE.left, right: 42 }, bufferPages: true, info: { Title: title, Author: profile.brand.name } })
  const fonts = useStorage('assets:server')
  for (const name of ['testo', 'forte']) doc.registerFont(name, Buffer.from(await fonts.getItemRaw<Uint8Array>(`fonts/${name}.ttf`) as Uint8Array) as unknown as ArrayBuffer)
  const chunks: Buffer[] = []
  doc.on('data', (c: Buffer) => chunks.push(c))
  const width = PAGE.right - PAGE.left
  const text = (value: string, x: number, y: number, size: number, options: { strong?: boolean, color?: string, width?: number, align?: 'left' | 'right' } = {}) => {
    doc.font(options.strong ? 'forte' : 'testo').fontSize(size).fillColor(options.color ?? INK).text(value, x, y, { width: options.width ?? width, align: options.align ?? 'left', lineGap: 1 })
    return doc.y
  }
  const height = (value: string, size: number, w: number, strong = false) => doc.font(strong ? 'forte' : 'testo').fontSize(size).heightOfString(value, { width: w, lineGap: 1 })
  let y = 42

  const logo = /^data:image\/(?:png|jpeg);base64,(.+)$/.exec(profile.brand.logo ?? '')?.[1]
  let named = PAGE.left
  if (logo) {
    try {
      doc.image(Buffer.from(logo, 'base64'), PAGE.left, y, { fit: [40, 40] })
      named += 50
    }
    catch { /* Un logo illeggibile non deve impedire la scheda. */ }
  }
  text(profile.brand.name, named, y + (logo ? 12 : 0), 12, { strong: true, color: accent })
  y += logo ? 60 : 34
  y = text(title, PAGE.left, y, 24, { strong: true }) + 2
  for (const line of lines) y = text(line, PAGE.left, y, 11, { color: MUTED })
  y += 18

  const need = (space: number) => {
    if (y + space <= PAGE.bottom) return false
    doc.addPage()
    y = 42
    return true
  }
  const table = (all: Column[], values: string[][]) => {
    // Una colonna vuota su ogni riga non si stampa: lo spazio va alla prima, o all'ultima se è di testo libero.
    const used = all.map((_, i) => i === 0 || values.some(r => r[i]))
    const columns = all.filter((_, i) => used[i]).map(c => ({ ...c }))
    columns[0]!.width += width - columns.reduce((n, c) => n + c.width, 0)
    const rows = values.map(r => r.filter((_, i) => used[i]))
    const head = () => {
      let x = PAGE.left
      for (const c of columns) {
        text(c.title, x, y, 9, { color: MUTED, width: c.width - 8, align: c.align })
        x += c.width
      }
      y += 15
      doc.moveTo(PAGE.left, y).lineTo(PAGE.right, y).lineWidth(0.8).strokeColor(accent).stroke()
      y += 6
    }
    head()
    for (const row of rows) {
      const tall = Math.max(...row.map((v, i) => height(v, 10.5, columns[i]!.width - 8, i === 0)))
      if (need(tall + 10)) head()
      let x = PAGE.left
      row.forEach((value, i) => {
        text(value, x, y, 10.5, { strong: i === 0, width: columns[i]!.width - 8, align: columns[i]!.align })
        x += columns[i]!.width
      })
      y += tall + 5
      doc.moveTo(PAGE.left, y).lineTo(PAGE.right, y).lineWidth(0.4).strokeColor(LINE).stroke()
      y += 5
    }
    y += 10
  }
  return {
    width, table,
    heading(value: string, note = '', keep = 90) {
      need(keep)
      y = text(value, PAGE.left, y, 15, { strong: true }) + 1
      if (note) y = text(note, PAGE.left, y, 10, { color: MUTED })
      y += 7
    },
    paragraph(value: string) {
      need(height(value, 10.5, width) + 8)
      y = text(value, PAGE.left, y, 10.5) + 8
    },
    figures(list: { label: string, value: string, note?: string }[]) {
      const w = width / list.length
      need(64)
      list.forEach((f, i) => {
        text(f.label, PAGE.left + i * w, y, 9.5, { color: MUTED, width: w - 10 })
        text(f.value, PAGE.left + i * w, y + 14, 19, { strong: true, width: w - 10 })
        if (f.note) text(f.note, PAGE.left + i * w, y + 38, 9, { color: MUTED, width: w - 10 })
      })
      y += 66
    },
    /** Linea semplice con primo e ultimo valore scritti: si legge anche stampata in bianco e nero. */
    line(points: { at: number, value: number }[], format: (v: number) => string, date: (at: number) => string) {
      if (points.length < 2) return
      need(120)
      const [lo, hi] = [Math.min(...points.map(p => p.value)), Math.max(...points.map(p => p.value))]
      const [from, to] = [points[0]!.at, points.at(-1)!.at]
      const plot = { x: PAGE.left + 6, y: y + 18, w: width - 12, h: 62 }
      const at = (p: { at: number, value: number }): [number, number] => [plot.x + (p.at - from) / (to - from || 1) * plot.w, plot.y + plot.h - (p.value - lo) / (hi - lo || 1) * plot.h]
      points.forEach((p, i) => i ? doc.lineTo(...at(p)) : doc.moveTo(...at(p)))
      doc.lineWidth(1.6).strokeColor(accent).stroke()
      for (const p of [points[0]!, points.at(-1)!]) doc.circle(...at(p), 3).fill(accent)
      text(format(points[0]!.value), PAGE.left, at(points[0]!)[1] - 17, 10, { strong: true, width: 100 })
      text(format(points.at(-1)!.value), PAGE.right - 100, at(points.at(-1)!)[1] - 17, 10, { strong: true, width: 100, align: 'right' })
      y = plot.y + plot.h + 8
      text(date(from), PAGE.left, y, 9, { color: MUTED, width: 200 })
      text(date(to), PAGE.right - 200, y, 9, { color: MUTED, width: 200, align: 'right' })
      y += 26
    },
    async done(): Promise<Buffer> {
      const { count } = doc.bufferedPageRange()
      const contact = [profile.contact.phone, profile.contact.email, profile.contact.website].filter(Boolean).join('  ·  ')
      for (let i = 0; i < count; i++) {
        doc.switchToPage(i)
        text(contact, PAGE.left, 802, 9, { color: MUTED, width: width - 60 })
        text(`${i + 1} / ${count}`, PAGE.right - 60, 802, 9, { color: MUTED, width: 60, align: 'right' })
      }
      await new Promise<void>((resolve) => {
        doc.on('end', resolve)
        doc.end()
      })
      return Buffer.concat(chunks)
    },
  }
}
export const pdfDate = (v: string | number | Date) => new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' }).format(new Date(v))
export const pdfNumber = (v: number, digits = 1) => new Intl.NumberFormat('it-IT', { maximumFractionDigits: digits, useGrouping: 'always' }).format(v)

const span = (s: number) => s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s} s`
export const describeCircuit = (c: Circuit): string => c.kind === 'interval' ? `Intervalli: ${span(c.work)} di lavoro, ${span(c.rest)} di pausa` : c.kind === 'emom' ? `EMOM: si riparte ogni ${span(c.every)}` : `AMRAP: più giri possibile in ${span(c.seconds)}`
export const describeTechnique = (x: Technique): string => {
  const what = { drop: `Drop set: ${x.rounds} volte, -${x.percent}%`, restpause: `Rest-pause: ${x.rounds} volte, ${x.seconds} s`, cluster: `Cluster: ${x.rounds} volte, ${x.seconds} s`, amrap: 'Più ripetizioni possibile' }[x.kind]
  return `${what}, ${x.sets === 'last' ? 'ultima serie' : 'ogni serie'}`
}
