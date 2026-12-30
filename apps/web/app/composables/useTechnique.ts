import type { Technique } from '@buildup/shared'

/** "Ultima serie, drop set: 2 volte, -20%". Uguale in editor, storico e riepiloghi. */
export function useTechnique() {
  const { t } = useI18n()
  return (x: Technique) => t(`technique.told.${x.kind}`, { sets: t(`technique.on.${x.sets}`), n: x.rounds, percent: x.percent, seconds: x.seconds }, x.rounds)
}
