import { formatDecimal } from '@buildup/shared'

export function useWhen() {
  const { localeProperties } = useI18n()
  const language = computed(() => localeProperties.value.language ?? 'it-IT')
  const midnight = (v: Date) => new Date(v).setHours(0, 0, 0, 0)
  const date = (v: string | number) => new Intl.DateTimeFormat(language.value, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(v))
  const shortDate = (v: string | number) => new Intl.DateTimeFormat(language.value, { day: 'numeric', month: 'short' }).format(new Date(v))
  const number = (v: number) => new Intl.NumberFormat(language.value, { maximumFractionDigits: 1, useGrouping: 'always' }).format(v)
  const signed = (v: number) => new Intl.NumberFormat(language.value, { maximumFractionDigits: 2, signDisplay: 'exceptZero' }).format(v)
  const longDate = (v: string | number) => new Intl.DateTimeFormat(language.value, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(v))
  const relative = (v: string | number) => {
    const days = Math.round((midnight(new Date(v)) - midnight(new Date())) / 86_400_000)
    return Math.abs(days) > 45 ? date(v) : new Intl.RelativeTimeFormat(language.value, { numeric: 'auto' }).format(days, 'day')
  }
  const time = (v: string | number) => new Intl.DateTimeFormat(language.value, { hour: '2-digit', minute: '2-digit' }).format(new Date(v))
  const decimal = (v: string) => formatDecimal(v, language.value)
  const set = (s: { weightKg: string | null, amount: number }) => s.weightKg === null ? String(s.amount) : `${decimal(s.weightKg)} × ${s.amount}`
  /** "80 × 6/5/5, 82,5 × 4": il carico si ripete solo quando cambia. */
  const sets = (list: { weightKg: string | null, amount: number }[]) => {
    const groups: { weightKg: string | null, amounts: number[] }[] = []
    for (const s of list) {
      if (groups.length && groups.at(-1)!.weightKg === s.weightKg) groups.at(-1)!.amounts.push(s.amount)
      else groups.push({ weightKg: s.weightKg, amounts: [s.amount] })
    }
    return groups.map(g => `${g.weightKg === null ? '' : `${decimal(g.weightKg)} × `}${g.amounts.join('/')}`).join(', ')
  }
  return { shortDate, number, signed, sets, language, date, longDate, relative, time, decimal, set }
}
/** Data di oggi nel fuso di chi guarda, come AAAA-MM-GG. */
export const isoDay = (v = new Date()) => `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`
