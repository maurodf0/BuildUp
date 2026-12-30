<script setup lang="ts">
import { parseTarget, volumeAgainst } from '@buildup/shared'
import type { VolumeGoals } from '@buildup/shared'

/** Serie della settimana per muscolo, accanto a quante il coach ne vuole. */
const props = defineProps<{ volume: [muscle: string, sets: number][], goals?: VolumeGoals }>()
const emit = defineEmits<{ change: [goals: VolumeGoals | undefined] }>()
const { t } = useI18n()
const rows = computed(() => volumeAgainst(props.volume, props.goals))
const top = computed(() => Math.max(1, ...rows.value.map(r => Math.max(r.sets, r.goal?.max ?? 0))))
const editing = ref(false)
const bad = ref<string>()
const all = computed(() => [...new Set([...rows.value.map(r => r.muscle), ...MUSCLES])].filter(m => m !== 'corpo intero' && m !== 'cardio'))
const range = (g?: VolumeGoals[string]) => g ? g.min === g.max ? String(g.min) : `${g.min}-${g.max}` : ''
function setGoal(muscle: string, text: string) {
  const next = { ...props.goals }
  const goal = parseTarget(text)
  bad.value = text.trim() && !(goal && goal.max <= 60) ? muscle : undefined
  if (bad.value) return
  if (goal) next[muscle] = goal
  else Reflect.deleteProperty(next, muscle)
  emit('change', Object.keys(next).length ? next : undefined)
}
const ICONS = { under: 'i-lucide-arrow-down', in: 'i-lucide-check', over: 'i-lucide-arrow-up' }
</script>

<template>
  <section>
    <div class="mb-2 flex items-center justify-between gap-2"><h2 class="font-semibold text-highlighted">{{ t('editor.volume') }}</h2><UButton size="sm" variant="ghost" class="-mr-2" @click="editing = !editing">{{ t(editing ? 'volume.done' : 'volume.set') }}</UButton></div>
    <template v-if="editing">
      <p class="mb-2 text-sm text-muted">{{ t('volume.text') }}</p>
      <label v-for="m in all" :key="m" class="grid grid-cols-[1fr_5.5rem] items-center gap-2 py-0.5"><span class="first-letter:uppercase">{{ m }}</span><UInput :key="range(goals?.[m])" :model-value="range(goals?.[m])" size="sm" class="num" placeholder="10-16" :color="bad === m ? 'error' : 'primary'" :aria-invalid="bad === m || undefined" @change="setGoal(m, ($event.target as HTMLInputElement).value)" /></label>
      <p v-if="bad" role="alert" class="mt-1 text-sm text-error">{{ t('volume.invalid') }}</p>
    </template>
    <p v-else-if="!rows.length" class="text-sm text-muted">{{ t('volume.empty') }}</p>
    <ul v-else class="space-y-2">
      <li v-for="r in rows" :key="r.muscle" class="text-sm">
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-toned first-letter:uppercase">{{ r.muscle }}</span>
          <span class="num text-highlighted"><strong class="font-semibold">{{ r.sets }}</strong><template v-if="r.goal">&nbsp;{{ t('volume.of', { range: range(r.goal) }) }}</template>
            <span v-if="r.state !== 'free'" class="ml-1.5 inline-flex items-center gap-0.5 font-medium" :class="r.state === 'in' ? 'text-(--selected-text)' : 'text-highlighted'"><UIcon :name="ICONS[r.state]" class="size-3.5" />{{ t(`volume.state.${r.state}`) }}</span></span>
        </div>
        <div aria-hidden="true" class="relative mt-1 h-2 rounded-full bg-muted"><span v-if="r.goal" class="absolute inset-y-0 rounded-full bg-(--ui-primary)/30" :style="{ left: `${r.goal.min / top * 100}%`, right: `${100 - r.goal.max / top * 100}%` }" /><span class="absolute inset-y-0.5 left-0 rounded-full bg-(--ui-primary)" :style="{ width: `${r.sets / top * 100}%` }" /></div>
      </li>
    </ul>
  </section>
</template>
