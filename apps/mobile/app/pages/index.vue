<script setup lang="ts">
import type { Day } from '@buildup/shared'

const store = useWorkoutStore()
const alert = useRestAlert()
const format = useFormat()
const askAlert = ref(false)

const today = computed(() => store.today!)
const active = computed(() => today.value.active)
const day = computed<Day>(() => today.value.day)
const doneCount = computed(() => Object.values(active.value?.done ?? {}).reduce((a, b) => a + b, 0))
const total = computed(() => day.value.blocks.flatMap(b => b.slots).reduce((n, s) => n + s.sets, 0))
const count = computed(() => day.value.blocks.flatMap(b => b.slots).length)
const exercise = (id: string) => today.value.content.exercises.find(e => e.id === id)!

useTone(() => day.value.id)

async function begin() {
  if (active.value) {
    if (store.session?.id !== active.value.id) await store.resume(active.value.id)
    return navigateTo('/allenamento')
  }
  if (await alert.refresh() === 'unknown' && !askAlert.value) {
    askAlert.value = true
    return
  }
  askAlert.value = false
  if (await store.start()) await navigateTo('/allenamento')
}

async function enableAndBegin() {
  await alert.request().catch(() => undefined)
  await begin()
}

onMounted(() => store.loadToday())
</script>

<template>
  <div class="min-h-dvh flex flex-col">
    <PageField :title="day.name" :day="day" :done="active?.done ?? {}">
      <p class="num">
        <template v-if="active">{{ $t('today.progress', { done: doneCount, total }) }}</template>
        <template v-else>{{ $t('today.summary', { exercises: count, sets: total, minutes: day.estimatedMinutes }) }}</template>
      </p>
      <ol class="mt-5 flex flex-wrap gap-x-5 gap-y-1" :aria-label="$t('today.sequence')">
        <li v-for="d in today.content.days" :key="d.id" :aria-current="d.id === day.id ? 'step' : undefined" class="flex items-center gap-2" :class="d.id === day.id ? 'font-bold' : 'opacity-90'"><span v-if="d.id === day.id" class="size-2 rounded-full bg-white" aria-hidden="true" />{{ d.name }}</li>
      </ol>
    </PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8">
      <ol class="mt-1" :aria-label="$t('today.exercises')">
        <li v-for="block in day.blocks" :key="block.id" class="border-t border-default first:border-0 py-3.5">
          <p v-if="block.slots.length > 1" class="mb-1.5 flex items-center gap-1.5 text-sm text-muted">
            <UIcon name="i-lucide-repeat" class="size-4" />{{ $t('superset') }}
          </p>
          <div v-for="slot in block.slots" :key="slot.id" class="flex items-baseline justify-between gap-4 not-first:mt-2">
            <span>
              <span class="block text-lg leading-snug font-medium text-highlighted">{{ exercise(slot.exerciseId).name }}</span>
              <span v-if="today.bests[slot.exerciseId]" class="num block text-sm text-muted">{{ $t('today.best', { values: format.setValues(today.bests[slot.exerciseId]!, exercise(slot.exerciseId)) }) }}</span>
            </span>
            <span class="num shrink-0 text-lg text-toned">{{ format.target(slot, exercise(slot.exerciseId)) }}</span>
          </div>
        </li>
      </ol>

      <NuxtLink
        v-if="today.last && !active" :to="`/riepilogo/${today.last.id}`"
        class="flex min-h-14 items-center justify-between gap-4 border-y border-default py-2 text-toned active:bg-muted transition-colors duration-100"
      >
        <span>{{ $t('today.last', { name: today.last.snapshot.day.name, when: format.daysAgo(today.last.startedAt) }) }}</span>
        <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0" />
      </NuxtLink>
    </main>

    <div class="sticky bottom-0 bg-default border-t border-default">
      <div class="mx-auto max-w-xl px-5 pt-3 pb-[max(1rem,var(--inset-bottom))]">
        <p v-if="store.saving === 'error'" role="alert" class="mb-2 text-sm text-error">{{ $t('save.retryHint') }}</p>
        <UButton size="xl" block :loading="store.saving === 'saving'" :label="active ? $t('today.resume') : $t('today.start')" @click="begin" />
      </div>
    </div>

    <USlideover v-model:open="askAlert" side="bottom" :title="$t('alert.askTitle')" :description="$t('alert.askBody')">
      <template #footer>
        <div class="w-full space-y-2">
          <UButton size="xl" block :label="$t('alert.enable')" @click="enableAndBegin" />
          <UButton size="xl" block variant="ghost" color="neutral" :label="$t('alert.later')" @click="begin" />
        </div>
      </template>
    </USlideover>
  </div>
</template>
