import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase } from '../server/db/client.ts'
import { createTeam } from './helpers.ts'
import type { Team } from './helpers.ts'
import { TEST_URL } from './server.ts'

const db = createDatabase(TEST_URL)
afterAll(() => db.pool.end())
let a: Team
let b: Team
beforeAll(async () => { a = await createTeam('Carla'); b = await createTeam('Dario') })

describe('importare clienti', () => {
  it('crea chi manca e ripetuta non crea doppioni', async () => {
    const clients = [{ name: 'Elena Prova', phone: '333 1234567', tags: ['online'], renewsOn: '2027-03-01' }, { name: 'Fabio Prova' }, { name: 'elena  prova' }]
    expect(await a.coach.ok('POST', '/api/v1/clients/import', { clients })).toEqual({ created: 2, skipped: 1 })
    expect(await a.coach.ok('POST', '/api/v1/clients/import', { clients })).toEqual({ created: 0, skipped: 3 })
    const list = await a.coach.ok('GET', '/api/v1/clients')
    expect(list.find((c: { name: string }) => c.name === 'Elena Prova')).toMatchObject({ tags: ['online'], renewsOn: '2027-03-01', joined: false })
    expect((await b.coach.ok('GET', '/api/v1/clients')).some((c: { name: string }) => c.name.includes('Prova'))).toBe(false)
  })
})

describe('blocchi pronti', () => {
  const slot = (exerciseId: string) => ({ id: 's', exerciseId, sets: 3, target: { min: 8, max: 10 }, load: '80', alternatives: [] })
  it('si salvano senza i carichi e non citano esercizi di altri', async () => {
    const [base] = await a.coach.ok('GET', '/api/v1/exercises')
    const own = await b.coach.ok('POST', '/api/v1/exercises', { name: 'Solo di Dario', muscle: 'petto', equipment: 'cavi', measure: 'reps', loaded: true, step: '2.5', loadNote: null, videoUrl: null })
    await a.coach.ok('POST', '/api/v1/blocks', { name: 'Superserie petto', blocks: [{ id: 'b', restSeconds: 90, slots: [slot(base.id)] }] })
    const [saved] = await a.coach.ok('GET', '/api/v1/blocks')
    expect(saved.name).toBe('Superserie petto')
    expect(saved.blocks[0].slots[0]).not.toHaveProperty('load')
    expect((await a.coach.call('POST', '/api/v1/blocks', { name: 'x', blocks: [{ id: 'b', restSeconds: 90, slots: [slot(own.id)] }] })).status).toBe(400)
  })
})

describe('recensioni', () => {
  const page = async () => (await a.coach.call('GET', '/c/carla-prova')).text
  it('è pubblica solo con la richiesta, il consenso e l\'approvazione, e il cliente la ritira quando vuole', async () => {
    const text = 'In tre mesi ho imparato lo squat. <b>Bravi</b>'
    expect((await a.trainee.call('PUT', '/api/v1/client/review', { text, shownName: 'Carla P.', consent: true })).status).toBe(404)
    await a.coach.ok('POST', `/api/v1/clients/${a.clientId}/review`)
    expect((await a.trainee.ok('GET', '/api/v1/client/state')).review).toEqual({ text: null, shownName: null, sent: false, published: false })
    expect((await a.trainee.call('PUT', '/api/v1/client/review', { text, shownName: 'Carla P.', consent: false })).status).toBe(400)
    expect((await a.coach.call('PATCH', `/api/v1/clients/${a.clientId}/review`, { published: true })).status).toBe(404)
    await a.trainee.ok('PUT', '/api/v1/client/review', { text, shownName: 'Carla P.', consent: true })
    expect((await a.coach.ok('GET', '/api/v1/today')).reviews).toHaveLength(1)

    await a.coach.ok('PUT', '/api/v1/profile', { page: { slug: 'carla-prova', published: true, headline: '', bio: '', city: '', online: true, services: [], privacyUrl: 'https://example.test/privacy' } })
    expect(await page()).not.toContain('tre mesi')
    await a.coach.ok('PATCH', `/api/v1/clients/${a.clientId}/review`, { published: true })
    expect(await page()).toContain('tre mesi')
    expect(await page()).not.toContain('<b>Bravi')
    expect((await a.coach.ok('GET', '/api/v1/today')).reviews).toHaveLength(0)

    // Un testo cambiato non resta pubblicato senza che il coach l'abbia riletto.
    await a.trainee.ok('PUT', '/api/v1/client/review', { text: 'Un testo diverso da prima', shownName: 'Carla P.', consent: true })
    expect(await page()).not.toContain('Un testo diverso')
    await a.coach.ok('PATCH', `/api/v1/clients/${a.clientId}/review`, { published: true })
    await a.coach.ok('POST', `/api/v1/clients/${a.clientId}/review`)
    expect(await page()).toContain('Un testo diverso')
    await a.trainee.ok('DELETE', '/api/v1/client/review')
    expect(await page()).not.toContain('Un testo diverso')
  })
})

describe('primi passi', () => {
  it('si ricavano da ciò che il coach ha già fatto', async () => {
    const { steps } = await b.coach.ok('GET', '/api/v1/today')
    expect(steps).toMatchObject({ published: true, invited: true })
    expect(steps.client).toBeTruthy()
  })
})
