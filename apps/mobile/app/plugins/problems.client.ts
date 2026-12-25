import { createReporter } from '@buildup/shared'
import { ApiError } from '~/db/sync'

/** Solo con un account collegato: la modalità di esempio non parla con nessuno. */
export default defineNuxtPlugin((nuxt) => {
  const router = useRouter()
  const version = useRuntimeConfig().app.buildId.slice(0, 8)
  const report = createReporter((problem) => {
    const account = useAccountStore()
    if (account.mode === 'account') void account.api.call('POST', '/api/v1/problems', problem).catch(() => undefined)
  })
  const catchError = (error: unknown) => {
    if (error instanceof ApiError) return
    report(error, { app: 'mobile', version, route: router.currentRoute.value.matched.at(-1)?.path ?? '/' })
  }
  nuxt.hook('vue:error', catchError)
  window.addEventListener('unhandledrejection', e => catchError(e.reason))
})
