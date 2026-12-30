import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const start = async (page: Page) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Prova con dati di esempio' }).click()
  await page.getByRole('button', { name: 'Inizia allenamento' }).click()
  await expect(page.getByTestId('register')).toBeVisible()
}
const place = (page: Page) => page.evaluate(() => `${document.querySelector('h1')?.textContent} ${document.querySelector('[data-testid=register]')?.textContent}`)
/** Registra una serie e aspetta che l'app sia passata alla successiva. */
const register = async (page: Page) => {
  const before = await place(page)
  await page.getByTestId('register').click()
  await expect.poll(() => place(page)).not.toBe(before)
}

test('accettazione 1: offline, 20 serie, processo ucciso, riapertura', async ({ baseURL }) => {
  const profile = mkdtempSync(join(tmpdir(), 'buildup-e2e-'))
  const launch = () => chromium.launchPersistentContext(profile, { baseURL, locale: 'it-IT', viewport: { width: 390, height: 844 } })
  const first = await launch()
  const page = first.pages()[0]!
  await start(page)
  await first.setOffline(true)
  for (let i = 0; i < 20; i++) await register(page)
  const where = await place(page)

  // Nessuna chiusura ordinata: il processo del browser viene ucciso.
  const closed = new Promise(resolve => first.once('close', resolve))
  execFileSync('pkill', ['-KILL', '-f', profile])
  await closed

  const second = await launch()
  const reopened = second.pages()[0]!
  await reopened.goto('/')
  await expect(reopened.getByTestId('register')).toBeVisible()
  expect(await place(reopened)).toBe(where)
  await reopened.getByRole('button', { name: /apri l'elenco/ }).click()
  const list = reopened.getByRole('dialog').getByRole('listitem')
  await expect(list).toHaveCount(7)
  const counts = await list.getByText(/\d di \d/).allTextContents()
  expect(counts.map(c => Number(/(\d) di/.exec(c)![1])).reduce((a, b) => a + b)).toBe(20)
  await second.close()
})

test('accettazione 5: "12,5" resta 12,5 e i formati ambigui sono rifiutati', async ({ page }) => {
  await start(page)
  const weight = page.getByLabel('Peso in kg')
  await weight.fill('1.250')
  await page.getByTestId('register').click()
  await expect(page.getByRole('alert')).toHaveText('Al massimo due decimali')
  await weight.fill('12,5')
  await register(page)
  await expect(page.getByRole('button', { name: /Modifica serie 1: 12,5 × 8/ })).toBeVisible()
  await weight.fill('12.5')
  await register(page)
  await expect(page.getByRole('button', { name: /Modifica serie 2: 12,5 × 8/ })).toBeVisible()
})

test('i valori digitati e il timer sopravvivono alla ricarica', async ({ page }) => {
  await start(page)
  await register(page)
  await page.getByLabel('Peso in kg').fill('61,2')
  await page.waitForTimeout(3000)
  await page.reload()
  await expect(page.getByLabel('Peso in kg')).toHaveValue('61,2')
  const [minutes, seconds] = (await page.getByTestId('rest-clock').textContent())!.split(':').map(Number)
  const left = minutes! * 60 + seconds!
  expect(left).toBeLessThanOrEqual(147)
  expect(left).toBeGreaterThan(135)
})

test('due tocchi ravvicinati registrano una serie sola', async ({ page }) => {
  await start(page)
  await page.getByTestId('register').evaluate((button: HTMLElement) => {
    button.click()
    button.click()
  })
  await expect(page.getByTestId('register')).toHaveText('Registra serie 2')
  await expect(page.getByRole('button', { name: /^Modifica serie/ })).toHaveCount(1)
})

test('un tocco su Registra mentre si salva lo sforzo non si perde', async ({ page }) => {
  await start(page)
  await register(page)
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('[aria-label="2 di riserva"]')!.click()
    document.querySelector<HTMLElement>('[data-testid=register]')!.click()
  })
  await expect(page.getByTestId('register')).toHaveText('Registra serie 3')
  await expect(page.getByTestId('set-row').first()).toContainText('2 di riserva')
  await expect(page.getByRole('button', { name: /^Modifica serie/ })).toHaveCount(2)
})

test('modifica, eliminazione e riempimento della serie mancante', async ({ page }) => {
  await start(page)
  await register(page)
  await register(page)
  await page.getByRole('button', { name: /Modifica serie 1/ }).click()
  await page.getByRole('button', { name: 'Aggiungi 2,5 kg' }).click()
  await page.getByRole('button', { name: 'Salva modifica' }).click()
  await expect(page.getByRole('button', { name: /Modifica serie 1: 62,5 × 8/ })).toBeVisible()
  await page.getByRole('button', { name: /Modifica serie 1/ }).click()
  await page.getByRole('button', { name: 'Elimina' }).click()
  await expect(page.getByTestId('register')).toHaveText('Registra serie 1')
})

test('timer: allunga, accorcia, salta', async ({ page }) => {
  await start(page)
  await register(page)
  const clock = page.getByTestId('rest-clock')
  await page.getByRole('button', { name: '15 secondi in più' }).click()
  await expect(clock).toHaveText(/^2:4\d$/)
  await page.getByRole('button', { name: 'Salta' }).click()
  await expect(clock).toBeHidden()
})

test('sostituzione e nota restano nella sessione', async ({ page }) => {
  await start(page)
  await register(page)
  await page.getByRole('button', { name: 'Nota', exact: true }).click()
  await page.getByRole('textbox', { name: 'Nota sull\'esercizio' }).fill('Spalla rigida')
  await page.keyboard.press('Escape')
  await expect(page.getByText('Spalla rigida')).toBeVisible()
  await page.getByRole('button', { name: 'Sostituisci' }).click()
  await page.getByRole('button', { name: 'Chest press' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chest press')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chest press')
  await expect(page.getByText('Spalla rigida')).toBeVisible()
  // La serie già fatta conserva il suo esercizio.
  await expect(page.getByTestId('set-row').first()).toContainText('Panca piana con bilanciere')
})

test('concludere in anticipo salva e propone il giorno successivo', async ({ page }) => {
  await start(page)
  await register(page)
  await page.getByRole('button', { name: /apri l'elenco/ }).click()
  await page.getByRole('button', { name: 'Concludi allenamento' }).click()
  await expect(page.getByText('Mancano 20 serie')).toBeVisible()
  await page.getByRole('button', { name: 'Concludi allenamento' }).click()
  await expect(page.getByRole('heading', { name: 'Allenamento completato' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Salvato sul telefono' })).toBeVisible()
  await page.getByRole('link', { name: 'Torna a oggi' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trazione')
})

test('se i dati non si aprono lo dice e permette di riprovare', async ({ context }) => {
  const first = await context.newPage()
  await start(first)
  const second = await context.newPage()
  await second.goto('/')
  await expect(second.getByRole('heading', { name: 'Non riesco ad aprire i tuoi dati' })).toBeVisible()
  await first.close()
  await second.getByRole('button', { name: 'Riprova' }).click()
  await expect(second.getByTestId('register')).toBeVisible()
})

test('un peso lungo con il testo ingrandito resta leggibile per intero', async ({ page }) => {
  await start(page)
  const weight = page.getByLabel('Peso in kg')
  await page.addStyleTag({ content: 'html { font-size: 130% }' })
  for (const value of ['1002,25', '62,5']) {
    await weight.fill(value)
    expect(await weight.evaluate((e: HTMLInputElement) => e.scrollWidth - e.clientWidth), value).toBeLessThanOrEqual(0)
  }
  // Un valore corto torna alla dimensione piena.
  expect(await weight.evaluate(e => e.style.fontSize)).toBe('1.5rem')
})
