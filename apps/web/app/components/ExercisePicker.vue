<script setup lang="ts">
import type { Day } from '@buildup/shared'

/** Libreria da sfogliare: un tocco aggiunge, e il pannello resta aperto per il successivo. */
const props = defineProps<{ exercises: LibraryExercise[], days: Day[], used: Set<string>, flag?: (e: LibraryExercise) => string | undefined, /** Presente solo se il cliente ha indicato i suoi attrezzi. */ owned?: ((e: LibraryExercise) => boolean) | undefined }>()
const day = defineModel<string>('day')
const emit = defineEmits<{ pick: [exercise: LibraryExercise] }>()
const { t } = useI18n()
const query = ref('')
const muscle = ref('')
const onlyOwned = ref(true)
const muscles = computed(() => MUSCLES.filter(m => props.exercises.some(e => e.muscle === m)))
const found = computed(() => searchExercises(props.exercises.filter(e => (!muscle.value || e.muscle === muscle.value) && (!props.owned || !onlyOwned.value || props.owned(e))), query.value))
</script>

<template>
  <div class="flex flex-col gap-3">
    <label v-if="days.length" class="flex items-center gap-2 text-sm text-toned"><span class="shrink-0">{{ t('editor.into') }}</span><USelect v-model="day" :items="days.map(d => ({ value: d.id, label: d.name }))" class="flex-1 min-w-0" /></label>
    <UInput v-model="query" type="search" icon="i-lucide-search" :placeholder="t('editor.searchLibrary')" :aria-label="t('editor.searchLibrary')" class="w-full" />
    <div class="flex flex-wrap gap-1" role="group" :aria-label="t('editor.volume')">
      <button v-for="m in ['', ...muscles]" :key="m" type="button" :aria-pressed="muscle === m" class="min-h-8 px-2.5 rounded-full text-sm font-medium" :class="muscle === m ? 'bg-(--selected) text-(--selected-text)' : 'text-toned hover:bg-muted'" @click="muscle = m"><span class="inline-block first-letter:uppercase">{{ m || t('editor.allMuscles') }}</span></button>
    </div>
    <USwitch v-if="owned" v-model="onlyOwned" size="sm" :label="t('editor.onlyOwned')" />
    <ul class="flex-1 min-h-40 overflow-y-auto -mx-1 px-1">
      <li v-for="e in found" :key="e.id">
        <button type="button" class="group w-full flex items-center gap-2.5 min-h-11 px-2 py-1.5 rounded-lg text-left hover:bg-muted" @click="emit('pick', e)">
          <UIcon :name="used.has(e.id) ? 'i-lucide-check' : 'i-lucide-plus'" class="size-4 shrink-0" :class="used.has(e.id) ? 'text-(--done)' : 'text-(--selected-text)'" />
          <span class="flex-1 min-w-0 font-medium text-highlighted leading-snug">{{ e.name }}<span v-if="flag?.(e)" class="flex items-center gap-1 text-[0.8125rem] text-toned"><UIcon name="i-lucide-triangle-alert" class="size-3.5 shrink-0" />{{ flag(e) }}</span></span><span v-if="used.has(e.id)" class="sr-only">{{ t('editor.inDay') }}</span>
        </button>
      </li>
      <li v-if="!found.length" class="px-2 py-3 text-muted">{{ t('editor.noExercise') }}</li>
    </ul>
  </div>
</template>
