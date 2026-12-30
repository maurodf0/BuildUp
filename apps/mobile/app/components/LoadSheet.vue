<script setup lang="ts">
import { BARS, parseDecimal, platesFor, warmupFor } from '@buildup/shared'

/** Quanto mettere sul bilanciere e come arrivarci. Parte dal peso scritto nel campo. */
const open = defineModel<boolean>('open', { required: true })
const store = useWorkoutStore()
const format = useFormat()
const { $database } = useNuxtApp()
const bar = ref<string>('20')
onMounted(async () => { bar.value = await (await $database()).meta('bar') ?? '20' })
async function pick(b: string) {
  bar.value = b
  await (await $database()).setMeta({ bar: b })
}
const barbell = computed(() => store.exercise?.equipment ? store.exercise.equipment === 'bilanciere' : /bilanciere/i.test(store.exercise?.name ?? ''))
const weight = computed(() => {
  const typed = parseDecimal(store.input.weight)
  return typed.ok && Number(typed.value) > 0 ? typed.value : undefined
})
const plates = computed(() => barbell.value && weight.value ? platesFor(weight.value, bar.value) : undefined)
const warmup = computed(() => weight.value ? warmupFor(weight.value, store.exercise?.step ?? '2.5', barbell.value ? bar.value : undefined) : [])
const SIZE: Record<string, string> = { 25: 'h-24 w-6', 20: 'h-24 w-5', 15: 'h-20 w-5', 10: 'h-16 w-4', 5: 'h-12 w-4', 2.5: 'h-9 w-3.5', 1.25: 'h-7 w-3' }
const side = (kg: string) => {
  const p = platesFor(kg, bar.value)
  return !p ? '' : p.perSide.length ? p.perSide.map(format.decimal).join(' + ') : ''
}
</script>

<template>
  <USlideover v-model:open="open" side="bottom" :title="$t(barbell ? 'load.title' : 'load.warmup')" :description="weight ? $t('load.for', { weight: format.decimal(weight) }) : $t('load.none')">
    <template #body>
      <template v-if="barbell">
        <div role="group" :aria-label="$t('load.bar')" class="flex items-center gap-2">
          <span class="flex-1 text-toned">{{ $t('load.bar') }}</span>
          <button v-for="b in BARS" :key="b" type="button" :aria-pressed="bar === b" class="num h-12 px-4 rounded-full font-semibold" :class="bar === b ? 'bg-(--selected) text-(--selected-text)' : 'text-toned'" @click="pick(b)">{{ b }} kg</button>
        </div>
        <div v-if="plates" class="mt-4">
          <div class="flex items-center h-28 rounded-3xl bg-muted pl-6 pr-4 overflow-hidden" aria-hidden="true">
            <span class="h-2.5 w-14 rounded-l-full bg-(--ui-text-dimmed)" /><span class="h-7 w-2.5 rounded-sm bg-(--ui-text-muted)" />
            <span v-for="(p, i) in plates.perSide" :key="i" class="ml-1 rounded-md tone-button" :class="SIZE[p]" /><span class="h-2.5 flex-1 ml-1 rounded-r-full bg-(--ui-text-dimmed)" />
          </div>
          <p class="num mt-3 text-xl font-semibold text-highlighted">{{ plates.perSide.length ? $t('load.side', { plates: side(weight!) }) : $t('load.empty') }}</p>
          <p v-if="Number(plates.missing)" class="num text-toned">{{ $t('load.missing', { n: format.decimal(plates.missing) }) }}</p>
        </div>
        <p v-else-if="weight" class="mt-4 text-toned">{{ $t('load.light') }}</p>
      </template>
      <section v-if="warmup.length" :class="{ 'mt-7': barbell }">
        <h3 v-if="barbell" class="text-lg font-semibold text-highlighted">{{ $t('load.warmup') }}</h3>
        <p class="text-toned text-pretty">{{ $t('load.warmupText') }}</p>
        <ol class="num mt-2">
          <li v-for="w in warmup" :key="w.weightKg" class="flex items-baseline justify-between gap-4 border-t border-default py-3 first:border-0">
            <span class="text-lg font-semibold text-highlighted">{{ format.decimal(w.weightKg) }}&nbsp;×&nbsp;{{ w.amount }}</span>
            <span v-if="barbell" class="text-right text-toned">{{ side(w.weightKg) ? $t('load.sideShort', { plates: side(w.weightKg) }) : $t('load.barOnly') }}</span>
          </li>
        </ol>
      </section>
    </template>
  </USlideover>
</template>
