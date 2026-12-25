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
  runtimeConfig: { public: { apiUrl: '' } },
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
  icon: { clientBundle: { scan: true, icons: ['check', 'chevron-down', 'search'].map(i => `lucide:${i}`) } },
})
