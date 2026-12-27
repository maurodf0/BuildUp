<script setup lang="ts">
import { whatsappLink } from '@buildup/shared'

/** Come raggiungere il coach. Si apre l'app giusta del telefono, niente chat qui dentro. */
const { t } = useI18n()
const { contact } = useBrand()
const links = computed(() => {
  const c = contact.value
  if (!c) return []
  return [
    { key: 'whatsapp', icon: 'i-lucide-message-circle', text: c.phone, href: c.phone && whatsappLink(c.phone, '') },
    { key: 'phone', icon: 'i-lucide-phone', text: c.phone, href: c.phone && `tel:${c.phone.replace(/[^\d+]/g, '')}` },
    { key: 'email', icon: 'i-lucide-mail', text: c.email, href: c.email && `mailto:${c.email}` },
    { key: 'instagram', icon: 'i-lucide-at-sign', text: c.instagram, href: c.instagram && `https://www.instagram.com/${c.instagram}` },
    { key: 'website', icon: 'i-lucide-globe', text: c.website.replace(/^https:\/\//, ''), href: c.website },
  ].filter(l => l.href)
})
</script>

<template>
  <section v-if="links.length" aria-labelledby="coach">
    <h2 id="coach" class="mb-1 text-xl font-semibold text-highlighted">{{ t('profile.contact') }}</h2>
    <a v-for="l in links" :key="l.key" :href="l.href!" target="_blank" rel="noopener" class="flex items-center gap-4 min-h-16 border-t border-default first-of-type:border-0 active:bg-muted">
      <span class="size-11 shrink-0 rounded-full tone-button text-white grid place-items-center"><UIcon :name="l.icon" class="size-5" /></span>
      <span class="min-w-0"><span class="block text-lg font-medium text-highlighted">{{ t(`profile.link.${l.key}`) }}</span><span class="num block truncate text-sm text-muted">{{ l.text }}</span></span>
    </a>
  </section>
</template>
