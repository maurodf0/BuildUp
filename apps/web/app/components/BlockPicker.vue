<script setup lang="ts">
import type { Block, Day } from '@buildup/shared'

/** Pezzi di scheda già pronti: un tocco li mette in fondo al giorno scelto. */
export interface SavedBlock { id: string, name: string, blocks: Block[] }
defineProps<{ saved: SavedBlock[], days: Day[], name: (exerciseId: string) => string }>()
const day = defineModel<string>('day')
const emit = defineEmits<{ pick: [block: SavedBlock], remove: [block: SavedBlock] }>()
const { t } = useI18n()
const removing = shallowRef<SavedBlock>()
</script>

<template>
  <div class="flex flex-col gap-3">
    <label v-if="days.length" class="flex items-center gap-2 text-sm text-toned"><span class="shrink-0">{{ t('editor.into') }}</span><USelect v-model="day" :items="days.map(d => ({ value: d.id, label: d.name }))" class="flex-1 min-w-0" /></label>
    <ul v-if="saved.length" class="flex-1 min-h-40 overflow-y-auto -mx-1 px-1">
      <li v-for="b in saved" :key="b.id" class="flex items-start gap-1 border-b border-default py-1">
        <button type="button" class="flex-1 min-w-0 flex items-start gap-2.5 px-2 py-2 rounded-lg text-left hover:bg-muted" @click="emit('pick', b)">
          <UIcon name="i-lucide-plus" class="mt-0.5 size-4 shrink-0 text-(--selected-text)" />
          <span class="min-w-0"><span class="block font-semibold text-highlighted leading-snug">{{ b.name }}</span><span class="block text-sm text-toned text-pretty">{{ b.blocks.flatMap(x => x.slots).map(s => name(s.exerciseId)).join(', ') }}</span></span>
        </button>
        <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" class="mt-0.5" :aria-label="t('blocks.remove', { name: b.name })" @click="removing = b" />
      </li>
    </ul>
    <div v-else class="px-1"><p class="font-semibold text-highlighted">{{ t('blocks.emptyTitle') }}</p><p class="mt-1 text-toned text-pretty">{{ t('blocks.emptyText') }}</p></div>
    <ConfirmDialog :open="!!removing" :title="t('blocks.removeTitle', { name: removing?.name })" :text="t('blocks.removeText')" :action="t('blocks.removeAction')" @update:open="v => { if (!v) removing = undefined }" @confirm="removing && emit('remove', removing)" />
  </div>
</template>
