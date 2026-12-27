import { describe, expect, it } from 'vitest'
import { brandTones, contrast, fillMessage, logoSchema, pageSchema, requestSchema, slugify, whatsappNumber } from '../src/index.ts'

describe('marchio del coach', () => {
  it.each(['#ffffff', '#000000', '#ffe600', '#00ff66', '#ff2d2d', '#2443f5', '#808080', '#ffc0cb', '#7a00ff', '#00e5ff'])('%s: ogni tono resta leggibile', (hex) => {
    const t = brandTones(hex)
    expect(contrast(t.tone, '#ffffff')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t.deep, '#ffffff')).toBeGreaterThanOrEqual(7)
    expect(contrast(t.soft, '#23211f')).toBeGreaterThanOrEqual(6.9)
    for (const v of Object.values(t)) expect(v).toMatch(/^#[0-9a-f]{6}$/)
  })
  it('un colore già adatto non cambia', () => expect(brandTones('#2443f5').tone).toBe('#2443f5'))
  it('il logo è solo un\'immagine incorporata: niente SVG né indirizzi', () => {
    expect(logoSchema.safeParse('data:image/png;base64,iVBORw0KGgo=').success).toBe(true)
    for (const bad of ['data:image/svg+xml;base64,PHN2Zz4=', 'https://example.test/x.png', 'data:image/png;base64,"><script>']) expect(logoSchema.safeParse(bad).success).toBe(false)
  })
  it('indirizzo della pagina', () => {
    expect(slugify('Marta Conti – Personal Trainer è qui')).toBe('marta-conti-personal-trainer-e-qui')
    expect(pageSchema.shape.slug.safeParse('-x').success).toBe(false)
    expect(pageSchema.shape.privacyUrl.safeParse('javascript:alert(1)').success).toBe(false)
  })
})
describe('richieste', () => {
  it('serve almeno un contatto', () => {
    expect(requestSchema.safeParse({ name: 'Lia' }).success).toBe(false)
    expect(requestSchema.safeParse({ name: 'Lia', phone: '333 1234567' }).success).toBe(true)
  })
  it('numero per WhatsApp', () => {
    expect(whatsappNumber('333 123 4567')).toBe('393331234567')
    expect(whatsappNumber('+41 79 123 45 67')).toBe('41791234567')
    expect(whatsappNumber('0039 333 1234567')).toBe('393331234567')
    expect(whatsappNumber('12')).toBeNull()
  })
  it('messaggio con segnaposto', () => expect(fillMessage('Ciao [nome], sono [coach]', { nome: 'Lia', coach: '' })).toBe('Ciao Lia, sono [coach]'))
})
