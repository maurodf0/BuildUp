<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const id = String(route.params.id)
const format = useFormat()
const group = useCoachData<CoachGroup>(`groups/${id}`)
useTone(() => id)
/** Si parte dall'incontro richiesto, altrimenti dal più vicino a adesso. */
const picked = ref(typeof route.query.incontro === 'string' ? route.query.incontro : undefined)
const events = computed(() => group.data?.events ?? [])
const near = computed(() => events.value.toSorted((a, b) => Math.abs(a.startsAt - Date.now()) - Math.abs(b.startsAt - Date.now()))[0])
const index = computed(() => events.value.findIndex(e => e.id === (picked.value ?? near.value?.id)))
const event = computed(() => events.value[index.value] ?? near.value)
const go = (by: number) => { picked.value = events.value[index.value + by]?.id }
const busy = ref(false)
async function mark(present: Record<string, boolean | null>) {
  busy.value = true
  await group.act('PUT', `events/${event.value!.id}/attendance`, { present })
  busy.value = false
}
</script>

<template>
  <div class="flex-1 flex flex-col">
    <CoachHead :title="group.data?.name ?? ''" back="/coach/gruppi"><p v-if="group.data" class="num mt-1 text-lg">{{ t('events.people', { n: group.data.members.length }, group.data.members.length) }}</p></CoachHead>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-4">
      <CoachState :source="group">
        <template v-if="group.data">
          <section v-if="event" aria-labelledby="meeting">
            <div class="flex items-center gap-1 -mx-3">
              <button type="button" class="size-12 shrink-0 grid place-items-center rounded-full text-toned active:bg-muted disabled:opacity-35" :disabled="index <= 0" :aria-label="t('events.previous')" @click="go(-1)"><UIcon name="i-lucide-chevron-left" class="size-6" /></button>
              <div class="flex-1 text-center"><h2 id="meeting" class="num text-xl font-semibold leading-snug text-highlighted first-letter:uppercase">{{ format.when(event.startsAt) }}</h2><p class="num text-toned">{{ [event.title, t('events.minutes', { n: event.minutes }), event.place].filter(Boolean).join(', ') }}</p></div>
              <button type="button" class="size-12 shrink-0 grid place-items-center rounded-full text-toned active:bg-muted disabled:opacity-35" :disabled="index >= events.length - 1" :aria-label="t('events.next')" @click="go(1)"><UIcon name="i-lucide-chevron-right" class="size-6" /></button>
            </div>
            <CoachRollCall class="mt-4" :event="event" :members="group.data.members" :busy="busy" @mark="mark" />
          </section>
          <p v-else class="text-lg text-toned text-pretty">{{ t('coach.noEvents') }}</p>
          <section v-if="group.data.members.length" class="mt-9" aria-labelledby="share">
            <h2 id="share" class="text-xl font-semibold text-highlighted">{{ t('coach.participation') }}</h2>
            <NuxtLink v-for="m in group.data.members" :key="m.id" :to="`/coach/clienti/${m.id}`" class="flex items-center gap-4 min-h-16 py-2 border-t border-default first-of-type:border-0 active:bg-muted">
              <span class="flex-1 min-w-0"><span class="block text-lg font-medium leading-snug text-highlighted">{{ m.name }}</span><span class="num block text-sm text-toned">{{ t('events.workouts', { n: m.workouts }, m.workouts) }}</span></span>
              <span v-if="m.marked" class="num font-semibold text-highlighted">{{ t('events.times', { n: m.present, total: m.marked }) }}</span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
            </NuxtLink>
          </section>
        </template>
      </CoachState>
    </main>
  </div>
</template>
