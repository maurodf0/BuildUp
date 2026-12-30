<script setup lang="ts">
import { adherenceBand } from '@buildup/shared'
import type { AdherenceArea } from '@buildup/shared'

const { t } = useI18n()
const span = ref(4)
const { data, error, status, refresh } = useFetch<AdherenceRow[]>('/api/v1/adherence', { query: { weeks: span }, key: 'adherence', default: () => [] })
/** Prima chi fatica, in fondo chi non si può ancora contare. */
const rows = computed(() => data.value.toSorted((a, b) => (a.score ?? 101) - (b.score ?? 101) || a.name.localeCompare(b.name)))
const COLUMNS: AdherenceArea[] = ['workouts', 'calories', 'checks', 'habits']
const shown = computed(() => COLUMNS.filter(a => data.value.some(r => r.areas[a])))
const why = (r: AdherenceRow) => t(!r.joined ? 'adherence.waiting' : !r.perWeek ? 'adherence.noPlan' : r.score === undefined ? 'adherence.early' : `adherence.band.${adherenceBand(r.score)}`)
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12 max-w-7xl">
    <PageHead :title="t('adherence.title')"><USelect v-model="span" :items="[4, 8, 12].map(n => ({ value: n, label: t('adherence.weeks', { n }) }))" :aria-label="t('adherence.span')" class="w-52" /></PageHead>
    <PeopleTabs />
    <PageState :pending="status === 'pending'" :error="error" :has-data="data.length > 0 || status === 'success'" @retry="refresh()">
      <EmptyState v-if="!rows.length" :title="t('adherence.empty')" :text="t('adherence.emptyText')" />
      <template v-else>
        <p class="mb-5 text-toned max-w-prose">{{ t('adherence.text') }}</p>
        <ul>
          <li v-for="r in rows" :key="r.id" class="border-t border-default first:border-0">
            <NuxtLink :to="{ path: `/clienti/${r.id}`, query: { vista: 'aderenza' } }" class="grid gap-x-8 gap-y-3 py-4 px-3 -mx-3 rounded-xl hover:bg-muted transition-colors duration-100 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.9fr)] lg:items-center">
              <span class="flex items-center gap-3 min-w-0"><PersonBadge :id="r.id" :name="r.name" /><span class="min-w-0"><span class="block font-semibold text-highlighted">{{ r.name }}</span><span class="block text-sm text-toned">{{ why(r) }}</span></span></span>
              <span v-if="r.score !== undefined" class="block">
                <span class="flex items-center gap-3"><strong class="num w-14 text-xl font-bold text-highlighted">{{ t('adherence.percent', { n: r.score }) }}</strong><MeterBar :value="r.score" :total="100" class="flex-1 text-(--ui-primary)" /></span>
                <AdherenceChange class="mt-1 text-sm" :score="r.score" :before="r.before" />
              </span>
              <span v-else class="text-toned max-lg:hidden">–</span>
              <span v-if="r.score !== undefined" class="num grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2">
                <span v-for="a in shown" :key="a"><span class="block text-sm text-toned">{{ t(`adherence.area.${a}`) }}</span><span class="block font-medium text-highlighted">{{ r.areas[a] ? t('adherence.of', { ...r.areas[a] }) : '–' }}</span></span>
              </span>
            </NuxtLink>
          </li>
        </ul>
      </template>
    </PageState>
  </div>
</template>
