<script setup lang="ts">
import { ADHERENCE_AREAS, adherenceBand } from '@buildup/shared'
import type { AdherenceArea } from '@buildup/shared'

const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ save: [body: { weeklyWorkouts: number | null }] }>()
const { t } = useI18n()
const { shortDate } = useWhen()
const span = ref(4)
const { data: found, error, status, refresh } = useFetch<AdherenceDetail>(`/api/v1/clients/${props.data.id}/adherence`, { query: { weeks: span }, key: `adherence-${props.data.id}` })
// Cambiato quanti allenamenti si chiedono, i conti si rifanno.
watch(() => props.data.weeklyWorkouts, () => refresh())

const note = (a: AdherenceArea) => {
  const x = found.value!
  if (a === 'workouts') return [t('adherence.note.skipped', { n: x.skipped }, x.skipped), x.extra && t('adherence.note.extra', { n: x.extra }, x.extra)].filter(Boolean).join(', ')
  if (a === 'sets') return t('adherence.note.setsText')
  if (a === 'calories') return t('adherence.note.logged', { ...x.filled.calories! })
  if (a === 'checks') return t('adherence.note.late', { n: x.lateChecks }, x.lateChecks)
  return t('adherence.note.days')
}
const missing = computed(() => (['calories', 'checks', 'habits'] as const).filter(a => !found.value?.areas[a]))
const shown = computed(() => ADHERENCE_AREAS.filter(a => found.value?.areas[a]))
const weeks = computed(() => (found.value?.weeks ?? []).toReversed().filter(w => w.current || ADHERENCE_AREAS.some(a => w[a].of || w[a].done)))
const fills = computed(() => Object.entries(found.value?.filled ?? {}).flatMap(([key, p]) => typeof p === 'object' && p.of ? [{ key, p }] : []))
const asked = computed({ get: () => props.data.weeklyWorkouts ?? 0, set: v => emit('save', { weeklyWorkouts: v || null }) })
const options = computed(() => [{ value: 0, label: !found.value?.custom && found.value?.perWeek ? t('adherence.asPlanN', { n: found.value.perWeek }) : t('adherence.asPlan') }, ...[1, 2, 3, 4, 5, 6, 7].map(n => ({ value: n, label: t('adherence.perWeek', { n }) }))])
const headline = computed(() => {
  const x = found.value
  if (!x) return ''
  if (!x.perWeek) return t('adherence.noPlan')
  return x.score === undefined ? t('adherence.early') : t(`adherence.band.${adherenceBand(x.score)}`)
})
</script>

<template>
  <PageState :pending="status === 'pending'" :error="error" :has-data="!!found" @retry="refresh()">
    <div v-if="found" class="space-y-12">
      <section class="grid gap-x-16 gap-y-8 lg:grid-cols-[17rem_minmax(0,1fr)]" aria-labelledby="adherence">
        <div>
          <USelect v-model="span" :items="[4, 12, 26].map(n => ({ value: n, label: t('adherence.weeks', { n }) }))" :aria-label="t('adherence.span')" class="w-52 mb-6" />
          <p v-if="found.score !== undefined" class="num text-6xl font-bold tracking-tight text-highlighted" data-testid="adherence-score">{{ t('adherence.percent', { n: found.score }) }}</p>
          <h2 id="adherence" class="mt-1 text-xl font-semibold text-highlighted">{{ headline }}</h2>
          <AdherenceChange v-if="found.score !== undefined" class="mt-1" :score="found.score" :before="found.before" />
          <p v-else-if="found.perWeek" class="mt-1 text-toned text-pretty">{{ t('adherence.earlyText') }}</p>
        </div>
        <dl>
          <div v-for="a in shown" :key="a" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 py-3.5 border-t border-default first:border-0 first:pt-0">
            <dt class="font-semibold text-highlighted">{{ t(`adherence.area.${a}`) }}</dt>
            <dd class="num text-right font-semibold text-highlighted">{{ t('adherence.of', { ...found.areas[a]! }) }}</dd>
            <dd class="col-span-2 my-1.5 text-(--ui-primary)"><MeterBar :value="found.areas[a]!.done" :total="found.areas[a]!.of" /></dd>
            <dd class="num text-toned">{{ note(a) }}</dd><dd class="num text-right text-toned">{{ t('adherence.percent', { n: percentOf(found.areas[a]!) }) }}</dd>
          </div>
          <div v-for="a in missing" :key="a" class="flex items-center justify-between gap-6 py-3 border-t border-default"><dt class="text-toned">{{ t(`adherence.off.${a}`) }}</dt><dd><UButton variant="ghost" size="sm" :to="{ query: { vista: AREA_VIEW[a] } }" :aria-label="`${t('adherence.off.set')}: ${t(`adherence.area.${a}`)}`">{{ t('adherence.off.set') }}</UButton></dd></div>
        </dl>
      </section>

      <section v-if="shown.length && weeks.length" aria-labelledby="by-week">
        <h2 id="by-week" class="text-lg font-semibold text-highlighted">{{ t('adherence.byWeek') }}</h2>
        <p class="mb-4 text-toned max-w-prose text-pretty">{{ t('adherence.legend') }}</p>
        <div class="overflow-x-auto -mx-5 px-5" tabindex="0" role="region" :aria-label="t('adherence.byWeek')">
          <table class="num w-full min-w-[36rem] border-separate border-spacing-1 text-center">
            <thead><tr class="text-sm text-toned"><th scope="col" class="w-36 text-left font-medium">{{ t('adherence.week') }}</th><th v-for="a in shown" :key="a" scope="col" class="px-2 pb-1 align-bottom font-medium">{{ t(`adherence.area.${a}`) }}</th></tr></thead>
            <tbody>
              <tr v-for="w in weeks" :key="w.at">
                <th scope="row" class="text-left font-medium text-highlighted whitespace-nowrap">{{ shortDate(w.at) }}<span v-if="w.current" class="block text-sm font-normal text-toned">{{ t('adherence.current') }}</span></th>
                <td v-for="a in shown" :key="a" class="h-11 rounded-lg font-medium text-highlighted" :style="heat(w[a])">{{ w[a].of || w[a].done ? t('adherence.of', { ...w[a] }) : '–' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="grid gap-x-16 gap-y-12 lg:grid-cols-2">
        <section aria-labelledby="fills">
          <h2 id="fills" class="text-lg font-semibold text-highlighted">{{ t('adherence.filled') }}</h2>
          <p class="mb-3 text-toned">{{ t('adherence.filledText') }}</p>
          <dl>
            <div v-for="f in fills" :key="f.key" class="grid grid-cols-[minmax(0,1fr)_7rem_5.5rem] items-center gap-4 min-h-11 border-t border-default"><dt>{{ t(`adherence.fill.${f.key}`) }}</dt><dd class="text-(--ui-primary)"><MeterBar :value="f.p.done" :total="f.p.of" /></dd><dd class="num text-right font-medium text-highlighted">{{ t('adherence.of', { ...f.p }) }}</dd></div>
            <div class="flex items-center justify-between gap-4 min-h-11 border-t border-default"><dt>{{ t('adherence.fill.person') }}</dt><dd class="inline-flex items-center gap-1.5 font-medium text-highlighted"><UIcon :name="found.filled.person ? 'i-lucide-check' : 'i-lucide-circle-dashed'" class="size-4" />{{ t(found.filled.person ? 'adherence.yes' : 'adherence.no') }}</dd></div>
          </dl>
        </section>
        <section aria-labelledby="asked">
          <h2 id="asked" class="text-lg font-semibold text-highlighted">{{ t('adherence.asked') }}</h2>
          <p class="mb-3 text-toned">{{ t('adherence.askedText') }}</p>
          <USelect v-model="asked" :items="options" :aria-label="t('adherence.asked')" :disabled="!!data.archivedAt" class="w-72 max-w-full" />
          <details class="group mt-7 border-t border-default">
            <summary class="flex items-center justify-between gap-4 min-h-12 font-medium text-highlighted cursor-pointer list-none [&::-webkit-details-marker]:hidden">{{ t('adherence.how') }}<UIcon name="i-lucide-chevron-down" class="size-4 transition-transform duration-150 group-open:rotate-180" /></summary>
            <p class="pb-3 text-toned text-pretty max-w-prose">{{ t('adherence.howText') }}</p>
          </details>
        </section>
      </div>
    </div>
  </PageState>
</template>
