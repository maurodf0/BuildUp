const PUBLIC = ['/accesso', '/password-dimenticata']
/** Si aprono da un link: valgono sia con sia senza accesso. */
const OPEN = ['/invito', '/apri', '/nuova-password', '/verifica', '/squadra']

export default defineNuxtRouteMiddleware(async (to) => {
  const { me, refresh } = useMe()
  if (me.value === undefined) await refresh()
  if (to.query.utm_source) rememberSource(to.query)
  if (to.path === '/accesso' && to.hash) rememberHandoff(to.hash)
  if (OPEN.includes(to.path)) return
  if (!me.value) return PUBLIC.includes(to.path) ? undefined : navigateTo({ path: '/accesso', query: to.path === '/' ? {} : { poi: to.fullPath } })
  // Il cliente lavora nell'app: sul web trova solo il proprio account.
  const home = me.value.coach ? '/' : me.value.client ? '/account' : '/benvenuto'
  if (PUBLIC.includes(to.path) || to.path === '/benvenuto') return to.path === home ? undefined : navigateTo(home)
  if (!me.value.coach && to.path !== home) return navigateTo(home)
  // Richieste, marchio e numeri dello studio sono del titolare.
  if (me.value.coach?.role === 'coach' && to.path === '/crescita') return navigateTo('/')
  if (me.value.coach && to.path === '/account') return navigateTo('/impostazioni')
})
