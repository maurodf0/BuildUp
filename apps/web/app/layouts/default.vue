<script setup lang="ts">
const { t } = useI18n()
const { me } = useMe()
const { relative } = useWhen()
const route = useRoute()
const command = useState('command-open', () => false)
defineShortcuts({ meta_k: { usingInput: true, handler: () => { command.value = !command.value } } })
const items = computed(() => [
  { to: '/', icon: 'i-lucide-sun-medium', label: t('nav.today') },
  { to: '/clienti', icon: 'i-lucide-users-round', label: t('nav.clients') },
  ...me.value?.coach?.role === 'coach' ? [] : [{ to: '/crescita', icon: 'i-lucide-sprout', label: t('nav.growth') }],
  { to: '/schede', icon: 'i-lucide-rows-3', label: t('nav.templates') },
  { to: '/esercizi', icon: 'i-lucide-dumbbell', label: t('nav.exercises'), wide: true },
  { to: '/check', icon: 'i-lucide-clipboard-check', label: t('nav.checks') },
  { to: '/impostazioni', icon: 'i-lucide-settings-2', label: t('nav.settings') },
])
// La scheda di un cliente appartiene a Clienti, quella di un modello a Modelli.
const section = useState<string>('nav-section', () => '')
const current = computed(() => /^\/schede\/./.test(route.path) ? section.value : route.path.replace(/^\/(gruppi|aderenza)/, '/clienti').replace(/^\/percorsi/, '/schede'))
const isActive = (to: string) => to === '/' ? current.value === '/' : current.value.startsWith(to)
const trial = computed(() => {
  const coach = me.value?.coach
  if (!coach || coach.role === 'coach' || coach.subscriptionStatus === 'active') return undefined
  if (!coach.writable) return t('trial.over')
  const end = new Date(coach.trialEndsAt).getTime()
  return !coach.subscriptionStatus && end - Date.now() < 7 * 86_400_000 ? t('trial.ending', { when: relative(coach.trialEndsAt) }) : undefined
})
</script>

<template>
  <div class="min-h-dvh md:grid md:grid-cols-[4.5rem_minmax(0,1fr)] xl:grid-cols-[13.5rem_minmax(0,1fr)]">
    <nav
      :aria-label="t('nav.main')"
      class="tone-rail text-white z-30 fixed inset-x-0 bottom-0 pb-(--inset-bottom) md:sticky md:top-0 md:h-dvh md:flex md:flex-col md:px-3 md:py-5"
    >
      <NuxtLink to="/" class="hidden md:flex justify-center xl:justify-start xl:px-3 mb-7 rounded-lg focus-visible:outline-white" aria-label="BUILDUP">
        <BrandMark compact />
      </NuxtLink>
      <ul class="flex md:flex-col md:gap-1">
        <li v-for="item in items" :key="item.to" class="flex-1 min-w-0 md:flex-none" :class="{ 'max-md:hidden': item.wide }">
          <NuxtLink
            :to="item.to" :aria-current="isActive(item.to) ? 'page' : undefined"
            class="flex flex-col xl:flex-row items-center gap-0.5 xl:gap-3 min-h-14 md:min-h-12 xl:min-h-10 justify-center xl:justify-start px-0.5 xl:px-3 md:rounded-xl text-[0.6875rem] xl:text-[0.9375rem] font-medium transition-colors duration-100 focus-visible:outline-white -outline-offset-2"
            :class="isActive(item.to) ? 'bg-white text-(--tone-deep) font-semibold' : 'text-white/85 hover:bg-white/12 hover:text-white'"
          >
            <UIcon :name="item.icon" class="size-5 shrink-0" />
            <span class="truncate max-w-full">{{ item.label }}</span>
          </NuxtLink>
        </li>
      </ul>
      <button
        type="button" class="hidden md:flex mt-auto items-center justify-center xl:justify-start gap-3 min-h-10 xl:px-3 rounded-xl text-[0.9375rem] text-white hover:bg-white/12 focus-visible:outline-white"
        :aria-label="t('command.open')" @click="command = true"
      >
        <UIcon name="i-lucide-search" class="size-5 shrink-0" />
        <span class="hidden xl:inline">{{ t('command.short') }}</span>
        <kbd class="hidden xl:inline ml-auto text-sm font-sans opacity-80">Ctrl K</kbd>
      </button>
    </nav>
    <div class="min-w-0 pb-[calc(4.5rem+var(--inset-bottom))] md:pb-0">
      <NuxtLink v-if="trial" to="/impostazioni" class="flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-(--rest) text-(--rest-text) hover:underline">
        <UIcon name="i-lucide-hourglass" class="size-4 shrink-0" />{{ trial }}
      </NuxtLink>
      <main id="contenuto" tabindex="-1" class="outline-none"><slot /></main>
    </div>
    <CommandMenu v-model:open="command" />
  </div>
</template>
