import { generateKeyPairSync, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { ProgramContent } from '@buildup/shared'
import { newId } from '@buildup/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { content, createTeam, setOperation, startOperation, sync } from './helpers.ts'
import type { Team } from './helpers.ts'
import { startOwnServer } from './own-server.ts'
import type { OwnServer } from './own-server.ts'

const today = new Date().toISOString().slice(0, 10)
/** Pubblica con la regola "+2,5 kg quando tutte le serie arrivano a 8" e completa un allenamento. */
async function train(team: Team, amounts: number[], draft: ProgramContent = content()) {
  for (const d of draft.days) d.blocks[0]!.slots[0]!.progression ??= { step: '2.5', when: 'top' }
  const { draftRev: rev } = await team.coach.ok('GET', `/api/v1/programs/${team.programId}`)
  await team.coach.ok('PUT', `/api/v1/programs/${team.programId}/draft`, { baseRev: rev, draft, endsOn: null })
  await team.coach.ok('POST', `/api/v1/programs/${team.programId}/publish`)
  team.program = (await team.trainee.ok('GET', '/api/v1/client/state')).program
  const session = newId()
  const start = startOperation(team, session)
  await sync(team.trainee, [start, ...amounts.map((amount, i) => setOperation(session, i, { weightKg: '80', amount })),
    { kind: 'session.finish', opId: newId(), entityId: session, createdAt: Date.now(), payload: { status: 'completed', endedAt: Date.now() } }])
  return session
}

describe('progressione', () => {
  it('propone, il coach conferma, il cliente riceve il nuovo carico e la bozza non pubblicata resta bozza', async () => {
    const team = await createTeam('Sara')
    const session = await train(team, [8, 8, 8, 8])
    const read = () => team.coach.ok('GET', `/api/v1/clients/${team.clientId}`)
    expect((await read()).increases).toMatchObject([{ slotId: 'A1a', from: '80', to: '82.5', exercise: expect.stringContaining('Panca') }])
    expect((await team.coach.ok('GET', '/api/v1/today')).increases).toMatchObject([{ id: team.clientId, count: 1 }])
    // Il coach ha iniziato una modifica e non l'ha pubblicata.
    const before = await team.coach.ok('GET', `/api/v1/programs/${team.programId}`)
    const draft = structuredClone(before.draft)
    draft.days[1].name = 'Non ancora pronto'
    await team.coach.ok('PUT', `/api/v1/programs/${team.programId}/draft`, { baseRev: before.draftRev, draft, endsOn: null })
    const accept = [{ sessionId: session, slotId: 'A1a' }]
    expect(await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/increases`, { accept, dismiss: [] })).toEqual({ accepted: 1 })
    const { program, sessions } = await team.trainee.ok('GET', '/api/v1/client/state')
    expect(program.content.days[0].blocks[0].slots[0].load).toBe('82.5')
    expect(program.content.days[1].name).toBe('Giorno B')
    expect(sessions[0].snapshot.day.blocks[0].slots[0].load).toBeUndefined()
    const after = await team.coach.ok('GET', `/api/v1/programs/${team.programId}`)
    expect(after.draft.days[1].name).toBe('Non ancora pronto')
    expect(after.draft.days[0].blocks[0].slots[0].load).toBe('82.5')
    expect(after.publishedRev).not.toBe(after.draftRev)
    // Un secondo tocco non aumenta due volte.
    expect(await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/increases`, { accept, dismiss: [] })).toEqual({ accepted: 0 })
    expect((await read()).increases).toEqual([])
  })
  it('sotto l\'obiettivo tace, e una proposta scartata non torna', async () => {
    const team = await createTeam('Sara')
    await train(team, [8, 8, 8, 7])
    const read = async () => (await team.coach.ok('GET', `/api/v1/clients/${team.clientId}`)).increases
    expect(await read()).toEqual([])
    const session = await train(team, [8, 9, 8, 8])
    expect(await read()).toHaveLength(1)
    await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/increases`, { accept: [], dismiss: [{ sessionId: session, slotId: 'A1a' }] })
    expect(await read()).toEqual([])
    expect((await team.trainee.ok('GET', '/api/v1/client/state')).program.content.days[0].blocks[0].slots[0].load).toBeUndefined()
  })
})

describe('pacchetti', () => {
  it('sedute segnate insieme contano tutte, finite non si superano, il cliente non vede i pagamenti', async () => {
    const { coach, trainee, clientId } = await createTeam('Sara')
    const { id } = await coach.ok('POST', `/api/v1/clients/${clientId}/packages`, { title: '3 sedute', sessions: 3, price: '120.5', paid: '50', method: 'cash', startsOn: today, endsOn: null, note: 'Contanti segreti' })
    const use = (remove = false) => coach.call('POST', `/api/v1/packages/${id}/uses`, { day: today, remove })
    expect((await Promise.all([use(), use()])).map(r => r.status)).toEqual([200, 200])
    expect((await coach.ok('GET', '/api/v1/today')).packages).toMatchObject([{ id, left: 1, due: '70.5', state: 'ending' }])
    expect([(await use()).status, (await use()).status]).toEqual([200, 409])
    expect((await use(true)).body.uses).toHaveLength(2)
    const seen = await trainee.call('GET', '/api/v1/client/state')
    expect(seen.body.pack).toEqual({ title: '3 sedute', sessions: 3, uses: [today, today], endsOn: null })
    expect(seen.text).not.toMatch(/segreti|120\.5/)
    expect((await coach.call('POST', `/api/v1/clients/${clientId}/packages`, { title: 'x', sessions: 0, price: null, startsOn: today, endsOn: null })).status).toBe(400)
  })
})

describe('abitudini e calorie', () => {
  it('serve il consenso aggiornato, un valore scritto a mano vince, il ritiro toglie solo ciò che è importato', async () => {
    const { coach, trainee, clientId } = await createTeam('Sara')
    const put = (value: number, kind = 'steps') => trainee.call('PUT', '/api/v1/client/daily', { items: [{ day: today, kind, value }] })
    const pull = (daily: unknown[]) => trainee.call('POST', '/api/v1/client/health', { weights: [], activities: [], daily })
    const consent = (kind: string, textVersion: string) => trainee.ok('POST', '/api/v1/client/consents', { kind, granted: true, textVersion })
    expect((await put(9000)).status).toBe(403)
    await consent('health', '2027-01')
    await consent('import', '2026-12')
    expect((await pull([{ day: today, kind: 'burned', value: 2300 }])).status).toBe(403)
    expect((await pull([])).status).toBe(200)
    await consent('import', '2027-01')
    expect((await pull([{ day: today, kind: 'burned', value: 2300 }, { day: today, kind: 'steps', value: 7000 }])).status).toBe(200)
    expect((await put(9000)).status).toBe(200)
    expect((await put(9000, 'burned')).status).toBe(400)
    await pull([{ day: today, kind: 'steps', value: 7500 }, { day: today, kind: 'burned', value: 2400 }])
    await coach.ok('PATCH', `/api/v1/clients/${clientId}`, { habits: { steps: 8000, sleep: 450, water: null } })
    const state = await trainee.ok('GET', '/api/v1/client/state')
    expect(state.habits).toEqual({ steps: 8000, sleep: 450, water: null })
    expect(state.daily).toEqual(expect.arrayContaining([{ day: today, kind: 'steps', value: 9000 }, { day: today, kind: 'burned', value: 2400 }]))
    await trainee.ok('DELETE', '/api/v1/client/health')
    expect((await coach.ok('GET', `/api/v1/clients/${clientId}`)).daily).toEqual([{ day: today, kind: 'steps', value: 9000 }])
    const { consents } = await trainee.ok('GET', '/api/v1/account/export')
    expect(consents.filter((c: { kind: string }) => c.kind === 'import').map((c: { textVersion: string }) => c.textVersion).sort()).toEqual(['2026-12', '2027-01'])
  })
})

describe('PDF', () => {
  it('scheda e report sono veri PDF, anche senza dati e con nomi lunghi', async () => {
    const team = await createTeam('Zoë Łukasz')
    const get = async (path: string) => {
      const r = await fetch(`http://localhost:3199${path}`, { headers: { authorization: `Bearer ${team.coach.token}` } })
      expect(r.status).toBe(200)
      expect(r.headers.get('content-type')).toBe('application/pdf')
      const bytes = Buffer.from(await r.arrayBuffer())
      expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
      expect(bytes.subarray(-6).toString()).toContain('%%EOF')
      return bytes
    }
    await get(`/api/v1/clients/${team.clientId}/report`)
    await train(team, [8, 8, 8, 8])
    expect((await get(`/api/v1/programs/${team.programId}/pdf`)).length).toBeGreaterThan(5000)
    await get(`/api/v1/clients/${team.clientId}/report?days=84`)
  })
})

describe('notifiche', () => {
  const pushed: { token: string, notification: { title: string, body: string }, data: { open: string } }[] = []
  let gone = ''
  const google = createServer((request, response) => {
    let body = ''
    request.on('data', (c) => { body += c })
    request.on('end', () => {
      response.setHeader('content-type', 'application/json')
      if (request.url === '/token') return void response.end(JSON.stringify({ access_token: 'prova', expires_in: 3600 }))
      const { message } = JSON.parse(body)
      if (message.token === gone) return void response.writeHead(404).end('{"error":{"status":"NOT_FOUND"}}')
      pushed.push(message)
      response.end('{}')
    })
  })
  let server: OwnServer
  beforeAll(async () => {
    await new Promise<void>(resolve => google.listen(3195, resolve))
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
    server = await startOwnServer('push', 3196, { NUXT_FIREBASE_ENDPOINT: 'http://localhost:3195', NUXT_FIREBASE_KEY: JSON.stringify({ project_id: 'prova', client_email: 'x@example.test', private_key: privateKey, token_uri: 'http://localhost:3195/token' }) })
  })
  afterAll(async () => {
    await server?.stop()
    google.close()
  })

  it('arriva senza dati personali, dimentica i telefoni spariti e si può spegnere', async () => {
    const signUp = async (name: string) => {
      const call = server.person()
      await call('POST', '/api/auth/sign-up/email', { name, email: `${randomUUID()}@example.test`, password: 'una-password-lunga' })
      return call
    }
    const coach = await signUp('Marta')
    await coach('POST', '/api/v1/setup', { name: 'Marta' })
    const { id: clientId } = (await coach('POST', '/api/v1/clients', { name: 'Giulia' })).json()
    const { code } = (await coach('POST', `/api/v1/clients/${clientId}/invite`, {})).json()
    const giulia = await signUp('Giulia')
    await giulia('POST', '/api/v1/invites/accept', { code })
    gone = 'telefono-vecchio-non-esiste'
    for (const token of [gone, 'telefono-nuovo-di-giulia']) expect((await giulia('PUT', '/api/v1/client/device', { token, platform: 'android' })).status).toBe(200)
    expect((await giulia('GET', '/api/v1/client/state')).json().pushAvailable).toBe(true)
    const template = (await coach('POST', '/api/v1/check-templates', { name: 'Come va la schiena', questions: [{ id: 'q', label: 'Dolore?', kind: 'text', required: true }] })).json()
    const ask = () => coach('POST', `/api/v1/clients/${clientId}/checks`, { templateId: template.id, dueOn: today, everyDays: null })
    // I lavori partono dopo 20 secondi: qui si anticipano, per non far durare il test.
    const hurry = async () => {
      await server.db.query('update jobs.job set start_after = now() where name = \'notify\' and state = \'created\'')
      await expect.poll(async () => Number((await server.db.query('select count(*) from jobs.job where name = \'notify\' and state in (\'created\', \'active\', \'retry\')')).rows[0].count), { timeout: 15_000 }).toBe(0)
    }
    await ask()
    await hurry()
    expect(pushed).toEqual([expect.objectContaining({ token: 'telefono-nuovo-di-giulia', data: { open: '/check' } })])
    expect(JSON.stringify(pushed)).not.toMatch(/Marta|Giulia|schiena|Dolore/)
    expect((await server.db.query('select token from device')).rows).toEqual([{ token: 'telefono-nuovo-di-giulia' }])
    await giulia('PATCH', '/api/v1/client/settings', { notify: false })
    await ask()
    await hurry()
    expect(pushed).toHaveLength(1)
    // Lo stesso telefono passa a un altro account: i vecchi avvisi non lo raggiungono più.
    const other = await signUp('Luca')
    const { id: second } = (await coach('POST', '/api/v1/clients', { name: 'Luca' })).json()
    await other('POST', '/api/v1/invites/accept', { code: (await coach('POST', `/api/v1/clients/${second}/invite`, {})).json().code })
    await other('PUT', '/api/v1/client/device', { token: 'telefono-nuovo-di-giulia', platform: 'android' })
    expect((await server.db.query('select client_id from device')).rows).toEqual([{ client_id: second }])
  }, 60_000)
})
