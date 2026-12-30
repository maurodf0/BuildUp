<script setup lang="ts">
import { formatClock } from '@buildup/shared'
import type { Exercise } from '@buildup/shared'
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import type { Sheet } from '~/components/WorkoutSheets.vue'
import type { FieldError } from '~/stores/workout'

const store = useWorkoutStore()
const alert = useRestAlert()
const format = useFormat()
const { t } = useI18n()
const sheet = ref<Sheet | null>(null)
const saveState = useSaveState()
definePageMeta({ layout: 'focus' })

if (!store.session) await navigateTo('/', { replace: true })

useTone(() => store.session?.dayId)
useLightBars()
// Conclusa da un altro telefono mentre era aperta qui.
watch(() => store.session, s => !s && !leaving && navigateTo('/', { replace: true }))
let leaving = false
const held = ref(false)
watch(() => store.unfinished, (v) => { if (!v) held.value = false })

const position = computed(() => store.slots.findIndex(s => s.id === store.slot?.id))
const partners = computed(() => (store.block?.slots ?? []).filter(s => s.id !== store.slot?.id).map(s => store.exerciseOf(s).name).join(', '))
const prescription = computed(() => {
  const { slot, exercise, block } = store
  if (!slot || !exercise || !block) return ''
  return [
    format.target(slot, exercise),
    slot.percent !== undefined && t('prescription.percent', { n: format.number(slot.percent) }),
    slot.rir !== undefined && t('prescription.rir', { n: slot.rir }),
    slot.rpe !== undefined && t('prescription.rpe', { n: format.decimal(String(slot.rpe)) }),
    slot.tempo && t('prescription.tempo', { tempo: slot.tempo }),
    t('prescription.rest', { time: formatClock(block.restSeconds) }),
  ].filter(Boolean).join(', ')
})
const pending = computed(() => [store.exercise?.loaded && (store.input.weight || '0'), store.input.amount].filter(Boolean).join(' × ')
  + (store.exercise?.measure === 'seconds' ? ' s' : store.exercise?.loaded ? '' : ` ${t('sets.repsUnit')}`))
const weightLabel = computed(() => store.exercise?.loadNote === 'each' ? t('field.weightEach') : t('field.weight'))
const note = computed(() => store.slot && store.session?.slots[store.slot.id]?.note)
const warning = computed(() => ({ denied: t('alert.off'), unknown: t('alert.off'), inexact: t('alert.late'), granted: undefined, unsupported: undefined })[alert.permission.value])
const message = (error?: FieldError) => error && t(`error.${error}`)
const technique = computed(() => store.slot?.technique)
const account = useAccountStore()
const loading = ref(false)
const pain = ref(false)
const picking = ref(false)
async function addPicked(exercises: Exercise[]) {
  // Il secondo tocco arriva quando il foglio si sta già chiudendo: non deve aggiungere di nuovo.
  if (!picking.value || !await store.addExercises(exercises)) return
  picking.value = false
  sheet.value = null
}
/** Sforzo dell'ultima serie: si chiede finché non si risponde o non se ne registra un'altra. */
const asked = computed(() => {
  const set = store.last
  // Riprendendo giorni dopo, nessuno ricorda quante ne restavano.
  if (!set || store.slotInCircuit(set.slotId) || Date.now() - set.performedAt > 20 * 60_000 || store.editing || store.mini || typeof set.rir === 'number' || store.exerciseById(set.exerciseId).measure === 'seconds') return
  return { set, detail: t('effort.of', { name: store.exerciseById(set.exerciseId).name, n: set.setIndex + 1 }) }
})
/** Se la serie è di questo esercizio, la domanda sta sotto la sua riga; in superserie si è già passati oltre. */
const askedHere = computed(() => store.setsOf(store.slot?.id ?? '').find(s => s.id === asked.value?.set.id)?.id)
const tools = computed(() => {
  const list: { icon: string, label: string, run?: () => void, href?: string }[] = [{ icon: 'i-lucide-history', label: t('history.action'), run: () => { sheet.value = 'history' } }]
  if (store.exercise?.loaded) list.push({ icon: 'i-lucide-dumbbell', label: t('load.action'), run: () => { loading.value = true } })
  if (store.exercise?.videoUrl) list.push({ icon: 'i-lucide-play', label: t('video.action'), href: store.exercise.videoUrl })
  if (store.slot?.alternatives.length) list.push({ icon: 'i-lucide-arrow-left-right', label: t('substitute.action'), run: () => { sheet.value = 'substitute' } })
  list.push({ icon: 'i-lucide-pencil-line', label: t('note.action'), run: () => { sheet.value = 'note' } })
  if (account.mode === 'account' && !account.solo) list.push({ icon: 'i-lucide-bandage', label: t('pain.action'), run: () => { pain.value = true } })
  if (store.removable) list.push({ icon: 'i-lucide-trash-2', label: t('free.remove'), run: () => void store.removeSlot() })
  return list
})
/** La serie da fare resta in vista anche quando recupero e campi occupano mezzo schermo. */
const main = useTemplateRef<HTMLElement>('main')
watch(() => [store.slot?.id, store.openIndex, !!store.session?.timer, askedHere.value], async ([slot], [before]) => {
  await nextTick()
  if (slot !== before) main.value?.scrollTo({ top: 0 })
  main.value?.querySelector('[aria-current=step]')?.scrollIntoView({ block: 'nearest' })
})
const share = (slotId: string, sets: number) => Math.min(1, store.setsOf(slotId).length / sets)

async function register() {
  if (await (store.mini ? store.registerMini() : store.register()) && Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Medium })
}
async function finish() {
  // Un blocco a tempo non registrato non deve sparire: si torna lì a decidere.
  if (store.unfinished) {
    sheet.value = null
    held.value = true
    return store.goTo(store.unfinished.slots[0]!.id)
  }
  leaving = true
  const id = await store.finish().finally(() => { leaving = false })
  if (id === null) return
  sheet.value = null
  await navigateTo(id ? `/riepilogo/${id}` : '/', { replace: true })
}
</script>

<template>
  <div v-if="store.session && store.slot && store.exercise" class="h-dvh flex flex-col">
    <header class="tone-bar text-white pt-(--inset-top)">
      <div class="mx-auto max-w-xl flex items-center gap-1 pl-1 pr-2 h-14">
        <NuxtLink to="/" class="size-12 grid place-items-center rounded-full active:bg-white/15 focus-visible:outline-white" :aria-label="$t('workout.back')">
          <UIcon name="i-lucide-arrow-left" class="size-6" />
        </NuxtLink>
        <SaveStatus class="flex-1" on-tone :state="saveState.state" :label="saveState.label" />
        <UButton variant="ghost" trailing-icon="i-lucide-list" :label="$t('workout.position', { n: position + 1, total: store.slots.length })" :aria-label="$t('workout.openList', { n: position + 1, total: store.slots.length })" class="num text-white hover:bg-white/15 active:bg-white/15 focus-visible:outline-white" @click="sheet = 'list'" />
      </div>
      <div v-if="!store.timed || !store.run" class="mx-auto max-w-xl flex gap-1 px-5 pb-1" aria-hidden="true">
        <span v-for="s in store.slots" :key="s.id" class="h-2 flex-1 rounded-full overflow-hidden" :class="s.id === store.slot.id ? 'bg-white/45' : 'bg-white/20'">
          <span class="block h-full origin-left bg-white transition-transform duration-150" :style="{ transform: `scaleX(${share(s.id, s.sets)})` }" />
        </span>
      </div>
    </header>

    <p v-if="held && store.run" role="alert" class="bg-(--rest) text-(--rest-text) px-5 py-3 font-medium text-center">{{ $t('circuit.held') }}</p>
    <CircuitView v-if="store.timed" />
    <main v-if="!store.timed" ref="main" class="flex-1 overflow-y-auto overscroll-contain">
      <div class="tone-cover text-white rounded-b-3xl">
        <div class="mx-auto max-w-xl px-5 pt-3 pb-5">
          <h1 class="text-[1.75rem] leading-tight font-bold tracking-tight">{{ store.exercise.name }}</h1>
          <p class="num mt-1 font-medium">{{ prescription }}</p>
          <p v-if="store.slot.added && !store.session.free" class="mt-1 font-medium">{{ $t('free.added') }}</p>
          <p v-if="technique" class="num mt-1 flex items-start gap-1.5 font-medium"><UIcon name="i-lucide-zap" class="mt-1 size-4 shrink-0" />{{ $t(`intensity.${technique.kind}`, { n: technique.rounds, percent: technique.percent, seconds: technique.seconds, sets: $t(`intensity.sets.${technique.sets}`) }, technique.rounds) }}</p>
          <p v-if="partners" class="mt-1 flex items-start gap-1.5">
            <UIcon name="i-lucide-repeat" class="mt-1 size-4 shrink-0" />{{ $t('workout.supersetWith', { names: partners }) }}
          </p>
          <p v-if="store.slot.note" class="mt-3 max-w-prose text-pretty">{{ store.slot.note }}</p>
        </div>
      </div>

      <div class="mx-auto max-w-xl px-3 pt-3 pb-4">
        <EffortPicker v-if="asked && !askedHere" class="mx-2 mb-3" :label="$t('effort.ask')" :detail="asked.detail" @pick="store.rate(asked.set, $event)" />
        <SetTable
          class="w-full"
          :count="store.slot.sets" :exercise="store.exercise" :previous="store.previousSets" :done="store.setsOf(store.slot.id)"
          :active-index="store.openIndex" :pending="pending" :editing-id="store.editing?.id" :ask-id="askedHere" :exercise-name="id => store.exerciseById(id).name"
          @edit="store.edit"
        >
          <template #ask><EffortPicker v-if="asked" :label="$t('effort.ask')" @pick="store.rate(asked.set, $event)" /></template>
        </SetTable>
        <div v-if="store.slot.test" class="mx-2 mt-2 mb-1">
          <p class="text-toned text-pretty">{{ $t(store.openIndex === undefined ? 'test.done' : store.atLimit ? 'test.limit' : store.attempts ? 'test.next' : 'test.how', { n: store.slot.test }, store.slot.test) }}</p>
          <UButton v-if="store.attempts && store.openIndex !== undefined" class="mt-2" size="xl" block :variant="store.atLimit ? 'solid' : 'soft'" :label="$t('test.end')" @click="store.endTest" />
        </div>
        <div v-if="store.mayAdd && !store.block?.timer && !store.editing && (store.slot.sets < 20 || store.spare)" class="flex">
          <button v-if="store.slot.sets < 20" type="button" class="flex-1 flex items-center gap-2 min-h-12 pl-3.5 rounded-2xl text-left font-medium text-(--selected-text) active:bg-muted" @click="store.changeSets(1)"><UIcon name="i-lucide-plus" class="size-5" />{{ $t('free.addSet') }}</button>
          <button v-if="store.spare" type="button" class="min-h-12 px-4 rounded-2xl font-medium text-toned active:bg-muted" @click="store.changeSets(-1)">{{ $t('free.removeSet') }}</button>
        </div>

        <p v-if="note" class="mt-3 px-2 text-toned whitespace-pre-line"><span class="font-medium text-highlighted">{{ $t('note.yours') }}</span> {{ note }}</p>

        <div class="mt-3 px-1 grid gap-1.5" :class="tools.length === 4 ? 'grid-cols-2' : 'grid-cols-3 max-[349px]:grid-cols-2'">
          <component
            :is="x.href ? 'a' : 'button'" v-for="x in tools" :key="x.icon" v-bind="x.href ? { href: x.href, target: '_blank', rel: 'noreferrer' } : { type: 'button' }"
            class="flex items-center justify-center rounded-2xl bg-muted px-1 font-medium text-highlighted active:bg-accented" :class="tools.length === 4 ? 'h-12 gap-2' : 'h-16 flex-col gap-0.5 text-sm'" @click="x.run?.()"
          >
            <UIcon :name="x.icon" class="size-5 shrink-0 text-(--selected-text)" />{{ x.label }}
          </component>
        </div>
      </div>
    </main>

    <footer v-if="!store.timed" class="bg-elevated border-t border-default">
      <RestBar v-if="store.session.timer && !store.editing" :timer="store.session.timer" :warning="warning" @adjust="store.adjustRest" @skip="store.skipRest" />
      <div class="mx-auto max-w-xl px-5 pt-3 pb-[max(1rem,var(--inset-bottom))]">
        <div v-if="store.editing" class="mb-2 flex items-center justify-between">
          <h2 class="text-lg font-semibold text-highlighted">{{ $t('edit.title', { n: store.editing.setIndex + 1 }) }}</h2>
          <UButton variant="ghost" color="neutral" class="-mr-3 px-3" :label="$t('edit.cancel')" @click="store.edit(null)" />
        </div>

        <template v-if="store.editing">
          <EffortPicker v-if="store.exercise.measure === 'reps'" class="mb-3" :label="$t('effort.ask')" :value="store.editing.rir" @pick="store.rate(store.editing, $event)" />
          <ul v-if="store.editing.extra?.length" class="num mb-3 flex flex-wrap gap-2">
            <li v-for="(x, i) in store.editing.extra" :key="i"><button type="button" class="flex items-center gap-2 h-12 px-4 rounded-full bg-muted font-medium text-highlighted" :aria-label="$t('mini.remove', { values: format.setValues(x, store.exercise) })" @click="store.dropExtra(store.editing, i)">{{ format.setValues(x, store.exercise) }}<UIcon name="i-lucide-x" class="size-4" /></button></li>
          </ul>
        </template>
        <div v-if="store.mini" class="mb-2 flex items-center justify-between gap-3">
          <h2 class="num text-lg font-semibold text-highlighted">{{ $t(`mini.${store.mini.technique.kind}`, { n: store.mini.round + 1, total: store.mini.rounds }) }}</h2>
          <UButton variant="ghost" color="neutral" class="-mr-3 px-3" :label="$t('mini.enough')" @click="store.stopMini" />
        </div>

        <div v-if="store.editing || store.mini || store.openIndex !== undefined" class="mb-3 grid gap-3" :class="store.exercise.loaded ? 'grid-cols-[1.25fr_1fr] max-[349px]:grid-cols-1' : 'grid-cols-1'">
          <StepperField
            v-if="store.exercise.loaded" :model-value="store.input.weight" :label="weightLabel" inputmode="decimal" :error="message(store.errors.weight)"
            :decrease="$t('field.weightLess', { n: format.decimal(store.exercise.step) })" :increase="$t('field.weightMore', { n: format.decimal(store.exercise.step) })"
            @update:model-value="store.type('weight', $event)" @step="store.step('weight', $event)"
          />
          <StepperField
            :model-value="store.input.amount" :label="store.exercise.measure === 'seconds' ? $t('field.seconds') : $t('field.reps')" inputmode="numeric" :error="message(store.errors.amount)"
            :decrease="$t('field.amountLess')" :increase="$t('field.amountMore')"
            @update:model-value="store.type('amount', $event)" @step="store.step('amount', $event)"
          />
        </div>

        <p v-if="store.saving === 'error'" role="alert" class="mb-2 text-sm text-error">{{ $t('save.retryHint') }}</p>

        <div v-if="store.editing" class="flex flex-wrap gap-3">
          <UButton size="xl" variant="outline" color="error" icon="i-lucide-trash-2" class="grow justify-center" :label="$t('edit.delete')" @click="store.removeEdited" />
          <UButton size="xl" class="grow-[4] justify-center" :label="$t('edit.save')" @click="store.saveEdit" />
        </div>
        <UButton v-else-if="store.mini" size="xl" block class="num" data-testid="register-mini" :label="$t('mini.register', { n: store.mini.round + 1 })" @click="register" />
        <UButton v-else-if="store.openIndex !== undefined" size="xl" block class="num" data-testid="register" :label="$t('workout.register', { n: store.openIndex + 1 })" @click="register" />
        <UButton v-else-if="store.upcoming" size="xl" block :label="$t('workout.next', { name: store.exerciseOf(store.slots.find(s => s.id === store.upcoming!.slotId)!).name })" @click="store.goTo(store.upcoming.slotId)" />
        <template v-else>
          <UButton size="xl" block :label="$t('finish.action')" @click="finish" />
          <UButton v-if="store.mayAdd" class="mt-2" size="xl" block variant="ghost" color="neutral" icon="i-lucide-plus" :label="$t('free.add')" @click="picking = true" />
        </template>
      </div>
    </footer>

    <LoadSheet v-model:open="loading" />
    <PainSheet v-model:open="pain" />
    <WorkoutSheets v-model="sheet" @finish="finish" @add="picking = true" />
    <ExerciseSheet v-model:open="picking" :busy="store.saving === 'saving'" :confirm="n => $t('free.addN', { n }, n)" @pick="addPicked" />
  </div>
</template>
