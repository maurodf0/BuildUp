// Schermate con un account vero. Richiede il server con i dati di web/scripts/seed.ts e NUXT_MOBILE_ORIGINS che ammetta l'app:
// node e2e/screenshots-connected.mjs [cartella] [server]
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const out = process.argv[2] ?? 'screenshots'
const server = process.argv[3] ?? 'http://localhost:3000'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
async function run([width, height], colorScheme, index) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, locale: 'it-IT', timezoneId: 'Europe/Rome', deviceScaleFactor: 1 })
  await context.route(`${server}/**`, r => r.continue({ headers: { ...r.request().headers(), 'x-forwarded-for': `10.8.0.${index}` } }))
  const page = await context.newPage()
  page.on('pageerror', e => console.log('ERRORE', width, colorScheme, e.message))
  const shot = async (name) => {
    await page.waitForTimeout(300)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (overflow > 0) console.log('TRABOCCA', name, width, overflow)
    await page.screenshot({ path: `${out}/${name}-${width}-${colorScheme}.png` })
  }
  await page.goto(process.env.URL ?? 'http://localhost:3100')
  await page.getByRole('button', { name: 'Ho un codice' }).waitFor()
  await shot('c1-ingresso')
  await page.getByRole('button', { name: 'Ho già un account' }).click()
  await page.getByLabel('Indirizzo del server').fill(server)
  await page.getByLabel('Email').fill('cliente4@example.test')
  await page.getByLabel('Password').fill('dimostrazione')
  await shot('c2-accesso')
  await page.getByRole('button', { name: 'Accedi' }).click()
  await page.getByRole('link', { name: 'Progressi' }).waitFor()
  await shot('c3-oggi')
  await page.getByRole('link', { name: 'Progressi' }).click()
  await page.getByRole('heading', { name: 'Record' }).waitFor()
  await shot('c4-progressi')
  await page.getByRole('button', { name: 'Misure' }).click()
  await shot('c5-misure')
  await page.getByRole('link', { name: 'Check' }).click()
  await shot('c6-check')
  await page.getByRole('link', { name: /Check settimanale/ }).first().click()
  await shot('c7-risposte')
  await page.getByRole('link', { name: 'Torna ai check' }).click()
  await page.getByRole('link', { name: 'Profilo' }).click()
  await shot('c8-profilo')
  await context.close()
}
await Promise.all([[390, 844], [768, 1024], [1440, 900]].flatMap((size, i) => ['light', 'dark'].map((scheme, j) => run(size, scheme, i * 2 + j))))
await browser.close()
