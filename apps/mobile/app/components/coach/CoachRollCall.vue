<script setup lang="ts">
import type { EventMark } from '@buildup/shared'

/** L'appello, con il pollice. Di un incontro lontano si leggono le risposte. */
const props = defineProps<{ event: CoachEvent, members: { id: string, name: string }[], busy?: boolean }>()
const emit = defineEmits<{ mark: [present: Record<string, boolean | null>] }>()
const { t } = useI18n()
const markOf = (id: string): EventMark | undefined => props.event.marks.find(m => m.clientId === id)
const open = computed(() => props.event.startsAt - 3_600_000 < Date.now())
const missing = computed(() => props.members.filter(m => (markOf(m.id)?.present ?? null) === null))
</script>

<template>
  <div>
    <ul>
      <li v-for="m in members" :key="m.id" class="flex items-center gap-3 min-h-16 border-t border-default first:border-0">
        <span class="flex-1 min-w-0"><span class="block text-lg font-medium leading-snug text-highlighted">{{ m.name }}</span><span v-if="markOf(m.id)?.answer || !open" class="block text-sm text-toned">{{ t(`events.said.${markOf(m.id)?.answer ?? 'none'}`) }}</span></span>
        <span v-if="open" role="group" :aria-label="t('events.rollOf', { name: m.name })" class="flex gap-1.5">
          <button
            v-for="v in [true, false]" :key="String(v)" type="button" :aria-pressed="markOf(m.id)?.present === v" :disabled="busy" class="h-12 px-4 rounded-full font-semibold"
            :class="markOf(m.id)?.present === v ? v ? 'tone-button text-white' : 'bg-inverted text-inverted' : 'ring-2 ring-inset ring-(--ui-border-accented) text-toned'" @click="emit('mark', { [m.id]: markOf(m.id)?.present === v ? null : v })"
          >
            {{ t(v ? 'events.present' : 'events.absent') }}
          </button>
        </span>
      </li>
    </ul>
    <UButton v-if="open && missing.length > 1" class="mt-3" size="xl" block variant="soft" icon="i-lucide-check-check" :disabled="busy" :label="t('events.allPresent', { n: missing.length })" @click="emit('mark', Object.fromEntries(missing.map(m => [m.id, true])))" />
  </div>
</template>
