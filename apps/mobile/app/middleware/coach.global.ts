/** Coach e cliente usano la stessa app con schermate diverse: nessuno dei due finisce in quelle dell'altro. */
export default defineNuxtRouteMiddleware((to) => {
  const { mode } = useAccountStore()
  const inside = to.path.startsWith('/coach')
  if (mode === 'coach' && !inside && to.path !== '/accesso') return navigateTo('/coach', { replace: true })
  if ((mode === 'account' || mode === 'demo') && inside) return navigateTo('/', { replace: true })
})
