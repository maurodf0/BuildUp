// Schermate del pannello per il sito. Serve il server con i dati di apps/web/scripts/seed.ts: node scripts/panel.mjs http://localhost:3000
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:3000'
const out = new URL('../public/pannello/', import.meta.url)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
for (const [colorScheme, name] of [['light', 'chiaro'], ['dark', 'scuro']]) {
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1.5, colorScheme, locale: 'it-IT', timezoneId: 'Europe/Rome' })
  const page = await context.newPage()
  await context.request.post('/api/auth/sign-in/email', { data: { email: 'coach@example.test', password: 'dimostrazione' }, headers: { origin: base } })
  const clients = await (await context.request.get('/api/v1/clients')).json()
  const { id } = clients.find(c => c.name === 'Giulia Ferri')
  const { programs } = await (await context.request.get(`/api/v1/clients/${id}`)).json()
  for (const [view, path] of [['oggi', '/'], ['editor', `/schede/${programs[0].id}`], ['cliente', `/clienti/${id}`], ['aderenza', `/clienti/${id}?vista=aderenza`]]) {
    await page.goto(path, { waitUntil: 'networkidle' })
    if (view === 'editor') await page.locator('[data-col="load"]').nth(1).click()
    // Il browser di prova scrive le date all'inglese: qui il campo vuoto appare come in un browser italiano.
    await page.locator('input[type="date"]').evaluateAll(fields => fields.forEach((f) => { f.type = 'text'; f.placeholder = 'gg/mm/aaaa' }))
    const png = (await page.screenshot()).toString('base64')
    const encoder = await context.newPage()
    const webp = await encoder.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
      canvas.getContext('2d').drawImage(image, 0, 0)
      return canvas.toDataURL('image/webp', 0.82).split(',')[1]
    }, png)
    await encoder.close()
    writeFileSync(new URL(`${view}-${name}.webp`, out), Buffer.from(webp, 'base64'))
  }
  await context.close()
}
await browser.close()
