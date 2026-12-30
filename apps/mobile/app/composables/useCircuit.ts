import { formatClock, roundsOf } from '@buildup/shared'
import type { Block } from '@buildup/shared'

/** "EMOM, 10 giri, si riparte ogni 1:00". */
export function useCircuit() {
  const { t } = useI18n()
  return (block: Block, form: 'told' | 'short' = 'told') => {
    const timer = block.timer
    if (!timer) return ''
    const n = roundsOf(block)
    if (timer.kind === 'interval') return t(`circuit.${form}.interval`, { n, work: formatClock(timer.work), rest: formatClock(timer.rest) }, n)
    return timer.kind === 'emom' ? t(`circuit.${form}.emom`, { n, every: formatClock(timer.every) }, n) : t(`circuit.${form}.amrap`, { time: formatClock(timer.seconds) })
  }
}
