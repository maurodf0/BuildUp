import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const list = (page: Page) => page.getByRole('list', { name: 'La tua scheda di prova' }).getByRole('listitem')

test('la scheda scritta sul sito si ritrova nel pannello dopo l\'iscrizione', async ({ page }) => {
  await page.goto('/?utm_source=instagram&utm_medium=cpc&utm_campaign=offline')
  await page.getByLabel('Scrivi il prossimo esercizio').fill('curl manubri 3x12 12,5')
  await page.keyboard.press('Enter')
  await expect(list(page)).toHaveCount(4)
  await expect(list(page).last()).toContainText(/Curl con manubri\s*3 × 12\s*12,5 kg/)
  await page.getByRole('button', { name: 'Togli Squat con bilanciere' }).click()
  await expect(list(page)).toHaveCount(3)
  const email = `${randomUUID()}@example.test`
  await page.getByLabel('La tua email').fill(email)
  await page.getByRole('button', { name: 'Crea il tuo account' }).click()
  await expect(page.getByText('La scheda che hai scritto ti aspetta')).toBeVisible()
  await expect(page.getByLabel('Email')).toHaveValue(email)
  await page.getByLabel('Nome e cognome').fill('Marta Conti')
  await page.getByLabel('Password').fill('una-password-lunga')
  await page.getByRole('button', { name: 'Crea account' }).click()
  await page.getByRole('button', { name: 'Inizia' }).click()
  await expect(page).toHaveURL(/\/schede\/[\w-]{36}$/)
  const names = page.locator('[data-col="exercise"] > span:first-child')
  await expect(names).toHaveText(['Panca piana con bilanciere', 'Rematore con bilanciere', 'Curl con manubri'])
  const read = (path: string): Promise<any> => page.evaluate(p => fetch(p).then(r => r.json()), path)
  const [created] = (await read('/api/v1/programs')).filter((p: any) => p.name === 'La mia prima scheda')
  const { draft } = await read(`/api/v1/programs/${created.id}`)
  expect(draft.days[0].blocks.at(-1).slots[0]).toMatchObject({ sets: 3, target: { min: 12, max: 12 }, load: '12.5' })
})

for (const [width, shown, hidden] of [[390, 'la scheda di oggi', 'pannello del coach'], [1440, 'pannello del coach', 'la scheda di oggi']] as const) {
  test(`a ${width} px l'apertura mostra le schermate giuste, già caricate`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const visible = page.locator('.hero img').filter({ visible: true })
    await expect(visible).toHaveCount(2)
    await expect(page.locator('.hero').getByAltText(new RegExp(shown))).toBeVisible()
    await expect(page.locator('.hero').getByAltText(hidden)).toBeHidden()
    for (const img of await visible.all()) await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  })
}

test('un esercizio sconosciuto spiega cosa fare', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Scrivi il prossimo esercizio').fill('zzz 3x5')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toContainText('non è tra i')
  await expect(list(page)).toHaveCount(3)
})

test('prova offline: le serie aspettano sul telefono e poi arrivano', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('switch', { name: 'Stacca la rete' }).click()
  await page.locator('#allena').getByRole('button', { name: 'Registra serie 2' }).click()
  await expect(page.locator('#allena').getByText(/^1:(30|2\d)$/)).toBeVisible()
  await page.locator('#allena').getByRole('button', { name: 'Registra serie 3' }).click()
  await expect(page.getByText('Salvato sul telefono, 2 da inviare')).toBeVisible()
  await expect(page.getByText('1 serie su 17 arrivate')).toBeVisible()
  await page.getByRole('button', { name: 'Chiudi l\'app' }).click()
  await page.getByRole('button', { name: 'Riapri l\'app' }).click()
  await expect(page.locator('#allena').getByRole('button', { name: 'Registra serie 4' })).toBeVisible()
  await page.getByRole('switch', { name: 'Riattacca la rete' }).click()
  await expect(page.getByText('3 serie su 17 arrivate')).toBeVisible()
})

for (const [width, height, colorScheme] of [[360, 740, 'light'], [390, 844, 'dark'], [768, 1024, 'light'], [1440, 900, 'light'], [1440, 900, 'dark'], [1920, 1080, 'light']] as const) {
  test(`a ${width} px, tema ${colorScheme}, il testo si legge e nulla trabocca`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme })
    await page.goto('/', { waitUntil: 'networkidle' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    for (const d of await page.locator('details').all()) await d.evaluate((e: HTMLDetailsElement) => { e.open = true })
    // Si fotografa la pagina senza testo e si misura il contrasto con i pixel che stanno davvero dietro ogni riga.
    const texts = await page.evaluate(() => {
      const found: { text: string, color: string, size: number, bold: boolean, x: number, y: number, w: number, h: number }[] = []
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode
        const parent = node.parentElement!
        if (!node.textContent!.trim() || parent.offsetWidth <= 1) continue
        const style = getComputedStyle(parent)
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const r of range.getClientRects()) if (r.width > 2) found.push({ text: node.textContent!.trim().slice(0, 30), color: style.color, size: Number.parseFloat(style.fontSize), bold: Number(style.fontWeight) >= 700, x: r.x, y: r.y + scrollY, w: r.width, h: r.height })
      }
      return found
    })
    await page.addStyleTag({ content: '* { color: transparent !important; -webkit-text-fill-color: transparent !important } header { position: static !important } svg, img { visibility: hidden }' })
    const shot = (await page.screenshot({ fullPage: true })).toString('base64')
    const bad = await page.evaluate(async ({ shot, texts }) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
      const context = canvas.getContext('2d', { willReadFrequently: true })!
      context.drawImage(image, 0, 0)
      const probe = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!
      const light = (rgb: ArrayLike<number>) => {
        const [r, g, b] = [0, 1, 2].map((i) => { const c = rgb[i]! / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }) as [number, number, number]
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      return texts.flatMap((t) => {
        probe.fillStyle = t.color
        probe.fillRect(0, 0, 1, 1)
        const text = light(probe.getImageData(0, 0, 1, 1).data)
        const ratios = [0.02, 0.5, 0.98].flatMap(fx => [0.2, 0.8].map((fy) => {
          const back = light(context.getImageData(Math.min(image.width - 1, t.x + t.w * fx), Math.min(image.height - 1, t.y + t.h * fy), 1, 1).data)
          return (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05)
        }))
        const worst = Math.min(...ratios)
        return worst < (t.size >= 24 || (t.size >= 18.66 && t.bold) ? 3 : 4.5) ? [`${worst.toFixed(2)} ${t.text}`] : []
      })
    }, { shot, texts })
    expect(texts.length).toBeGreaterThan(40)
    expect([...new Set(bad)]).toEqual([])
    expect(errors).toEqual([])
  })
}

test('il marchio si prova: nome e colore cambiano l\'app', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Il nome del tuo studio').fill('Studio Riva')
  await page.getByRole('radio', { name: 'Magenta' }).check()
  const phone = page.getByRole('img', { name: 'L\'app con il marchio Studio Riva, colore Magenta' })
  await expect(phone).toBeVisible()
  await expect(phone).toHaveAttribute('data-tone', '1')
  await expect(phone.getByText('Studio Riva')).toBeVisible()
})

test('le pagine per gli store ci sono', async ({ page }) => {
  await page.goto('/elimina-account')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eliminare l\'account')
  await expect(page.getByRole('link', { name: 'Accedi' }).first()).toHaveAttribute('href', 'http://localhost:3190/accesso')
  await page.goto('/privacy')
  await expect(page.getByRole('note')).toContainText('Bozza')
})

test('le novità ci sono, con le loro schermate', async ({ page }) => {
  await page.goto('/')
  for (const name of ['Porta con te i clienti che hai già.', 'Dodici settimane, preparate una volta.', 'Il carico non sale più? Scegli tu la mossa.', 'Ti alleni senza coach? L\'app funziona anche così.']) await expect(page.getByRole('heading', { name })).toBeVisible()
  for (const image of await page.locator('#arrivi img, #da-solo img, #fermi img').all()) {
    await image.scrollIntoViewIfNeeded()
    await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(600)
  }
  await page.getByText('Si può usare senza un coach?').click()
  await expect(page.getByText(/scegli "Mi alleno da solo"/)).toBeVisible()
})

test('il percorso si scorre, anche da tastiera, e dice cosa parte', async ({ page }) => {
  await page.goto('/')
  const week = page.getByRole('slider', { name: 'Settimana del percorso' })
  await week.scrollIntoViewIfNeeded()
  const section = page.locator('#percorsi')
  await expect(section.getByText('Parte la scheda Base, con 3 allenamenti')).toBeVisible()
  for (let i = 0; i < 4; i++) await week.press('ArrowRight')
  await expect(section.getByText('Parte la scheda Forza, al posto di Base.')).toBeVisible()
  await week.press('End')
  await expect(section.getByText('Arriva il check, con sette giorni per compilarlo.')).toBeVisible()
  await expect(week).toHaveAttribute('aria-valuetext', /^Settimana 12 di 12/)
})

test('chi scrive prima che la pagina sia pronta non perde nulla', async ({ page }) => {
  let release = () => {}
  const ready = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/_nuxt/*.js', async (route) => { await ready; await route.continue() })
  await page.goto('/', { waitUntil: 'commit' })
  await page.getByLabel('La tua email').fill('nome@example.test')
  await page.getByLabel('Scrivi il prossimo esercizio').fill('curl manubri 3x12 12,5')
  await page.keyboard.press('Enter')
  await expect(list(page)).toHaveCount(3)
  release()
  await expect(list(page)).toHaveCount(4)
  await expect(list(page).last()).toContainText('Curl con manubri')
  await expect(page.getByLabel('La tua email')).toHaveValue('nome@example.test')
  expect(new URL(page.url()).search).toBe('')
})
