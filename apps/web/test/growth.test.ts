import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase } from '../server/db/client.ts'
import { BASE, createTeam } from './helpers.ts'
import type { Team } from './helpers.ts'
import { TEST_URL } from './server.ts'

const db = createDatabase(TEST_URL)
afterAll(() => db.pool.end())
let a: Team
let b: Team
const slug = `anna-${Date.now()}`
const contact = { phone: '333 1234567', email: 'anna@example.test', instagram: 'anna.fit', website: '' }
const page = { slug, published: true, headline: 'Forza <script>alert(1)</script>', bio: 'Prima riga\n\nSeconda "riga"', city: 'Torino', online: true, services: [{ title: 'Percorso online', text: 'Scheda ogni mese' }], privacyUrl: '' }
const LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
let n = 0
const open = (path: string, init: RequestInit = {}) => fetch(BASE + path, { ...init, headers: { 'x-forwarded-for': `10.200.0.${++n}`, 'user-agent': 'Mozilla/5.0', ...init.headers } })
const send = (values: Record<string, string>, da = 'instagram') => open(`/c/${slug}?da=${da}`, { method: 'POST', body: new URLSearchParams(values) })
const setPlan = (team: Team, plan: string | null, status: string | null) => db.execute(sql`update organization set plan = ${plan}, subscription_status = ${status} where id = (select organization_id from client where id = ${team.clientId})`)

beforeAll(async () => { a = await createTeam('Anna'); b = await createTeam('Bruno') })

describe('pagina pubblica', () => {
  it('da bozza non si vede, da pubblicata sì, senza lasciar passare codice', async () => {
    await a.coach.ok('PUT', '/api/v1/profile', { contact, page: { ...page, published: false } })
    expect((await open(`/c/${slug}`)).status).toBe(404)
    expect((await open(`/c/${slug}?anteprima`)).status).toBe(404)
    await a.coach.ok('PUT', '/api/v1/profile', { page })
    const response = await open(`/c/${slug}?da=instagram`)
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(response.headers.get('content-security-policy')).toContain('default-src \'none\'')
    expect(html).not.toContain('<script')
    expect(html).toContain('Percorso online')
    expect(html).toContain('Torino e online')
    // Le visite dei programmi automatici non contano.
    await open(`/c/${slug}?da=instagram`, { headers: { 'user-agent': 'Googlebot/2.1' } })
    expect((await a.coach.ok('GET', '/api/v1/leads')).visits).toMatchObject([{ source: 'instagram', count: 1 }])
  })
  it('un indirizzo già preso non si ruba', async () => {
    const reply = await b.coach.call('PUT', '/api/v1/profile', { page })
    expect([reply.status, reply.body.statusMessage]).toEqual([409, 'address_taken'])
  })
  it('il modulo salva una richiesta, la trappola no, i dati incompleti si correggono', async () => {
    expect((await send({ name: 'Robot', phone: '3330000000', website: 'http://spam.test' })).status).toBe(200)
    const wrong = await send({ name: 'Lia <b>', message: 'Ciao' })
    expect(wrong.status).toBe(422)
    expect(await wrong.text()).toContain('value="Lia &#60;b&#62;"')
    expect(await (await send({ name: 'Lia Verdi', phone: '333 7654321', goal: 'Correre senza dolori' })).text()).toContain('Richiesta inviata')
    const { leads } = await a.coach.ok('GET', '/api/v1/leads')
    expect(leads).toMatchObject([{ name: 'Lia Verdi', source: 'instagram', state: 'new' }])
    expect((await b.coach.ok('GET', '/api/v1/leads')).leads).toEqual([])
    expect((await a.coach.ok('GET', '/api/v1/today')).requests).toMatchObject([{ name: 'Lia Verdi' }])
  })
  it('oltre cinque richieste dallo stesso indirizzo si ferma', async () => {
    const same = () => fetch(`${BASE}/c/${slug}`, { method: 'POST', headers: { 'x-forwarded-for': '10.201.0.1' }, body: new URLSearchParams({ name: 'Uno', phone: '3331112222' }) }).then(r => r.status)
    const codes: number[] = []
    for (let i = 0; i < 6; i++) codes.push(await same())
    expect(codes).toEqual([200, 200, 200, 200, 200, 429])
  })
})

describe('da richiesta a cliente', () => {
  it('una volta sola, con i dati già scritti', async () => {
    const lia = (await a.coach.ok('GET', '/api/v1/leads')).leads.find((l: { name: string }) => l.name === 'Lia Verdi')
    await a.coach.ok('PATCH', `/api/v1/leads/${lia.id}`, { state: 'contacted', note: 'Chiama dopo le 18', nextOn: '2027-01-04' })
    const { id } = await a.coach.ok('POST', `/api/v1/leads/${lia.id}/client`)
    expect((await a.coach.ok('POST', `/api/v1/leads/${lia.id}/client`)).id).toBe(id)
    expect(await a.coach.ok('GET', `/api/v1/clients/${id}`)).toMatchObject({ name: 'Lia Verdi', goal: 'Correre senza dolori', phone: '333 7654321', privateNote: 'Chiama dopo le 18' })
    const numbers = await a.coach.ok('GET', '/api/v1/numbers')
    expect(numbers.leads.filter((l: { state: string }) => l.state === 'won')).toHaveLength(1)
  })
  it('etichette e rinnovo', async () => {
    await a.coach.ok('PATCH', `/api/v1/clients/${a.clientId}`, { tags: ['Online', 'mattina'], renewsOn: new Date().toISOString().slice(0, 10) })
    expect((await a.coach.ok('GET', '/api/v1/clients')).find((c: { id: string }) => c.id === a.clientId).tags).toEqual(['online', 'mattina'])
    expect((await a.coach.ok('GET', '/api/v1/today')).renewals).toMatchObject([{ id: a.clientId }])
  })
})

describe('alimentazione articolata', () => {
  const day = (id: string, kcal: number, carbs: number) => ({ id, name: id, kcal, protein: 140, carbs, fat: 70 })
  it('giorni on e off: il cliente riceve il piano, il riassunto lo calcola il server', async () => {
    const plan = { mode: 'training', days: [day('on', 2300, 278), day('off', 1900, 178)], fiber: 30, water: 2.5, supplements: [{ id: 's', name: 'Creatina', dose: '3 g', when: 'any', days: 'all', note: '' }] }
    await a.coach.ok('PUT', `/api/v1/clients/${a.clientId}/nutrition`, { kcal: 5000, protein: 1, carbs: 1, fat: 1, note: '', plan })
    expect((await a.trainee.ok('GET', '/api/v1/client/state')).nutrition).toMatchObject({ kcal: 2300, carbs: 278, plan })
    // Cambiare solo l'integrazione non apre un nuovo obiettivo, cambiare una giornata sì.
    await a.coach.ok('PUT', `/api/v1/clients/${a.clientId}/nutrition`, { ...day('x', 2300, 278), note: '', plan: { ...plan, supplements: [] } })
    expect((await a.coach.ok('GET', `/api/v1/clients/${a.clientId}`)).nutrition).toHaveLength(1)
    await a.coach.ok('PUT', `/api/v1/clients/${a.clientId}/nutrition`, { ...day('x', 2300, 278), note: '', plan: { ...plan, days: [plan.days[0], day('off', 1800, 153)] } })
    expect((await a.coach.ok('GET', `/api/v1/clients/${a.clientId}`)).nutrition).toHaveLength(2)
  })
})

describe('marchio nell\'app', () => {
  const brand = { name: 'Studio Anna', accent: '#ff2d2d', logo: LOGO }
  it('in prova e con Studio c\'è, con Pro no: il resto continua a funzionare', async () => {
    expect((await a.trainee.ok('GET', '/api/v1/client/state')).brand).toBeNull()
    await a.coach.ok('PUT', '/api/v1/profile', { brand })
    expect(await a.trainee.ok('GET', '/api/v1/client/state')).toMatchObject({ coach: 'Studio Anna', brand, contact })
    await setPlan(a, 'pro', 'active')
    expect(await a.trainee.ok('GET', '/api/v1/client/state')).toMatchObject({ brand: null, contact })
    // Logo e colore di prima restano salvati, ma non si possono cambiare.
    await a.coach.ok('PUT', '/api/v1/profile', { brand })
    expect((await a.coach.call('PUT', '/api/v1/profile', { brand: { ...brand, accent: '#0f766e' } })).status).toBe(403)
    await a.coach.ok('PUT', '/api/v1/profile', { page: { ...page, headline: 'Nuovo titolo' } })
    await setPlan(a, 'studio', 'active')
    expect((await a.trainee.ok('GET', '/api/v1/client/state')).brand).toEqual(brand)
    expect(await (await open(`/c/${slug}`)).text()).toContain(LOGO)
  })
  it('rifiuta un SVG come logo', async () => {
    expect((await a.coach.call('PUT', '/api/v1/profile', { brand: { ...brand, logo: 'data:image/svg+xml;base64,PHN2Zz4=' } })).status).toBe(400)
  })
})
