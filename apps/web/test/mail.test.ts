import { createServer } from 'node:net'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { startOwnServer } from './own-server.ts'
import type { OwnServer } from './own-server.ts'

/** Un server SMTP minimo: accetta tutto e conserva i messaggi. */
const messages: string[] = []
const smtp = createServer((socket) => {
  let buffer = ''
  let data = false
  socket.write('220 test\r\n')
  socket.on('error', () => undefined)
  socket.on('data', (chunk) => {
    buffer += chunk
    if (data) {
      const end = buffer.indexOf('\r\n.\r\n')
      if (end < 0) return
      messages.push(buffer.slice(0, end).replace(/=\r\n/g, '').replace(/=3D/g, '='))
      buffer = buffer.slice(end + 5)
      data = false
      socket.write('250 ok\r\n')
      return
    }
    for (let i = buffer.indexOf('\r\n'); i >= 0; i = buffer.indexOf('\r\n')) {
      const line = buffer.slice(0, i).toUpperCase()
      buffer = buffer.slice(i + 2)
      if (line === 'DATA') {
        data = true
        socket.write('354 go\r\n')
        return
      }
      socket.write(line === 'QUIT' ? '221 bye\r\n' : '250 ok\r\n')
    }
  })
})
const EMAIL = 'marta@example.test'
let server: OwnServer
beforeAll(async () => {
  await new Promise<void>(resolve => smtp.listen(3193, resolve))
  server = await startOwnServer('mail', 3194, { NUXT_SMTP_URL: 'smtp://localhost:3193', NUXT_SMTP_FROM: 'BUILDUP <ciao@example.test>' })
})
afterAll(async () => {
  await server?.stop()
  smtp.close()
})
const link = async (page: string) => {
  await expect.poll(() => messages.some(m => m.includes(`/${page}#`))).toBe(true)
  return new RegExp(`/${page}#([\\w.-]+)`).exec(messages.findLast(m => m.includes(`/${page}#`))!)![1]!
}

it('conferma dell\'indirizzo', async () => {
  const person = server.person()
  await person('POST', '/api/auth/sign-up/email', { name: 'Marta', email: EMAIL, password: 'la-prima-password' })
  expect((await person('GET', '/api/v1/me')).json().user.emailVerified).toBe(false)
  expect((await person('GET', '/api/auth/verify-email?token=falso')).status).toBe(401)
  expect((await person('GET', `/api/auth/verify-email?token=${await link('verifica')}`)).status).toBe(200)
  expect((await person('GET', '/api/v1/me')).json().user.emailVerified).toBe(true)
})

it('nuova password: chiude le sessioni aperte, il link vale una volta, l\'indirizzo ignoto non si distingue', async () => {
  const old = server.person()
  expect((await old('POST', '/api/auth/sign-in/email', { email: EMAIL, password: 'la-prima-password' })).status).toBe(200)
  const anyone = server.person()
  const known = await anyone('POST', '/api/auth/request-password-reset', { email: EMAIL })
  const unknown = await anyone('POST', '/api/auth/request-password-reset', { email: 'nessuno@example.test' })
  expect([known.status, known.text]).toEqual([unknown.status, unknown.text])
  const token = await link('nuova-password')
  expect((await anyone('POST', '/api/auth/reset-password', { token, newPassword: 'corta' })).status).toBe(400)
  expect((await anyone('POST', '/api/auth/reset-password', { token, newPassword: 'la-seconda-password' })).status).toBe(200)
  expect((await anyone('POST', '/api/auth/reset-password', { token, newPassword: 'la-terza-password' })).status).toBe(400)
  expect((await old('GET', '/api/v1/me')).status).toBe(401)
  expect((await anyone('POST', '/api/auth/sign-in/email', { email: EMAIL, password: 'la-prima-password' })).status).toBe(401)
  expect((await anyone('POST', '/api/auth/sign-in/email', { email: EMAIL, password: 'la-seconda-password' })).status).toBe(200)
  expect(messages.some(m => m.includes('nessuno@'))).toBe(false)
  expect(server.output()).not.toContain(token)
})
