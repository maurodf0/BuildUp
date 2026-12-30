import { formatDecimal } from '@buildup/shared'
import type { Exercise, Habit, LoggedSet, Slot } from '@buildup/shared'

type SetValues = Pick<LoggedSet, 'weightKg' | 'amount'>

export function useFormat() {
  const { t, localeProperties } = useI18n()
  const language = computed(() => localeProperties.value.language ?? 'it-IT')

  const decimal = (value: string) => formatDecimal(value, language.value)
  const number = (value: number) => new Intl.NumberFormat(language.value, { maximumFractionDigits: 1, useGrouping: 'always' }).format(value)
  const habit = (h: Habit, v: number) => h === 'sleep' ? t('habits.value.sleep', { n: Math.floor(v / 60), m: String(v % 60).padStart(2, '0') }) : t(`habits.value.${h}`, { n: h === 'water' ? decimal(String(v / 1000)) : new Intl.NumberFormat(language.value, { useGrouping: 'always' }).format(v) })
  const signed = (value: number) => new Intl.NumberFormat(language.value, { maximumFractionDigits: 2, signDisplay: 'exceptZero' }).format(value)
  const weekday = (at: number) => new Intl.DateTimeFormat(language.value, { weekday: 'narrow' }).format(at)
  const setValues = (set: SetValues, exercise: Exercise) => {
    const amount = exercise.measure === 'seconds' ? t('set.seconds', { n: set.amount }) : String(set.amount)
    if (set.weightKg !== null) return `${decimal(set.weightKg)}\u00A0×\u00A0${amount.replaceAll(' ', '\u00A0')}`
    return exercise.measure === 'seconds' ? amount : t('set.reps', { n: set.amount }, set.amount)
  }
  const extras = (set: Pick<LoggedSet, 'extra'>, exercise: Exercise) => (set.extra ?? []).map(x => `+\u00A0${setValues(x, exercise)}`).join(' ')
  const range = (slot: Slot) => slot.target.min === slot.target.max ? `${slot.target.max}` : `${slot.target.min}-${slot.target.max}`
  /** "40 s" o "12 ripetizioni": quanto si fa in un giro. */
  const amount = (slot: Slot, exercise: Exercise) => exercise.measure === 'seconds' ? t('set.seconds', { n: range(slot) }) : t('set.reps', { n: range(slot) }, slot.target.max)
  const target = (slot: Slot, exercise: Exercise) => `${slot.sets} × ${exercise.measure === 'seconds' ? t('set.seconds', { n: range(slot) }) : range(slot)}`
  const day = (at: number) => new Intl.DateTimeFormat(language.value, { weekday: 'long', day: 'numeric', month: 'long' }).format(at)
  const daysAgo = (at: number, now = Date.now()) => {
    const midnight = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)
    const days = Math.round((midnight(now) - midnight(at)) / 86_400_000)
    return new Intl.RelativeTimeFormat(language.value, { numeric: 'auto' }).format(-days, 'day')
  }
  const shortDay = (at: number) => new Intl.DateTimeFormat(language.value, { day: 'numeric', month: 'short', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }).format(at)
  const moment = (at: number) => new Intl.DateTimeFormat(language.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(at)
  const time = (at: number) => new Intl.DateTimeFormat(language.value, { hour: '2-digit', minute: '2-digit' }).format(at)
  /** "venerdì 1 gennaio, 18:30" */
  const when = (at: number) => `${day(at)}, ${time(at)}`
  return { time, when, amount, extras, habit, number, signed, weekday, shortDay, moment, decimal, setValues, target, day, daysAgo }
}
