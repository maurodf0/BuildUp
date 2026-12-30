<script setup lang="ts">
const route = useRoute()
const { t } = useI18n()
const open = useState('open-checks', () => 0)
const account = useAccountStore()
interface Item { to: string, icon: string, label: string, badge?: number }
const items = computed<Item[]>(() => account.mode === 'coach'
  ? [
      { to: '/coach', icon: 'i-lucide-sun-medium', label: t('nav.today') },
      { to: '/coach/clienti', icon: 'i-lucide-users-round', label: t('coach.clients') },
      { to: '/coach/gruppi', icon: 'i-lucide-calendar-days', label: t('nav.groups') },
      { to: '/coach/profilo', icon: 'i-lucide-user-round', label: t('nav.profile') },
    ]
  : account.solo
    ? [
        { to: '/', icon: 'i-lucide-dumbbell', label: t('nav.today') },
        { to: '/schede', icon: 'i-lucide-notebook-pen', label: t('nav.plans') },
        { to: '/progressi', icon: 'i-lucide-trending-up', label: t('nav.progress') },
        { to: '/profilo', icon: 'i-lucide-user-round', label: t('nav.profile') },
      ]
    : [
        { to: '/', icon: 'i-lucide-dumbbell', label: t('nav.today') },
        { to: '/calorie', icon: 'i-lucide-flame', label: t('nav.calories') },
        { to: '/progressi', icon: 'i-lucide-trending-up', label: t('nav.progress') },
        { to: '/check', icon: 'i-lucide-clipboard-check', label: t('nav.checks'), badge: open.value },
        { to: '/profilo', icon: 'i-lucide-user-round', label: t('nav.profile') },
      ])
const active = (to: string) => to === '/' || to === '/coach' ? route.path === to : route.path.startsWith(to)
</script>

<template>
  <nav :aria-label="t('nav.main')" class="sticky bottom-0 z-10 bg-elevated border-t border-default pb-(--inset-bottom)">
    <ul class="mx-auto max-w-xl flex">
      <li v-for="item in items" :key="item.to" class="flex-1">
        <NuxtLink :to="item.to" replace :aria-current="active(item.to) ? 'page' : undefined" class="flex flex-col items-center justify-center gap-0.5 h-16 text-xs font-medium -outline-offset-2" :class="active(item.to) ? 'text-(--selected-text) font-semibold' : 'text-muted'">
          <span class="relative grid place-items-center h-7 w-14 rounded-full transition-colors duration-150" :class="{ 'tone-button text-white': active(item.to) }">
            <UIcon :name="item.icon" class="size-5" />
            <span v-if="item.badge" class="num absolute -top-1 right-1.5 min-w-4.5 h-4.5 px-1 rounded-full bg-(--rest) text-(--rest-text) text-[0.6875rem] font-bold grid place-items-center">{{ item.badge }}</span>
          </span>
          {{ item.label }}<span v-if="item.badge" class="sr-only">{{ t('checks.open', { n: item.badge }, item.badge) }}</span>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
