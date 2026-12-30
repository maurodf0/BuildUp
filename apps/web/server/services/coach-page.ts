import type { Contact, PublicPage } from '@buildup/shared'
import { brandTones, toneStyle, whatsappLink } from '@buildup/shared'

/** Pagina pubblica del coach: HTML dal server, senza JavaScript. Si apre subito anche con poca rete e si legge nelle anteprime dei link. */
export interface PageData { name: string, accent: string | null, logo: string | null, contact: Contact, page: PublicPage, url: string, source: string, branded: boolean, reviews: { text: string, name: string }[] }
export interface FormState { sent?: boolean, error?: string, values?: Record<string, string> }

const escape = (v: string) => v.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const paragraphs = (v: string) => v.split(/\n{2,}/).map(p => `<p>${escape(p.trim()).replaceAll('\n', '<br>')}</p>`).join('')

const CSS = `
@font-face{font-family:Hanken;src:url(/font/hanken.woff2) format("woff2");font-weight:100 900;font-display:swap}
*{box-sizing:border-box;margin:0}
:root{color-scheme:light dark;--bg:#fbfbfa;--text:#1c1b19;--soft:#595650;--line:#dddbd5;--field:#fff;--edge:#8c8982;--action:var(--tone)}
@media(prefers-color-scheme:dark){:root{--bg:#121110;--text:#f4f2ee;--soft:#c4c1ba;--line:#33312d;--field:#1d1c1a;--edge:#7d7a72}}
html{font:400 1.0625rem/1.55 Hanken,system-ui,sans-serif;color:var(--text);background:var(--bg);-webkit-text-size-adjust:100%}
a{color:inherit}:focus-visible{outline:3px solid var(--text);outline-offset:3px;border-radius:.4rem}
.wrap{max-width:70rem;margin:auto;padding:0 1.25rem}
header{color:#fff;background:radial-gradient(60rem 32rem at 108% -10%,var(--tone-glow),transparent 62%),radial-gradient(50rem 34rem at -10% 110%,var(--tone-deep),transparent 70%),var(--tone)}
header :focus-visible{outline-color:#fff}
header .wrap{padding-top:1.75rem;padding-bottom:5rem}
.who{display:flex;align-items:center;gap:.9rem;font-weight:700;font-size:1.2rem}
.who img{height:3.25rem;max-width:11rem;object-fit:contain;background:#fff;border-radius:.8rem;padding:.35rem}
h1{margin-top:3.5rem;font-size:clamp(2.35rem,6.4vw,4.4rem);line-height:1.04;font-weight:750;letter-spacing:-.025em;max-width:17ch;text-wrap:balance}
.place{margin-top:1.1rem;font-size:1.15rem}
.go{display:inline-flex;align-items:center;min-height:3.25rem;margin-top:2rem;padding:0 1.6rem;border-radius:9rem;background:#fff;color:var(--tone-deep);font-weight:700;text-decoration:none}
main.wrap{display:grid;gap:3.5rem;padding-top:3.5rem;padding-bottom:4.5rem}
h2{font-size:1.6rem;line-height:1.2;letter-spacing:-.015em;margin-bottom:1rem;text-wrap:balance}
blockquote{padding:1.35rem 0;border-top:1px solid var(--line)}blockquote p{font-size:1.2rem;line-height:1.5}blockquote footer{border:0;padding:.55rem 0 0;font-weight:600;color:var(--text)}
section p+p{margin-top:1em}.about{max-width:65ch}
.services{list-style:none;padding:0}.services li{padding:1.15rem 0;border-top:1px solid var(--line)}.services strong{display:block;font-size:1.2rem}.services span{color:var(--soft)}
label{display:block;margin-top:1.05rem;font-weight:600}label small{font-weight:400;color:var(--soft);font-size:.95rem}
input,textarea{display:block;width:100%;min-height:3.25rem;margin-top:.35rem;padding:.75rem 1rem;font:inherit;color:inherit;background:var(--field);border:1px solid var(--edge);border-radius:.9rem}
textarea{min-height:7rem;resize:vertical}
input:focus,textarea:focus{outline:3px solid var(--action);outline-offset:0}
button{width:100%;min-height:3.5rem;margin-top:1.4rem;border:0;border-radius:9rem;font:inherit;font-weight:700;color:#fff;background:var(--tone);cursor:pointer}
.note{margin-top:1rem;font-size:.95rem;color:var(--soft)}.error{margin-top:1rem;font-weight:600;color:#b3261e}
@media(prefers-color-scheme:dark){.error{color:#ffb4ab}}
.trap{position:absolute;left:-99rem}
.contacts{display:flex;flex-wrap:wrap;gap:.35rem 1.5rem;margin-top:1.75rem;padding:0;list-style:none}.contacts a{display:inline-flex;align-items:center;min-height:2.75rem;font-weight:600}
footer{border-top:1px solid var(--line);padding:1.5rem 0 2.5rem;color:var(--soft);font-size:.95rem}
@media(min-width:60rem){main.wrap{grid-template-columns:minmax(0,1fr) 25rem;gap:3.5rem 6rem;align-items:start}.ask{grid-column:2;grid-row:1/span 3;margin-top:-13rem;padding:1.9rem;background:var(--bg);border-radius:1.75rem;box-shadow:0 1.5rem 4rem -1.5rem #0006}header .wrap{padding-bottom:9rem;min-height:33rem}h1{max-width:12ch}}
`

export function renderPage(d: PageData, form: FormState = {}): string {
  const tones = brandTones(d.branded && d.accent ? d.accent : '#2443f5')
  const title = d.page.headline || `Allenati con ${d.name}`
  const place = [d.page.city, d.page.online ? 'online' : ''].filter(Boolean).join(' e ')
  const whatsapp = whatsappLink(d.contact.phone, 'Ciao, ho visto la tua pagina e vorrei qualche informazione.')
  const contacts = [
    whatsapp && `<a href="${escape(whatsapp)}" rel="noopener">WhatsApp</a>`, d.contact.email && `<a href="mailto:${escape(d.contact.email)}">${escape(d.contact.email)}</a>`,
    d.contact.instagram && `<a href="https://www.instagram.com/${escape(d.contact.instagram)}" rel="noopener">Instagram</a>`, d.contact.website && `<a href="${escape(d.contact.website)}" rel="noopener">Sito web</a>`,
  ].filter(Boolean)
  const value = (k: string) => escape(form.values?.[k] ?? '')
  const input = (name: string, label: string, extra: string, hint = '') => `<label>${label}${hint && ` <small>${hint}</small>`}<input name="${name}" value="${value(name)}" ${extra}></label>`
  const ask = form.sent
    ? `<h2>Richiesta inviata</h2><p role="status">${escape(d.name)} ti ricontatterà appena possibile.</p>`
    : `<h2>Scrivi a ${escape(d.name)}</h2>${form.error ? `<p class="error" role="alert">${escape(form.error)}</p>` : ''}
<form method="post" action="?da=${encodeURIComponent(d.source)}#contatto">
${input('name', 'Nome', 'required maxlength="80" autocomplete="name"')}
${input('phone', 'Telefono', 'type="tel" maxlength="30" autocomplete="tel"', 'o email, come preferisci')}
${input('email', 'Email', 'type="email" maxlength="200" autocomplete="email"')}
${input('goal', 'Obiettivo', 'maxlength="120"', 'facoltativo')}
<label>Messaggio <small>facoltativo</small><textarea name="message" maxlength="1000">${value('message')}</textarea></label>
<label class="trap" aria-hidden="true">Lascia vuoto<input name="website" tabindex="-1" autocomplete="off"></label>
<button>Invia la richiesta</button>
<p class="note">I tuoi dati arrivano a ${escape(d.name)}, che li usa solo per risponderti. Non scrivere qui informazioni sulla salute.${d.page.privacyUrl ? ` <a href="${escape(d.page.privacyUrl)}" rel="noopener">Informativa privacy</a>` : ''}</p>
</form>`
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(d.name)}</title>
<meta name="description" content="${escape(title)}"><meta property="og:title" content="${escape(d.name)}"><meta property="og:description" content="${escape(title)}"><meta property="og:type" content="profile"><meta property="og:url" content="${escape(d.url)}"><link rel="canonical" href="${escape(d.url)}">
<meta name="theme-color" content="${tones.tone}"><style>:root{${Object.entries(toneStyle(tones)).map(([k, v]) => `${k}:${v}`).join(';')}}${CSS}</style></head><body>
<header><div class="wrap"><div class="who">${d.branded && d.logo ? `<img src="${d.logo}" alt="">` : ''}<span>${escape(d.name)}</span></div><h1>${escape(title)}</h1>${place ? `<p class="place">${escape(place.charAt(0).toUpperCase() + place.slice(1))}</p>` : ''}<a class="go" href="#contatto">Chiedi informazioni</a></div></header>
<main class="wrap">
<section class="ask" id="contatto">${ask}</section>
${d.page.bio ? `<section class="about"><h2>Chi sono</h2>${paragraphs(d.page.bio)}</section>` : ''}
${d.page.services.length ? `<section><h2>Come lavoriamo insieme</h2><ul class="services">${d.page.services.map(s => `<li><strong>${escape(s.title)}</strong>${s.text ? `<span>${escape(s.text)}</span>` : ''}</li>`).join('')}</ul></section>` : ''}
${d.reviews.length ? `<section class="about"><h2>Cosa dice chi si allena con ${escape(d.name)}</h2>${d.reviews.map(r => `<blockquote>${paragraphs(r.text)}<footer>${escape(r.name)}</footer></blockquote>`).join('')}<p class="note">Recensioni scritte nell'app da clienti seguiti da ${escape(d.name)}, che sceglie quali pubblicare.</p></section>` : ''}
${contacts.length ? `<section><h2>Contatti</h2><ul class="contacts">${contacts.map(c => `<li>${c}</li>`).join('')}</ul></section>` : ''}
</main>${d.branded ? '' : '<footer><div class="wrap">Pagina creata con BUILDUP</div></footer>'}</body></html>`
}
export const NOT_FOUND = `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pagina non trovata</title><style>:root{color-scheme:light dark}body{font:1.1rem/1.5 system-ui,sans-serif;max-width:32rem;margin:20vh auto;padding:0 1.25rem}</style></head><body><h1>Pagina non trovata</h1><p>Il link è sbagliato, oppure la pagina non è più pubblica.</p></body></html>`
