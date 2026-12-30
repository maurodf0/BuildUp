<script setup lang="ts">
import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'
import { addDays, rhythm, weekRecap, weekStart } from '@buildup/shared'
import type { WeekSession } from '@buildup/shared'

const { t } = useI18n()
const format = useFormat()
const route = useRoute()
const { $database } = useNuxtApp()
useTone(() => undefined)
const sessions = shallowRef<WeekSession[]>()
onMounted(async () => { sessions.value = await (await $database()).recapSessions() })
const current = weekStart(Date.now())
const start = ref(route.query.scorsa === undefined ? current : addDays(current, -7))
const recap = computed(() => weekRecap(sessions.value ?? [], start.value))
const oldest = computed(() => Math.min(...(sessions.value ?? []).map(s => s.startedAt)))
const days = computed(() => rhythm((sessions.value ?? []).filter(s => s.status === 'completed').map(s => s.startedAt), 1, start.value)[0]!)
const stats = computed(() => {
  const { workouts, sets, minutes, volume } = recap.value.now
  return [{ n: workouts, label: t('recapWeek.workouts', workouts), before: recap.value.before.workouts }, { n: sets, label: t('recapWeek.sets', sets), before: recap.value.before.sets },
    { n: minutes, label: t('recapWeek.minutes', minutes), before: recap.value.before.minutes }, { n: volume, label: t('recapWeek.volume'), before: recap.value.before.volume }]
})
const share = () => {
  const { workouts, sets, volume } = recap.value.now
  const text = t('recapWeek.shareText', { workouts: t('recapWeek.nWorkouts', { n: workouts }, workouts), sets, volume: format.number(volume) })
  // Annullare la condivisione non è un errore.
  void Share.share({ text }).catch(() => undefined)
}
const canShare = Capacitor.isNativePlatform() || 'share' in navigator
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('recapWeek.title')"><p class="num text-lg">{{ t('recapWeek.range', { from: format.shortDay(recap.from), to: format.shortDay(recap.to) }) }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-10 -mt-6">
      <div class="flex justify-between -mx-2 mb-4">
        <UButton variant="ghost" color="neutral" icon="i-lucide-chevron-left" :disabled="recap.from <= oldest" :label="t('recapWeek.previous')" @click="start = addDays(start, -7)" />
        <UButton variant="ghost" color="neutral" trailing-icon="i-lucide-chevron-right" :disabled="start >= current" :label="t('recapWeek.next')" @click="start = addDays(start, 7)" />
      </div>
      <ol class="grid grid-cols-7 gap-1.5" aria-hidden="true">
        <li v-for="d in days" :key="d.at" class="h-13 rounded-2xl grid place-items-center text-sm font-semibold uppercase" :class="d.count ? 'tone-button text-white' : 'bg-muted text-toned'"><UIcon v-if="d.count" name="i-lucide-check" class="size-5" /><template v-else>{{ format.weekday(d.at) }}</template></li>
      </ol>
      <p v-if="sessions && !recap.now.workouts" class="mt-8 text-lg text-toned">{{ t('recapWeek.none') }}</p>
      <template v-else-if="sessions">
        <dl class="mt-7">
          <div v-for="s in stats" :key="s.label" class="flex items-baseline justify-between gap-4 border-t border-default py-3.5 first:border-0">
            <dt><span class="block text-lg font-medium text-highlighted first-letter:uppercase">{{ s.label }}</span><span v-if="recap.before.workouts" class="num block text-muted">{{ t('recapWeek.vsWorkouts', { n: format.number(s.before) }) }}</span></dt>
            <dd class="num text-3xl font-bold tracking-tight text-highlighted">{{ format.number(s.n) }}</dd>
          </div>
        </dl>
        <section v-if="recap.better.length" class="mt-8">
          <h2 class="text-xl font-semibold text-highlighted">{{ t('recapWeek.better') }}</h2>
          <ul class="mt-2"><li v-for="b in recap.better" :key="b.exerciseId" class="flex items-center gap-4 border-t border-default py-3 first:border-0"><UIcon name="i-lucide-trending-up" class="size-6 shrink-0 text-(--done)" /><span class="flex-1 text-lg font-medium text-highlighted">{{ b.name }}</span><span class="num text-right font-semibold text-highlighted">{{ t('recapWeek.betterItem', { from: format.decimal(b.from), to: `${format.decimal(b.to)} kg` }) }}</span></li></ul>
        </section>
        <UButton v-if="canShare" class="mt-8" size="xl" block variant="soft" icon="i-lucide-share-2" :label="t('recapWeek.share')" @click="share" />
      </template>
    </main>
  </div>
</template>
