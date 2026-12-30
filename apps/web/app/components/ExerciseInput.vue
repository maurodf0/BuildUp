<script setup lang="ts">
import { parseQuickAdd } from '@buildup/shared'
import type { SlotPatch } from '@buildup/shared'

/** Ricerca con elenco: due lettere e Invio. Capisce anche "panca piana 4x8 80". */
const props = defineProps<{ exercises: LibraryExercise[], label: string, placeholder: string, autofocus?: boolean, flag?: (e: LibraryExercise) => string | undefined }>()
const emit = defineEmits<{ pick: [exercise: LibraryExercise, patch: SlotPatch], cancel: [], created: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { decimal } = useWhen()
const text = ref('')
const index = ref(0)
const focused = ref(false)
const input = useTemplateRef<HTMLInputElement>('input')
const listId = useId()
const quick = computed(() => parseQuickAdd(text.value))
const found = computed(() => quick.value.query ? searchExercises(props.exercises, quick.value.query).slice(0, 7) : [])
const canCreate = computed(() => quick.value.query.length > 2 && !found.value.some(e => e.name.toLowerCase() === quick.value.query.toLowerCase()))
const total = computed(() => found.value.length + (canCreate.value ? 1 : 0))
const open = computed(() => focused.value && total.value > 0)
watch(text, () => { index.value = 0 })
const summary = computed(() => {
  const p = quick.value.patch
  return p.target ? `${p.sets} × ${p.target.min === p.target.max ? p.target.max : `${p.target.min}-${p.target.max}`}${p.percent ? `, ${String(p.percent).replace('.', ',')}%` : p.load ? `, ${decimal(p.load)} kg` : ''}` : ''
})
const busy = ref(false)
async function choose(i: number) {
  const { query, patch } = quick.value
  const exercise = found.value[i]
  if (exercise) {
    text.value = ''
    emit('pick', exercise, patch)
  }
  else if (canCreate.value && !busy.value) {
    busy.value = true
    const name = query.charAt(0).toUpperCase() + query.slice(1)
    const body = { name, muscle: 'corpo intero', equipment: 'attrezzi vari', measure: 'reps' as const, loaded: true, step: '2.5', loadNote: null, videoUrl: null, videoOwn: false }
    await attempt(async () => {
      const { id } = await $fetch<{ id: string }>('/api/v1/exercises', { method: 'POST', body })
      text.value = ''
      emit('created')
      emit('pick', { id, ...body, own: true }, patch)
    })
    busy.value = false
  }
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' && open.value) index.value = (index.value + 1) % total.value
  else if (e.key === 'ArrowUp' && open.value) index.value = (index.value - 1 + total.value) % total.value
  else if (e.key === 'Enter' && open.value) void choose(index.value)
  else if (e.key === 'Escape') { if (text.value) text.value = ''; else emit('cancel') }
  else return
  e.preventDefault()
  e.stopPropagation()
}
onMounted(() => props.autofocus && input.value?.focus())
defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div class="relative">
    <UIcon name="i-lucide-plus" class="absolute left-2 top-2.5 size-4 text-(--selected-text) pointer-events-none" />
    <input
      ref="input" v-model="text" type="text" role="combobox" autocomplete="off" spellcheck="false" data-col="add" :aria-label="label" :placeholder="placeholder"
      :aria-expanded="open" :aria-controls="listId" aria-autocomplete="list" :aria-activedescendant="open ? `${listId}-${index}` : undefined"
      class="w-full h-9 pl-8 pr-2 rounded-md bg-transparent text-highlighted placeholder:text-muted hover:bg-muted focus:bg-(--ui-bg-elevated) focus:outline-2 focus:outline-primary outline-offset-0"
      @focus="focused = true" @blur="focused = false" @keydown="onKey"
    >
    <ul v-show="open" :id="listId" role="listbox" :aria-label="t('editor.results')" class="absolute z-20 left-0 top-full mt-1 w-full max-w-md rounded-xl bg-(--ui-bg-elevated) ring ring-default shadow-xl shadow-black/15 p-1">
      <li
        v-for="(e, i) in found" :id="`${listId}-${i}`" :key="e.id" role="option" :aria-selected="i === index"
        class="flex items-center gap-3 rounded-lg px-3 min-h-9 cursor-pointer" :class="{ 'bg-(--selected) text-(--selected-text)': i === index }"
        @pointerdown.prevent="choose(i)" @pointermove="index = i"
      >
        <span class="flex-1 font-medium truncate">{{ e.name }}</span><span v-if="summary && i === index" class="num text-sm">{{ summary }}</span><span v-else-if="flag?.(e)" class="flex items-center gap-1 text-sm font-medium"><UIcon name="i-lucide-triangle-alert" class="size-3.5 shrink-0" />{{ flag(e) }}</span><span v-else class="text-sm opacity-75">{{ e.muscle }}</span>
      </li>
      <li
        v-if="canCreate" :id="`${listId}-${found.length}`" role="option" :aria-selected="index === found.length"
        class="flex items-center gap-2 rounded-lg px-3 min-h-9 cursor-pointer" :class="{ 'bg-(--selected) text-(--selected-text)': index === found.length }"
        @pointerdown.prevent="choose(found.length)" @pointermove="index = found.length"
      >
        <UIcon name="i-lucide-plus" class="size-4" /><span class="truncate">{{ t('editor.create', { name: quick.query }) }}</span>
      </li>
    </ul>
  </div>
</template>
