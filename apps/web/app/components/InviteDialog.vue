<script setup lang="ts">
import { renderSVG } from 'uqr'

const props = defineProps<{ clientId: string, name: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { message } = useErrors()
const { date } = useWhen()
const invite = ref<{ code: string, url: string, expiresAt: string }>()
const error = ref('')
const copied = ref<'url' | 'code'>()
watch(open, async (v) => {
  if (!v) return
  invite.value = undefined
  error.value = ''
  copied.value = undefined
  try { invite.value = await $fetch(`/api/v1/clients/${props.clientId}/invite` as string, { method: 'POST' }) as typeof invite.value }
  catch (e) { error.value = message(e) }
}, { immediate: true })
async function copy(kind: 'url' | 'code') {
  await navigator.clipboard.writeText(invite.value![kind])
  copied.value = kind
}
const qr = computed(() => invite.value && renderSVG(invite.value.url, { border: 2, whiteColor: '#ffffff', blackColor: '#131210' }))
</script>

<template>
  <UModal v-model:open="open" :title="t('inviteDialog.title', { name })" :description="t('inviteDialog.text')">
    <template #body>
      <p v-if="error" role="alert" class="text-error font-medium">{{ error }}</p>
      <div v-else-if="invite" class="flex flex-col sm:flex-row gap-6 items-center sm:items-start">
        <!-- eslint-disable-next-line vue/no-v-html -- SVG generato qui da uqr, a partire da un indirizzo nostro. -->
        <div class="size-44 shrink-0 rounded-xl overflow-hidden bg-white" role="img" :aria-label="t('inviteDialog.qr')" v-html="qr" />
        <div class="w-full min-w-0 space-y-4">
          <div>
            <p class="text-sm text-muted">{{ t('inviteDialog.code') }}</p>
            <p class="num text-2xl font-bold tracking-wider text-highlighted select-all">{{ invite.code.slice(0, 5) }}-{{ invite.code.slice(5) }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <UButton :icon="copied === 'url' ? 'i-lucide-check' : 'i-lucide-link'" @click="copy('url')">{{ t(copied === 'url' ? 'action.copied' : 'inviteDialog.copyLink') }}</UButton>
            <UButton variant="outline" color="neutral" :icon="copied === 'code' ? 'i-lucide-check' : 'i-lucide-copy'" @click="copy('code')">{{ t(copied === 'code' ? 'action.copied' : 'inviteDialog.copyCode') }}</UButton>
          </div>
          <p class="text-sm text-muted">{{ t('inviteDialog.expires', { date: date(invite.expiresAt) }) }}</p>
        </div>
      </div>
      <USkeleton v-else class="h-44" />
    </template>
  </UModal>
</template>
