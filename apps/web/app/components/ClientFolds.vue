<script setup lang="ts">
import { comparableFolds, FOLD_SITES, foldSum, parseDecimal } from '@buildup/shared'
import type { FoldSite } from '@buildup/shared'

/** Plicometro. Si mostra solo la somma: la percentuale di grasso è una stima che chiederebbe altri dati personali. */
const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { date, decimal, signed } = useWhen()
const list = computed(() => [...props.data.folds].sort((a, b) => b.measuredOn.localeCompare(a.measuredOn)))
const same = computed(() => comparableFolds(props.data.folds))
const points = computed(() => same.value.map(f => ({ at: new Date(`${f.measuredOn}T12:00`).getTime(), value: foldSum(f.values) })))
const change = computed(() => points.value.length > 1 ? Math.round((points.value.at(-1)!.value - points.value[0]!.value) * 10) / 10 : undefined)
const open = ref(false)
const on = ref(isoDay())
const values = reactive<Partial<Record<FoldSite, string>>>({})
const wrong = ref<string>()
function start() {
  wrong.value = undefined
  on.value = isoDay()
  for (const site of FOLD_SITES) values[site] = ''
  open.value = true
}
async function save() {
  const parsed: Partial<Record<FoldSite, number>> = {}
  for (const site of FOLD_SITES) {
    if (!values[site]?.trim()) continue
    const n = parseDecimal(values[site])
    const mm = n.ok ? Number(n.value) : 0
    if (mm < 2 || mm > 100 || (mm * 2) % 1) { wrong.value = t('folds.wrong', { site: t(`folds.site.${site}`) }); return }
    parsed[site] = mm
  }
  if (!Object.keys(parsed).length) { wrong.value = t('folds.nothing'); return }
  if (await attempt(() => $fetch(`/api/v1/clients/${props.data.id}/folds` as string, { method: 'PUT', body: { measuredOn: on.value, values: parsed } }))) { open.value = false; emit('changed') }
}
const remove = async (id: string) => { if (await attempt(() => $fetch(`/api/v1/folds/${id}` as string, { method: 'DELETE' }))) emit('changed') }
</script>

<template>
  <section aria-labelledby="folds" class="max-w-3xl">
    <div class="flex flex-wrap items-start justify-between gap-3"><div><h2 id="folds" class="text-lg font-semibold text-highlighted">{{ t('folds.title') }}</h2><p class="text-toned">{{ t('folds.text') }}</p></div><UButton variant="soft" icon="i-lucide-plus" @click="start">{{ t('folds.add') }}</UButton></div>
    <LineChart v-if="points.length > 1" class="mt-4" :date="date" :decimal="decimal" :points="points" :label="t('folds.sum')" unit="mm" />
    <p v-if="change !== undefined" class="num mt-1 font-semibold text-highlighted">{{ t('folds.change', { change: signed(change), date: date(points[0]!.at) }) }}</p>
    <ul v-if="list.length" class="mt-2"><li v-for="f in list" :key="f.id" class="num flex flex-wrap items-center gap-x-5 border-b border-default py-1.5"><span class="w-28 text-muted">{{ date(`${f.measuredOn}T12:00`) }}</span><span class="font-semibold text-highlighted">{{ decimal(String(foldSum(f.values))) }} mm</span><span class="flex-1 min-w-52 text-toned">{{ FOLD_SITES.filter(s => f.values[s] !== undefined).map(s => `${t(`folds.site.${s}`)} ${decimal(String(f.values[s]))}`).join(', ') }}</span><UButton variant="ghost" color="neutral" size="sm" icon="i-lucide-trash-2" :aria-label="t('folds.remove', { date: date(`${f.measuredOn}T12:00`) })" @click="remove(f.id)" /></li></ul>
    <UModal v-model:open="open" :title="t('folds.add')" :description="t('folds.help')">
      <template #body>
        <form id="folds-form" class="space-y-4" @submit.prevent="save">
          <UFormField :label="t('folds.when')"><UInput v-model="on" type="date" required :max="isoDay()" class="w-full" /></UFormField>
          <div class="grid grid-cols-2 gap-3"><UFormField v-for="s in FOLD_SITES" :key="s" :label="t(`folds.site.${s}`)"><UInput v-model="values[s]" inputmode="decimal" class="num w-full"><template #trailing><span class="text-muted">mm</span></template></UInput></UFormField></div>
          <p v-if="wrong" role="alert" class="text-error font-medium">{{ wrong }}</p>
        </form>
      </template>
      <template #footer><UButton variant="ghost" color="neutral" @click="open = false">{{ t('action.cancel') }}</UButton><UButton type="submit" form="folds-form">{{ t('folds.save') }}</UButton></template>
    </UModal>
  </section>
</template>
