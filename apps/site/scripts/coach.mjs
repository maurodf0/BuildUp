// L'app del coach per il sito. Servono il server con i dati di prova e l'app generata: node scripts/coach.mjs http://localhost:3000 http://localhost:3100
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const [server = 'http://localhost:3000', app = 'http://localhost:3100'] = process.argv.slice(2)
const out = new URL('../public/app/', import.meta.url)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
// Un gruppo di esempio, solo se manca.
const setup = await browser.newContext({ baseURL: server, extraHTTPHeaders: { origin: server } })
await setup.request.post('/api/auth/sign-in/email', { data: { email: 'coach@example.test', password: 'dimostrazione' } })
const get = async path => (await setup.request.get(`/api/v1/${path}`)).json()
let [group] = await get('groups')
if (!group) {
  group = await (await setup.request.post('/api/v1/groups', { data: { name: 'Preparazione estate' } })).json()
  const people = (await get('clients')).filter(c => !c.archived).slice(0, 5)
  await setup.request.put(`/api/v1/groups/${group.id}/members`, { data: { clientIds: people.map(c => c.id) } })
}
const { events, members } = await get(`groups/${group.id}`)
for (const e of events) await setup.request.delete(`/api/v1/events/${e.id}`)
// Le schermate sono delle 18:30 (ora italiana), qualunque sia l'ora in cui si lancia lo script.
const now = [0, 1].map(d => new Date(new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10) + 'T17:30:00Z').getTime()).find(x => x > Date.now() - 3 * 3_600_000)
await setup.request.post(`/api/v1/groups/${group.id}/events`, { data: { title: 'Circuito', minutes: 60, place: 'Sala 2', dates: [now, now + 7 * 86_400_000] } })
const [event] = (await get(`groups/${group.id}`)).events
await setup.request.put(`/api/v1/events/${event.id}/attendance`, { data: { present: Object.fromEntries(members.slice(0, 3).map((m, i) => [m.id, i !== 2])) } })

await Promise.all([['light', 'chiaro'], ['dark', 'scuro']].map(async ([colorScheme, theme]) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme, locale: 'it-IT', timezoneId: 'Europe/Rome' })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  await page.clock.setFixedTime(now + 5 * 60_000)
  const shot = async (name) => {
    await page.waitForTimeout(600)
    const png = (await page.screenshot()).toString('base64')
    const encoder = await context.newPage()
    const webp = await encoder.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
      canvas.getContext('2d').drawImage(image, 0, 0)
      return canvas.toDataURL('image/webp', 0.82).split(',')[1]
    }, png)
    await encoder.close()
    writeFileSync(new URL(`${name}-${theme}.webp`, out), Buffer.from(webp, 'base64'))
  }
  await page.goto(app)
  await page.getByRole('button', { name: 'Ho già un account' }).click()
  if (await page.getByLabel('Indirizzo del server').count()) await page.getByLabel('Indirizzo del server').fill(server)
  await page.getByLabel('Email').fill('coach@example.test')
  await page.getByLabel('Password').fill('dimostrazione')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'Incontri di oggi e domani' }).waitFor()
  await shot('coach-oggi')
  await page.getByRole('link', { name: /Preparazione estate/ }).click()
  await page.getByRole('heading', { name: 'Partecipazione' }).waitFor()
  await shot('coach-gruppo')
}))
await browser.close()
