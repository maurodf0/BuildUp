import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { vi } from 'vitest'
import { migrateDatabase } from '../server/db/migrate.ts'
import { TEST_URL } from './server.ts'

/** Un server con database e configurazione propri, per le prove che romperebbero quello condiviso. */
export async function startOwnServer(name: string, port: number, env: Record<string, string> = {}) {
  const url = TEST_URL.replace(/_test$/, `_${name}_test`)
  const admin = new pg.Client(TEST_URL)
  await admin.connect()
  await admin.query(`create database ${new URL(url).pathname.slice(1)}`).catch(() => undefined)
  await admin.end()
  const db = new pg.Client(url)
  await db.connect()
  await db.query('drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade; drop schema if exists jobs cascade')
  await migrateDatabase(url)
  const base = `http://localhost:${port}`
  const server = spawn(process.execPath, [fileURLToPath(new URL('../.output/server/index.mjs', import.meta.url))], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), NUXT_DATABASE_URL: url, NUXT_AUTH_SECRET: 'x'.repeat(40), NUXT_PUBLIC_URL: base, ...env },
  })
  let output = ''
  for (const stream of [server.stdout, server.stderr]) stream.on('data', (chunk) => { output += chunk })
  await vi.waitUntil(() => fetch(`${base}/api/health`).then(r => r.ok, () => false), { timeout: 10_000 })
  return {
    base, db, output: () => output,
    /** Una persona con i propri cookie. */
    person() {
      const headers: Record<string, string> = { 'content-type': 'application/json', 'origin': base, 'x-forwarded-for': `10.1.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }
      return async (method: string, path: string, body?: unknown) => {
        const response = await fetch(base + path, { method, headers, redirect: 'manual', body: body === undefined ? undefined : JSON.stringify(body) })
        const cookies = response.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
        if (cookies) headers.cookie = cookies
        const text = await response.text()
        return { status: response.status, text, location: response.headers.get('location'), json: () => JSON.parse(text) }
      }
    },
    async stop() {
      server.kill()
      await db.end()
    },
  }
}
export type OwnServer = Awaited<ReturnType<typeof startOwnServer>>
