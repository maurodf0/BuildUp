const PUBLIC = ['/accesso', '/invito']

export default defineNuxtRouteMiddleware(async (to) => {
  const { me, refresh } = useMe()
  if (me.value === undefined) await refresh()
  if (to.path === '/invito') return
  if (!me.value) return PUBLIC.includes(to.path) ? undefined : navigateTo({ path: '/accesso', query: to.path === '/' ? {} : { poi: to.fullPath } })
  // Il cliente lavora nell'app: sul web trova solo il proprio account.
  const home = me.value.coach ? '/' : me.value.client ? '/account' : '/benvenuto'
  if (to.path === '/accesso' || to.path === '/benvenuto') return to.path === home ? undefined : navigateTo(home)
  if (!me.value.coach && to.path !== home) return navigateTo(home)
  if (me.value.coach && to.path === '/account') return navigateTo('/impostazioni')
})
