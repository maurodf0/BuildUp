/**
 * Pesi e misure viaggiano come testo decimale canonico ("12.5"), mai come number:
 * così SQLite, API e PostgreSQL numeric contengono esattamente lo stesso valore.
 */
export type DecimalError = 'empty' | 'format' | 'decimals' | 'range'
export type DecimalResult = { ok: true, value: string } | { ok: false, reason: DecimalError }

const MAX_DECIMALS = 2

/** Virgola e punto sono equivalenti. Il separatore delle migliaia è rifiutato: "1.250" è ambiguo. */
export function parseDecimal(input: string, max = 9999.99): DecimalResult {
  const text = input.trim()
  if (text === '') return { ok: false, reason: 'empty' }
  const match = /^(\d*)(?:[.,](\d*))?$/.exec(text)
  if (!match) return { ok: false, reason: 'format' }
  const whole = match[1] ?? ''
  const fraction = match[2] ?? ''
  if (whole === '' && fraction === '') return { ok: false, reason: 'format' }
  if (fraction.length > MAX_DECIMALS) return { ok: false, reason: 'decimals' }
  const hundredths = Number(whole || '0') * 100 + Number(fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(hundredths) || hundredths > Math.round(max * 100)) return { ok: false, reason: 'range' }
  return { ok: true, value: fromHundredths(hundredths) }
}

export function toHundredths(value: string): number {
  const parsed = parseDecimal(value, Number.MAX_SAFE_INTEGER / 100)
  if (!parsed.ok) throw new Error(`Decimale non valido: ${parsed.reason}`)
  const [whole = '0', fraction = ''] = parsed.value.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

export function fromHundredths(hundredths: number): string {
  const whole = Math.trunc(hundredths / 100)
  const fraction = String(hundredths % 100).padStart(2, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : String(whole)
}

/** Somma esatta, senza scendere sotto zero. */
export function stepDecimal(value: string, step: string, direction: 1 | -1): string {
  return fromHundredths(Math.max(0, toHundredths(value) + direction * toHundredths(step)))
}

export function formatDecimal(value: string, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: MAX_DECIMALS, useGrouping: false }).format(Number(value))
}
