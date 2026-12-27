import { z } from 'zod'

/** Marchio e pagina pubblica del coach. */
export const hexSchema = z.string().regex(/^#[0-9a-f]{6}$/)
/** Il logo viaggia con i dati dell'app, così si vede anche senza rete: per questo è piccolo e già ridotto dal pannello. */
export const LOGO_MAX = 90_000
export const logoSchema = z.string().max(LOGO_MAX).regex(/^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/)
const line = (max: number) => z.string().trim().max(max)
const webUrl = z.union([z.literal(''), z.url({ protocol: /^https$/ }).max(200)])
export const contactSchema = z.object({
  phone: line(30).regex(/^(?:\+?[\d ().-]{6,30})?$/),
  email: z.union([z.literal(''), z.email().max(200)]),
  instagram: line(40).regex(/^(?:[A-Za-z0-9._]{1,30})?$/),
  website: webUrl,
})
export const brandSchema = z.object({ name: line(60).min(1), accent: hexSchema.nullable(), logo: logoSchema.nullable() })
export const pageSchema = z.object({
  slug: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/),
  published: z.boolean(),
  headline: line(120), bio: line(1500), city: line(60), online: z.boolean(),
  services: z.array(z.object({ title: line(80).min(1), text: line(300) })).max(6),
  privacyUrl: webUrl,
})
export type Contact = z.infer<typeof contactSchema>
export type Brand = z.infer<typeof brandSchema>
export type PublicPage = z.infer<typeof pageSchema>
/** Ciò che arriva all'app: il marchio c'è solo se il piano lo prevede. */
export const appBrandSchema = z.object({ brand: brandSchema.nullable(), contact: contactSchema })

export const slugify = (name: string): string => name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')

/* Colori: da una tinta qualsiasi ai quattro toni dell'interfaccia, con il contrasto garantito. */
type Triple = [number, number, number]
const toLinear = (c: number) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
const toGamma = (c: number) => c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055
const parse = (hex: string): Triple => [1, 3, 5].map(i => toLinear(Number.parseInt(hex.slice(i, i + 2), 16) / 255)) as Triple
function toOklch(hex: string): Triple {
  const [r, g, b] = parse(hex)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)]
}
function fromOklch(L: number, C: number, h: number): string {
  // Fuori dallo spazio sRGB si riduce la saturazione, non la tinta.
  for (let c = C; ; c -= 0.005) {
    const a = Math.max(0, c) * Math.cos(h)
    const b = Math.max(0, c) * Math.sin(h)
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    if (c <= 0 || rgb.every(v => v >= -0.0005 && v <= 1.0005)) return `#${rgb.map(v => Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('')}`
  }
}
const luminance = (hex: string) => { const [r, g, b] = parse(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (a: string, b: string): number => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05) }

export interface Tones { tone: string, glow: string, deep: string, soft: string }
/** Il testo bianco sul colore del coach resta leggibile: se la tinta è troppo chiara si scurisce quanto basta. */
export function brandTones(hex: string): Tones {
  const [L, C, h] = toOklch(hex)
  let l = Math.min(L, 0.62)
  let tone = L <= 0.62 ? hex : fromOklch(l, C, h)
  while (contrast(tone, '#ffffff') < 5.2) tone = fromOklch(l -= 0.01, C, h)
  l = Math.max(l, 0.24)
  let s = 0.76
  let soft = fromOklch(s, Math.min(C, 0.13), h)
  while (contrast(soft, '#23211f') < 7) soft = fromOklch(s += 0.01, Math.min(C, 0.13), h)
  return { tone, glow: fromOklch(0.82, Math.min(C, 0.16), h - 0.6), deep: fromOklch(l * 0.62, C * 0.8, h), soft }
}
export const toneStyle = (t: Tones): Record<string, string> => ({ '--tone': t.tone, '--tone-glow': t.glow, '--tone-deep': t.deep, '--tone-soft': t.soft })
