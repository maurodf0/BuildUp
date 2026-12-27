import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test.use({ extraHTTPHeaders: { 'x-forwarded-for': `10.9.${Math.floor(Math.random() * 250)}.7` } })
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

test('marchio, pagina pubblica, richiesta da un visitatore e nuovo cliente', async ({ page, browser, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  const slug = `marta-${randomUUID().slice(0, 8)}`
  const post = async (path: string, data: unknown) => expect((await page.request.post(path, { data, headers: { origin: baseURL! } })).status()).toBe(200)
  await post('/api/auth/sign-up/email', { name: 'Marta', email: `${randomUUID()}@example.test`, password: 'una-password-lunga' })
  await post('/api/v1/setup', { name: 'Marta Conti' })

  await page.goto('/crescita?vista=marchio')
  await page.locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG })
  await page.getByRole('button', { name: 'Usa il colore #0f766e' }).click()
  await page.getByLabel('Telefono').fill('333 1234567')
  await page.getByLabel('Instagram').fill('https://www.instagram.com/marta.conti/')
  await page.getByRole('button', { name: 'Salva', exact: true }).click()
  await expect(page.getByText('Marchio aggiornato').first()).toBeVisible()
  const { brand, contact } = await (await page.request.get('/api/v1/profile')).json()
  expect(brand).toMatchObject({ name: 'Marta Conti', accent: '#0f766e', logo: expect.stringMatching(/^data:image\/png/) })
  expect(contact.instagram).toBe('marta.conti')

  await page.getByRole('link', { name: 'Pagina pubblica' }).click()
  await page.getByLabel('Titolo', { exact: true }).fill('Forza dopo i 40')
  await page.getByLabel('Indirizzo').fill(slug)
  await page.getByRole('button', { name: 'Pubblica la pagina' }).click()
  await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Forza dopo i 40' })).toBeVisible()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Immagine per storie' }).click()
  expect((await file).suggestedFilename()).toBe('story.png')

  // Un visitatore senza account, con il link di Instagram.
  const visitor = await browser.newContext({ baseURL: baseURL!, javaScriptEnabled: false, userAgent: 'Mozilla/5.0 visitatore' })
  const site = await visitor.newPage()
  await site.goto(`/c/${slug}?da=instagram`)
  await site.getByLabel('Nome').fill('Davide Sala')
  await site.getByLabel('Telefono').fill('347 7654321')
  await site.getByRole('button', { name: 'Invia la richiesta' }).click()
  await expect(site.getByRole('heading', { name: 'Richiesta inviata' })).toBeVisible()
  await visitor.close()

  await page.goto('/')
  await page.getByRole('link', { name: /Davide Sala/ }).first().click()
  await page.getByRole('button', { name: 'Scrivi un messaggio' }).click()
  await expect(page.getByLabel('Testo')).toHaveValue(/^Ciao Davide, sono Marta Conti\./)
  expect(await page.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toContain('https://wa.me/393477654321?text=')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Diventa cliente' }).click()
  await page.waitForURL(/\/clienti\//)
  await expect(page.getByRole('img', { name: 'Codice QR dell\'invito' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'Davide Sala', level: 1 })).toBeVisible()

  await page.goto('/crescita?vista=numeri')
  await expect(page.getByRole('row', { name: /instagram 1 1 1/i })).toBeVisible()
  expect(errors).toEqual([])
})
