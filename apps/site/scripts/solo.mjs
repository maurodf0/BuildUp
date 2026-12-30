// Schermate di chi si allena da solo, della settimana e dell'importazione. Servono server e app: node scripts/solo.mjs http://localhost:3000 http://localhost:3100
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const [server = 'http://localhost:3000', app = 'http://localhost:3100'] = process.argv.slice(2)
const browser = await chromium.launch()
await Promise.all([['light', 'chiaro'], ['dark', 'scuro']].map(async ([colorScheme, theme]) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme, locale: 'it-IT', timezoneId: 'Europe/Rome' })
  const shot = async (page, name, options = {}) => {
    await page.waitForTimeout(500)
    const png = (await page.screenshot(options)).toString('base64')
    const encoder = await context.newPage()
    const webp = await encoder.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
      canvas.getContext('2d').drawImage(image, 0, 0)
      return canvas.toDataURL('image/webp', 0.82).split(',')[1]
    }, png)
    await encoder.close()
    writeFileSync(new URL(`../public/${name}-${theme}.webp`, import.meta.url), Buffer.from(webp, 'base64'))
  }
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  const email = `${randomUUID()}@example.test`
  await page.goto(app)
  await page.getByRole('button', { name: 'Mi alleno da solo' }).click()
  if (await page.getByLabel('Indirizzo del server').count()) await page.getByLabel('Indirizzo del server').fill(server)
  await page.getByLabel('Nome').fill('Teo')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('dimostrazione')
  await page.getByRole('button', { name: 'Crea account' }).click()
  await page.getByRole('link', { name: 'Crea la tua scheda' }).click()
  await page.getByRole('button', { name: 'Nuova scheda' }).click()
  await page.getByRole('button', { name: 'Da zero' }).click()
  await page.getByLabel('Nome della scheda').fill('Tre sere a settimana')
  await page.getByLabel('Nome del giorno').fill('Spinta')
  await page.getByLabel('Nome del giorno').press('Tab')
  await page.getByRole('button', { name: 'Aggiungi esercizi' }).click()
  const sheet = page.getByRole('dialog')
  for (const name of ['Panca piana con bilanciere', 'Croci ai cavi', 'Lento avanti con manubri']) {
    await sheet.getByLabel('Cerca un esercizio').fill(name)
    await sheet.getByRole('button', { name, exact: true }).click()
  }
  await sheet.getByLabel('Cerca un esercizio').fill('')
  await sheet.getByRole('button', { name: 'Aggiungi 3 esercizi' }).click()
  await page.getByRole('button', { name: /^Panca piana con bilanciere/ }).click()
  await sheet.getByLabel('Peso in kg, facoltativo').fill('60')
  await sheet.getByRole('button', { name: 'Fatto' }).click()
  await page.getByRole('button', { name: /^Croci ai cavi/ }).click()
  await sheet.getByRole('switch').click()
  await sheet.getByRole('button', { name: 'Fatto' }).click()
  await page.evaluate(() => scrollTo(0, 0))
  await shot(page, 'app/scheda-propria')
  await context.request.delete(`${server}/api/v1/account`, { data: { password: 'dimostrazione' }, headers: { origin: server } }).catch(() => undefined)

  const sample = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme, locale: 'it-IT', timezoneId: 'Europe/Rome' })).newPage()
  await sample.goto(app)
  await sample.getByRole('button', { name: 'Prova con dati di esempio' }).click()
  await sample.getByRole('link', { name: /tua settimana/i }).click()
  if (await sample.getByText('Nessun allenamento in questa settimana.').count()) await sample.getByRole('button', { name: 'Settimana prima' }).click()
  await shot(sample, 'app/settimana')

  const panel = await browser.newContext({ baseURL: server, viewport: { width: 1200, height: 660 }, deviceScaleFactor: 1.5, colorScheme, locale: 'it-IT' })
  await panel.request.post('/api/auth/sign-in/email', { data: { email: 'coach@example.test', password: 'dimostrazione' }, headers: { origin: server } })
  const list = await panel.newPage()
  await list.goto('/clienti/importa', { waitUntil: 'networkidle' })
  await list.getByLabel('Oppure incolla le righe copiate').fill('Nome\tTelefono\tObiettivo\tScadenza\nSara Conti\t333 000 1122\tForza\t31/03/2027\nIvo Marchi\t333 000 3344\tDimagrire\t\nLea Fontana\t\tPrima gara\t15/02/2027\nGiulia Ferri\t333 000 5566\tForza\t')
  await list.getByRole('heading', { name: 'Importa clienti' }).click()
  await shot(list, 'pannello/importa')
}))
await browser.close()
