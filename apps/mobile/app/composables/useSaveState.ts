/** Un solo stato, sempre vero: prima il telefono, poi il server. */
export function useSaveState() {
  const { t } = useI18n()
  const workout = useWorkoutStore()
  const sync = useSyncStore()
  const account = useAccountStore()
  return computed((): { state: 'saved' | 'saving' | 'error', label: string } => {
    if (workout.saving !== 'saved') return { state: workout.saving, label: t(`save.${workout.saving}`) }
    if (account.mode !== 'account') return { state: 'saved', label: t('save.saved') }
    if (sync.counts.conflicts || sync.counts.rejected) return { state: 'error', label: t('sync.attention') }
    if (account.expired) return { state: 'error', label: t('sync.expired') }
    if (sync.counts.pending) return sync.running ? { state: 'saving', label: t('sync.running') } : { state: 'saved', label: t('save.saved') }
    return { state: 'saved', label: t('sync.done') }
  })
}
