<script setup lang="ts">
import { MUSCLES, newId, searchExercises } from '@buildup/shared'
import type { Exercise } from '@buildup/shared'

/** Si scelgono uno o più esercizi, nell'ordine in cui si toccano. Se manca, si crea lì. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ confirm: (n: number) => string, busy?: boolean, /** Libreria del coach, al posto di quella del telefono. */ source?: Exercise[], /** Uno solo: il tocco successivo sostituisce. */ single?: boolean }>()
const emit = defineEmits<{ pick: [exercises: Exercise[]] }>()
const { t } = useI18n()
const { all: own, recent: ownRecent, load, add } = useLibrary()
const all = computed(() => props.source ?? own.value)
const recent = computed(() => props.source ? [] : ownRecent.value)
const query = ref('')
const muscle = ref<string>()
const chosen = shallowRef<Exercise[]>([])
const creating = ref(false)
type Kind = 'loaded' | 'body' | 'seconds'
const form = reactive<{ name: string, muscle: string, kind: Kind }>({ name: '', muscle: MUSCLES[0]!, kind: 'loaded' })
watch(open, (v) => {
  if (!v) return
  query.value = ''
  muscle.value = undefined
  chosen.value = []
  creating.value = false
  if (!props.source) void load()
}, { immediate: true })

const capital = (v: string) => v.charAt(0).toUpperCase() + v.slice(1)
const found = computed(() => searchExercises(all.value.filter(e => !muscle.value || e.muscle === muscle.value), query.value))
const groups = computed(() => {
  if (query.value.trim() || muscle.value) return [{ title: '', items: found.value }]
  return [{ title: t('library.recent'), items: recent.value }, ...MUSCLES.map(m => ({ title: capital(m), items: all.value.filter(e => e.muscle === m) }))].filter(g => g.items.length)
})
const missing = computed(() => !props.source && query.value.trim().length > 1 && !all.value.some(e => e.name.toLowerCase() === query.value.trim().toLowerCase()))
const place = (e: Exercise) => chosen.value.findIndex(x => x.id === e.id)
const toggle = (e: Exercise) => { chosen.value = place(e) < 0 ? props.single ? [e] : [...chosen.value, e] : chosen.value.filter(x => x.id !== e.id) }
function create() {
  form.name = capital(query.value.trim())
  form.muscle = muscle.value ?? MUSCLES[0]!
  form.kind = 'loaded'
  creating.value = true
}
function saveNew() {
  if (!form.name.trim()) return
  const exercise: Exercise = { id: `mio-${newId()}`, name: form.name.trim(), muscle: form.muscle, measure: form.kind === 'seconds' ? 'seconds' : 'reps', loaded: form.kind === 'loaded', step: '2.5' }
  add(exercise)
  chosen.value = [...chosen.value, exercise]
  query.value = ''
  creating.value = false
}
</script>

<template>
  <USlideover v-model:open="open" side="bottom" :title="t(creating ? 'library.createTitle' : 'library.title')" :ui="{ content: 'h-[92dvh] max-h-[92dvh]', body: 'pb-3' }">
    <template #body>
      <form v-if="creating" id="new-exercise" class="space-y-6" @submit.prevent="saveNew">
        <label class="block"><span class="block mb-1 text-sm text-muted">{{ t('library.name') }}</span><input v-model="form.name" required maxlength="120" class="w-full h-14 rounded-2xl bg-muted px-4 text-lg text-highlighted focus:outline-2 outline-primary"></label>
        <div role="group" :aria-label="t('library.kind')">
          <h3 class="font-semibold text-highlighted">{{ t('library.kind') }}</h3>
          <div class="mt-2 grid gap-2"><button v-for="k in (['loaded', 'body', 'seconds'] as const)" :key="k" type="button" :aria-pressed="form.kind === k" class="min-h-12 px-4 rounded-2xl text-left font-medium" :class="form.kind === k ? 'tone-button text-white' : 'bg-muted text-highlighted'" @click="form.kind = k">{{ t(`library.kinds.${k}`) }}</button></div>
        </div>
        <div role="group" :aria-label="t('library.muscle')">
          <h3 class="font-semibold text-highlighted">{{ t('library.muscle') }}</h3>
          <div class="mt-2 flex flex-wrap gap-2"><button v-for="m in MUSCLES" :key="m" type="button" :aria-pressed="form.muscle === m" class="h-12 px-4 rounded-full font-medium" :class="form.muscle === m ? 'tone-button text-white' : 'bg-muted text-highlighted'" @click="form.muscle = m">{{ capital(m) }}</button></div>
        </div>
      </form>
      <template v-else>
        <div class="sticky -top-1 z-10 -mx-5 px-5 pt-1 pb-2 bg-elevated">
          <label class="flex items-center gap-3 h-14 rounded-2xl bg-muted px-4 focus-within:outline-2 outline-primary"><UIcon name="i-lucide-search" class="size-5 shrink-0 text-muted" /><input v-model="query" type="search" enterkeyhint="search" :placeholder="t('library.search')" :aria-label="t('library.search')" class="w-full min-w-0 bg-transparent text-lg text-highlighted placeholder:text-muted focus:outline-none"></label>
          <div class="-mx-5 mt-2 px-5 flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" :aria-label="t('library.muscle')">
            <button v-for="m in [undefined, ...MUSCLES]" :key="m ?? 'all'" type="button" :aria-pressed="muscle === m" class="h-12 px-4 shrink-0 rounded-full font-medium" :class="muscle === m ? 'bg-(--selected) text-(--selected-text)' : 'text-toned'" @click="muscle = m">{{ m ? capital(m) : t('library.all') }}</button>
          </div>
        </div>
        <section v-for="g in groups" :key="g.title" class="mt-3" :aria-label="g.title || t('library.title')">
          <h3 v-if="g.title" class="mb-1 text-sm font-semibold text-muted">{{ g.title }}</h3>
          <ul>
            <li v-for="e in g.items" :key="e.id" class="border-t border-default first:border-0">
              <button type="button" class="flex w-full min-h-14 items-center gap-4 py-2 text-left active:bg-muted" :aria-pressed="place(e) >= 0" @click="toggle(e)">
                <span class="flex-1 text-lg leading-snug font-medium text-highlighted">{{ e.name }}</span>
                <span class="num grid size-8 shrink-0 place-items-center rounded-full font-bold" :class="place(e) >= 0 ? 'bg-(--tone) text-white' : 'ring-2 ring-inset ring-(--ui-border-accented)'">{{ place(e) >= 0 ? single ? '✓' : place(e) + 1 : '' }}</span>
              </button>
            </li>
          </ul>
        </section>
        <p v-if="!found.length" class="mt-4 text-toned">{{ t('library.none') }}</p>
        <UButton v-if="missing" class="mt-4" size="xl" block variant="soft" icon="i-lucide-plus" :label="t('library.create', { name: query.trim() })" @click="create" />
      </template>
    </template>
    <template #footer>
      <div v-if="creating" class="w-full space-y-2">
        <UButton size="xl" block type="submit" form="new-exercise" :label="t('library.save')" />
        <UButton size="xl" block variant="ghost" color="neutral" :label="t('library.back')" @click="creating = false" />
      </div>
      <UButton v-else size="xl" block :disabled="!chosen.length" :loading="busy" class="disabled:opacity-60" :label="chosen.length ? confirm(chosen.length) : t('free.choose')" @click="emit('pick', chosen)" />
    </template>
  </USlideover>
</template>
