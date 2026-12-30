import { randomUUID } from 'node:crypto'
import { expect, test as base } from '@playwright/test'
import type { APIRequestContext, Browser, Page } from '@playwright/test'

/** App e server veri, collegati: qui non c'è nulla di simulato tranne la perdita della rete. */
export const API = 'http://localhost:3197'
export const PASSWORD = 'una-password-lunga'
export const ip = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`

export interface Coach { api: APIRequestContext, clientId: string, programId: string, code: string, detail: () => Promise<any>, post: (path: string, data?: unknown) => Promise<any> }
export const test = base.extend<{ coach: Coach, plan: string }>({
  plan: ['Tre', { option: true }],
  coach: async ({ playwright, plan }, use) => {
    const api = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: { 'x-forwarded-for': ip(), 'origin': API } })
    const post = async (path: string, data: unknown = {}) => {
      const response = await api.post(path, { data })
      expect(response.status(), path).toBe(200)
      return response.json()
    }
    await post('/api/auth/sign-up/email', { name: 'Marta', email: `${randomUUID()}@example.test`, password: PASSWORD })
    await post('/api/v1/setup', { name: 'Marta Conti' })
    const { id: clientId } = await post('/api/v1/clients', { name: 'Giulia' })
    const template = (await (await api.get('/api/v1/programs')).json()).find((p: any) => p.name.startsWith(plan))
    const { id: programId } = await post('/api/v1/programs', { name: 'Forza', clientId, copyOf: template.id })
    await post(`/api/v1/programs/${programId}/publish`)
    const { code } = await post(`/api/v1/clients/${clientId}/invite`)
    await use({ api, clientId, programId, code, post, detail: async () => (await api.get(`/api/v1/clients/${clientId}`)).json() })
    await api.dispose()
  },
})
export const phone = async (browser: Browser) => {
  const context = await browser.newContext({ baseURL: 'http://localhost:3101', locale: 'it-IT', viewport: { width: 390, height: 844 } })
  // Un indirizzo diverso per ogni telefono di prova, altrimenti scatta il limite di richieste.
  const address = ip()
  await context.route(`${API}/**`, route => route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': address } }))
  return { context, page: await context.newPage() }
}
export async function join(page: Page, code: string, email = `${randomUUID()}@example.test`, day = 'Corpo intero A') {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ho un codice' }).click()
  await page.getByLabel('Indirizzo del server').fill(API)
  await page.getByLabel('Codice d\'invito').fill(code)
  await page.getByRole('button', { name: 'Continua' }).click()
  await expect(page.getByRole('heading', { name: 'Marta Conti ti ha invitato' })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crea account' }).click()
  await expect(page.getByRole('heading', { name: day })).toBeVisible()
  return email
}
