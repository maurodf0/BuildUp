// Carico fermo, obiettivi e carico di lavoro, per il sito. Dati di apps/web/scripts/seed.ts: node scripts/progress.mjs http://localhost:3000
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:3000'
const out = new URL('../public/pannello/', import.meta.url)
const browser = await chromium.launch()
for (const [colorScheme, name, width] of [['light', 'chiaro', 860], ['dark', 'scuro', 860], ['light', 'stretto-chiaro', 390], ['dark', 'stretto-scuro', 390]]) {
  const context = await browser.newContext({ baseURL: base, viewport: { width, height: width < 600 ? 2400 : 900 }, deviceScaleFactor: 2, colorScheme, locale: 'it-IT', timezoneId: 'Europe/Rome' })
  const page = await context.newPage()
  await context.request.post('/api/auth/sign-in/email', { data: { email: 'coach@example.test', password: 'dimostrazione' }, headers: { origin: base } })
  const { id } = (await (await context.request.get('/api/v1/clients')).json()).find(c => c.name === 'Giulia Ferri')
  for (const [view, path, heading] of [['fermo', '', /carico fermo/i], ['obiettivi', '?vista=progressi', 'Obiettivi con una data']]) {
    await page.goto(`/clienti/${id}${path}`, { waitUntil: 'networkidle' })
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: heading }) }).last()
    await section.evaluate((e, width) => { Object.assign(e.style, { padding: width < 600 ? '20px 18px' : '28px 32px', margin: '0', background: getComputedStyle(document.body).backgroundColor }) }, width)
    const png = (await section.screenshot()).toString('base64')
    const box = await section.boundingBox()
    console.log(view, name, Math.round(box.width), Math.round(box.height))
    const encoder = await context.newPage()
    const webp = await encoder.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
      canvas.getContext('2d').drawImage(image, 0, 0)
      return canvas.toDataURL('image/webp', 0.86).split(',')[1]
    }, png)
    await encoder.close()
    writeFileSync(new URL(`${view}-${name}.webp`, out), Buffer.from(webp, 'base64'))
  }
  await context.close()
}
await browser.close()
