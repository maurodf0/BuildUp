<script setup lang="ts">
import { checkTrends, lastChange } from '@buildup/shared'
import type { CheckTrend } from '@buildup/shared'
import type { RemoteCheck } from '~/db/remote'

const { t } = useI18n()
const { $database } = useNuxtApp()
const account = useAccountStore()
const sync = useSyncStore()
const format = useFormat()
const badge = useState('open-checks', () => 0)
const checks = shallowRef<RemoteCheck[]>([])
watch(() => sync.syncedAt, async () => { checks.value = await (await $database()).checks() }, { immediate: true })
const day = (iso: string) => format.shortDay(new Date(iso.length === 10 ? `${iso}T12:00` : iso).getTime())
const todo = computed(() => checks.value.filter(c => !c.submittedAt && c.dueOn <= isoDay()))
const later = computed(() => checks.value.filter(c => !c.submittedAt && c.dueOn > isoDay()).reverse())
const done = computed(() => checks.value.filter(c => c.submittedAt))
const trends = computed(() => checkTrends(checks.value).filter(x => x.points.length > 1))
const lines = computed(() => trends.value.filter(x => x.kind !== 'yesno'))
const answers = computed(() => trends.value.filter(x => x.kind === 'yesno'))
const picked = ref<string>()
const trend = computed(() => lines.value.find(x => x.id === picked.value) ?? lines.value[0])
const chosen = computed({ get: () => trend.value?.id, set: (v) => { picked.value = v } })
const value = (x: CheckTrend) => x.kind === 'scale' ? `${x.points.at(-1)!.value}/10` : `${format.number(x.points.at(-1)!.value)} ${x.unit}`
const items = computed(() => lines.value.map((x) => {
  const change = lastChange(x.points)
  return { id: x.id, label: x.label, value: value(x), detail: change ? `${format.signed(change)} ${t('checks.since')}` : t('checks.same'), values: x.points.map(p => p.value) }
}))
watch(todo, (v) => { badge.value = v.length })
useTone(() => undefined)
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('nav.checks')" :done="{}"><p>{{ t('checks.summary', { n: todo.length }, todo.length) }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-6">
      <NuxtLink v-for="c in todo" :key="c.id" :to="`/check/${c.id}`" class="mb-3 flex items-center justify-between gap-4 min-h-20 px-5 rounded-3xl tone-button text-white active:brightness-90">
        <span><span class="block text-xl font-bold">{{ c.name }}</span><span class="block">{{ t('checks.questions', { n: c.questions.length }, c.questions.length) }}</span></span>
        <UIcon name="i-lucide-arrow-right" class="size-6 shrink-0" />
      </NuxtLink>
      <p v-for="c in later" :key="c.id" class="flex items-center justify-between gap-4 min-h-14 border-b border-default"><span class="font-medium text-highlighted">{{ c.name }}</span><span class="text-muted">{{ t('checks.from', { date: day(c.dueOn) }) }}</span></p>
      <section v-if="trends.length" class="mt-8">
        <h2 class="text-xl font-semibold text-highlighted">{{ t('checks.trend') }}</h2>
        <p class="mb-5 text-toned">{{ t('checks.trendText') }}</p>
        <LineChart v-if="trend" :key="trend.id" :points="trend.points" :label="trend.label" :unit="trend.unit" :domain="trend.kind === 'scale' ? [0, 10] : undefined" :date="format.shortDay" :decimal="format.decimal" />
        <TrendPicker v-model="chosen" class="mt-4" :items="items" />
        <div v-for="x in answers" :key="x.id" class="py-3 flex items-center gap-4">
          <span class="flex-1 min-w-0"><span class="block font-semibold leading-snug text-highlighted">{{ x.label }}</span><span class="num block text-sm text-toned">{{ t('checks.history', { yes: x.points.filter(p => p.value).length, n: x.points.length }) }}</span></span>
          <span class="flex gap-1.5" aria-hidden="true"><span v-for="p in x.points.slice(-8)" :key="p.at" class="size-3 rounded-full" :class="p.value ? 'bg-(--ui-primary)' : 'ring-2 ring-inset ring-(--ui-border-accented)'" /></span>
        </div>
      </section>
      <section v-if="done.length" class="mt-8">
        <h2 class="mb-1 text-xl font-semibold text-highlighted">{{ t('checks.sent') }}</h2>
        <NuxtLink v-for="c in done" :key="c.id" :to="`/check/${c.id}`" class="-mx-3 px-3 flex items-center gap-3 min-h-16 rounded-2xl active:bg-muted">
          <span class="flex-1"><span class="block text-lg font-medium text-highlighted">{{ c.name }}</span><span class="block text-sm text-muted">{{ day(c.submittedAt!) }}</span></span>
          <span v-if="c.reply" class="flex items-center gap-1.5 font-medium text-(--selected-text)"><UIcon name="i-lucide-message-circle" class="size-5" />{{ t('checks.replied') }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-5 text-muted" />
        </NuxtLink>
      </section>
      <p v-if="!checks.length" class="py-4 text-toned text-pretty">{{ t(account.mode === 'demo' ? 'checks.demo' : 'checks.none') }}</p>
    </main>
  </div>
</template>
