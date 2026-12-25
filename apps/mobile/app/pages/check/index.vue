<script setup lang="ts">
import type { RemoteCheck } from '~/db/remote'

const { t } = useI18n()
const { $database } = useNuxtApp()
const account = useAccountStore()
const sync = useSyncStore()
const format = useFormat()
const badge = useState('open-checks', () => 0)
const checks = shallowRef<RemoteCheck[]>([])
watch(() => sync.syncedAt, async () => { checks.value = await (await $database()).checks() }, { immediate: true })
const day = (iso: string) => format.shortDay(new Date(iso.length === 10 ? `${iso}T12:00` : iso).getTime())
const todo = computed(() => checks.value.filter(c => !c.submittedAt && c.dueOn <= isoDay()))
const later = computed(() => checks.value.filter(c => !c.submittedAt && c.dueOn > isoDay()).reverse())
const done = computed(() => checks.value.filter(c => c.submittedAt))
watch(todo, (v) => { badge.value = v.length })
useTone(() => undefined)
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('nav.checks')" :done="{}"><p>{{ t('checks.summary', { n: todo.length }, todo.length) }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-6">
      <NuxtLink v-for="c in todo" :key="c.id" :to="`/check/${c.id}`" class="mb-3 flex items-center justify-between gap-4 min-h-20 px-5 rounded-3xl tone-button text-white active:brightness-90">
        <span><span class="block text-xl font-bold">{{ c.name }}</span><span class="block">{{ t('checks.questions', { n: c.questions.length }, c.questions.length) }}</span></span>
        <UIcon name="i-lucide-arrow-right" class="size-6 shrink-0" />
      </NuxtLink>
      <p v-for="c in later" :key="c.id" class="flex items-center justify-between gap-4 min-h-14 border-b border-default"><span class="font-medium text-highlighted">{{ c.name }}</span><span class="text-muted">{{ t('checks.from', { date: day(c.dueOn) }) }}</span></p>
      <section v-if="done.length" class="mt-8">
        <h2 class="mb-1 text-xl font-semibold text-highlighted">{{ t('checks.sent') }}</h2>
        <NuxtLink v-for="c in done" :key="c.id" :to="`/check/${c.id}`" class="flex items-center gap-3 min-h-16 border-b border-default active:bg-muted">
          <span class="flex-1"><span class="block text-lg font-medium text-highlighted">{{ c.name }}</span><span class="block text-sm text-muted">{{ day(c.submittedAt!) }}</span></span>
          <span v-if="c.reply" class="flex items-center gap-1.5 font-medium text-(--selected-text)"><UIcon name="i-lucide-message-circle" class="size-5" />{{ t('checks.replied') }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-5 text-muted" />
        </NuxtLink>
      </section>
      <p v-if="!checks.length" class="py-4 text-toned text-pretty">{{ t(account.mode === 'demo' ? 'checks.demo' : 'checks.none') }}</p>
    </main>
  </div>
</template>
