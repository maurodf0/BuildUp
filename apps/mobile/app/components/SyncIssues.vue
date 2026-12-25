<script setup lang="ts">
/** Ciò che richiede una decisione. Nessun valore viene scelto al posto di chi si allena. */
const sync = useSyncStore()
const format = useFormat()
const { t } = useI18n()
const values = (v: { weightKg: string | null, amount: number }) => v.weightKg === null ? String(v.amount) : `${format.decimal(v.weightKg)} × ${v.amount}`
</script>

<template>
  <div v-if="sync.conflicts.length || sync.counts.rejected" class="space-y-5">
    <section v-for="c in sync.conflicts" :key="c.set.id" class="rounded-3xl bg-(--selected) p-4">
      <h3 class="text-lg font-semibold text-highlighted">{{ c.exerciseName }}, {{ t('sync.set', { n: c.set.setIndex + 1 }) }}</h3>
      <p class="text-toned">{{ t('sync.conflict', { when: format.shortDay(c.startedAt) }) }}</p>
      <div class="mt-3 grid grid-cols-2 gap-2">
        <button v-for="side in ['mine', 'theirs'] as const" :key="side" type="button" class="min-h-16 rounded-2xl bg-(--ui-bg-elevated) px-3 text-left active:bg-accented" @click="sync.resolve(c, side)">
          <span class="block text-sm text-muted">{{ t(`sync.${side}`) }}</span>
          <span class="num block text-lg font-bold text-highlighted">{{ (side === 'mine' ? c.deletedHere : c.theirs.deleted) ? t('sync.deleted') : values(side === 'mine' ? c.set : c.theirs) }}</span>
        </button>
      </div>
    </section>
    <section v-if="sync.counts.rejected" role="alert" class="rounded-3xl bg-error/10 p-4">
      <p class="font-medium text-highlighted">{{ t('sync.rejected', { n: sync.counts.rejected }, sync.counts.rejected) }}</p>
      <UButton class="mt-3" variant="outline" color="neutral" :label="t('sync.retry')" @click="sync.retryRejected()" />
    </section>
  </div>
</template>
