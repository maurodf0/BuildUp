<script setup lang="ts">
/** Cella: si scrive subito, si conferma uscendo. Un testo non valido resta visibile finché non è corretto. */
const props = defineProps<{ value: string, label: string, row: string, col: string, commit: (text: string) => boolean, invalid?: string, placeholder?: string, align?: 'left' | 'center', numeric?: boolean, /** Sotto la cella: i chili di una percentuale. */ hint?: string, /** Poche colonne: ogni cella ha più spazio e si allinea prima. */ wide?: boolean }>()
const emit = defineEmits<{ problem: [key: string, bad: boolean] }>()
const text = ref(props.value)
const bad = ref(false)
const key = `${props.row}:${props.col}`
watch(() => props.value, (v) => { text.value = v; bad.value = false; emit('problem', key, false) })
function apply() {
  if (text.value === props.value) { bad.value = false }
  else {
    bad.value = !props.commit(text.value)
    if (!bad.value) text.value = props.value
  }
  emit('problem', key, bad.value)
}
function cancel(e: KeyboardEvent) {
  if (text.value === props.value) return
  e.stopPropagation()
  text.value = props.value
  bad.value = false
  emit('problem', key, false)
}
onBeforeUnmount(() => emit('problem', key, false))
</script>

<template>
  <label class="block min-w-0">
    <span class="block text-xs text-muted px-2" :class="wide ? '@min-[40rem]:sr-only' : '@min-[54rem]:sr-only'">{{ label }}</span>
    <input
      v-model="text" type="text" autocomplete="off" spellcheck="false" :data-row="row" :data-col="col" :data-dirty="text !== value || undefined"
      :inputmode="numeric ? 'decimal' : undefined" :placeholder="placeholder" :aria-invalid="bad" :title="bad ? invalid : undefined"
      class="num w-full h-9 px-2 rounded-lg bg-(--ui-bg-muted)/70 text-highlighted placeholder:text-dimmed hover:bg-(--ui-bg-accented)/60 focus:bg-(--ui-bg-elevated) focus:outline-2 focus:outline-primary outline-offset-0 transition-colors duration-75 pointer-coarse:h-11 [&:placeholder-shown:not(:focus)]:bg-transparent [&:placeholder-shown:not(:focus)]:border border-dashed border-accented"
      :class="[align === 'center' ? wide ? 'text-center font-medium' : '@min-[54rem]:text-center' : '', bad && '!bg-error/10 outline-2 outline-error text-error']"
      @focus="($event.target as HTMLInputElement).select()" @change="apply" @keydown.esc="cancel"
    >
    <span v-if="hint && !bad" class="num block px-1 text-xs text-toned" :class="{ 'text-center': align === 'center' }">{{ hint }}</span>
    <span v-if="bad" role="alert" class="block text-xs text-error px-2 pb-1">{{ invalid }}</span>
  </label>
</template>
