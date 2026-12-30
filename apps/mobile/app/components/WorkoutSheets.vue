<script setup lang="ts">
export type Sheet = 'history' | 'substitute' | 'note' | 'list' | 'finish'
const open = defineModel<Sheet | null>({ required: true })
const emit = defineEmits<{ finish: [], add: [] }>()
const store = useWorkoutStore()
const format = useFormat()

const is = (sheet: Sheet) => computed({ get: () => open.value === sheet, set: (v) => { if (!v) open.value = null } })
const history = is('history')
const substitute = is('substitute')
const noteOpen = is('note')
const list = is('list')
const finish = is('finish')

const options = computed(() => store.slot ? [store.slot.exerciseId, ...store.slot.alternatives].map(store.exerciseById) : [])
const past = computed(() => (store.exercise && store.past[store.exercise.id]) ?? [])

const note = ref('')
const noteSlot = ref('')
watch(noteOpen, (shown) => {
  if (!shown) return void saveNote()
  noteSlot.value = store.slot!.id
  note.value = store.session!.slots[noteSlot.value]?.note ?? ''
})
let debounce: ReturnType<typeof setTimeout> | undefined
watch(note, () => {
  clearTimeout(debounce)
  debounce = setTimeout(saveNote, 400)
})
async function saveNote() {
  clearTimeout(debounce)
  if (!noteSlot.value || !store.session || note.value.trim() === (store.session.slots[noteSlot.value]?.note ?? '')) return
  await store.saveNote(noteSlot.value, note.value)
}
onBeforeUnmount(saveNote)

async function pick(id: string) {
  if (id !== store.exercise!.id) await store.substitute(id)
  open.value = null
}
async function go(slotId: string) {
  await store.goTo(slotId)
  open.value = null
}
</script>

<template>
  <USlideover v-model:open="history" side="bottom" :title="$t('history.title')" :description="store.exercise?.name">
    <template #body>
      <ul v-if="past.length">
        <li v-for="p in past" :key="p.sessionId" class="border-t border-default py-3 first:border-0">
          <p class="text-toned first-letter:uppercase">{{ format.day(p.startedAt) }}</p>
          <p class="num mt-1 flex flex-wrap gap-x-5 gap-y-1 text-lg font-medium text-highlighted">
            <span v-for="s in p.sets" :key="s.id">{{ format.setValues(s, store.exercise!) }} {{ format.extras(s, store.exercise!) }}</span>
          </p>
        </li>
      </ul>
      <p v-else class="text-toned">{{ $t('history.empty') }}</p>
    </template>
  </USlideover>

  <USlideover v-model:open="substitute" side="bottom" :title="$t('substitute.title')" :description="$t('substitute.body')">
    <template #body>
      <ul>
        <li v-for="(e, i) in options" :key="e.id" class="border-t border-default first:border-0">
          <button type="button" class="flex w-full min-h-14 items-center justify-between gap-4 text-left active:bg-muted" :aria-pressed="e.id === store.exercise?.id" @click="pick(e.id)">
            <span>
              <span class="block text-lg font-medium text-highlighted">{{ e.name }}</span>
              <span v-if="i === 0" class="block text-sm text-muted">{{ $t('substitute.planned') }}</span>
            </span>
            <UIcon v-if="e.id === store.exercise?.id" name="i-lucide-check" class="size-5 shrink-0 text-primary" />
          </button>
        </li>
      </ul>
    </template>
  </USlideover>

  <USlideover v-model:open="noteOpen" side="bottom" :title="$t('note.title')" :description="$t('note.body')">
    <template #body>
      <textarea
        v-model="note" rows="4" maxlength="2000" :aria-label="$t('note.title')"
        class="w-full rounded-lg bg-muted p-3 text-lg text-highlighted focus:outline-2 outline-primary resize-none"
      />
      <SaveStatus class="mt-2" :state="store.saving" :label="$t(`save.${store.saving}`)" />
    </template>
  </USlideover>

  <USlideover v-model:open="list" side="bottom" :title="store.session?.snapshot.day.name" :description="$t('list.body')">
    <template #body>
      <ol>
        <li v-for="s in store.slots" :key="s.id" class="border-t border-default first:border-0">
          <button
            type="button" class="flex w-full min-h-14 items-center justify-between gap-4 py-2 text-left active:bg-muted"
            :aria-current="s.id === store.slot?.id ? 'step' : undefined" @click="go(s.id)"
          >
            <span class="text-lg" :class="s.id === store.slot?.id ? 'font-semibold text-primary' : 'font-medium text-highlighted'">{{ store.exerciseOf(s).name }}<span v-if="s.added && !store.session?.free" class="block text-sm font-normal text-toned">{{ $t('free.added') }}</span></span>
            <span class="num flex shrink-0 items-center gap-1.5 text-toned">
              <UIcon v-if="store.setsOf(s.id).length >= s.sets" name="i-lucide-check" class="size-5 text-(--done)" />
              {{ $t('list.done', { done: store.setsOf(s.id).length, total: s.sets }) }}
            </span>
          </button>
        </li>
      </ol>
    </template>
    <template #footer>
      <div class="w-full space-y-2">
        <UButton v-if="store.mayAdd" size="xl" block variant="soft" icon="i-lucide-plus" :label="$t('free.add')" @click="emit('add')" />
        <UButton size="xl" block variant="outline" color="neutral" :label="$t('finish.action')" @click="open = 'finish'" />
      </div>
    </template>
  </USlideover>

  <USlideover
    v-model:open="finish" side="bottom" :title="$t('finish.title')"
    :description="store.session?.sets.length ? $t('finish.partial', { n: store.remaining }, store.remaining) : $t('finish.none')"
  >
    <template #footer>
      <div class="w-full space-y-2">
        <p v-if="store.saving === 'error'" role="alert" class="text-sm text-error">{{ $t('save.retryHint') }}</p>
        <UButton size="xl" block :label="store.session?.sets.length ? $t('finish.action') : $t('finish.leave')" @click="emit('finish')" />
        <UButton size="xl" block variant="ghost" color="neutral" :label="$t('finish.cancel')" @click="open = null" />
      </div>
    </template>
  </USlideover>
</template>
