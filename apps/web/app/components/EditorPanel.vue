<script setup lang="ts">
import { setsByMuscle } from '@buildup/shared'
import type { Days, Slot, SlotPatch } from '@buildup/shared'

/** Accanto alla scheda: tutto sull'esercizio attivo, e il volume della settimana. */
const props = defineProps<{ slotData?: Slot, exercises: LibraryExercise[], byId: Map<string, LibraryExercise>, last?: LastResult, hasClient: boolean, days: Days }>()
const emit = defineEmits<{ patch: [patch: SlotPatch] }>()
const { t } = useI18n()
const { relative, set } = useWhen()
const exercise = computed(() => props.slotData && props.byId.get(props.slotData.exerciseId))
const volume = computed(() => setsByMuscle(props.days, id => props.byId.get(id)?.muscle))
const top = computed(() => volume.value[0]?.[1] ?? 1)
const adding = ref(false)
watch(() => props.slotData?.id, () => { adding.value = false })
</script>

<template>
  <div class="space-y-8">
    <section v-if="slotData && exercise">
      <h2 class="text-lg font-semibold text-highlighted leading-snug">{{ exercise.name }}</h2>
      <p class="text-sm text-muted">{{ exercise.muscle }}, {{ exercise.equipment }}<template v-if="exercise.loadNote"> · {{ t('editor.each') }}</template></p>
      <template v-if="hasClient">
        <h3 class="mt-5 text-sm font-medium text-muted">{{ t('editor.lastResults') }}<template v-if="last">, {{ relative(last.startedAt) }}</template></h3>
        <ol v-if="last" class="mt-1"><li v-for="(s, i) in last.sets" :key="i" class="num flex gap-4 py-0.5"><span class="text-muted w-4">{{ i + 1 }}</span><span class="font-medium text-highlighted">{{ set(s) }}</span></li></ol>
        <p v-else class="mt-1 text-toned">{{ t('editor.neverDone') }}</p>
      </template>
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
