<script setup lang="ts">
import type { Day } from '@buildup/shared'

/** Libreria da sfogliare: un tocco aggiunge, e il pannello resta aperto per il successivo. */
const props = defineProps<{ exercises: LibraryExercise[], days: Day[], used: Set<string>, flag?: (e: LibraryExercise) => string | undefined, /** Presente solo se il cliente ha indicato i suoi attrezzi. */ owned?: ((e: LibraryExercise) => boolean) | undefined }>()
const day = defineModel<string>('day')
const emit = defineEmits<{ pick: [exercise: LibraryExercise] }>()
const { t } = useI18n()
const query = ref('')
/** La lista a comparsa non accetta un valore vuoto. */
const ALL = 'all'
const muscle = ref(ALL)
const onlyOwned = ref(true)
const muscles = computed(() => MUSCLES.filter(m => props.exercises.some(e => e.muscle === m)))
const found = computed(() => searchExercises(props.exercises.filter(e => (muscle.value === ALL || e.muscle === muscle.value) && (!props.owned || !onlyOwned.value || props.owned(e))), query.value))
const capital = (v: string) => v.charAt(0).toUpperCase() + v.slice(1)
/** Senza una ricerca si sfoglia per muscolo; cercando conta la somiglianza, quindi un elenco solo. */
const groups = computed(() => query.value.trim() || muscle.value !== ALL ? [{ title: '', items: found.value }] : muscles.value.map(m => ({ title: capital(m), items: found.value.filter(e => e.muscle === m) })).filter(g => g.items.length))
</script>

<template>
  <div class="flex flex-col gap-3">
    <label v-if="days.length" class="flex items-center gap-2 text-sm text-toned"><span class="shrink-0">{{ t('editor.into') }}</span><USelect v-model="day" :items="days.map(d => ({ value: d.id, label: d.name }))" class="flex-1 min-w-0" /></label>
    <label class="flex items-center gap-2 text-sm text-toned"><span class="shrink-0">{{ t('editor.muscle') }}</span><USelect v-model="muscle" :items="[{ value: ALL, label: t('editor.allMuscles') }, ...muscles.map(m => ({ value: m, label: capital(m) }))]" class="flex-1 min-w-0" /></label>
    <UInput v-model="query" type="search" icon="i-lucide-search" :placeholder="t('editor.searchLibrary')" :aria-label="t('editor.searchLibrary')" class="w-full" />
    <USwitch v-if="owned" v-model="onlyOwned" size="sm" :label="t('editor.onlyOwned')" />
    <div class="flex-1 min-h-40 overflow-y-auto -mx-1 px-1">
      <section v-for="g in groups" :key="g.title" :aria-label="g.title || t('editor.results')" class="mb-3">
        <h3 v-if="g.title" class="sticky top-0 z-[1] bg-(--ui-bg) px-2 py-1 text-sm font-semibold text-muted">{{ g.title }}</h3>
        <ul>
          <li v-for="e in g.items" :key="e.id">
            <button type="button" class="w-full flex items-center gap-2.5 min-h-10 pointer-coarse:min-h-12 px-2 py-1 rounded-lg text-left hover:bg-muted" @click="emit('pick', e)">
              <UIcon :name="used.has(e.id) ? 'i-lucide-check' : 'i-lucide-plus'" class="size-4 shrink-0" :class="used.has(e.id) ? 'text-(--done)' : 'text-(--selected-text)'" />
              <span class="flex-1 min-w-0 font-medium text-highlighted leading-snug">{{ e.name }}<span v-if="flag?.(e)" class="flex items-center gap-1 text-[0.8125rem] text-toned"><UIcon name="i-lucide-triangle-alert" class="size-3.5 shrink-0" />{{ flag(e) }}</span></span><span v-if="used.has(e.id)" class="sr-only">{{ t('editor.inDay') }}</span>
            </button>
          </li>
        </ul>
      </section>
      <p v-if="!found.length" class="px-2 py-3 text-muted">{{ t('editor.noExercise') }}</p>
    </div>
  </div>
</template>
