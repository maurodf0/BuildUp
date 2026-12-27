import { brandTones, LOGO_MAX } from '@buildup/shared'

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image()
  img.onload = () => resolve(img)
  img.onerror = () => reject(new Error('image'))
  img.src = src
})
/** Riduce il logo finché entra nel limite. La trasparenza si conserva. */
export async function shrinkLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await load(url)
    const [w, h] = [img.naturalWidth || 512, img.naturalHeight || 512]
    for (let side = 512; side >= 96; side = Math.round(side * 0.75)) {
      const scale = Math.min(1, side / Math.max(w, h))
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) })
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      for (const type of ['image/png', 'image/webp']) {
        const data = canvas.toDataURL(type, 0.9)
        if (data.startsWith(`data:${type}`) && data.length <= LOGO_MAX) return data
      }
    }
    throw new Error('image')
  }
  finally { URL.revokeObjectURL(url) }
}

export interface SocialInput { name: string, title: string, place: string, address: string, accent: string, logo: string | null, width: number, height: number }
/** Immagine pronta da pubblicare, disegnata qui nel browser con il marchio del coach. */
export async function socialImage(o: SocialInput): Promise<Blob> {
  const { width: W, height: H } = o
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const c = canvas.getContext('2d')!
  const tone = brandTones(o.accent)
  const family = getComputedStyle(document.body).fontFamily
  await Promise.all([700, 600].map(w => document.fonts.load(`${w} 80px ${family}`)))
  const pad = W * 0.085
  c.fillStyle = tone.tone
  c.fillRect(0, 0, W, H)
  for (const [x, y, r, color] of [[W, 0, W * 0.95, tone.glow], [0, H, W * 1.1, tone.deep]] as const) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, `${color}00`)
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
  }
  let top = H > W * 1.5 ? H * 0.13 : pad
  if (o.logo) {
    const img = await load(o.logo)
    const h = W * 0.13
    const w = Math.min(W * 0.4, h * img.naturalWidth / img.naturalHeight)
    c.fillStyle = '#fff'
    c.beginPath()
    c.roundRect(pad, top, w + W * 0.04, h + W * 0.04, W * 0.03)
    c.fill()
    const ratio = Math.min(w / img.naturalWidth, h / img.naturalHeight)
    c.drawImage(img, pad + W * 0.02 + (w - img.naturalWidth * ratio) / 2, top + W * 0.02 + (h - img.naturalHeight * ratio) / 2, img.naturalWidth * ratio, img.naturalHeight * ratio)
    top += h + W * 0.09
  }
  c.fillStyle = '#fff'
  c.textBaseline = 'top'
  c.font = `600 ${W * 0.045}px ${family}`
  c.fillText(o.name, pad, top, W - pad * 2)
  /** Il titolo si rimpicciolisce finché entra: nessuna parola tagliata. */
  const wrap = (size: number) => {
    c.font = `700 ${size}px ${family}`
    const lines: string[] = ['']
    for (const word of o.title.split(/\s+/)) {
      const next = `${lines.at(-1)} ${word}`.trim()
      if (c.measureText(next).width <= W - pad * 2 || !lines.at(-1)) lines[lines.length - 1] = next
      else lines.push(word)
    }
    return lines
  }
  const bottom = H - (H > W * 1.5 ? H * 0.15 : pad)
  let size = W * 0.12
  let lines = wrap(size)
  while (size > W * 0.05 && (lines.length * size * 1.08 > bottom - top - W * 0.28 || lines.some(l => c.measureText(l).width > W - pad * 2))) lines = wrap(size *= 0.94)
  lines.forEach((l, i) => c.fillText(l, pad, top + W * 0.1 + i * size * 1.08))
  c.textBaseline = 'alphabetic'
  c.font = `700 ${W * 0.04}px ${family}`
  c.fillText(o.address, pad, bottom, W - pad * 2)
  if (o.place) { c.font = `600 ${W * 0.036}px ${family}`; c.fillText(o.place, pad, bottom - W * 0.06, W - pad * 2) }
  return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('image')), 'image/png'))
}
export function download(blob: Blob, name: string) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
