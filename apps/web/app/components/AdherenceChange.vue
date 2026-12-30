<script setup lang="ts">
/** Differenza con il periodo prima: segno, freccia e parole, mai solo il colore. */
const props = defineProps<{ score: number, before?: number }>()
const { t } = useI18n()
const by = computed(() => props.before === undefined ? undefined : props.score - props.before)
</script>

<template>
  <span v-if="by !== undefined" class="num inline-flex items-center gap-1.5 text-toned"><UIcon :name="by > 2 ? 'i-lucide-trending-up' : by < -2 ? 'i-lucide-trending-down' : 'i-lucide-move-right'" class="size-4 shrink-0" />{{ by ? t(by > 0 ? 'adherence.better' : 'adherence.worse', { n: Math.abs(by) }) : t('adherence.same') }}</span>
</template>
