<script setup lang="ts">
import { MAX_IMPORT, importable, readClients, splitTable } from '@buildup/shared'

const { t } = useI18n()
const { attempt } = useErrors()
const { date } = useWhen()
const toast = useToast()
const { data: existing } = useFetch<{ name: string }[]>('/api/v1/clients', { key: 'clients', default: () => [] })
const text = ref('')
const table = shallowRef<string[][]>()
const fileName = ref('')
const problem = ref('')
async function open(file?: File) {
  if (!file) return
  problem.value = ''
  try {
    table.value = file.name.toLowerCase().endsWith('.xlsx') ? await readSheet(file) : splitTable(await file.text())
    fileName.value = file.name
    text.value = ''
  }
  catch { problem.value = t('import.unreadable') }
}
const cells = computed(() => text.value.trim() ? splitTable(text.value) : table.value ?? [])
const found = computed(() => readClients(cells.value.slice(0, 1000), existing.value.map(c => c.name)))
const good = computed(() => found.value.rows.filter(importable))
const sending = computed(() => good.value.slice(0, MAX_IMPORT))
const busy = ref(false)
async function send() {
  busy.value = true
  await attempt(async () => {
    const { created } = await $fetch<{ created: number }>('/api/v1/clients/import', { method: 'POST', body: { clients: sending.value.map(r => r.client) } })
    toast.add({ title: t('import.done', { n: created }, created), icon: 'i-lucide-circle-check' })
    await refreshNuxtData('clients')
    await navigateTo('/clienti')
  })
  busy.value = false
}
const dragging = ref(false)
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-28 max-w-7xl">
    <PageHead :title="t('import.title')"><UButton to="/clienti" variant="ghost" color="neutral" icon="i-lucide-arrow-left">{{ t('nav.clients') }}</UButton></PageHead>
    <div class="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div class="space-y-4">
        <p class="max-w-prose text-toned text-pretty">{{ t('import.text') }}</p>
        <label class="flex flex-col items-start gap-1 rounded-2xl border-2 border-dashed p-5 cursor-pointer transition-colors duration-100 focus-within:outline-2 outline-primary" :class="dragging ? 'border-primary bg-(--selected)' : 'border-accented hover:bg-muted'" @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="dragging = false; open($event.dataTransfer?.files[0])">
          <span class="flex items-center gap-2 text-lg font-semibold text-highlighted"><UIcon name="i-lucide-file-spreadsheet" class="size-5 text-(--selected-text)" />{{ fileName || t('import.file') }}</span>
          <span class="text-muted">{{ t('import.fileHelp') }}</span>
          <input type="file" accept=".xlsx,.csv,.txt" class="sr-only" @change="open(($event.target as HTMLInputElement).files?.[0]); ($event.target as HTMLInputElement).value = ''">
        </label>
        <p v-if="problem" role="alert" class="font-medium text-error">{{ problem }}</p>
        <UFormField :label="t('import.paste')"><UTextarea v-model="text" :rows="8" class="w-full" :placeholder="t('import.placeholder')" /></UFormField>
        <p class="text-sm text-muted text-pretty">{{ t('import.privacy') }}</p>
      </div>
      <section aria-labelledby="preview">
        <h2 id="preview" class="text-lg font-semibold text-highlighted">{{ found.rows.length ? t('import.found', { n: good.length }, good.length) : t('import.preview') }}</h2>
        <p v-if="!found.rows.length" class="mt-1 max-w-prose text-muted text-pretty">{{ t('import.previewText') }}</p>
        <template v-else>
          <p v-if="found.ignored.length" class="mt-1 text-toned">{{ t('import.ignored', { list: found.ignored.join(', ') }) }}</p>
          <p v-if="good.length > sending.length" class="mt-1 font-medium text-highlighted">{{ t('import.limit', { n: sending.length }) }}</p>
          <ul class="mt-3">
            <li v-for="(r, i) in found.rows" :key="i" class="flex items-start gap-3 border-t border-default py-3 first:border-0" :class="{ 'opacity-70': !importable(r) }">
              <UIcon :name="importable(r) ? 'i-lucide-circle-check' : 'i-lucide-circle-minus'" class="mt-1 size-5 shrink-0" :class="importable(r) ? 'text-(--done)' : 'text-muted'" />
              <div class="min-w-0 flex-1">
                <p class="font-semibold text-highlighted">{{ r.client.name || t('import.noName') }}</p>
                <p class="num text-toned">{{ [r.client.phone, r.client.goal, r.client.tags.join(', '), r.client.renewsOn && t('import.until', { date: date(`${r.client.renewsOn}T12:00`) })].filter(Boolean).join(' · ') }}</p>
                <p v-for="p in r.problems" :key="p.kind" class="text-sm font-medium text-highlighted">{{ t(`import.problem.${p.kind}`, { value: p.value }) }}</p>
              </div>
            </li>
          </ul>
        </template>
      </section>
    </div>
    <div v-if="good.length" class="sticky bottom-20 md:bottom-5 mt-8 flex lg:justify-end"><UButton size="xl" class="max-lg:w-full justify-center shadow-xl shadow-black/20" :loading="busy" icon="i-lucide-users" @click="send">{{ t('import.action', { n: sending.length }, sending.length) }}</UButton></div>
  </div>
</template>
