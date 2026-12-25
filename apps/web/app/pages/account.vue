<script setup lang="ts">
definePageMeta({ layout: 'plain' })
const { t } = useI18n()
const { me, signOut } = useMe()
</script>

<template>
  <div>
    <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ me?.client?.name }}</h1>
    <p class="mt-2 mb-8 text-muted text-pretty">{{ t('account.clientText') }}</p>
    <VerifyNotice class="mb-8" />
    <AccountDanger :delete-text="t('account.deleteClient')" />
    <UButton class="mt-8 -ml-2" variant="ghost" color="neutral" icon="i-lucide-log-out" @click="signOut">{{ t('account.signOut') }}</UButton>
  </div>
</template>
