<script setup lang="ts">
import { addDay, addSlot, blockOf, duplicateDay, formatClock, groupSlots, moveDay, nudgeSlots, removeDay, removeSlots, ungroupSlots, updateDay, updateRest, updateSlots } from '@buildup/shared'
import type { Day, Days, Exercise, Slot } from '@buildup/shared'

definePageMeta({ layout: 'focus' })
const { t } = useI18n()
const account = useAccountStore()
const format = useFormat()
const { draft, load, change, discard, save } = usePlanDraft()
if (!draft.value) await load()
if (!account.solo || !draft.value) await navigateTo('/schede', { replace: true })
useTone(() => undefined)
useLightBars()

const days = computed<Days>(() => draft.value?.days ?? [])
const exerciseOf = (id: string) => draft.value!.exercises.find(e => e.id === id)!
const commit = (next: Days) => void change({ days: next })

/* Aggiunta: gli esercizi scelti entrano in fondo al giorno. */
const target = ref<string>()
const picking = computed({ get: () => !!target.value, set: (v) => { if (!v) target.value = undefined } })
function addPicked(list: Exercise[]) {
  let next = days.value
  for (const e of list) next = addSlot(next, target.value!, e.id, undefined, e.measure === 'seconds' ? { target: { min: 30, max: 30 } } : {}).days
  const known = new Set(draft.value!.exercises.map(e => e.id))
  void change({ days: next, exercises: [...draft.value!.exercises, ...list.filter(e => !known.has(e.id))] })
  problem.value = ''
  target.value = undefined
}

const openSlot = ref<string>()
const slotDay = computed(() => days.value.find(d => d.blocks.some(b => b.slots.some(s => s.id === openSlot.value))))
const slot = computed(() => slotDay.value?.blocks.flatMap(b => b.slots).find(s => s.id === openSlot.value))
const menuDay = ref<string>()
const day = computed(() => days.value.find(d => d.id === menuDay.value))

const line = (d: Day, s: Slot) => [
  format.target(s, exerciseOf(s.exerciseId)), s.load && `${format.decimal(s.load)} kg`,
  blockOf(d, s.id)!.slots.at(-1)!.id === s.id && t('plan.restLine', { time: formatClock(blockOf(d, s.id)!.restSeconds) }),
].filter(Boolean).join(', ')

const problem = ref('')
const busy = ref(false)
const leaving = ref(false)
async function finish() {
  const empty = days.value.find(d => !d.blocks.length)
  problem.value = !draft.value!.name.trim() ? t('plan.needName') : !days.value.length ? t('plan.needDay') : empty ? t('plan.emptyDay', { name: empty.name }) : ''
  if (problem.value) return
  busy.value = true
  try {
    await save()
    await navigateTo('/', { replace: true })
  }
  catch { problem.value = t('problem.unknown') }
  finally { busy.value = false }
}
async function drop() {
  await discard()
  await navigateTo('/schede', { replace: true })
}
const row = 'w-full flex items-center gap-4 min-h-14 text-lg font-medium text-left text-highlighted border-t border-default first:border-0 active:bg-muted'
</script>

<template>
  <div v-if="draft" class="min-h-dvh flex flex-col">
    <header class="tone-field text-white">
      <div class="mx-auto max-w-xl px-5 pt-[calc(var(--inset-top)+0.5rem)] pb-14">
        <div class="flex items-center justify-between -mx-3">
          <NuxtLink to="/schede" class="size-12 grid place-items-center rounded-full active:bg-white/15 focus-visible:outline-white" :aria-label="t('access.back')"><UIcon name="i-lucide-arrow-left" class="size-6" /></NuxtLink>
          <p class="flex items-center gap-1.5 text-sm"><UIcon name="i-lucide-check" class="size-4" />{{ t('plan.saved') }}</p>
          <button type="button" class="size-12 grid place-items-center rounded-full active:bg-white/15 focus-visible:outline-white" :aria-label="t('plan.discard')" @click="leaving = true"><UIcon name="i-lucide-trash-2" class="size-5" /></button>
        </div>
        <label class="mt-3 block"><span class="block text-sm">{{ t('plan.name') }}</span><input :value="draft.name" maxlength="120" :placeholder="t('plan.unnamed')" class="mt-1 w-full bg-transparent border-b-2 border-white/60 pb-1 text-3xl font-bold tracking-tight placeholder:text-white/75 focus:outline-none focus:border-white" @input="change({ name: ($event.target as HTMLInputElement).value })"></label>
      </div>
    </header>

    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-3">
      <section v-for="(d, n) in days" :key="d.id" :data-tone="n % 5" class="mb-9" :aria-label="d.name">
        <div class="tone-button flex items-center gap-1 rounded-2xl pl-4 text-white">
          <input :value="d.name" maxlength="80" :aria-label="t('plan.day')" class="min-w-0 flex-1 h-14 bg-transparent text-lg font-bold rounded-lg focus-visible:outline-white" @change="commit(updateDay(days, d.id, { name: ($event.target as HTMLInputElement).value.trim() || d.name }))">
          <button type="button" class="size-14 shrink-0 grid place-items-center rounded-2xl active:bg-white/15 focus-visible:outline-white" :aria-label="t('plan.dayMenu', { name: d.name })" @click="menuDay = d.id"><UIcon name="i-lucide-ellipsis" class="size-6" /></button>
        </div>
        <ol v-if="d.blocks.length" class="mt-1">
          <li v-for="b in d.blocks" :key="b.id" class="border-b border-default" :class="{ 'my-2 rounded-2xl border-0 bg-(--selected)/60 px-3': b.slots.length > 1 }">
            <p v-if="b.slots.length > 1" class="pt-2 flex items-center gap-1.5 text-sm font-medium text-(--selected-text)"><UIcon name="i-lucide-repeat" class="size-4" />{{ t('superset') }}</p>
            <button v-for="s in b.slots" :key="s.id" type="button" class="w-full flex items-center gap-3 min-h-16 py-2 text-left active:brightness-95" @click="openSlot = s.id">
              <span class="flex-1 min-w-0"><span class="block text-lg leading-snug font-semibold text-highlighted">{{ exerciseOf(s.exerciseId).name }}</span><span class="num block text-toned">{{ line(d, s) }}</span></span>
              <UIcon name="i-lucide-sliders-horizontal" class="size-5 shrink-0 text-muted" />
            </button>
          </li>
        </ol>
        <p v-else class="mt-3 text-toned">{{ t('plan.noExercises') }}</p>
        <UButton class="mt-3" size="xl" block variant="soft" icon="i-lucide-plus" :label="t('plan.addExercise')" @click="target = d.id" />
      </section>
      <UButton size="xl" block variant="outline" color="neutral" icon="i-lucide-calendar-plus" :label="t('plan.addDay')" @click="commit(addDay(days, 1))" />
    </main>

    <div class="sticky bottom-0 bg-default border-t border-default">
      <div class="mx-auto max-w-xl px-5 pt-3 pb-[max(1rem,var(--inset-bottom))]">
        <p v-if="problem" role="alert" class="mb-2 font-medium text-error">{{ problem }}</p>
        <UButton size="xl" block :loading="busy" :label="t('plan.save')" @click="finish" />
      </div>
    </div>

    <ExerciseSheet v-model:open="picking" :confirm="n => t('free.addN', { n }, n)" @pick="addPicked" />
    <PlanSlotSheet
      v-if="slot && slotDay" :key="slot.id" :slot-data="slot" :exercise="exerciseOf(slot.exerciseId)" :rest="blockOf(slotDay, slot.id)!.restSeconds" :joined="blockOf(slotDay, slot.id)!.slots.length > 1" :first="slotDay.blocks[0]!.slots[0]!.id === slot.id"
      @close="openSlot = undefined" @patch="p => commit(updateSlots(days, [slot!.id], p))" @rest="s => commit(updateRest(days, [slot!.id], s))" @move="d => commit(nudgeSlots(days, [slot!.id], d))"
      @join="v => commit((v ? groupSlots : ungroupSlots)(days, [slot!.id]))" @remove="() => { const id = slot!.id; openSlot = undefined; commit(removeSlots(days, [id])) }"
    />
    <USlideover :open="!!day" side="bottom" :title="day?.name" @update:open="v => { if (!v) menuDay = undefined }">
      <template #body>
        <div v-if="day">
          <button type="button" :class="row" @click="commit(moveDay(days, day.id, -1))"><UIcon name="i-lucide-arrow-up" class="size-5 text-toned" />{{ t('plan.up') }}</button>
          <button type="button" :class="row" @click="commit(moveDay(days, day.id, 1))"><UIcon name="i-lucide-arrow-down" class="size-5 text-toned" />{{ t('plan.down') }}</button>
          <button type="button" :class="row" @click="commit(duplicateDay(days, day.id)); menuDay = undefined"><UIcon name="i-lucide-copy" class="size-5 text-toned" />{{ t('plan.duplicate') }}</button>
          <button type="button" :class="[row, '!text-error']" @click="commit(removeDay(days, day.id)); menuDay = undefined"><UIcon name="i-lucide-trash-2" class="size-5" />{{ t('plan.remove') }}</button>
        </div>
      </template>
    </USlideover>
    <USlideover v-model:open="leaving" side="bottom" :title="t('plan.discardTitle')" :description="t('plan.discardText')">
      <template #footer><div class="w-full space-y-2"><UButton size="xl" block color="error" :label="t('plan.discard')" @click="drop" /><UButton size="xl" block variant="ghost" color="neutral" :label="t('edit.cancel')" @click="leaving = false" /></div></template>
    </USlideover>
  </div>
</template>
