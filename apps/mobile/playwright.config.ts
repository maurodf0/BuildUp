import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 45_000,
  use: { baseURL: 'http://localhost:3101', locale: 'it-IT', viewport: { width: 390, height: 844 } },
  webServer: [
    { command: 'node e2e/serve.mjs', port: 3101, env: { PORT: '3101' }, reuseExistingServer: false },
    // Il server vero, compilato, con PostgreSQL: serve a connected.spec.ts.
    {
      command: 'node scripts/migrate.ts && node .output/server/index.mjs', cwd: '../web', url: 'http://localhost:3197/accesso', reuseExistingServer: false,
      env: {
        PORT: '3197', NUXT_DATABASE_URL: process.env.E2E_DATABASE_URL ?? 'postgres://buildup:buildup@localhost:5499/buildup_e2e',
        NUXT_AUTH_SECRET: 'x'.repeat(40), NUXT_PUBLIC_URL: 'http://localhost:3197', NUXT_MOBILE_ORIGINS: 'http://localhost:3101',
      },
    },
  ],
})
