// Immagini per le inserzioni e anteprima per i social: node scripts/ads.mjs
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const FONT = readFileSync(createRequire(import.meta.url).resolve('@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2')).toString('base64')
const INK = '#111'
/** Ogni messaggio mostra la schermata vera di cui parla: `phone` per l'app, `panel` per il pannello. Prima vanno rifatti gli scatti con app.mjs e panel.mjs. */
const shot = file => `data:image/webp;base64,${readFileSync(new URL(`../public/${file}.webp`, import.meta.url)).toString('base64')}`
const ADS = {
  scheda: { title: 'La scheda in pochi minuti.', text: 'Scrivi "panca 4x8 60". È già in scheda.', panel: 'pannello/editor-chiaro' },
  offline: { title: 'In palestra non prende? Registra lo stesso.', text: 'Le serie restano sul telefono e arrivano al coach appena torna la rete.', phone: 'app/allenamento-chiaro' },
  oggi: { title: 'Sai a chi scrivere, oggi.', text: 'Chi si è allenato, chi è fermo, chi aspetta una risposta.', panel: 'pannello/oggi-chiaro' },
}
const SIZES = { feed: [1080, 1350], storia: [1080, 1920], orizzontale: [1200, 628] }
const page = (ad, w, h) => {
  const wide = w > h
  const unit = wide ? h / 100 : w / 100
  // Le storie lasciano libere la fascia alta e quella bassa, coperte dai comandi dell'app.
  const top = h / w > 1.6 ? 250 : unit * (wide ? 8 : 7)
  const bottom = h / w > 1.6 ? 340 : unit * (wide ? 8 : 7)
  return `<!doctype html><html lang="it"><style>
@font-face{font-family:H;src:url(data:font/woff2;base64,${FONT});font-weight:100 900}
*{box-sizing:border-box;margin:0}body{width:${w}px;height:${h}px;font-family:H;color:${INK};padding:${top}px ${unit * 7}px ${bottom}px;display:grid;${wide ? 'grid-template-columns:1.15fr 1fr;gap:6%;' : 'grid-template-rows:auto 1fr auto;'}
background:#fff}
.brand{display:flex;align-items:center;gap:${unit * 1.6}px;font-weight:800;font-size:${unit * (wide ? 5.4 : 4)}px;letter-spacing:-.02em}
svg{width:1.3em}h1{font-size:${unit * (wide ? 10.5 : 11)}px;line-height:1;letter-spacing:-.035em;font-weight:800;text-wrap:balance}
p{font-size:${unit * (wide ? 5 : 4)}px;line-height:1.3;font-weight:500;color:#3a3a3a;margin-top:.8em;text-wrap:pretty}
.shot{position:relative;min-height:0;${wide ? `margin:${-top}px ${-unit * 7}px ${-bottom}px 0` : `margin:${unit * 6}px ${ad.phone ? 0 : -unit * 7}px 0 0`};overflow:hidden}
.shot img{position:absolute;top:${wide ? unit * 9 : 0}px;display:block;border:${unit * 0.5}px solid ${INK}}
.shot .phone{width:${wide ? 62 : h / w > 1.6 ? 74 : 60}%;left:50%;translate:-50% 0;border-radius:${unit * 6}px ${unit * 6}px 0 0;border-width:${unit * 1.2}px ${unit * 1.2}px 0}
${ad.phone && !wide ? `.shot{border:${unit * 0.8}px solid ${INK};border-radius:${unit * 4}px}.shot .phone{width:100%;translate:-50% -26%;border:0;border-radius:0}` : ''}
.shot .panel{width:${wide ? 230 : 190}%;left:0;border-radius:${unit * 2.4}px 0 0 0;border-width:${unit * 0.5}px 0 0 ${unit * 0.5}px}
.cta{display:inline-block;background:${INK};color:#fff;font-weight:800;border-radius:99px;font-size:${unit * (wide ? 4.8 : 4)}px;padding:.75em 1.4em;margin-top:${unit * (wide ? 5 : 6)}px;justify-self:start}
.copy{display:flex;flex-direction:column;align-items:flex-start;${wide ? 'justify-content:space-between' : ''}}h1{margin-top:${wide ? 0 : unit * 8}px}
</style><body>${(() => {
  const brand = '<div class="brand"><svg viewBox="0 0 24 24" fill="currentColor"><rect x="2" y="4" width="20" height="4" rx="2"/><rect x="2" y="10" width="14" height="4" rx="2"/><rect x="2" y="16" width="8" height="4" rx="2"/></svg>BUILDUP</div>'
  const image = `<div class="shot"><img class="${ad.phone ? 'phone' : 'panel'}" src="${shot(ad.phone ?? ad.panel)}" alt=""></div>`
  const cta = '<span class="cta">14 giorni gratis, senza carta</span>'
  return wide ? `<div class="copy">${brand}<div><h1>${ad.title}</h1><p>${ad.text}</p></div>${cta}</div>${image}` : `<div class="copy">${brand}<h1>${ad.title}</h1><p>${ad.text}</p></div>${image}${cta}`
})()}</body></html>`
}
const out = fileURLToPath(new URL('../inserzioni/', import.meta.url))
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const shoot = async (html, width, height, path) => {
  const tab = await browser.newPage({ viewport: { width, height } })
  await tab.setContent(html)
  await tab.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]))
  const over = await tab.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])
  if (over.some(v => v > 0)) throw new Error(`Trabocca: ${path} ${over}`)
  await tab.screenshot({ path })
  await tab.close()
}
for (const [name, ad] of Object.entries(ADS)) for (const [size, [w, h]] of Object.entries(SIZES)) await shoot(page(ad, w, h), w, h, `${out}${name}-${size}.png`)
await shoot(page({ ...ADS.scheda, title: 'La scheda in pochi minuti. Nessuna serie persa.', text: 'Il pannello per personal trainer, con l\'app per chi alleni.', panel: undefined, phone: 'app/allenamento-chiaro' }, 1200, 630), 1200, 630, fileURLToPath(new URL('../public/og.png', import.meta.url)))
await browser.close()
