import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
  modules: ['@nuxt/ui'],
  css: [fileURLToPath(new URL('./app/assets/css/main.css', import.meta.url))],
  // Font e icone stanno nel pacchetto: niente viene scaricato all'avvio.
  ui: { fonts: false },
  icon: { provider: 'none', clientBundle: { scan: true, icons: ['lucide:x', 'lucide:loader-circle'] } },
})
