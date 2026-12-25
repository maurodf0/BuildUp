import { afterAll, beforeAll, expect, it } from 'vitest'
import { startOwnServer } from './own-server.ts'
import type { OwnServer } from './own-server.ts'

let server: OwnServer
beforeAll(async () => { server = await startOwnServer('logs', 3195) })
afterAll(() => server?.stop())

it('un errore del database lascia una traccia utile, senza i valori inviati', async () => {
  const coach = server.person()
  await coach('POST', '/api/auth/sign-up/email', { name: 'Marta', email: 'marta@example.test', password: 'una-password-lunga' })
  expect((await coach('POST', '/api/v1/setup', { name: 'Marta' })).status).toBe(200)
  await server.db.query('alter table client rename column goal to goal_old')
  const response = await coach('POST', '/api/v1/clients', { name: 'Nome-Riservato' })
  expect(response.status).toBe(500)
  expect(response.text).not.toMatch(/Riservato|insert|column/)
  await expect.poll(server.output).toContain('"path":"/api/v1/clients"')
  expect(server.output()).toContain('"code":"42703"')
  expect(server.output()).not.toContain('Riservato')
})
