<script setup lang="ts">
import { parseDecimal } from '@buildup/shared'

/** Massimali di un cliente, più di uno alla volta. La stima si vede, ma la sceglie il coach. */
export interface MaxRow { id: string, name: string, value?: string, estimate?: string }
const props = defineProps<{ clientId: string, clientName: string, rows: MaxRow[], exercises: LibraryExercise[] }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [maxes: Record<string, string>] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { decimal } = useWhen()
const toast = useToast()
const list = ref<(MaxRow & { text: string, estimated?: boolean })[]>([])
const day = ref(isoDay())
watch(open, (is) => {
  if (!is) return
  day.value = isoDay()
  list.value = props.rows.map(r => ({ ...r, text: r.value ? decimal(r.value) : '' }))
}, { immediate: true })
const loaded = computed(() => props.exercises.filter(e => e.loaded && !list.value.some(r => r.id === e.id)))
const read = (text: string) => { const parsed = parseDecimal(text); return parsed.ok && Number(parsed.value) > 0 && Number(parsed.value) <= 999 ? parsed.value : undefined }
const wrong = (r: { text: string }) => !!r.text.trim() && !read(r.text)
const changed = computed(() => list.value.flatMap((r) => { const v = read(r.text); return v && v !== r.value ? [{ exerciseId: r.id, weightKg: v, measuredOn: day.value, source: r.estimated ? 'estimate' as const : 'manual' as const }] : [] }))
const busy = ref(false)
async function save() {
  busy.value = true
  await attempt(async () => {
    const { changed: n } = await $fetch<{ changed: number }>(`/api/v1/clients/${props.clientId}/maxes` as string, { method: 'POST', body: { maxes: changed.value } })
    toast.add({ title: n ? t('max.savedLoads', { n, name: props.clientName }, n) : t('max.saved'), icon: 'i-lucide-circle-check' })
    emit('saved', Object.fromEntries(changed.value.map(m => [m.exerciseId, m.weightKg])))
    open.value = false
  })
  busy.value = false
}
</script>

<template>
  <UModal v-model:open="open" :title="t('max.dialog', { name: clientName })" :description="t('max.dialogText')">
    <template #body>
      <form id="maxes" @submit.prevent="save">
        <ul>
          <li v-for="r in list" :key="r.id" class="grid grid-cols-[minmax(0,1fr)_7.5rem] items-center gap-x-4 py-2.5 border-b border-default">
            <span class="min-w-0"><span class="block font-medium text-highlighted">{{ r.name }}</span>
              <button v-if="r.estimate && read(r.text) !== r.estimate" type="button" class="num min-h-8 text-sm font-medium text-(--selected-text) underline underline-offset-4" @click="r.text = decimal(r.estimate!); r.estimated = true">{{ t('max.useEstimate', { kg: decimal(r.estimate) }) }}</button></span>
            <span><UInput v-model="r.text" inputmode="decimal" class="num w-full" :aria-label="t('max.of', { name: r.name })" :aria-invalid="wrong(r) || undefined" :color="wrong(r) ? 'error' : 'primary'" @input="r.estimated = false"><template #trailing><span class="text-muted">kg</span></template></UInput>
              <span v-if="wrong(r)" role="alert" class="text-xs text-error">{{ t('max.invalid') }}</span></span>
          </li>
        </ul>
        <ExerciseInput class="mt-3" :exercises="loaded" :label="t('max.add')" :placeholder="t('max.add')" @pick="e => list.push({ id: e.id, name: e.name, text: '' })" />
        <UFormField class="mt-4" :label="t('max.day')"><UInput v-model="day" type="date" required :max="isoDay()" class="w-44" /></UFormField>
      </form>
    </template>
    <template #footer><UButton variant="ghost" color="neutral" @click="open = false">{{ t('action.cancel') }}</UButton><UButton type="submit" form="maxes" :disabled="!changed.length || list.some(wrong)" :loading="busy">{{ t('max.save') }}</UButton></template>
  </UModal>
</template>
