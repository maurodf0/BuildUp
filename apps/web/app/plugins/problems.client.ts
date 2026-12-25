import { createReporter } from '@buildup/shared'

export default defineNuxtPlugin((nuxt) => {
  const report = createReporter(problem => void fetch('/api/v1/problems', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(problem), keepalive: true }).catch(() => undefined))
  const where = () => ({ app: 'coach' as const, version: useRuntimeConfig().app.buildId.slice(0, 8), route: useRouter().currentRoute.value.matched.at(-1)?.path ?? '/' })
  nuxt.hook('vue:error', error => report(error, where()))
  window.addEventListener('unhandledrejection', e => report(e.reason, where()))
})
