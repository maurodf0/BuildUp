import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '../../..')
const files = (dir: string): string[] => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? files(`${dir}/${e.name}`) : /\.(vue|ts)$/.test(e.name) ? [`${dir}/${e.name}`] : [])

/** Una chiave mancante si vede come "brand.promise" al posto del testo: nessun altro controllo se ne accorge. */
describe.each(['web', 'mobile'])('testi di %s', (app) => {
  const texts = JSON.parse(readFileSync(join(ROOT, `apps/${app}/i18n/locales/it.json`), 'utf8'))
  const find = (key: string) => key.split('.').reduce((o, k) => o?.[k], texts)
  it('ogni chiave usata esiste', () => {
    const missing = [...files(`apps/${app}/app`), ...files('packages/ui/app')].flatMap((file) => {
      const source = readFileSync(join(ROOT, file), 'utf8')
      return [
        ...[...source.matchAll(/\bt\(\s*'([\w.-]+)'/g)].filter(m => typeof find(m[1]!) !== 'string'),
        ...[...source.matchAll(/\bt\(\s*`([\w.]+)\.\$\{/g)].filter(m => typeof find(m[1]!) !== 'object'),
      ].map(m => `${file}: ${m[1]}`)
    })
    expect(missing).toEqual([])
  })
})
