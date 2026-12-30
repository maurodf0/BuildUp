import { formatClock, roundsOf } from '@buildup/shared'
import type { Block } from '@buildup/shared'

/** "EMOM, 10 giri, si riparte ogni 1:00". */
export function useCircuit() {
  const { t } = useI18n()
  return (block: Block) => {
    const timer = block.timer
    if (!timer) return ''
    const n = roundsOf(block)
    if (timer.kind === 'interval') return t('circuit.told.interval', { n, work: formatClock(timer.work), rest: formatClock(timer.rest) }, n)
    return timer.kind === 'emom' ? t('circuit.told.emom', { n, every: formatClock(timer.every) }, n) : t('circuit.told.amrap', { time: formatClock(timer.seconds) })
  }
}
