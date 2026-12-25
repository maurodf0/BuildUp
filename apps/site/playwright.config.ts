import { defineConfig } from '@playwright/test'

/** Il sito generato con NUXT_PUBLIC_APP_URL=http://localhost:3190 e il pannello vero dietro ai pulsanti. */
export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:3191', locale: 'it-IT' },
  webServer: [
    { command: 'node e2e/serve.mjs', port: 3191, env: { PORT: '3191' } },
    {
      command: 'node scripts/migrate.ts && node .output/server/index.mjs', cwd: '../web', url: 'http://localhost:3190/accesso',
      env: { PORT: '3190', NUXT_DATABASE_URL: process.env.E2E_DATABASE_URL ?? 'postgres://buildup:buildup@localhost:5499/buildup_e2e', NUXT_AUTH_SECRET: 'x'.repeat(40), NUXT_PUBLIC_URL: 'http://localhost:3190' },
    },
  ],
})
