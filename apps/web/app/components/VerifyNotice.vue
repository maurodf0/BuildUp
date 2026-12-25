<script setup lang="ts">
const { t } = useI18n()
const { me } = useMe()
const { attempt } = useErrors()
const busy = ref(false)
const sent = ref(false)
async function send() {
  busy.value = true
  sent.value = await attempt(() => $fetch('/api/auth/send-verification-email', { method: 'POST', body: { email: me.value!.user.email } }))
  busy.value = false
}
</script>

<template>
  <div v-if="me && !me.user.emailVerified" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-(--selected) px-4 py-3">
    <p class="text-highlighted" :role="sent ? 'status' : undefined">{{ t(sent ? 'verify.sent' : 'verify.text') }}</p>
    <UButton v-if="!sent" variant="outline" color="neutral" :loading="busy" @click="send">{{ t('verify.send') }}</UButton>
  </div>
</template>
