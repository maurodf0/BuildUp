<script setup lang="ts">
/** Test del massimale conclusi. I carichi in percentuale cambiano solo dopo la conferma. */
const props = defineProps<{ clientId: string, clientName: string, tests: ClientTest[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { decimal, relative } = useWhen()
const toast = useToast()
const busy = ref<string>()
async function decide(x: ClientTest, accept: boolean) {
  busy.value = x.sessionId + x.slotId
  await attempt(async () => {
    const { changed } = await $fetch<{ changed: number }>(`/api/v1/clients/${props.clientId}/tests` as string, { method: 'POST', body: { sessionId: x.sessionId, slotId: x.slotId, accept } })
    if (accept) toast.add({ title: changed ? t('max.savedLoads', { n: changed, name: props.clientName }, changed) : t('max.saved'), icon: 'i-lucide-check' })
    emit('changed')
  })
  busy.value = undefined
}
</script>

<template>
  <section aria-labelledby="tests" class="rounded-3xl bg-(--selected) p-5 md:p-6">
    <h2 id="tests" class="text-lg font-semibold text-highlighted">{{ t('max.tests', { n: tests.length }, tests.length) }}</h2>
    <p class="text-toned max-w-prose">{{ t('max.testsText') }}</p>
    <ul class="mt-3">
      <li v-for="x in tests" :key="x.sessionId + x.slotId" class="flex flex-wrap items-center gap-x-5 gap-y-1 py-2.5 border-t border-(--ui-border-accented)">
        <span class="flex-1 min-w-44"><span class="block font-medium text-highlighted">{{ x.exercise }}</span><span class="block text-sm text-toned">{{ relative(x.at) }}</span></span>
        <span class="num text-lg text-toned"><template v-if="x.from">{{ decimal(x.from) }} <UIcon name="i-lucide-arrow-right" class="inline-block size-4 align-middle" :aria-label="t('increase.to')" /> </template><strong class="font-bold text-highlighted">{{ decimal(x.to) }} kg</strong></span>
        <span class="flex gap-1"><UButton variant="ghost" color="neutral" :disabled="!!busy" :aria-label="t('max.discardLabel', { name: x.exercise })" @click="decide(x, false)">{{ t('max.discard') }}</UButton><UButton variant="outline" :loading="busy === x.sessionId + x.slotId" :disabled="!!busy" :aria-label="t('max.confirmLabel', { name: x.exercise, weight: decimal(x.to) })" @click="decide(x, true)">{{ t('max.confirm') }}</UButton></span>
      </li>
    </ul>
  </section>
</template>
