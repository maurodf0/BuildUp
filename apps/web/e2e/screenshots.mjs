// Cattura il pannello con i dati dimostrativi: node e2e/screenshots.mjs [cartella] [indirizzo]
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const out = process.argv[2] ?? 'screenshots'
const base = process.argv[3] ?? 'http://localhost:3000'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const setup = await browser.newContext()
const login = await setup.request.post(`${base}/api/auth/sign-in/email`, { data: { email: 'coach@example.test', password: 'dimostrazione' }, headers: { origin: base } })
if (!login.ok()) throw new Error(`Accesso non riuscito: ${login.status()}`)
const clients = await (await setup.request.get(`${base}/api/v1/clients`)).json()
const { id } = clients.find(c => c.name.startsWith('Giulia'))
const { programs } = await (await setup.request.get(`${base}/api/v1/clients/${id}`)).json()
const storageState = await setup.storageState()
const pages = { oggi: '/', clienti: '/clienti', cliente: `/clienti/${id}`, storico: `/clienti/${id}?vista=storico`, progressi: `/clienti/${id}?vista=progressi`, check: `/clienti/${id}?vista=check`, editor: `/schede/${programs[0].id}`, modelli: '/schede', esercizi: '/esercizi', account: '/impostazioni', accesso: '/accesso' }

async function run([width, height], colorScheme) {
  for (const [name, path] of Object.entries(pages)) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme, locale: 'it-IT', timezoneId: 'Europe/Rome', deviceScaleFactor: 1, ...(name === 'accesso' ? {} : { storageState }) })
    const page = await context.newPage()
    page.on('pageerror', e => console.log('ERRORE', name, width, e.message))
    page.on('console', m => m.type() === 'error' && !m.text().includes('401') && console.log('CONSOLE', name, width, m.text()))
    await page.goto(base + path, { waitUntil: 'networkidle' })
    if (name === 'editor') await page.locator('[data-col="load"]').nth(1).focus()
    if (name === 'storico') await page.locator('article button').nth(1).click()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (overflow > 0) console.log('TRABOCCA', name, width, overflow)
    await page.screenshot({ path: `${out}/${name}-${width}-${colorScheme}.png` })
    await context.close()
  }
}
await Promise.all([[390, 844], [768, 1024], [1440, 900]].flatMap(size => ['light', 'dark'].map(scheme => run(size, scheme))))
await browser.close()
