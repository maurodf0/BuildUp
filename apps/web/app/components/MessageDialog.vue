<script setup lang="ts">
import { fillMessage, whatsappLink } from '@buildup/shared'

/** Messaggi pronti: si sceglie, si ritocca e si invia dal proprio telefono o dalla propria posta. BUILDUP non invia nulla. */
const props = defineProps<{ name: string, phone: string, email?: string, kinds: string[], /** Testi già scritti con i dati del cliente. */ texts?: Record<string, string> | undefined }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ sent: [] }>()
const { t } = useI18n()
const { me } = useMe()
const kind = ref(props.kinds[0]!)
watch(open, (v) => { if (v) kind.value = props.kinds[0]! })
const text = ref('')
const copied = ref(false)
watch([open, kind], () => {
  if (!open.value) return
  copied.value = false
  text.value = fillMessage(props.texts?.[kind.value] ?? t(`message.${kind.value}.text`), { nome: props.name.split(' ')[0]!, coach: me.value?.coach?.name ?? '' })
}, { immediate: true })
const whatsapp = computed(() => whatsappLink(props.phone, text.value))
const mail = computed(() => props.email && `mailto:${props.email}?subject=${encodeURIComponent(me.value?.coach?.name ?? '')}&body=${encodeURIComponent(text.value)}`)
async function copy() { await navigator.clipboard.writeText(text.value); copied.value = true; emit('sent') }
</script>

<template>
  <UModal v-model:open="open" :title="t('message.title', { name })" :description="t('message.help')">
    <template #body>
      <div role="group" :aria-label="t('message.choose')" class="flex flex-wrap gap-1.5 mb-4">
        <button v-for="k in kinds" :key="k" type="button" :aria-pressed="kind === k" class="min-h-9 px-3 rounded-full text-sm font-medium" :class="kind === k ? 'bg-(--selected) text-(--selected-text)' : 'text-toned hover:bg-muted'" @click="kind = k">{{ t(`message.${k}.label`) }}</button>
      </div>
      <UTextarea v-model="text" :aria-label="t('message.text')" :rows="6" autoresize class="w-full" maxlength="2000" />
      <p v-if="!whatsapp" class="mt-2 text-sm text-muted">{{ t('message.noPhone') }}</p>
    </template>
    <template #footer>
      <UButton v-if="whatsapp" :to="whatsapp" target="_blank" external icon="i-lucide-message-circle" @click="emit('sent')">WhatsApp</UButton>
      <UButton v-if="mail" :to="mail" external :variant="whatsapp ? 'soft' : 'solid'" icon="i-lucide-mail" @click="emit('sent')">{{ t('message.email') }}</UButton>
      <UButton variant="ghost" color="neutral" :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'" @click="copy">{{ t(copied ? 'action.copied' : 'message.copy') }}</UButton>
    </template>
  </UModal>
</template>
