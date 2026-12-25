import { defineConfig } from '@playwright/test'

const DATABASE = process.env.E2E_DATABASE_URL ?? 'postgres://buildup:buildup@localhost:5499/buildup_e2e'
// Richiede la build e PostgreSQL. Il database si crea a parte; le migrazioni partono qui.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  workers: 3,
  use: { baseURL: 'http://localhost:3198', locale: 'it-IT', timezoneId: 'Europe/Rome', viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] },
  webServer: {
    command: 'node scripts/migrate.ts && node .output/server/index.mjs',
    url: 'http://localhost:3198/accesso',
    env: { PORT: '3198', NUXT_DATABASE_URL: DATABASE, NUXT_AUTH_SECRET: 'x'.repeat(40), NUXT_PUBLIC_URL: 'http://localhost:3198' },
  },
})
