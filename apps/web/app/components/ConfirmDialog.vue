<script setup lang="ts">
/** Solo per ciò che non si può annullare. Il pulsante dice cosa succede. */
defineProps<{ title: string, text: string, action: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: [] }>()
const confirm = () => { open.value = false; emit('confirm') }
</script>

<template>
  <UModal v-model:open="open" :title="title" :description="text">
    <template #footer>
      <UButton variant="ghost" color="neutral" @click="open = false">{{ $t('action.cancel') }}</UButton>
      <UButton color="error" @click="confirm">{{ action }}</UButton>
    </template>
  </UModal>
</template>
