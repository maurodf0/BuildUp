<script setup lang="ts">
/** Aumenti proposti dalla regola del coach. Nulla cambia nell'app del cliente finché non si conferma. */
const props = defineProps<{ clientId: string, increases: ClientIncrease[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { decimal, relative } = useWhen()
const toast = useToast()
const all = ref(false)
const shown = computed(() => all.value ? props.increases : props.increases.slice(0, 5))
const busy = ref<string>()
async function decide(list: ClientIncrease[], accept: boolean, key: string) {
  busy.value = key
  const picked = list.map(({ sessionId, slotId }) => ({ sessionId, slotId }))
  const ok = await attempt(() => $fetch(`/api/v1/clients/${props.clientId}/increases` as string, { method: 'POST', body: accept ? { accept: picked, dismiss: [] } : { accept: [], dismiss: picked } }))
  if (ok && accept) toast.add({ title: t('increase.done', { n: list.length }, list.length), icon: 'i-lucide-check', duration: 3000 })
  if (ok) emit('changed')
  busy.value = undefined
}
</script>

<template>
  <section aria-labelledby="increases" class="rounded-3xl bg-(--selected) p-5 md:p-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="increases" class="text-lg font-semibold text-highlighted">{{ t('increase.title', { n: increases.length }, increases.length) }}</h2><p class="text-toned max-w-prose">{{ t('increase.text') }}</p></div>
      <UButton v-if="increases.length > 1" :loading="busy === 'all'" :disabled="!!busy" @click="decide(increases, true, 'all')">{{ t('increase.all') }}</UButton>
    </div>
    <ul class="mt-3">
      <li v-for="i in shown" :key="i.sessionId + i.slotId" class="flex flex-wrap items-center gap-x-5 gap-y-1 py-2.5 border-t border-(--ui-border-accented)">
        <span class="flex-1 min-w-44"><span class="block font-medium text-highlighted">{{ i.exercise }}</span><span class="block text-sm text-toned">{{ i.day }}, {{ relative(i.at) }}</span></span>
        <span class="num text-lg text-toned">{{ decimal(i.from) }} <UIcon name="i-lucide-arrow-right" class="inline-block size-4 align-middle" :aria-label="t('increase.to')" /> <strong class="font-bold text-highlighted">{{ decimal(i.to) }} kg</strong></span>
        <span class="flex gap-1"><UButton variant="ghost" color="neutral" :disabled="!!busy" :aria-label="t('increase.keepLabel', { name: i.exercise })" @click="decide([i], false, i.slotId)">{{ t('increase.keep') }}</UButton><UButton variant="outline" :loading="busy === i.slotId" :disabled="!!busy" :aria-label="t('increase.raiseLabel', { name: i.exercise, weight: decimal(i.to) })" @click="decide([i], true, i.slotId)">{{ t('increase.raise') }}</UButton></span>
      </li>
    </ul>
    <UButton v-if="increases.length > shown.length" variant="ghost" class="-ml-2" @click="all = true">{{ t('today.showAll', { n: increases.length }) }}</UButton>
  </section>
</template>
