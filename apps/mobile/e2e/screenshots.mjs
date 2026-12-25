// Cattura le schermate principali nei due temi: node e2e/screenshots.mjs [cartella]
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const out = process.argv[2] ?? 'screenshots'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const sizes = [[390, 844], [768, 1024], [1440, 900]]

async function run([width, height], colorScheme) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, deviceScaleFactor: 2, locale: 'it-IT', timezoneId: 'Europe/Rome' })
  const page = await context.newPage()
  page.on('pageerror', e => console.log('ERRORE', width, colorScheme, e.message))
  page.on('console', m => m.type() === 'error' && console.log('CONSOLE', width, colorScheme, m.text()))
  const shot = async (name) => {
    await page.waitForTimeout(250)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (overflow > 0) console.log('TRABOCCA', name, width, overflow)
    await page.screenshot({ path: `${out}/${name}-${width}-${colorScheme}.png` })
  }
  const register = () => page.getByTestId('register').click()
  await page.goto(process.env.URL ?? 'http://localhost:3100')
  await page.getByRole('button', { name: 'Prova con dati di esempio' }).click()
  await page.getByRole('button', { name: 'Inizia allenamento' }).waitFor()
  await shot('1-oggi')
  await page.getByRole('button', { name: 'Inizia allenamento' }).click()
  await page.getByTestId('register').waitFor()
  await shot('2-allenamento')
  await register()
  await page.getByTestId('rest-clock').waitFor()
  await register()
  await page.getByRole('button', { name: /Modifica serie 1/ }).waitFor()
  await page.getByRole('button', { name: /Modifica serie 2/ }).waitFor()
  await shot('3-recupero')
  if (width === 390) {
    await page.getByRole('button', { name: /Modifica serie 1/ }).click()
    await shot('4-modifica')
    await page.getByLabel('Peso in kg').fill('1.250')
    await page.getByRole('button', { name: 'Salva modifica' }).click()
    await shot('5-errore')
    await page.getByRole('button', { name: 'Annulla' }).click()
    for (const [name, button] of [['6-storico', 'Storico'], ['7-sostituisci', 'Sostituisci'], ['8-nota', 'Nota']]) {
      await page.getByRole('button', { name: button, exact: true }).click()
      await shot(name)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(250)
    }
    await page.getByRole('button', { name: /apri l'elenco/ }).click()
    await shot('9-elenco')
    await page.getByRole('button', { name: 'Concludi allenamento' }).click()
    await shot('10-concludi')
    await page.getByRole('button', { name: 'Continua allenamento' }).click()
    await page.waitForTimeout(250)
  }
  while (await page.getByTestId('register').isVisible()) {
    if (await page.getByRole('heading', { level: 1 }).textContent() === 'Alzate laterali' && width === 390) await shot('11-superserie')
    const before = await page.getByTestId('register').textContent() + await page.getByRole('heading', { level: 1 }).textContent()
    await register()
    await page.waitForFunction(b => (document.querySelector('[data-testid=register]')?.textContent ?? '') + document.querySelector('h1')?.textContent !== b, before)
  }
  await shot('12-fine')
  await page.getByRole('button', { name: 'Concludi allenamento' }).click()
  await page.getByRole('link', { name: 'Torna a oggi' }).waitFor()
  await shot('13-riepilogo')
  await context.close()
}
await Promise.all(sizes.flatMap(s => ['light', 'dark'].map(c => run(s, c).catch(e => console.log('FALLITO', s[0], c, e.message.slice(0, 400))))))
await browser.close()
