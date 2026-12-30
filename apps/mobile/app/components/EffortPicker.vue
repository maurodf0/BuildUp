<script setup lang="ts">
/** Ripetizioni che restavano. Si può ignorare: non blocca mai la serie successiva. */
defineProps<{ value?: number | null, label: string, detail?: string }>()
const emit = defineEmits<{ pick: [rir: number] }>()
const id = useId()
</script>

<template>
  <div role="group" :aria-labelledby="id">
    <p :id="id" class="leading-tight"><span class="font-medium text-highlighted">{{ label }}</span><span v-if="detail" class="block text-sm text-muted truncate [@media(max-height:620px)]:sr-only">{{ detail }}</span></p>
    <div class="mt-2 [@media(max-height:620px)]:mt-1 grid grid-cols-5 gap-1.5">
      <button
        v-for="n in [0, 1, 2, 3, 4]" :key="n" type="button" :aria-pressed="value === n" :aria-label="$t('effort.left', { n: n === 4 ? '4+' : n }, n)"
        class="num h-12 rounded-2xl text-lg font-semibold transition-colors duration-100" :class="value === n ? 'tone-button text-white' : 'bg-muted text-highlighted active:bg-accented'" @click="emit('pick', n)"
      >
        {{ n === 4 ? '4+' : n }}
      </button>
    </div>
  </div>
</template>
