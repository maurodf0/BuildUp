export default defineNuxtConfig({
  extends: ['@buildup/ui'],
  modules: ['@pinia/nuxt', '@nuxtjs/i18n'],
  // Il pannello sta dietro l'accesso: nessuna pagina ha bisogno di essere resa dal server.
  ssr: false,
  devtools: { enabled: false },
  app: { head: { title: 'BUILDUP', htmlAttrs: { lang: 'it' } } },
  runtimeConfig: {
    databaseUrl: '',
    authSecret: '',
    publicUrl: 'http://localhost:3000',
    /** Impostata dal proxy davanti al server, che deve sovrascriverla: serve ai limiti di richieste. */
    ipHeader: 'x-forwarded-for',
    mobileOrigins: 'https://localhost,capacitor://localhost',
    s3: { endpoint: '', region: 'eu-central-1', bucket: '', accessKeyId: '', secretAccessKey: '' },
    /** smtps://utente:password@host. Senza, niente recupero password né verifica dell'indirizzo. */
    smtp: { url: '', from: '' },
    /** Notifiche sul telefono: contenuto del file JSON dell'account di servizio Firebase, anche in base64. Senza, restano spente. */
    firebase: { key: '', endpoint: 'https://fcm.googleapis.com' },
    stripe: { secretKey: '', webhookSecret: '', priceId: '', /** Piano con il marchio del coach nell'app. */ studioPriceId: '' },
  },
  compatibilityDate: '2026-12-01',
  typescript: { strict: true, tsConfig: { compilerOptions: { noUncheckedIndexedAccess: true, allowImportingTsExtensions: true } } },
  telemetry: false,
  i18n: {
    strategy: 'no_prefix',
    defaultLocale: 'it',
    detectBrowserLanguage: false,
    locales: [{ code: 'it', language: 'it-IT', name: 'Italiano', file: 'it.json' }],
  },
  // Le icone sono scritte anche nei file .ts: senza, nell'app mancherebbero e basta.
  icon: { clientBundle: { scan: { globInclude: ['**/*.{vue,ts}'], globExclude: ['node_modules', 'dist', 'build', 'coverage', 'test', 'tests', 'e2e', 'android', 'ios', '.*'] }, icons: ['check', 'chevron-down', 'chevron-left', 'chevron-right', 'chevron-up', 'chevrons-left', 'chevrons-right', 'search', 'arrow-right', 'arrow-left', 'ellipsis', 'circle-check', 'triangle-alert', 'eye', 'eye-off'].map(i => `lucide:${i}`) } },
})
