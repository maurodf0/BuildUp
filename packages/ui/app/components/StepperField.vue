<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'

defineProps<{
  label: string
  decrease: string
  increase: string
  inputmode: 'decimal' | 'numeric'
  error?: string
}>()
const model = defineModel<string>({ required: true })
const emit = defineEmits<{ step: [direction: 1 | -1] }>()
const id = useId()
/**
 * Una cifra tagliata sarebbe un peso sbagliato: se il valore non entra si rimpicciolisce quanto basta.
 * Si misura invece di contare i caratteri, perché il telefono può ingrandire il testo per conto suo.
 */
const field = useTemplateRef<HTMLInputElement>('field')
function fit() {
  const input = field.value
  if (!input) return
  input.style.fontSize = '1.5rem'
  for (let size = 1.5; input.scrollWidth > input.clientWidth && size > 0.75; size -= 0.0625) input.style.fontSize = `${size - 0.0625}rem`
}
useResizeObserver(field, fit)
watch(model, fit, { flush: 'post' })
onMounted(() => { fit(); void document.fonts.ready.then(fit) })
const select = (e: FocusEvent) => (e.target as HTMLInputElement).select()
</script>

<template>
  <div class="min-w-0">
    <label :for="id" class="block text-sm text-muted mb-1">{{ label }}</label>
    <div
      class="flex items-stretch h-14 rounded-2xl bg-muted has-[input:focus-visible]:outline-2 outline-offset-0 outline-primary"
      :class="{ 'ring-2 ring-error': error }"
    >
      <button type="button" class="w-[48px] shrink-0 grid place-items-center rounded-l-2xl text-toned active:bg-accented transition-colors duration-100" :aria-label="decrease" @click="emit('step', -1)">
        <UIcon name="i-lucide-minus" class="size-5" />
      </button>
      <input
        :id="id" ref="field" v-model="model" :inputmode="inputmode" type="text" autocomplete="off" enterkeyhint="done" maxlength="8"
        class="num w-full min-w-0 bg-transparent text-center font-semibold text-highlighted focus:outline-none"
        :aria-invalid="!!error" :aria-describedby="error ? `${id}-error` : undefined"
        @focus="select" @keydown.enter="($event.target as HTMLInputElement).blur()"
      >
      <button type="button" class="w-[48px] shrink-0 grid place-items-center rounded-r-2xl text-toned active:bg-accented transition-colors duration-100" :aria-label="increase" @click="emit('step', 1)">
        <UIcon name="i-lucide-plus" class="size-5" />
      </button>
    </div>
    <p v-if="error" :id="`${id}-error`" role="alert" class="mt-1 text-sm text-error">{{ error }}</p>
  </div>
</template>
