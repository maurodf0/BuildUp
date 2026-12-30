<script setup lang="ts">
import { parseDecimal, setsByMuscle, TECHNIQUES, techniqueSchema } from '@buildup/shared'
import type { Days, Progression, Slot, SlotPatch, Technique } from '@buildup/shared'

/** Accanto alla scheda: tutto sull'esercizio attivo, e il volume della settimana. */
const props = defineProps<{ slotData?: Slot, exercises: LibraryExercise[], byId: Map<string, LibraryExercise>, last?: LastResult, hasClient: boolean, days: Days, flag?: (e: LibraryExercise) => string | undefined }>()
const emit = defineEmits<{ patch: [patch: SlotPatch], ruleAll: [when: Progression['when'] | undefined] }>()
const { t } = useI18n()
const { relative, set, decimal } = useWhen()
const exercise = computed(() => props.slotData && props.byId.get(props.slotData.exerciseId))
const volume = computed(() => setsByMuscle(props.days, id => props.byId.get(id)?.muscle))
const top = computed(() => volume.value[0]?.[1] ?? 1)
const adding = ref(false)
const rule = computed(() => props.slotData?.progression)
const setRule = (when: string) => emit('patch', { progression: when === 'off' ? undefined : { step: rule.value?.step ?? exercise.value?.step ?? '2.5', when: when as Progression['when'] } })
const stepWrong = ref(false)
function setStep(text: string) {
  const parsed = parseDecimal(text)
  stepWrong.value = !parsed.ok || Number(parsed.value) <= 0 || Number(parsed.value) > 50
  if (parsed.ok && !stepWrong.value && rule.value) emit('patch', { progression: { ...rule.value, step: parsed.value } })
}
const technique = computed(() => props.slotData?.technique)
const setKind = (kind: string) => emit('patch', { technique: kind === 'off' ? undefined : techniqueSchema.parse({ rounds: kind === 'cluster' ? 4 : 2, ...technique.value, kind }) })
const setTechnique = (patch: Partial<Technique>) => emit('patch', { technique: { ...technique.value!, ...patch } })
watch(() => props.slotData?.id, () => { adding.value = false })
</script>

<template>
  <div class="space-y-8">
    <section v-if="slotData && exercise">
      <h2 class="text-lg font-semibold text-highlighted leading-snug">{{ exercise.name }}</h2>
      <p class="text-sm text-muted">{{ exercise.muscle }}, {{ exercise.equipment }}<template v-if="exercise.loadNote"> · {{ t('editor.each') }}</template></p>
      <p v-if="flag?.(exercise)" class="mt-2 flex items-start gap-1.5 font-medium text-highlighted"><UIcon name="i-lucide-triangle-alert" class="mt-1 size-4 shrink-0" />{{ flag(exercise) }}</p>
      <template v-if="hasClient">
        <h3 class="mt-5 text-sm font-medium text-muted">{{ t('editor.lastResults') }}<template v-if="last">, {{ relative(last.startedAt) }}</template></h3>
        <ol v-if="last" class="mt-1"><li v-for="(s, i) in last.sets" :key="i" class="num flex gap-4 py-0.5"><span class="text-muted w-4">{{ i + 1 }}</span><span class="font-medium text-highlighted">{{ set(s) }}</span></li></ol>
        <p v-else class="mt-1 text-toned">{{ t('editor.neverDone') }}</p>
      </template>
      <div v-if="exercise.loaded" class="mt-6">
        <h3 class="font-medium text-highlighted">{{ t('editor.rule.title') }}</h3>
        <p class="text-sm text-muted text-pretty">{{ t('editor.rule.text') }}</p>
        <div class="mt-2 grid gap-2">
          <USelect :model-value="rule?.when ?? 'off'" :items="['off', 'top', 'done'].map(v => ({ value: v, label: t(`editor.rule.${v}`, { max: slotData!.target.max, min: slotData!.target.min }) }))" :aria-label="t('editor.rule.title')" class="w-full" @update:model-value="v => setRule(String(v))" />
          <UInput v-if="rule" :key="slotData.id + rule.step" :model-value="decimal(rule.step)" inputmode="decimal" :aria-label="t('editor.rule.step')" :aria-invalid="stepWrong || undefined" :color="stepWrong ? 'error' : 'primary'" class="num w-full" @change="setStep(($event.target as HTMLInputElement).value)"><template #leading><span class="text-muted">+</span></template><template #trailing><span class="text-muted">kg</span></template></UInput>
        </div>
        <UButton size="sm" variant="ghost" class="mt-1 -ml-2" @click="emit('ruleAll', rule?.when)">{{ t(rule ? 'editor.rule.all' : 'editor.rule.none') }}</UButton>
      </div>
      <div class="mt-6">
        <h3 class="font-medium text-highlighted">{{ t('technique.title') }}</h3>
        <div class="mt-2 grid grid-cols-2 gap-2">
          <USelect :model-value="technique?.kind ?? 'off'" :items="['off', ...TECHNIQUES].map(v => ({ value: v, label: t(`technique.kind.${v}`) }))" :aria-label="t('technique.title')" class="col-span-2 w-full" @update:model-value="v => setKind(String(v))" />
          <template v-if="technique">
            <USelect :model-value="technique.sets" :items="(['last', 'all'] as const).map(v => ({ value: v, label: t(`technique.on.${v}`) }))" :aria-label="t('technique.which')" class="w-full" :class="{ 'col-span-2': technique.kind === 'amrap' }" @update:model-value="v => setTechnique({ sets: v })" />
            <template v-if="technique.kind !== 'amrap'">
              <USelect :model-value="technique.rounds" :items="[1, 2, 3, 4, 5, 6].map(n => ({ value: n, label: t('technique.rounds', { n }, n) }))" :aria-label="t('technique.howMany')" class="num w-full" @update:model-value="v => setTechnique({ rounds: v })" />
              <USelect v-if="technique.kind === 'drop'" :model-value="technique.percent" :items="[10, 15, 20, 25, 30, 40, 50].map(n => ({ value: n, label: t('technique.percent', { n }) }))" :aria-label="t('technique.howMuch')" class="num col-span-2 w-full" @update:model-value="v => setTechnique({ percent: v })" />
              <USelect v-else :model-value="technique.seconds" :items="[5, 10, 15, 20, 30, 45, 60].map(n => ({ value: n, label: t('technique.seconds', { n }) }))" :aria-label="t('technique.pause')" class="num col-span-2 w-full" @update:model-value="v => setTechnique({ seconds: v })" />
            </template>
          </template>
        </div>
      </div>
      <UFormField class="mt-5" :label="t('editor.note')"><UTextarea :key="slotData.id" :model-value="slotData.note ?? ''" :rows="2" autoresize maxlength="1000" class="w-full" :placeholder="t('editor.noteHint')" @change="emit('patch', { note: ($event.target as HTMLTextAreaElement).value.trim() || undefined })" /></UFormField>
      <h3 class="mt-5 font-medium text-highlighted">{{ t('editor.alternatives') }}</h3>
      <p class="text-sm text-muted">{{ t('editor.alternativesText') }}</p>
      <ul class="mt-1">
        <li v-for="id in slotData.alternatives" :key="id" class="flex items-center justify-between gap-2">
          <span class="truncate">{{ byId.get(id)?.name }}</span>
          <UButton size="sm" variant="ghost" color="neutral" icon="i-lucide-x" :aria-label="t('editor.removeAlternative', { name: byId.get(id)?.name })" @click="emit('patch', { alternatives: slotData.alternatives.filter(x => x !== id) })" />
        </li>
      </ul>
      <ExerciseInput v-if="adding" autofocus :exercises="exercises.filter(e => e.id !== slotData!.exerciseId && !slotData!.alternatives.includes(e.id))" :label="t('editor.addAlternative')" :placeholder="t('editor.addAlternative')" @pick="e => { emit('patch', { alternatives: [...slotData!.alternatives, e.id] }); adding = false }" @cancel="adding = false" />
      <UButton v-else variant="ghost" size="sm" icon="i-lucide-plus" class="-ml-2" @click="adding = true">{{ t('editor.addAlternative') }}</UButton>
    </section>
    <p v-else class="text-muted text-pretty">{{ t('editor.pickRow') }}</p>
    <section v-if="volume.length">
      <h2 class="font-semibold text-highlighted mb-2">{{ t('editor.volume') }}</h2>
      <dl class="space-y-1.5">
        <div v-for="[muscle, sets] in volume" :key="muscle" class="grid grid-cols-[6.5rem_1fr_1.75rem] items-center gap-2 text-sm">
          <dt class="text-toned first-letter:uppercase truncate">{{ muscle }}</dt>
          <dd aria-hidden="true"><span class="block h-2 rounded-full bg-(--ui-primary)" :style="{ width: `${sets / top * 100}%` }" /></dd>
          <dd class="num font-medium text-highlighted text-right">{{ sets }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>
