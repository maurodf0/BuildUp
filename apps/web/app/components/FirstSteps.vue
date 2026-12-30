<script setup lang="ts">
/** Dal primo accesso alla prima scheda sul telefono di un cliente. Ogni passo si spunta da solo quando è fatto davvero. */
export interface Steps { client: string | null, program: string | null, published: boolean, invited: boolean }
const props = defineProps<{ steps: Steps }>()
const emit = defineEmits<{ hide: [] }>()
const { t } = useI18n()
const list = computed(() => {
  const { client, program, published, invited } = props.steps
  return [
    { id: 'client', done: !!client, to: '/clienti?nuovo=1' },
    { id: 'program', done: !!program, to: client ? `/clienti/${client}?vista=schede` : undefined },
    { id: 'publish', done: published, to: program ? `/schede/${program}` : undefined },
    { id: 'invite', done: invited, to: client ? `/clienti/${client}?invita=1` : undefined },
  ]
})
const next = computed(() => list.value.find(s => !s.done && s.to)?.id)
const done = computed(() => list.value.filter(s => s.done).length)
</script>

<template>
  <section aria-labelledby="steps" class="mb-12 max-w-3xl">
    <div class="flex flex-wrap items-baseline justify-between gap-x-6">
      <h2 id="steps" class="text-xl font-bold tracking-tight text-highlighted">{{ t('steps.title') }}</h2>
      <p class="num text-toned">{{ t('steps.progress', { done, total: list.length }) }}</p>
    </div>
    <ol class="mt-3">
      <li v-for="(s, i) in list" :key="s.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-default py-3.5" :aria-current="s.id === next ? 'step' : undefined">
        <span class="num grid size-9 shrink-0 place-items-center rounded-full font-bold" :class="s.done ? 'bg-(--done) text-(--ui-bg)' : s.id === next ? 'bg-(--tone) text-white' : 'ring-2 ring-inset ring-accented text-toned'"><UIcon v-if="s.done" name="i-lucide-check" class="size-5" /><template v-else>{{ i + 1 }}</template></span>
        <span class="flex-1 min-w-48"><span class="block font-semibold" :class="s.done ? 'text-toned' : 'text-highlighted'">{{ t(`steps.${s.id}.title`) }}<span v-if="s.done" class="sr-only">, {{ t('steps.isDone') }}</span></span><span v-if="!s.done" class="block text-toned text-pretty">{{ t(`steps.${s.id}.text`) }}</span></span>
        <UButton v-if="s.id === next" :to="s.to">{{ t(`steps.${s.id}.action`) }}</UButton>
      </li>
    </ol>
    <button v-if="steps.client" type="button" class="mt-1 min-h-10 font-medium text-toned hover:underline underline-offset-4" @click="emit('hide')">{{ t('steps.hide') }}</button>
  </section>
</template>
