import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { migrateDatabase } from '../server/db/migrate.ts'
import { TEST_URL } from './server.ts'

const URL_BASE = 'http://localhost:3195'
const LOGS_URL = TEST_URL.replace(/_test$/, '_logs_test')
let output = ''
let server: ReturnType<typeof spawn>
let db: pg.Client

beforeAll(async () => {
  const admin = new pg.Client(TEST_URL)
  await admin.connect()
  await admin.query('create database buildup_logs_test').catch(() => undefined)
  await admin.end()
  db = new pg.Client(LOGS_URL)
  await db.connect()
  await db.query('drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade; drop schema if exists jobs cascade')
  await migrateDatabase(LOGS_URL)
  server = spawn(process.execPath, [fileURLToPath(new URL('../.output/server/index.mjs', import.meta.url))], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: '3195', NUXT_DATABASE_URL: LOGS_URL, NUXT_AUTH_SECRET: 'x'.repeat(40), NUXT_PUBLIC_URL: URL_BASE },
  })
  for (const stream of [server.stdout!, server.stderr!]) stream.on('data', (chunk) => { output += chunk })
  await vi.waitUntil(() => fetch(`${URL_BASE}/api/health`).then(r => r.ok, () => false), { timeout: 10_000 })
}, 30_000)
afterAll(async () => {
  server?.kill()
  await db?.end()
})

it('un errore del database lascia una traccia utile, senza i valori inviati', async () => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'origin': URL_BASE }
  const post = (path: string, body: unknown) => fetch(URL_BASE + path, { method: 'POST', headers, body: JSON.stringify(body) })
  const signUp = await post('/api/auth/sign-up/email', { name: 'Marta', email: 'marta@example.test', password: 'una-password-lunga' })
  headers.cookie = signUp.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
  expect((await post('/api/v1/setup', { name: 'Marta' })).status).toBe(200)
  await db.query('alter table client rename column goal to goal_old')
  const response = await post('/api/v1/clients', { name: 'Nome-Riservato' })
  expect(response.status).toBe(500)
  expect(await response.text()).not.toMatch(/Riservato|insert|column/)
  await expect.poll(() => output).toContain('"path":"/api/v1/clients"')
  expect(output).toContain('"code":"42703"')
  expect(output).not.toContain('Riservato')
})
