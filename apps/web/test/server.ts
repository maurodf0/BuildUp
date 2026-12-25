import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { migrateDatabase } from '../server/db/migrate.ts'

export const TEST_URL = process.env.TEST_DATABASE_URL ?? 'postgres://buildup:buildup@localhost:5499/buildup_test'
export const PORT = 3199
export const WEBHOOK_SECRET = 'whsec_solo_per_i_test'

/** I test parlano con il server compilato e con PostgreSQL vero. Il database dei test viene svuotato. */
export default async function setup() {
  if (!new URL(TEST_URL).pathname.endsWith('_test')) throw new Error('Il database dei test deve terminare in _test')
  const entry = fileURLToPath(new URL('../.output/server/index.mjs', import.meta.url))
  if (!existsSync(entry)) throw new Error('Prima serve la build: pnpm build')
  const db = new pg.Client(TEST_URL)
  await db.connect()
  await db.query('drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade; drop schema if exists jobs cascade')
  await db.end()
  await migrateDatabase(TEST_URL)
  const server = spawn(process.execPath, [entry], {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, PORT: String(PORT), NUXT_DATABASE_URL: TEST_URL, NUXT_AUTH_SECRET: 'x'.repeat(40), NUXT_PUBLIC_URL: `http://localhost:${PORT}`, NUXT_STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET },
  })
  for (let i = 0; ; i++) {
    if (await fetch(`http://localhost:${PORT}/api/v1/me`).then(r => r.status === 401, () => false)) break
    if (i > 100) throw new Error('Il server dei test non parte')
    await new Promise(r => setTimeout(r, 100))
  }
  return () => void server.kill()
}
