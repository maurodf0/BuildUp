<script setup lang="ts">
/** Chi lavora nello studio. La vede solo il titolare. */
const { t } = useI18n()
const { me } = useMe()
const { attempt, message } = useErrors()
const { date } = useWhen()
const { data, error, status, refresh } = useFetch<{ members: Teammate[], invites: { id: string, name: string, expiresAt: string }[] }>('/api/v1/team', { key: 'team' })
const inviting = ref(false)
const name = ref('')
const invite = ref<{ name: string, code: string, url: string, expiresAt: string }>()
const failure = ref('')
const busy = ref(false)
const copied = ref(false)
async function create() {
  busy.value = true
  failure.value = ''
  copied.value = false
  try {
    invite.value = { name: name.value, ...await $fetch<{ code: string, url: string, expiresAt: string }>('/api/v1/team/invites', { method: 'POST', body: { name: name.value } }) }
    await refresh()
  }
  catch (e) { failure.value = message(e) }
  finally { busy.value = false }
}
async function copy() {
  await navigator.clipboard.writeText(invite.value!.url)
  copied.value = true
}
function start() {
  name.value = failure.value = ''
  invite.value = undefined
  inviting.value = true
}
const leaving = ref<Teammate>()
const confirming = ref(false)
async function remove() {
  const { id } = leaving.value!
  if (await attempt(() => $fetch(`/api/v1/team/${id}` as string, { method: 'DELETE' }))) { clearNuxtData('clients'); await refresh() }
}
const cancel = async (id: string) => { if (await attempt(() => $fetch(`/api/v1/team/invites/${id}` as string, { method: 'DELETE' }))) await refresh() }
</script>

<template>
  <section class="py-8 border-b border-default" aria-labelledby="team">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="max-w-prose"><h2 id="team" class="text-lg font-semibold text-highlighted">{{ t('team.title') }}</h2><p class="mt-1 text-muted text-pretty">{{ t('team.text') }}</p></div>
      <UButton v-if="me?.coach?.canBrand" variant="soft" icon="i-lucide-user-round-plus" @click="start">{{ t('team.invite') }}</UButton>
    </div>
    <p v-if="!me?.coach?.canBrand" class="mt-3 font-medium text-highlighted">{{ t('team.needsStudio') }}</p>
    <PageState :pending="status === 'pending'" :error="error" :has-data="!!data" class="mt-4" @retry="refresh()">
      <ul v-if="data">
        <li v-for="m in data.members" :key="m.id" class="flex items-center gap-3 min-h-16 border-t border-default first:border-0">
          <PersonBadge :id="m.id" :name="m.name" />
          <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ m.name }}</span><span class="block text-sm text-muted truncate">{{ m.email }}</span></span>
          <span class="num text-sm text-toned text-right"><span v-if="m.role === 'owner'" class="block font-medium text-highlighted">{{ t('team.owner') }}</span>{{ t('team.clients', { n: m.clients }, m.clients) }}</span>
          <UButton v-if="m.role === 'coach'" variant="ghost" color="neutral" icon="i-lucide-user-round-minus" :aria-label="t('team.removeOf', { name: m.name })" @click="leaving = m; confirming = true" />
        </li>
        <li v-for="i in data.invites" :key="i.id" class="flex items-center gap-3 min-h-16 border-t border-default">
          <span class="size-9 grid place-items-center rounded-full bg-muted"><UIcon name="i-lucide-mail" class="size-4 text-toned" /></span>
          <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ i.name }}</span><span class="block text-sm text-muted">{{ t('team.waiting', { date: date(i.expiresAt) }) }}</span></span>
          <UButton variant="ghost" color="neutral" size="sm" @click="cancel(i.id)">{{ t('team.cancel') }}</UButton>
        </li>
      </ul>
    </PageState>
    <UModal v-model:open="inviting" :title="invite ? t('team.inviteFor', { name: invite.name }) : t('team.invite')" :description="t(invite ? 'team.inviteReady' : 'team.inviteText')">
      <template #body>
        <div v-if="invite" class="space-y-4">
          <div><p class="text-sm text-muted">{{ t('inviteDialog.code') }}</p><p class="num text-2xl font-bold tracking-wider text-highlighted select-all" data-testid="team-code">{{ invite.code.slice(0, 5) }}-{{ invite.code.slice(5) }}</p></div>
          <UButton :icon="copied ? 'i-lucide-check' : 'i-lucide-link'" @click="copy">{{ t(copied ? 'action.copied' : 'inviteDialog.copyLink') }}</UButton>
          <p class="text-sm text-muted">{{ t('inviteDialog.expires', { date: date(invite.expiresAt) }) }}</p>
        </div>
        <form v-else id="team-invite" @submit.prevent="create"><UFormField :label="t('team.name')" :error="failure || undefined"><UInput v-model="name" class="w-full" required maxlength="80" autofocus /></UFormField></form>
      </template>
      <template v-if="!invite" #footer><UButton variant="ghost" color="neutral" @click="inviting = false">{{ t('action.cancel') }}</UButton><UButton type="submit" form="team-invite" :loading="busy">{{ t('team.create') }}</UButton></template>
    </UModal>
    <ConfirmDialog v-model:open="confirming" :title="t('team.removeTitle', { name: leaving?.name ?? '' })" :text="t('team.removeText', { n: leaving?.clients ?? 0 }, leaving?.clients ?? 0)" :action="t('team.remove')" @confirm="remove" />
  </section>
</template>
