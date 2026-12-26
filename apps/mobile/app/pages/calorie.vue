<script setup lang="ts">
import { macros, macroShares } from '@buildup/shared'

const { t } = useI18n()
const account = useAccountStore()
const format = useFormat()
const target = computed(() => account.extras?.nutrition)
const shares = computed(() => target.value && macroShares(target.value))
useTone(() => undefined)
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('calories.title')" :done="{}"><p v-if="target" class="text-pretty">{{ t('calories.from', { coach: account.extras?.coach ?? '' }) }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-10 -mt-4">
      <template v-if="target && shares">
        <MacroRing :grams="target" class="mx-auto w-64 max-w-full">
          <p class="num text-5xl font-bold tracking-tight text-highlighted">{{ format.number(target.kcal) }}</p>
          <p class="mt-1 text-toned">{{ t('calories.unit') }}</p>
        </MacroRing>
        <dl class="mt-9 grid grid-cols-3 gap-3">
          <div v-for="m in macros" :key="m">
            <dt class="flex items-center gap-1.5 text-sm font-medium text-toned"><span class="size-2.5 shrink-0 rounded-full" :style="{ background: `var(--macro-${m})` }" aria-hidden="true" />{{ t(`calories.macro.${m}`) }}</dt>
            <dd class="num mt-1 text-3xl font-bold tracking-tight text-highlighted">{{ t('calories.grams', { n: format.number(target[m]) }) }}</dd>
            <dd class="num text-sm text-muted text-pretty">{{ t('calories.share', { n: shares[m] }) }}</dd>
          </div>
        </dl>
        <section v-if="target.note" class="mt-9 rounded-3xl tone-button text-white p-5"><h2>{{ t('calories.noteFrom', { coach: account.extras?.coach ?? '' }) }}</h2><p class="mt-1 text-lg font-medium whitespace-pre-line text-pretty">{{ target.note }}</p></section>
        <p class="num mt-8 text-toned">{{ t('calories.since', { date: format.shortDay(target.since) }) }}</p>
        <p class="mt-2 text-sm text-muted text-pretty">{{ t('calories.care') }}</p>
      </template>
      <p v-else class="py-6 text-lg text-toned text-pretty">{{ t(account.mode === 'demo' ? 'calories.demo' : 'calories.none') }}</p>
    </main>
  </div>
</template>
