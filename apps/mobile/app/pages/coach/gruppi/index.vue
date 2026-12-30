<script setup lang="ts">
const { t } = useI18n()
const format = useFormat()
const groups = useCoachData<CoachGroupRow[]>('groups')
useTone(() => undefined)
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('nav.groups')"><p class="text-lg text-pretty">{{ t('coach.groupsText') }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-6">
      <CoachState :source="groups">
        <NuxtLink v-for="g in groups.data" :key="g.id" :to="`/coach/gruppi/${g.id}`" class="flex items-center gap-4 min-h-20 py-3 border-t border-default first-of-type:border-0 active:bg-muted">
          <span class="flex-1 min-w-0"><span class="block text-xl font-semibold leading-snug text-highlighted">{{ g.name }}</span><span class="num block text-toned">{{ t('events.people', { n: g.members.length }, g.members.length) }}{{ g.next ? `, ${format.when(g.next.startsAt)}` : '' }}</span><span v-if="g.marked" class="num block text-toned">{{ t('events.share', { n: Math.round(g.present / g.marked * 100) }) }}</span></span>
          <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
        </NuxtLink>
        <p v-if="!groups.data?.length" class="text-lg text-toned text-pretty">{{ t('coach.noGroups') }}</p>
      </CoachState>
    </main>
  </div>
</template>
