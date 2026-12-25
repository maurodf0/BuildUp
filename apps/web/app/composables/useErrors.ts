/** Dal codice del server a una frase che dice cosa fare. */
export function useErrors() {
  const { t, te } = useI18n()
  const toast = useToast()
  const message = (error: unknown): string => {
    const e = error as { statusCode?: number, data?: { statusMessage?: string, code?: string } }
    if (!e?.statusCode) return t('error.network')
    const code = e.data?.statusMessage ?? e.data?.code?.toLowerCase()
    if (code && te(`error.${code}`)) return t(`error.${code}`)
    return te(`error.${e.statusCode}`) ? t(`error.${e.statusCode}`) : t('error.unknown')
  }
  const show = (error: unknown) => void toast.add({ title: message(error), color: 'error', icon: 'i-lucide-triangle-alert' })
  /** Esegue un'azione e mostra l'eventuale errore. Restituisce true se è riuscita. */
  const attempt = async (job: () => Promise<unknown>): Promise<boolean> => {
    try { await job(); return true }
    catch (e) { show(e); return false }
  }
  return { message, show, attempt }
}
