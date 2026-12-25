import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 45_000,
  use: { baseURL: 'http://localhost:3101', locale: 'it-IT', viewport: { width: 390, height: 844 } },
  webServer: { command: 'node e2e/serve.mjs', port: 3101, env: { PORT: '3101' }, reuseExistingServer: false },
})
