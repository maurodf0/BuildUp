import tailwindcss from '@tailwindcss/vite'

/** Sito statico: niente cookie, niente script di terzi, un solo foglio di stile. */
export default defineNuxtConfig({
  components: [{ path: '~/components' }, { path: '../../../packages/ui/app/components', pattern: 'WorkoutStack.vue' }],
  devtools: { enabled: false },
  app: {
    head: {
      htmlAttrs: { lang: 'it' },
      meta: [{ name: 'theme-color', content: '#2443f5' }],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/icona.svg' }],
      script: [{ innerHTML: 'if(matchMedia("(prefers-color-scheme:dark)").matches)document.documentElement.classList.add("dark")', tagPosition: 'head' }],
    },
  },
  css: ['~/assets/site.css'],
  runtimeConfig: {
    public: {
      siteUrl: 'http://localhost:3300',
      /** Indirizzo del pannello, dove finiscono tutti i pulsanti. */
      appUrl: 'http://localhost:3000',
      /** Es. "29 € al mese". Vuoto finché non è deciso: la pagina non inventa un prezzo. */
      price: '',
      /** Titolare del trattamento, per l'informativa. */
      company: { name: '', address: '', email: '' },
    },
  },
  compatibilityDate: '2026-12-01',
  nitro: { prerender: { routes: ['/', '/privacy', '/elimina-account', '/sitemap.xml', '/robots.txt'] } },
  vite: { plugins: [tailwindcss()] },
  typescript: { strict: true, tsConfig: { compilerOptions: { noUncheckedIndexedAccess: true, allowImportingTsExtensions: true } } },
  telemetry: false,
})
