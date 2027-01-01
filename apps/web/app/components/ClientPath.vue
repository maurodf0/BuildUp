<script setup lang="ts">
/** Il percorso assegnato: cosa è partito, cosa arriverà e quando. */
const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { shortDate } = useWhen()
const [assigning, stopping] = [ref(false), ref(false)]
const path = computed(() => props.data.path)
const icon = { program: 'i-lucide-rows-3', check: 'i-lucide-clipboard-check', goals: 'i-lucide-target' } as const
const day = (d: string) => shortDate(`${d}T12:00`)
const now = computed(() => !path.value ? '' : path.value.week < 1 ? t('path.soon', { date: day(path.value.startsOn) }) : path.value.week > path.value.weeks ? t('path.over', { date: day(path.value.endsOn) }) : t('path.week', { n: path.value.week, total: path.value.weeks }))
type Step = NonNullable<ClientDetail['path']>['steps'][number]
const late = (s: Step) => s.state === 'waiting' && s.on <= isoDay()
const stop = () => attempt(async () => { await $fetch(`/api/v1/clients/${props.data.id}/path` as string, { method: 'DELETE' }); emit('changed') })
</script>

<template>
  <section aria-labelledby="path">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 id="path" class="text-lg font-semibold text-highlighted">{{ path ? path.name : t('path.ready') }}</h2>
      <div v-if="!data.archivedAt" class="flex gap-1"><UButton v-if="path" variant="ghost" color="neutral" @click="stopping = true">{{ t('path.stop') }}</UButton><UButton variant="soft" icon="i-lucide-route" @click="assigning = true">{{ t(path ? 'path.change' : 'path.assignAction') }}</UButton></div>
    </div>
    <p v-if="!path" class="text-toned max-w-prose text-pretty">{{ t('path.none') }}</p>
    <template v-else>
      <p class="num text-toned">{{ now }}</p>
      <ol class="mt-3">
        <li v-for="s in path.steps" :key="s.key" class="num flex flex-wrap items-center gap-x-4 gap-y-0.5 border-t border-default py-2.5" :class="{ 'opacity-70': s.state === 'skipped' }">
          <UIcon :name="icon[s.kind]" class="size-5 shrink-0 text-(--selected-text)" />
          <span class="w-24 text-toned">{{ t('path.weekN', { n: s.week }) }}</span>
          <component :is="s.programId && s.state !== 'skipped' ? resolveComponent('NuxtLink') : 'span'" :to="s.programId ? `/schede/${s.programId}` : undefined" class="flex-1 min-w-40 font-medium text-highlighted" :class="{ 'hover:underline underline-offset-4': s.programId && s.state !== 'skipped' }">{{ s.kind === 'goals' ? t('path.goals') : s.name }}</component>
          <span class="inline-flex items-center gap-1.5 text-sm max-sm:w-full max-sm:pl-9" :class="late(s) ? 'font-medium text-highlighted' : 'text-toned'"><UIcon v-if="late(s) || s.state === 'done'" :name="late(s) ? 'i-lucide-triangle-alert' : 'i-lucide-check'" class="size-4" :class="{ 'text-(--done)': s.state === 'done' }" />{{ late(s) ? t('path.late') : t(`path.state.${s.state}`, { date: day(s.on) }) }}</span>
        </li>
      </ol>
      <p v-if="path.steps.some(s => s.kind === 'program' && s.state === 'waiting' && !late(s))" class="mt-2 text-sm text-muted">{{ t('path.adapt') }}</p>
    </template>
    <AssignPathDialog v-if="assigning" v-model:open="assigning" :client="data" @done="emit('changed')" />
    <ConfirmDialog v-model:open="stopping" :title="t('path.stopTitle', { name: path?.name ?? '' })" :text="t('path.stopText')" :action="t('path.stop')" @confirm="stop" />
  </section>
</template>
