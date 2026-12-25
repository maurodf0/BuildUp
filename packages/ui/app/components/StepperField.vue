<script setup lang="ts">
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
/** I valori lunghi si rimpiccioliscono: una cifra tagliata sarebbe un peso sbagliato. */
const size = computed(() => model.value.length > 5 ? 'text-lg' : model.value.length > 4 ? 'text-xl' : 'text-2xl')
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
        :id="id" v-model="model" :inputmode="inputmode" type="text" autocomplete="off" enterkeyhint="done" maxlength="8"
        class="num w-full min-w-0 bg-transparent text-center font-semibold text-highlighted focus:outline-none"
        :class="size"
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
