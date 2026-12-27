<script setup lang="ts">
const VIEWS = ['richieste', 'pagina', 'marchio', 'numeri'] as const
type View = typeof VIEWS[number]
const { t } = useI18n()
const route = useRoute()
const view = computed<View>(() => VIEWS.find(v => v === route.query.vista) ?? 'richieste')
const { data, error, status, refresh } = useFetch<GrowthData>('/api/v1/leads', { key: 'leads' })
const { data: profile, error: profileError, refresh: reload } = useFetch<ProfileData>('/api/v1/profile', { key: 'profile' })
const open = (vista: View) => navigateTo({ query: vista === 'richieste' ? {} : { vista } }, { replace: true })
const fresh = computed(() => data.value?.leads.filter(l => l.state === 'new').length ?? 0)
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12 max-w-7xl">
    <PageHead :title="t('nav.growth')" />
    <nav :aria-label="t('growth.sections')" class="-mx-5 px-5 overflow-x-auto border-b border-default mb-8">
      <ul class="flex gap-6 w-max">
        <li v-for="v in VIEWS" :key="v"><NuxtLink :to="{ query: v === 'richieste' ? {} : { vista: v } }" replace :aria-current="v === view ? 'page' : undefined" class="flex items-center gap-1.5 min-h-11 font-medium border-b-2 -outline-offset-2" :class="v === view ? 'border-primary text-highlighted' : 'border-transparent text-muted hover:text-highlighted'">{{ t(`growth.tab.${v}`) }}<span v-if="v === 'richieste' && fresh" class="num tone-button text-white rounded-full min-w-5 h-5 px-1.5 text-xs font-bold grid place-items-center">{{ fresh }}</span></NuxtLink></li>
      </ul>
    </nav>
    <PageState :pending="status === 'pending' || !profile" :error="error ?? profileError" :has-data="!!data && !!profile" @retry="refresh(); reload()">
      <template v-if="data && profile">
        <GrowthRequests v-if="view === 'richieste'" :data="data" @changed="refresh()" @page="open('pagina')" />
        <GrowthPage v-else-if="view === 'pagina'" :profile="profile" :visits="data.visits" @saved="reload()" @brand="open('marchio')" />
        <GrowthBrand v-else-if="view === 'marchio'" :profile="profile" @saved="reload()" />
        <GrowthNumbers v-else :visits="data.visits" />
      </template>
    </PageState>
  </div>
</template>
