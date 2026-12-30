<script setup lang="ts">
import { formatClock } from '@buildup/shared'

const { t } = useI18n()
const format = useFormat()
const { available, reminder, set } = useReminder()
const open = ref(false)
const days = ref<number[]>([])
const time = ref('18:00')
const problem = ref('')
const busy = ref(false)
// Il 5 gennaio 2026 è un lunedì: serve solo a scrivere i nomi dei giorni.
const dayName = (n: number) => format.weekday(new Date(2026, 0, 4 + n).getTime())
const clock = (r: { hour: number, minute: number }) => formatClock(r.hour * 60 + r.minute)
const summary = computed(() => reminder.value ? t('reminder.summary', { days: reminder.value.days.map(dayName).join(', '), time: clock(reminder.value) }) : t('reminder.off'))
watch(open, (v) => {
  if (!v) return
  problem.value = ''
  days.value = reminder.value?.days ?? [1, 3, 5]
  time.value = reminder.value ? clock(reminder.value).padStart(5, '0') : '18:00'
})
const toggle = (n: number) => { days.value = days.value.includes(n) ? days.value.filter(x => x !== n) : [...days.value, n].sort() }
async function save(on: boolean) {
  const [hour, minute] = time.value.split(':').map(Number)
  if (on && (!days.value.length || !Number.isInteger(hour) || !Number.isInteger(minute))) { problem.value = t('reminder.choose'); return }
  busy.value = true
  try {
    if (await set(on ? { days: days.value, hour: hour!, minute: minute! } : null)) open.value = false
    else problem.value = t('reminder.blocked')
  }
  catch { problem.value = t('problem.unknown') }
  finally { busy.value = false }
}
</script>

<template>
  <div v-if="available">
    <button type="button" class="w-full flex items-center justify-between gap-4 min-h-16 py-2 text-left border-t border-default" @click="open = true">
      <span class="flex-1"><span class="block text-lg font-medium text-highlighted">{{ t('reminder.title') }}</span><span class="num block text-sm text-muted">{{ summary }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
    </button>
    <USlideover v-model:open="open" side="bottom" :title="t('reminder.title')" :description="t('reminder.text')">
      <template #body>
        <fieldset>
          <legend class="font-semibold text-highlighted">{{ t('reminder.days') }}</legend>
          <div class="mt-2 grid grid-cols-7 gap-1.5"><button v-for="n in 7" :key="n" type="button" :aria-pressed="days.includes(n)" class="h-13 rounded-2xl text-sm font-semibold uppercase" :class="days.includes(n) ? 'tone-button text-white' : 'bg-muted text-highlighted'" @click="toggle(n)">{{ dayName(n) }}</button></div>
        </fieldset>
        <label class="mt-6 block"><span class="font-semibold text-highlighted">{{ t('reminder.time') }}</span><input v-model="time" type="time" required class="num mt-2 w-full h-16 rounded-2xl bg-muted px-4 text-2xl font-semibold text-highlighted focus:outline-2 outline-primary"></label>
        <p v-if="problem" role="alert" class="mt-3 text-error">{{ problem }}</p>
      </template>
      <template #footer><div class="w-full space-y-2"><UButton size="xl" block :loading="busy" :label="t('reminder.save')" @click="save(true)" /><UButton v-if="reminder" size="xl" block variant="ghost" color="neutral" :label="t('reminder.stop')" @click="save(false)" /></div></template>
    </USlideover>
  </div>
</template>
