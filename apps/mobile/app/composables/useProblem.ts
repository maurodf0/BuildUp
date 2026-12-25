import { ApiError } from '~/db/sync'

/** Dal codice del server a una frase che dice cosa fare. */
export function useProblem() {
  const { t, te } = useI18n()
  return (e: unknown): string => {
    if (!(e instanceof ApiError)) return t('problem.unknown')
    if (te(`problem.${e.code}`)) return t(`problem.${e.code}`)
    return te(`problem.${e.status}`) ? t(`problem.${e.status}`) : t('problem.unknown')
  }
}
