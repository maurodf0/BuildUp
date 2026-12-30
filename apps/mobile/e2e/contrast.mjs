// Misura il contrasto del testo bianco sui pixel reali delle sfumature, per ogni colore del giorno e tema.
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const out = process.argv[2] ?? 'screenshots'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
let failed = false

async function measure(page, label, selector, minimum) {
  const boxes = await page.evaluate((s) => {
    const list = []
    for (const root of document.querySelectorAll(s)) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        if (!walker.currentNode.textContent.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(walker.currentNode)
        const { x, y, width, height } = range.getBoundingClientRect()
        if (width && y >= 0 && y + height <= innerHeight) list.push({ x, y, width, height, text: walker.currentNode.textContent.trim() })
      }
    }
    return list
  }, selector)
  const style = await page.addStyleTag({ content: '* { color: transparent !important }' })
  const image = (await page.screenshot()).toString('base64')
  await style.evaluate(e => e.remove())
  const worst = await page.evaluate(async ({ image, boxes }) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob())
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
    context.drawImage(bitmap, 0, 0)
    const channel = v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    return boxes.map((b) => {
      const { data } = context.getImageData(b.x, b.y, Math.max(1, b.width), Math.max(1, b.height))
      let light = 0
      for (let i = 0; i < data.length; i += 4) light = Math.max(light, 0.2126 * channel(data[i] / 255) + 0.7152 * channel(data[i + 1] / 255) + 0.0722 * channel(data[i + 2] / 255))
      return { text: b.text, ratio: 1.05 / (light + 0.05) }
    }).sort((a, b) => a.ratio - b.ratio)[0]
  }, { image, boxes })
  const ok = worst.ratio >= minimum
  failed ||= !ok
  console.log(ok ? 'ok ' : 'NO ', label.padEnd(28), worst.ratio.toFixed(2), worst.text)
}

async function run(colorScheme) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme, deviceScaleFactor: 1, locale: 'it-IT' })
  const page = await context.newPage()
  await page.goto(process.env.URL ?? 'http://localhost:3100')
  await page.getByRole('button', { name: 'Prova con dati di esempio' }).click()
  await page.getByRole('button', { name: 'Inizia allenamento' }).waitFor()
  for (let tone = 0; tone < 5; tone++) {
    await page.evaluate((t) => { document.documentElement.dataset.tone = String(t) }, tone)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/tono-${tone}-${colorScheme}.png` })
    await measure(page, `${colorScheme} ${tone} titolo`, 'header h1', 3)
    await measure(page, `${colorScheme} ${tone} testo`, 'header p, header ol', 4.5)
    await measure(page, `${colorScheme} ${tone} pulsante`, 'button', 4.5)
  }
  await page.getByRole('button', { name: 'Inizia allenamento' }).click()
  await page.getByTestId('register').click()
  await page.getByTestId('rest-clock').waitFor()
  for (let tone = 1; tone < 5; tone++) {
    await page.evaluate((t) => { document.documentElement.dataset.tone = String(t) }, tone)
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${out}/allenamento-${tone}-${colorScheme}.png` })
    await measure(page, `${colorScheme} ${tone} allenamento`, 'header p, header button, main > div:first-child', 4.5)
  }
  await context.close()
}
await Promise.all(['light', 'dark'].map(run))
await browser.close()
process.exit(failed ? 1 : 0)
