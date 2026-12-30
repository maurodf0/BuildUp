<script setup lang="ts">
import { formatClock, remainingSeconds } from '@buildup/shared'
import type { RestTimer } from '@buildup/shared'

/** La barra si svuota con il recupero: si legge anche da lontano, senza guardare le cifre. */
const props = defineProps<{ timer: RestTimer, warning?: string }>()
const emit = defineEmits<{ adjust: [seconds: number], skip: [] }>()
const now = useNow()
const left = computed(() => remainingSeconds(props.timer, now.value))
const fraction = computed(() => Math.min(1, Math.max(0, (props.timer.endsAt - now.value) / (props.timer.durationSeconds * 1000))))
</script>

<template>
  <section class="relative overflow-hidden bg-(--rest) text-(--rest-text)" :aria-label="$t('rest.label')">
    <div class="absolute inset-0 [background:var(--rest-fill)]" :style="{ clipPath: `inset(0 ${(1 - fraction) * 100}% 0 0)` }" aria-hidden="true" />
    <div class="relative mx-auto max-w-xl flex items-center gap-1 pl-5 pr-2 min-h-16 [@media(min-height:700px)]:min-h-18">
      <template v-if="left > 0">
        <p class="flex-1 flex items-baseline gap-2.5" role="timer">
          <span class="num text-3xl [@media(min-height:700px)]:text-4xl font-bold tracking-tight" data-testid="rest-clock">{{ formatClock(left) }}</span>
          <span class="text-sm max-[359px]:sr-only">{{ $t('rest.label') }}</span>
        </p>
        <button type="button" class="num size-12 rounded-full font-semibold active:bg-black/10" :aria-label="$t('rest.less')" @click="emit('adjust', -15)">-15</button>
        <button type="button" class="num size-12 rounded-full font-semibold active:bg-black/10" :aria-label="$t('rest.more')" @click="emit('adjust', 15)">+15</button>
        <button type="button" class="h-12 px-3 rounded-full font-semibold active:bg-black/10" @click="emit('skip')">{{ $t('rest.skip') }}</button>
      </template>
      <template v-else>
        <p class="flex-1 text-lg font-semibold" role="status">{{ $t('rest.done') }}</p>
        <button type="button" class="size-12 grid place-items-center rounded-full active:bg-black/10" :aria-label="$t('rest.close')" @click="emit('skip')">
          <UIcon name="i-lucide-x" class="size-5" />
        </button>
      </template>
    </div>
    <p v-if="warning && left > 0" class="relative mx-auto max-w-xl px-5 pb-2 -mt-1.5 text-sm">{{ warning }}</p>
  </section>
</template>
