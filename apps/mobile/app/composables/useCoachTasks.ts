export interface CoachTask { key: string, id: string, name: string, icon: string, text: string, to: string }

/** Ciò che aspetta il coach e si può fare dal telefono, prima chi ha male. Il resto si conta e si fa dal pannello. */
export function useCoachTasks() {
  const { t } = useI18n()
  const format = useFormat()
  const when = (iso: string) => format.daysAgo(new Date(iso.length === 10 ? `${iso}T12:00` : iso).getTime())
  return (d: CoachToday): { tasks: CoachTask[], elsewhere: number } => {
    const client = (id: string) => `/coach/clienti/${id}`
    const tasks: CoachTask[] = [
      ...d.pains.map(p => ({ key: p.id, id: p.clientId, name: p.name, icon: 'i-lucide-bandage', text: t('coach.task.pain', { area: t(`area.${p.area}`), exercise: p.exercise, when: when(p.at) }), to: client(p.clientId) })),
      ...d.checks.map(c => ({ key: c.id, id: c.clientId, name: c.name, icon: 'i-lucide-clipboard-check', text: t('coach.task.check', { name: c.title, when: when(c.submittedAt) }), to: `/coach/check/${c.clientId}?check=${c.id}` })),
      ...d.tests.map(x => ({ key: `test-${x.sessionId}-${x.slotId}`, id: x.clientId, name: x.client, icon: 'i-lucide-weight', text: t('coach.task.test', { name: x.exercise, kg: format.decimal(x.to) }), to: client(x.clientId) })),
      ...d.increases.map(x => ({ key: `carichi-${x.id}`, id: x.id, name: x.name, icon: 'i-lucide-trending-up', text: t('coach.task.increase', { n: x.count }, x.count), to: client(x.id) })),
      ...(d.stalls ?? []).map(x => ({ key: `fermi-${x.id}`, id: x.id, name: x.name, icon: 'i-lucide-move-right', text: t('coach.task.stall', { names: x.exercises.join(', ') }, x.exercises.length), to: client(x.id) })),
      ...(d.jumps ?? []).map(x => ({ key: `salto-${x.id}`, id: x.id, name: x.name, icon: 'i-lucide-chart-no-axes-column-increasing', text: t(`coach.task.jump.${x.kind}`, { value: format.number(x.value), usual: format.number(x.usual) }), to: client(x.id) })),
      ...(d.paths ?? []).map(p => ({ key: `percorso-${p.id}`, id: p.id, name: p.name, icon: 'i-lucide-route', text: t(`coach.task.path.${p.state}`, { name: p.title, when: when(p.on) }), to: p.programId ? `/coach/schede/${p.programId}` : client(p.id) })),
      ...d.expiring.map(p => ({ key: `fine-${p.id}`, id: p.clientId, name: p.name, icon: 'i-lucide-calendar-clock', text: t('coach.task.expiring', { name: p.title, when: when(p.endsOn) }), to: client(p.clientId) })),
      ...d.phases.map(p => ({ key: `fase-${p.id}`, id: p.id, name: p.name, icon: 'i-lucide-calendar-range', text: t('coach.task.phase', { name: t(`phase.${p.kind}`), when: when(p.startsOn) }), to: client(p.id) })),
      ...d.idle.map(p => ({ key: `fermo-${p.id}`, id: p.id, name: p.name, icon: 'i-lucide-moon', text: p.lastWorkoutAt ? t('coach.task.idle', { when: when(p.lastWorkoutAt) }) : t('coach.task.never'), to: client(p.id) })),
      ...d.slowing.map(p => ({ key: `rallenta-${p.id}`, id: p.id, name: p.name, icon: 'i-lucide-trending-down', text: t('coach.task.slowing', { recent: format.number(p.recent), before: format.number(p.before) }), to: client(p.id) })),
      ...d.waiting.map(p => ({ key: `invito-${p.id}`, id: p.id, name: p.name, icon: 'i-lucide-send', text: t('coach.task.waiting'), to: `${client(p.id)}?invita=1` })),
    ]
    return { tasks, elsewhere: d.requests.length + d.videos.length + d.reviews.length + d.packages.length + d.renewals.length + d.certificates.length }
  }
}
