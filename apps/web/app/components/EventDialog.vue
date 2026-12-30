<script setup lang="ts">
import { MAX_EVENTS, recurringDates } from '@buildup/shared'

/** Un incontro da correggere, oppure uno o più incontri nuovi. */
const props = defineProps<{ groupId: string, event?: CalendarEvent, last?: CalendarEvent }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const { message } = useErrors()
const { language, longDate } = useWhen()
const from = props.event ?? props.last
const start = new Date(props.event?.startsAt ?? Date.now() + 86_400_000)
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const form = reactive({ title: from?.title ?? '', day: isoDay(start), time: from ? hhmm(new Date(from.startsAt)) : '18:30', minutes: from?.minutes ?? 60, place: from?.place ?? '' })
const repeat = ref(false)
const weeks = ref(8)
const picked = ref(new Set<number>())
const first = computed(() => new Date(`${form.day}T${form.time || '00:00'}`))
const WEEK = [1, 2, 3, 4, 5, 6, 0]
const dayName = (d: number, weekday: 'short' | 'long') => new Intl.DateTimeFormat(language.value, { weekday }).format(new Date(2026, 0, 4 + d))
const isOn = (d: number) => picked.value.has(d) || d === first.value.getDay()
function toggle(d: number) {
  const next = new Set(picked.value)
  if (!next.delete(d)) next.add(d)
  picked.value = next
}
const dates = computed(() => Number.isNaN(first.value.getTime()) ? [] : repeat.value ? recurringDates(first.value, [...picked.value], weeks.value) : [first.value.getTime()])
const error = ref('')
const busy = ref(false)
async function save() {
  busy.value = true
  error.value = ''
  const { title, minutes, place } = form
  try {
    if (props.event) await $fetch(`/api/v1/events/${props.event.id}` as string, { method: 'PATCH', body: { title, minutes, place, startsAt: first.value.getTime() } })
    else await $fetch(`/api/v1/groups/${props.groupId}/events` as string, { method: 'POST', body: { title, minutes, place, dates: dates.value } })
    open.value = false
    emit('saved')
  }
  catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <UModal v-model:open="open" :title="t(event ? 'groups.editEvent' : 'groups.addEvent')" :description="t('groups.eventText')">
    <template #body>
      <form id="group-event" class="space-y-5" @submit.prevent="save">
        <div class="grid grid-cols-2 sm:grid-cols-[1fr_7rem_7rem] gap-x-4 gap-y-5">
          <UFormField :label="t('groups.day')" class="max-sm:col-span-2"><UInput v-model="form.day" type="date" required class="w-full" /></UFormField>
          <UFormField :label="t('groups.time')"><UInput v-model="form.time" type="time" required class="w-full" /></UFormField>
          <UFormField :label="t('groups.minutes')"><UInput v-model.number="form.minutes" type="number" min="5" max="600" required class="w-full" /></UFormField>
        </div>
        <UFormField :label="t('groups.eventTitle')" :hint="t('state.optional')"><UInput v-model="form.title" class="w-full" maxlength="80" :placeholder="t('groups.eventPlaceholder')" /></UFormField>
        <UFormField :label="t('groups.place')" :hint="t('state.optional')"><UInput v-model="form.place" class="w-full" maxlength="120" /></UFormField>
        <template v-if="!event">
          <USwitch v-model="repeat" :label="t('groups.repeat')" />
          <div v-if="repeat" class="space-y-4">
            <div role="group" :aria-label="t('groups.days')" class="flex gap-1.5">
              <button
                v-for="d in WEEK" :key="d" type="button" :aria-pressed="isOn(d)" :aria-label="dayName(d, 'long')" :disabled="d === first.getDay()"
                class="size-11 rounded-full text-sm font-medium" :class="isOn(d) ? 'tone-button text-white' : 'bg-muted text-toned hover:bg-accented'" @click="toggle(d)"
              >
                {{ dayName(d, 'short') }}
              </button>
            </div>
            <UFormField :label="t('groups.weeks')"><UInput v-model.number="weeks" type="number" min="1" max="52" class="w-28" /></UFormField>
            <p v-if="dates.length" class="num text-toned" role="status">{{ t('groups.willCreate', { n: dates.length, last: longDate(dates.at(-1)!) }, dates.length) }}<template v-if="dates.length === MAX_EVENTS"> {{ t('groups.maxEvents', { n: MAX_EVENTS }) }}</template></p>
          </div>
        </template>
        <p v-if="error" role="alert" class="text-error font-medium">{{ error }}</p>
      </form>
    </template>
    <template #footer>
      <UButton variant="ghost" color="neutral" @click="open = false">{{ t('action.cancel') }}</UButton>
      <UButton type="submit" form="group-event" :loading="busy" :disabled="!dates.length">{{ t(event ? 'action.save' : 'groups.addEvents', { n: dates.length }, dates.length) }}</UButton>
    </template>
  </UModal>
</template>
