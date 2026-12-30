/** Prima pagina di un file Excel, come testo. Il file si legge qui nel browser: al server arrivano solo le righe confermate. */
const MAX = 20 * 1024 * 1024
async function unzip(file: ArrayBuffer): Promise<(name: string) => Promise<string | undefined>> {
  const view = new DataView(file)
  const bytes = new Uint8Array(file)
  let end = bytes.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054B50) end--
  if (end < 0) throw new Error('zip')
  const files = new Map<string, { at: number, size: number, method: number }>()
  let at = view.getUint32(end + 16, true)
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    if (view.getUint32(at, true) !== 0x02014B50) throw new Error('zip')
    const [name, extra, comment] = [view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true)]
    files.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)), { at: view.getUint32(at + 42, true), size: view.getUint32(at + 20, true), method: view.getUint16(at + 10, true) })
    at += 46 + name + extra + comment
  }
  return async (name) => {
    const found = files.get(name)
    if (!found) return
    const start = found.at + 30 + view.getUint16(found.at + 26, true) + view.getUint16(found.at + 28, true)
    const packed = new Blob([bytes.subarray(start, start + found.size)])
    if (found.method === 0) return packed.text()
    // Un file piccolo può espandersi all'infinito: oltre il limite si smette di leggere.
    const reader = packed.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    const parts: Uint8Array<ArrayBuffer>[] = []
    let total = 0
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      total += next.value.length
      if (total > MAX) { void reader.cancel(); throw new Error('too_big') }
      parts.push(next.value)
    }
    return new Blob(parts).text()
  }
}
const xml = (text: string) => new DOMParser().parseFromString(text, 'application/xml')
const tags = (node: Document | Element, name: string) => [...node.getElementsByTagNameNS('*', name)]
const words = (node: Element) => tags(node, 't').filter(x => x.parentElement?.localName !== 'rPh').map(x => x.textContent).join('')

export async function readSheet(file: File): Promise<string[][]> {
  if (file.size > MAX) throw new Error('too_big')
  const read = await unzip(await file.arrayBuffer())
  // La prima pagina visibile non è sempre sheet1: lo dice l'indice della cartella.
  const book = await read('xl/workbook.xml')
  const links = await read('xl/_rels/workbook.xml.rels')
  if (!book || !links) throw new Error('not_xlsx')
  const first = tags(xml(book), 'sheet').find(s => !s.getAttribute('state')) ?? tags(xml(book), 'sheet')[0]
  const id = first && [...first.attributes].find(a => a.localName === 'id' && a.name.includes(':'))?.value
  const target = tags(xml(links), 'Relationship').find(r => r.getAttribute('Id') === id)?.getAttribute('Target') ?? 'worksheets/sheet1.xml'
  const sheet = await read(target.startsWith('/') ? target.slice(1) : `xl/${target}`)
  if (!sheet) throw new Error('not_xlsx')
  const shared = await read('xl/sharedStrings.xml')
  const strings = shared ? tags(xml(shared), 'si').map(words) : []
  return tags(xml(sheet), 'row').slice(0, 1000).map((row) => {
    const cells: string[] = []
    for (const cell of tags(row, 'c')) {
      const letters = /^[A-Z]+/.exec(cell.getAttribute('r') ?? '')?.[0]
      const at = letters ? [...letters].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : cells.length
      if (at > 100) continue
      const raw = tags(cell, 'v')[0]?.textContent ?? ''
      const type = cell.getAttribute('t')
      while (cells.length < at) cells.push('')
      cells[at] = (type === 's' ? strings[Number(raw)] ?? '' : type === 'inlineStr' ? words(cell) : raw).trim()
    }
    return cells
  }).filter(r => r.some(Boolean))
}
