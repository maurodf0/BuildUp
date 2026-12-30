import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
  extends: ['@buildup/ui'],
  modules: ['@pinia/nuxt', '@nuxtjs/i18n'],
  ssr: false,
  devtools: { enabled: false },
  app: {
    head: {
      title: 'BUILDUP',
      htmlAttrs: { lang: 'it' },
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content',
      meta: [{ name: 'format-detection', content: 'telephone=no' }],
    },
  },
  /** Indirizzo del server, fissato in compilazione: NUXT_PUBLIC_API_URL. Vuoto nelle versioni di prova, che lo chiedono. */
  runtimeConfig: { public: { apiUrl: '', /** Vero solo se l'app contiene la configurazione di Firebase: senza, registrarsi la farebbe chiudere. */ push: existsSync(fileURLToPath(new URL('android/app/google-services.json', import.meta.url))) } },
  compatibilityDate: '2026-12-01',
  vite: {
    optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
    worker: { format: 'es' },
  },
  typescript: { strict: true, tsConfig: { compilerOptions: { noUncheckedIndexedAccess: true, allowImportingTsExtensions: true } } },
  telemetry: false,
  i18n: {
    strategy: 'no_prefix',
    defaultLocale: 'it',
    detectBrowserLanguage: false,
    locales: [{ code: 'it', language: 'it-IT', name: 'Italiano', file: 'it.json' }],
  },
  // Le icone sono scritte anche nei file .ts: senza, nell'app mancherebbero e basta.
  icon: { clientBundle: { scan: { globInclude: ['**/*.{vue,ts}'], globExclude: ['node_modules', 'dist', 'build', 'coverage', 'test', 'tests', 'e2e', 'android', 'ios', '.*'] }, icons: ['check', 'chevron-down', 'search'].map(i => `lucide:${i}`) } },
})
