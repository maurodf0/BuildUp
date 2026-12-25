// Immagini per le inserzioni e anteprima per i social: node scripts/ads.mjs
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const FONT = readFileSync(createRequire(import.meta.url).resolve('@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2')).toString('base64')
const COBALT = ['#2443f5', '#1fc8ff', '#1420a8']
const MAGENTA = ['#be1482', '#ff8a3d', '#6e0a5c']
const TEAL = ['#00707f', '#b7f34a', '#00404f']
/** Pile diverse per ogni messaggio: [serie, lunghezza %, serie fatte]. */
const ADS = {
  scheda: { tone: COBALT, title: 'La scheda in pochi minuti.', text: 'Scrivi "panca 4x8 60". È già in scheda.', stack: [[4, 78, 4], [4, 100, 4], [3, 88, 3], [3, 64, 3], [3, 52, 3]] },
  offline: { tone: MAGENTA, title: 'In palestra non prende? Registra lo stesso.', text: 'Le serie restano sul telefono e arrivano al coach appena torna la rete.', stack: [[4, 70, 4], [4, 92, 4], [3, 100, 2], [3, 80, 0], [3, 60, 0]] },
  oggi: { tone: TEAL, title: 'Sai a chi scrivere, oggi.', text: 'Chi si è allenato, chi è fermo, chi aspetta una risposta.', stack: [[4, 100, 4], [3, 82, 3], [4, 90, 1], [3, 66, 3], [2, 40, 0]] },
}
const SIZES = { feed: [1080, 1350], storia: [1080, 1920], orizzontale: [1200, 628] }
const page = (ad, w, h) => {
  const wide = w > h
  const unit = wide ? h / 100 : w / 100
  const [tone, glow, deep] = ad.tone
  // Le storie lasciano libere la fascia alta e quella bassa, coperte dai comandi dell'app.
  const top = h / w > 1.6 ? 250 : unit * (wide ? 8 : 7)
  const bottom = h / w > 1.6 ? 340 : unit * (wide ? 8 : 7)
  return `<!doctype html><html lang="it"><style>
@font-face{font-family:H;src:url(data:font/woff2;base64,${FONT});font-weight:100 900}
*{box-sizing:border-box;margin:0}body{width:${w}px;height:${h}px;font-family:H;color:#fff;padding:${top}px ${unit * 7}px ${bottom}px;display:grid;${wide ? 'grid-template-columns:1.15fr 1fr;gap:6%;' : 'grid-template-rows:auto 1fr auto;'}
background:radial-gradient(70% 52% at 104% 100%,${glow},color-mix(in oklab,${glow} 50%,transparent) 40%,transparent),radial-gradient(80% 80% at -5% 105%,${deep},transparent),${tone}}
.brand{display:flex;align-items:center;gap:${unit * 1.6}px;font-weight:800;font-size:${unit * (wide ? 5.4 : 4)}px;letter-spacing:-.02em}
svg{width:1.3em}h1{font-size:${unit * (wide ? 10.5 : 11)}px;line-height:1;letter-spacing:-.035em;font-weight:800;text-wrap:balance}
p{font-size:${unit * (wide ? 5 : 4)}px;line-height:1.3;font-weight:500;margin-top:.8em;text-wrap:pretty}
.stack{align-self:${wide ? 'center' : 'end'};display:grid;gap:${unit * 1.4}px;${wide ? '' : `padding-top:${unit * 5}px`}}.row{display:flex;gap:${unit * 0.9}px}.row i{flex:1;height:${unit * (wide ? 8.5 : h / w > 1.6 ? 6.6 : 4.4)}px;border-radius:99px;background:#fff}.row i.no{opacity:.32}
.cta{display:inline-block;background:#fff;color:${deep};font-weight:800;border-radius:99px;font-size:${unit * (wide ? 4.8 : 4)}px;padding:.75em 1.4em;margin-top:${unit * (wide ? 5 : 6)}px;justify-self:start}
.copy{display:flex;flex-direction:column;align-items:flex-start;${wide ? 'justify-content:space-between' : ''}}h1{margin-top:${wide ? 0 : unit * 8}px}
</style><body>${(() => {
  const brand = '<div class="brand"><svg viewBox="0 0 24 24" fill="currentColor"><rect x="2" y="4" width="20" height="4" rx="2"/><rect x="2" y="10" width="14" height="4" rx="2"/><rect x="2" y="16" width="8" height="4" rx="2"/></svg>BUILDUP</div>'
  const stack = `<div class="stack">${ad.stack.map(([n, width, done]) => `<div class="row" style="width:${width}%">${Array.from({ length: n }, (_, i) => `<i class="${i < done ? '' : 'no'}"></i>`).join('')}</div>`).join('')}</div>`
  const cta = '<span class="cta">14 giorni gratis, senza carta</span>'
  return wide ? `<div class="copy">${brand}<div><h1>${ad.title}</h1><p>${ad.text}</p></div>${cta}</div>${stack}` : `<div class="copy">${brand}<h1>${ad.title}</h1><p>${ad.text}</p></div>${stack}${cta}`
})()}</body></html>`
}
const out = fileURLToPath(new URL('../inserzioni/', import.meta.url))
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const shoot = async (html, width, height, path) => {
  const tab = await browser.newPage({ viewport: { width, height } })
  await tab.setContent(html)
  await tab.evaluate(() => document.fonts.ready)
  const over = await tab.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])
  if (over.some(v => v > 0)) throw new Error(`Trabocca: ${path} ${over}`)
  await tab.screenshot({ path })
  await tab.close()
}
for (const [name, ad] of Object.entries(ADS)) for (const [size, [w, h]] of Object.entries(SIZES)) await shoot(page(ad, w, h), w, h, `${out}${name}-${size}.png`)
await shoot(page({ ...ADS.scheda, title: 'La scheda in pochi minuti. Nessuna serie persa.', text: 'Il pannello per personal trainer, con l\'app per chi alleni.' }, 1200, 630), 1200, 630, fileURLToPath(new URL('../public/og.png', import.meta.url)))
await browser.close()
