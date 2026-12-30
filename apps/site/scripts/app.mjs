// Schermate dell'app per il sito. Servono il server con i dati di prova e l'app generata: node scripts/app.mjs http://localhost:3000 http://localhost:3100
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const [server = 'http://localhost:3000', app = 'http://localhost:3100'] = process.argv.slice(2)
const out = new URL('../public/app/', import.meta.url)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
await Promise.all([['light', 'chiaro'], ['dark', 'scuro']].map(async ([colorScheme, theme]) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme, locale: 'it-IT', timezoneId: 'Europe/Rome' })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  const shot = async (name, from = page) => {
    await from.waitForTimeout(500)
    const png = (await from.screenshot()).toString('base64')
    const encoder = await context.newPage()
    const webp = await encoder.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
      canvas.getContext('2d').drawImage(image, 0, 0)
      return canvas.toDataURL('image/webp', 0.82).split(',')[1]
    }, png)
    await encoder.close()
    writeFileSync(new URL(`${name}.webp`, out), Buffer.from(webp, 'base64'))
  }
  const light = theme === 'chiaro'
  // Le serie restano nel browser: i dati di prova sul server non cambiano.
  await page.route(`${server}/api/v1/client/sync`, route => route.abort())
  await page.goto(app)
  await page.getByRole('button', { name: /Accedi|account/ }).first().click()
  if (await page.getByLabel('Indirizzo del server').count()) await page.getByLabel('Indirizzo del server').fill(server)
  await page.getByLabel('Email').fill('cliente1@example.test')
  await page.getByLabel('Password').fill('dimostrazione')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: /Inizia|Riprendi/ }).waitFor()
  // Nell'apertura del sito sta accanto alla schermata blu: va rifatta solo quando il coach di prova non ha un colore suo.
  if (light && process.env.OGGI) await shot('oggi-chiaro')
  await page.getByRole('button', { name: /Inizia|Riprendi/ }).click()
  const list = page.getByRole('button', { name: /apri l'elenco/ })
  const later = page.getByRole('button', { name: /Non ora|dopo/i })
  await list.or(later).first().waitFor()
  if (await later.count()) await later.first().click()
  // Dall'allenamento già aperto si passa a uno nuovo, che comincia dalla prima serie.
  await list.click()
  await page.getByRole('button', { name: 'Concludi allenamento' }).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Concludi allenamento' }).last().click()
  await page.waitForTimeout(700)
  await page.goto(app)
  await page.getByRole('button', { name: /Inizia/ }).click()
  await list.or(later).first().waitFor()
  if (await later.count()) await later.first().click()
  await page.getByTestId('register').waitFor()
  if (light) {
    await page.getByRole('button', { name: 'Riscaldamento' }).click()
    await shot('dischi')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }
  await page.getByTestId('register').click()
  if (!light) await shot('sforzo')
  await page.getByRole('button', { name: /^2/ }).first().click().catch(() => undefined)
  if (light) {
    for (let i = 0; i < 12 && !(await page.getByTestId('register-mini').count()); i++) {
      if (await page.getByTestId('register').count()) await page.getByTestId('register').click()
      await page.waitForTimeout(250)
    }
    await shot('drop')
  }
  // L'apertura usa la scheda di esempio: è quella blu, il colore del sito.
  const sample = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme, locale: 'it-IT', timezoneId: 'Europe/Rome' })).newPage()
  await sample.goto(app)
  await sample.getByRole('button', { name: 'Prova con dati di esempio' }).click()
  await sample.getByRole('button', { name: 'Inizia allenamento' }).click()
  await sample.getByRole('button', { name: 'Aggiungi 2,5 kg' }).click()
  await sample.getByTestId('register').click()
  await sample.getByRole('button', { name: '2 di riserva' }).click()
  await shot(`allenamento-${theme}`, sample)
  await context.close()
}))
await browser.close()
