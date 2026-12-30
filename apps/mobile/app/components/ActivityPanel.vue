<script setup lang="ts">
import { sourceName, weekly } from '@buildup/shared'
import type { ActivityKind } from '@buildup/shared'

/** Attività di altre app, lette da Health Connect. */
const { t } = useI18n()
const account = useAccountStore()
const health = useHealthStore()
const problem = useProblem()
const format = useFormat()
const activities = computed(() => account.extras?.activities ?? [])
const minutes = (a: { startedAt: number, endedAt: number }) => Math.max(1, Math.round((a.endedAt - a.startedAt) / 60_000))
const bars = computed(() => weekly(activities.value.map(a => ({ at: a.startedAt, value: minutes(a) })), 8))
const ICONS: Partial<Record<ActivityKind, string>> = { strength: 'i-lucide-dumbbell', walking: 'i-lucide-footprints', running: 'i-lucide-footprints', hiking: 'i-lucide-mountain', cycling: 'i-lucide-bike', swimming: 'i-lucide-waves', rowing: 'i-lucide-waves', skiing: 'i-lucide-snowflake', climbing: 'i-lucide-mountain', hiit: 'i-lucide-timer' }
const shown = ref(20)
// Dal profilo si arriva qui per scollegare: ritirare il consenso ed eliminare i dati è un passo solo.
const forgetting = ref(useRoute().query.scollega === '1')
const busy = ref(false)
const error = ref('')
async function forget() {
  busy.value = true
  error.value = ''
  try {
    await health.forget()
    forgetting.value = false
  }
  catch (e) { error.value = problem(e) }
  finally { busy.value = false }
}
// I permessi si cambiano anche fuori dall'app: al ritorno si ricontrolla.
const recheck = () => void (document.visibilityState === 'visible' && health.pull())
onMounted(() => {
  // Dopo un errore ci si ferma: una seconda lettura immediata lo farebbe solo lampeggiare.
  void health.load().then(() => { if (!health.error) void health.pull() })
  document.addEventListener('visibilitychange', recheck)
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', recheck))
</script>

<template>
  <section v-if="health.status" :aria-label="t('health.name')">
    <template v-if="health.status.available === 'yes' && !health.linked">
      <h2 class="text-xl font-semibold text-highlighted">{{ t('health.connectTitle') }}</h2>
      <p class="mt-2 text-toned text-pretty">{{ t('health.connectText') }}</p>
      <UButton class="mt-5" size="xl" block :label="t('health.connect')" @click="health.connect()" />
      <p class="mt-3 text-sm text-muted text-pretty">{{ t('health.fit') }}</p>
    </template>
    <template v-else-if="health.status.available !== 'yes'">
      <h2 class="text-xl font-semibold text-highlighted">{{ t(`health.${health.status.available}Title`) }}</h2>
      <p class="mt-2 text-toned text-pretty">{{ t(`health.${health.status.available}Text`) }}</p>
      <UButton v-if="health.status.available === 'update'" class="mt-5" size="xl" block :label="t('health.update')" @click="HealthHistory.openSettings()" />
    </template>
    <template v-else>
      <div class="flex items-center justify-between gap-4">
        <div><h2 class="text-lg font-semibold text-highlighted">{{ t('health.name') }}</h2><p class="num text-sm text-muted" role="status">{{ health.running ? t('health.reading') : health.readAt ? t('sync.last', { when: format.moment(health.readAt) }) : t('health.never') }}</p></div>
        <UButton variant="soft" size="xl" icon="i-lucide-refresh-cw" :loading="health.running" :label="t('health.refresh')" @click="health.pull(true)" />
      </div>
      <div v-if="health.partial" class="mt-4 rounded-2xl bg-muted p-4">
        <p class="text-toned text-pretty">{{ t('health.partial') }}</p>
        <UButton class="mt-2 -ml-3 px-3" variant="ghost" :label="t('health.allowMore')" @click="health.connect()" />
      </div>
      <div v-if="health.status.historySupported && !health.status.history" class="mt-4 rounded-2xl bg-muted p-4">
        <p class="text-toned text-pretty">{{ t('health.recentOnly') }}</p>
        <UButton class="mt-2 -ml-3 px-3" variant="ghost" :label="t('health.allowHistory')" @click="HealthHistory.openSettings()" />
      </div>
    </template>
    <p v-if="health.error" role="alert" class="mt-3 text-error">{{ t(`health.error.${health.error}`) }}</p>
  </section>

  <section v-else-if="health.error">
    <p role="alert" class="text-error">{{ t(`health.error.${health.error}`) }}</p>
    <UButton class="mt-4" size="xl" block variant="soft" :label="t('boot.retry')" @click="health.pull(true)" />
  </section>

  <WeekBars v-if="bars.some(b => b.value)" class="mt-7" :bars="bars" :label="t('health.weekly')" unit="min" :date="format.shortDay"><span>{{ t('health.thisWeek') }}</span></WeekBars>
  <h2 v-if="activities.length" class="mt-8 mb-1 text-xl font-semibold text-highlighted">{{ t('health.list') }}</h2>
  <ul v-if="activities.length">
    <li v-for="a in activities.slice(0, shown)" :key="a.externalId" class="flex items-center gap-4 min-h-18 py-2">
      <span class="size-12 shrink-0 rounded-2xl bg-(--selected) text-(--selected-text) grid place-items-center"><UIcon :name="ICONS[a.kind] ?? 'i-lucide-activity'" class="size-6" /></span>
      <span class="flex-1 min-w-0"><span class="block text-lg font-medium text-highlighted">{{ t(`activity.${a.kind}`) }}</span><span class="block text-sm text-muted truncate">{{ sourceName(a.source) }}</span></span>
      <span class="num shrink-0 text-right"><span class="block text-lg font-semibold text-highlighted">{{ t('health.minutes', { n: minutes(a) }) }}</span><span class="block text-sm text-muted">{{ format.shortDay(a.startedAt) }}</span></span>
    </li>
  </ul>
  <p v-else-if="health.linked && health.readAt && !health.running" class="mt-6 text-toned">{{ t('health.empty') }}</p>
  <UButton v-if="activities.length > shown" class="mt-2" size="xl" block variant="soft" color="neutral" :label="t('health.more')" @click="shown += 40" />
  <UButton v-if="activities.length || health.readAt" class="mt-6" size="xl" block variant="ghost" color="error" :label="t('health.forget')" @click="forgetting = true" />

  <USlideover v-model:open="forgetting" side="bottom" :title="t('health.forgetTitle')" :description="t('health.forgetText')">
    <template #body><p v-if="error" role="alert" class="text-error">{{ error }}</p></template>
    <template #footer><div class="w-full space-y-2"><UButton size="xl" block color="error" :loading="busy" :label="t('health.forget')" @click="forget" /><UButton size="xl" block variant="ghost" color="neutral" :label="t('edit.cancel')" @click="forgetting = false" /></div></template>
  </USlideover>
</template>
