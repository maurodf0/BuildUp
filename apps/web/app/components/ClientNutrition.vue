<script setup lang="ts">
import { carbsToFill, LOW_KCAL, macroEnergy, macros, macroShares, nutritionTargetSchema } from '@buildup/shared'

const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { date, decimal, number, signed } = useWhen()
const target = computed(() => props.data.nutrition.find(n => n.until === null))
const fresh = () => target.value ? { kcal: target.value.kcal, protein: target.value.protein, carbs: target.value.carbs, fat: target.value.fat, note: target.value.note } : { kcal: 2000, protein: 120, carbs: 230, fat: 67, note: '' }
const form = reactive(fresh())
const grams = computed(() => ({ protein: Number(form.protein) || 0, carbs: Number(form.carbs) || 0, fat: Number(form.fat) || 0 }))
const energy = computed(() => macroEnergy(grams.value))
const gap = computed(() => energy.value - (Number(form.kcal) || 0))
/** Le etichette arrotondano: fino al 3% i conti tornano. */
const off = computed(() => Math.abs(gap.value) > (Number(form.kcal) || 0) * 0.03)
const shares = computed(() => macroShares(grams.value))
const weight = computed(() => measurePoints(props.data.measurements, 'weight'))
const perKilo = (g: number) => weight.value.length ? t('nutrition.perKilo', { n: decimal((g / weight.value.at(-1)!.value).toFixed(1)) }) : ''
const parsed = computed(() => nutritionTargetSchema.safeParse(form))
const changed = computed(() => !target.value || JSON.stringify(parsed.value.data) !== JSON.stringify(fresh()))
const busy = ref(false)
const removing = ref(false)
const path = `/api/v1/clients/${props.data.id}/nutrition`
async function save() {
  if (!parsed.value.success) return
  busy.value = true
  if (await attempt(() => $fetch(path as string, { method: 'PUT', body: parsed.value.data }))) emit('saved')
  busy.value = false
}
async function remove() {
  if (await attempt(() => $fetch(path as string, { method: 'DELETE' }))) emit('saved')
}
const past = computed(() => props.data.nutrition.filter(n => n.until !== null))
</script>

<template>
  <div class="space-y-12">
    <form class="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-9 lg:grid-cols-[minmax(0,1fr)_20rem]" @submit.prevent="save">
      <div class="space-y-6">
        <p class="text-toned max-w-prose">{{ t(target ? 'nutrition.text' : 'nutrition.emptyText') }}</p>
        <UFormField :label="t('nutrition.kcal')"><UInput v-model.number="form.kcal" type="number" inputmode="numeric" min="800" max="8000" step="10" required size="xl" class="w-44" :ui="{ base: 'num text-2xl font-bold' }"><template #trailing><span class="text-muted">kcal</span></template></UInput></UFormField>
        <div class="grid gap-4 sm:grid-cols-3">
          <UFormField v-for="m in macros" :key="m" :label="t(`nutrition.macro.${m}`)" :help="perKilo(grams[m])">
            <UInput v-model.number="form[m]" type="number" inputmode="numeric" min="0" step="1" required class="w-full" :ui="{ base: 'num' }"><template #trailing><span class="text-muted">g</span></template></UInput>
          </UFormField>
        </div>
        <p role="status" class="num flex flex-wrap items-center gap-x-4 gap-y-2" :class="off ? 'text-highlighted font-medium' : 'text-muted'">
          {{ off ? t('nutrition.gap', { energy: number(energy), gap: signed(gap) }) : t('nutrition.fits', { energy: number(energy) }) }}
          <UButton v-if="off" type="button" variant="soft" size="sm" @click="form.carbs = carbsToFill(form.kcal, grams)">{{ t('nutrition.fill') }}</UButton>
        </p>
        <p v-if="form.kcal && form.kcal < LOW_KCAL" role="alert" class="flex gap-2 max-w-prose rounded-xl bg-(--rest) text-(--rest-text) p-3"><UIcon name="i-lucide-triangle-alert" class="size-5 shrink-0 mt-0.5" />{{ t('nutrition.low', { n: number(LOW_KCAL) }) }}</p>
        <UFormField :label="t('nutrition.note')" :help="t('nutrition.noteHelp')"><UTextarea v-model="form.note" autoresize :rows="2" maxlength="500" class="w-full max-w-xl" /></UFormField>
        <div class="flex flex-wrap items-center gap-3">
          <UButton type="submit" :loading="busy" :disabled="!parsed.success || !changed || !!data.archivedAt">{{ t(target ? 'nutrition.update' : 'nutrition.send') }}</UButton>
          <UButton v-if="target" type="button" variant="ghost" color="error" @click="removing = true">{{ t('nutrition.remove') }}</UButton>
        </div>
        <p class="text-sm text-muted max-w-prose">{{ t('nutrition.legal') }}</p>
      </div>
      <figure class="lg:pt-2">
        <figcaption class="mb-4 font-medium text-highlighted">{{ t('nutrition.preview') }}</figcaption>
        <MacroRing :grams="grams" class="w-56"><p class="num text-4xl font-bold tracking-tight text-highlighted">{{ number(Number(form.kcal) || 0) }}</p><p class="text-sm text-toned">{{ t('nutrition.unit') }}</p></MacroRing>
        <dl class="mt-6 space-y-2 w-56"><div v-for="m in macros" :key="m" class="num flex items-center gap-2"><dt class="flex flex-1 items-center gap-2"><span class="size-2.5 rounded-full" :style="{ background: `var(--macro-${m})` }" aria-hidden="true" />{{ t(`nutrition.macro.${m}`) }}</dt><dd class="font-semibold text-highlighted">{{ grams[m] }} g</dd><dd class="w-11 text-right text-muted">{{ shares[m] }}%</dd></div></dl>
      </figure>
    </form>
    <section v-if="past.length || weight.length > 1" class="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-2">
      <LineChart v-if="weight.length > 1" :date="date" :decimal="decimal" :points="weight" :label="t('measure.weight')" :odd="values => t('measure.odd', { values })" unit="kg" />
      <div v-if="past.length">
        <h2 class="mb-2 font-medium text-highlighted">{{ t('nutrition.history') }}</h2>
        <ul><li v-for="n in past" :key="n.since" class="num flex flex-wrap items-baseline justify-between gap-x-4 border-b border-default py-2.5"><span><strong class="text-highlighted">{{ number(n.kcal) }} kcal</strong> <span class="text-sm text-muted">{{ t('nutrition.short', n) }}</span></span><span class="text-sm text-muted">{{ date(n.since) }} – {{ date(n.until!) }}</span></li></ul>
      </div>
    </section>
    <ConfirmDialog v-model:open="removing" :title="t('nutrition.removeTitle')" :text="t('nutrition.removeText')" :action="t('nutrition.remove')" @confirm="remove" />
  </div>
</template>
