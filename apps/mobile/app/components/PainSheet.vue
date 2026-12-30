<script setup lang="ts">
import { AREAS, PAIN_CONSENT, stressOf } from '@buildup/shared'
import type { Area, Pain } from '@buildup/shared'

/** Tre tocchi: dove, quanto, invia. Vale anche senza rete. */
const open = defineModel<boolean>('open', { required: true })
const store = useWorkoutStore()
const { $database } = useNuxtApp()
const area = ref<Area>()
const level = ref<number>()
const note = ref('')
const missing = ref(false)
const reported = shallowRef<Pain[]>([])
const load = async () => { reported.value = store.session ? await (await $database()).painsIn(store.session.id) : [] }
watch(open, (v) => {
  if (!v) return
  area.value = level.value = undefined
  note.value = ''
  missing.value = false
  void load()
}, { immediate: true })
/** Prima le zone che questo esercizio di solito impegna. */
const areas = computed(() => {
  const likely = stressOf(store.exercise?.name ?? '')
  return [...AREAS].sort((a, b) => Number(likely.includes(b)) - Number(likely.includes(a)))
})
async function send() {
  missing.value = !area.value || !level.value
  if (missing.value) return
  if (await store.reportPain({ area: area.value!, level: level.value!, note: note.value })) open.value = false
}
</script>

<template>
  <USlideover v-model:open="open" side="bottom" :title="$t('pain.title')" :description="store.exercise?.name">
    <template #body>
      <ConsentGate kind="health" current :since="PAIN_CONSENT">
        <p v-for="p in reported" :key="p.at" class="mb-3 flex items-center gap-2 text-toned"><UIcon name="i-lucide-check" class="size-5 text-(--done)" />{{ $t('pain.sent', { area: $t(`area.${p.area}`), exercise: p.exerciseName }) }}</p>
        <div role="group" :aria-label="$t('pain.where')">
          <h3 class="font-semibold text-highlighted">{{ $t('pain.where') }}</h3>
          <div class="mt-2 flex flex-wrap gap-2"><button v-for="a in areas" :key="a" type="button" :aria-pressed="area === a" class="h-12 px-4 rounded-full font-medium" :class="area === a ? 'tone-button text-white' : 'bg-muted text-highlighted'" @click="area = a">{{ $t(`area.${a}`) }}</button></div>
        </div>
        <div role="group" :aria-label="$t('pain.how')" class="mt-6">
          <h3 class="font-semibold text-highlighted">{{ $t('pain.how') }}</h3>
          <div class="mt-2 grid gap-2"><button v-for="l in [1, 2, 3]" :key="l" type="button" :aria-pressed="level === l" class="min-h-12 px-4 rounded-2xl text-left font-medium" :class="level === l ? 'tone-button text-white' : 'bg-muted text-highlighted'" @click="level = l">{{ $t(`pain.level.${l}`) }}</button></div>
        </div>
        <label class="block mt-6"><span class="font-semibold text-highlighted">{{ $t('pain.note') }}</span><textarea v-model="note" rows="2" maxlength="500" class="mt-2 w-full rounded-2xl bg-muted p-3 text-lg text-highlighted focus:outline-2 outline-primary resize-none" /></label>
        <p v-if="missing" role="alert" class="mt-3 text-error">{{ $t('pain.missing') }}</p>
        <p v-if="level === 3" class="mt-3 text-highlighted text-pretty">{{ $t('pain.stop') }}</p>
        <UButton class="mt-5" size="xl" block :loading="store.saving === 'saving'" :label="$t('pain.send')" @click="send" />
      </ConsentGate>
    </template>
  </USlideover>
</template>
