<script setup lang="ts">
import { formatClock } from '@buildup/shared'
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
// Conclusa da un altro telefono mentre era aperta qui.
watch(() => store.session, s => !s && !leaving && navigateTo('/', { replace: true }))
let leaving = false

const position = computed(() => store.slots.findIndex(s => s.id === store.slot?.id))
const partners = computed(() => (store.block?.slots ?? []).filter(s => s.id !== store.slot?.id).map(s => store.exerciseOf(s).name).join(', '))
const prescription = computed(() => {
  const { slot, exercise, block } = store
  if (!slot || !exercise || !block) return ''
  return [
    format.target(slot, exercise),
    slot.rir !== undefined && t('prescription.rir', { n: slot.rir }),
    slot.rpe !== undefined && t('prescription.rpe', { n: format.decimal(String(slot.rpe)) }),
    slot.tempo && t('prescription.tempo', { tempo: slot.tempo }),
    t('prescription.rest', { time: formatClock(block.restSeconds) }),
  ].filter(Boolean).join(', ')
})
const pending = computed(() => [store.exercise?.loaded && (store.input.weight || '0'), store.input.amount].filter(Boolean).join(' × ')
  + (store.exercise?.measure === 'seconds' ? ' s' : ''))
const weightLabel = computed(() => store.exercise?.loadNote === 'each' ? t('field.weightEach') : t('field.weight'))
const note = computed(() => store.slot && store.session?.slots[store.slot.id]?.note)
const warning = computed(() => ({ denied: t('alert.off'), unknown: t('alert.off'), inexact: t('alert.late'), granted: undefined, unsupported: undefined })[alert.permission.value])
const message = (error?: FieldError) => error && t(`error.${error}`)
const technique = computed(() => store.slot?.technique)
const account = useAccountStore()
const loading = ref(false)
const pain = ref(false)
/** Sforzo dell'ultima serie: si chiede finché non si risponde o non se ne registra un'altra. */
const asked = computed(() => {
  const set = store.last
  // Riprendendo giorni dopo, nessuno ricorda quante ne restavano.
  if (!set || Date.now() - set.performedAt > 20 * 60_000 || store.editing || store.mini || typeof set.rir === 'number' || store.exerciseById(set.exerciseId).measure === 'seconds') return
  return { set, detail: t('effort.of', { name: store.exerciseById(set.exerciseId).name, n: set.setIndex + 1 }) }
})
const share = (slotId: string, sets: number) => Math.min(1, store.setsOf(slotId).length / sets)

async function register() {
  if (await (store.mini ? store.registerMini() : store.register()) && Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Medium })
}
async function finish() {
  leaving = true
  const id = await store.finish().finally(() => { leaving = false })
  if (id === null) return
  sheet.value = null
  await navigateTo(id ? `/riepilogo/${id}` : '/', { replace: true })
}
</script>

<template>
  <div v-if="store.session && store.slot && store.exercise" class="h-dvh flex flex-col tone-halo">
    <header class="pt-(--inset-top)">
      <div class="mx-auto max-w-xl flex items-center gap-1 pl-1 pr-2 h-14">
        <NuxtLink to="/" class="size-12 grid place-items-center rounded-lg text-toned active:bg-muted" :aria-label="$t('workout.back')">
          <UIcon name="i-lucide-arrow-left" class="size-6" />
        </NuxtLink>
        <SaveStatus class="flex-1" :state="saveState.state" :label="saveState.label" />
        <UButton variant="ghost" color="neutral" trailing-icon="i-lucide-list" :label="$t('workout.position', { n: position + 1, total: store.slots.length })" :aria-label="$t('workout.openList', { n: position + 1, total: store.slots.length })" class="num" @click="sheet = 'list'" />
      </div>
      <div class="mx-auto max-w-xl flex gap-1 px-5" aria-hidden="true">
        <span v-for="s in store.slots" :key="s.id" class="h-1.5 flex-1 rounded-full bg-accented overflow-hidden">
          <span class="block h-full origin-left bg-(--done) transition-transform duration-150" :style="{ transform: `scaleX(${share(s.id, s.sets)})` }" />
        </span>
      </div>
    </header>

    <main class="flex-1 overflow-y-auto overscroll-contain">
      <div class="mx-auto max-w-xl px-5 pt-5 pb-4">
        <h1 class="text-[1.75rem] leading-tight font-bold tracking-tight text-highlighted">{{ store.exercise.name }}</h1>
        <p class="num mt-1 text-toned">{{ prescription }}</p>
        <p v-if="technique" class="num mt-1 flex items-start gap-1.5 font-medium text-highlighted"><UIcon name="i-lucide-zap" class="mt-1 size-4 shrink-0 text-(--selected-text)" />{{ $t(`intensity.${technique.kind}`, { n: technique.rounds, percent: technique.percent, seconds: technique.seconds, sets: $t(`intensity.sets.${technique.sets}`) }, technique.rounds) }}</p>
        <p v-if="partners" class="mt-1 flex items-center gap-1.5 text-toned">
          <UIcon name="i-lucide-repeat" class="size-4 shrink-0" />{{ $t('workout.supersetWith', { names: partners }) }}
        </p>
        <p v-if="store.slot.note" class="mt-3 max-w-prose text-default">{{ store.slot.note }}</p>

        <SetTable
          class="mt-5 -mx-3 w-[calc(100%+1.5rem)]"
          :count="store.slot.sets" :exercise="store.exercise" :previous="store.previousSets" :done="store.setsOf(store.slot.id)"
          :active-index="store.openIndex" :pending="pending" :editing-id="store.editing?.id" :exercise-name="id => store.exerciseById(id).name"
          @edit="store.edit"
        />

        <p v-if="note" class="mt-4 text-toned whitespace-pre-line"><span class="font-medium text-highlighted">{{ $t('note.yours') }}</span> {{ note }}</p>

        <div class="mt-3 -mx-3 flex flex-wrap">
          <UButton variant="ghost" color="neutral" icon="i-lucide-history" :label="$t('history.action')" class="px-3" @click="sheet = 'history'" />
          <UButton v-if="store.exercise.loaded" variant="ghost" color="neutral" icon="i-lucide-dumbbell" :label="$t('load.action')" class="px-3" @click="loading = true" />
          <UButton v-if="store.exercise.videoUrl" variant="ghost" color="neutral" icon="i-lucide-play" :label="$t('video.action')" :to="store.exercise.videoUrl" external target="_blank" rel="noreferrer" class="px-3" />
          <UButton v-if="store.slot.alternatives.length" variant="ghost" color="neutral" icon="i-lucide-arrow-left-right" :label="$t('substitute.action')" class="px-3" @click="sheet = 'substitute'" />
          <UButton variant="ghost" color="neutral" icon="i-lucide-pencil-line" :label="$t('note.action')" class="px-3" @click="sheet = 'note'" />
          <UButton v-if="account.mode === 'account'" variant="ghost" color="neutral" icon="i-lucide-bandage" :label="$t('pain.action')" class="px-3" @click="pain = true" />
        </div>
      </div>
    </main>

    <footer class="bg-elevated border-t border-default">
      <RestBar v-if="store.session.timer && !store.editing" :timer="store.session.timer" :warning="warning" @adjust="store.adjustRest" @skip="store.skipRest" />
      <div class="mx-auto max-w-xl px-5 pt-3 pb-[max(1rem,var(--inset-bottom))]">
        <div v-if="store.editing" class="mb-2 flex items-center justify-between">
          <h2 class="text-lg font-semibold text-highlighted">{{ $t('edit.title', { n: store.editing.setIndex + 1 }) }}</h2>
          <UButton variant="ghost" color="neutral" class="-mr-3 px-3" :label="$t('edit.cancel')" @click="store.edit(null)" />
        </div>

        <EffortPicker v-if="asked" class="mb-3" :label="$t('effort.ask')" :detail="asked.detail" @pick="store.rate(asked.set, $event)" />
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

        <div v-if="store.editing" class="flex gap-3">
          <UButton size="xl" variant="outline" color="error" icon="i-lucide-trash-2" :label="$t('edit.delete')" @click="store.removeEdited" />
          <UButton size="xl" class="flex-1 justify-center" :label="$t('edit.save')" @click="store.saveEdit" />
        </div>
        <UButton v-else-if="store.mini" size="xl" block class="num" data-testid="register-mini" :label="$t('mini.register', { n: store.mini.round + 1 })" @click="register" />
        <UButton v-else-if="store.openIndex !== undefined" size="xl" block class="num" data-testid="register" :label="$t('workout.register', { n: store.openIndex + 1 })" @click="register" />
        <UButton v-else-if="store.upcoming" size="xl" block :label="$t('workout.next', { name: store.exerciseOf(store.slots.find(s => s.id === store.upcoming!.slotId)!).name })" @click="store.goTo(store.upcoming.slotId)" />
        <UButton v-else size="xl" block :label="$t('finish.action')" @click="finish" />
      </div>
    </footer>

    <LoadSheet v-model:open="loading" />
    <PainSheet v-model:open="pain" />
    <WorkoutSheets v-model="sheet" @finish="finish" />
  </div>
</template>
