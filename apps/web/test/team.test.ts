import { newId } from '@buildup/shared'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase, withOrganization } from '../server/db/client.ts'
import { Person, content, createCoach, createTeam, setOperation, startOperation, sync } from './helpers.ts'
import type { Team } from './helpers.ts'
import { TEST_URL } from './server.ts'

const db = createDatabase(TEST_URL)
afterAll(() => db.pool.end())
let owner: Team
let colleague: Person
let colleagueId: string
let own: string
const orgOf = async (clientId: string) => (await db.execute<{ id: string }>(sql`select organization_id as id from client where id = ${clientId}`)).rows[0]!.id

async function hire(coach: Person, name: string) {
  const { code } = await coach.ok('POST', '/api/v1/team/invites', { name })
  const person = await Person.create(name)
  await person.ok('POST', '/api/v1/team/accept', { code })
  return { person, code, id: (await person.ok('GET', '/api/v1/me')).user.id as string }
}

beforeAll(async () => {
  owner = await createTeam('Titolare')
  const session = newId()
  await sync(owner.trainee, [startOperation(owner, session), setOperation(session, 0)])
  const hired = await hire(owner.coach, 'Carla')
  colleague = hired.person
  colleagueId = hired.id
  own = (await colleague.ok('POST', '/api/v1/clients', { name: 'Cliente di Carla' })).id
})

describe('collaboratori', () => {
  it('entra con un codice che vale una volta sola, e sa di non essere il titolare', async () => {
    const { person, code } = await hire(owner.coach, 'Dario')
    expect((await person.ok('GET', '/api/v1/me')).coach).toMatchObject({ role: 'coach', name: 'Studio Titolare' })
    const late = await Person.create('In ritardo')
    expect((await late.call('POST', '/api/v1/team/accept', { code })).status).toBe(404)
    expect((await late.call('POST', '/api/v1/team/lookup', { code })).status).toBe(404)
    expect((await late.ok('GET', '/api/v1/me')).coach).toBeNull()
  })

  it('chi ha già uno studio o è un cliente non può entrare, e l\'invito resta valido', async () => {
    const { code } = await owner.coach.ok('POST', '/api/v1/team/invites', { name: 'Elia' })
    expect((await owner.trainee.call('POST', '/api/v1/team/accept', { code })).status).toBe(409)
    expect((await (await createCoach('Altro')).call('POST', '/api/v1/team/accept', { code })).status).toBe(409)
    expect((await new Person('x').ok('POST', '/api/v1/team/lookup', { code }))).toEqual({ studio: 'Studio Titolare', name: 'Elia' })
  })

  it('vede solo i propri clienti, il titolare tutti', async () => {
    expect((await colleague.ok('GET', '/api/v1/clients')).map((c: any) => c.id)).toEqual([own])
    const all = await owner.coach.ok('GET', '/api/v1/clients')
    expect(all.map((c: any) => [c.id, c.coach]).sort()).toEqual([[own, 'Carla'], [owner.clientId, 'Titolare']].sort())
    for (const path of ['today', 'clients', 'programs', 'groups']) expect((await colleague.call('GET', `/api/v1/${path}`)).text).not.toMatch(/Cliente di Titolare/)
  })

  it('su un cliente di un collega ogni richiesta risponde come se non esistesse', async () => {
    const at = `/api/v1/clients/${owner.clientId}`
    const tries: [string, string, unknown?][] = [
      ['GET', at], ['PATCH', at, { name: 'Rubato' }], ['POST', `${at}/invite`], ['GET', `${at}/report`], ['PUT', `${at}/nutrition`, { kcal: 2000, protein: 1, carbs: 1, fat: 1, note: '' }],
      ['POST', `${at}/maxes`, { maxes: [{ exerciseId: 'base-squat-con-bilanciere', weightKg: '10', measuredOn: '2026-12-01' }] }],
      ['GET', `/api/v1/programs/${owner.programId}`], ['GET', `/api/v1/programs/${owner.programId}/pdf`], ['DELETE', `/api/v1/programs/${owner.programId}`],
      ['PUT', `/api/v1/programs/${owner.programId}/draft`, { baseRev: 2, draft: content('Rubata'), endsOn: null }],
      ['POST', '/api/v1/programs', { name: 'x', clientId: owner.clientId }], ['POST', '/api/v1/programs', { name: 'x', clientId: null, copyOf: owner.programId }],
    ]
    for (const [method, path, body] of tries) expect((await colleague.call(method, path, body)).status, `${method} ${path}`).toBe(404)
  })

  it('modelli ed esercizi sono dello studio', async () => {
    const template = await owner.coach.ok('POST', '/api/v1/programs', { name: 'Modello comune', clientId: null })
    expect((await colleague.ok('GET', '/api/v1/programs')).map((p: any) => p.id)).toContain(template.id)
    await colleague.ok('PUT', `/api/v1/programs/${template.id}/draft`, { baseRev: 1, draft: content('Modello comune'), endsOn: null })
    expect((await colleague.ok('GET', `/api/v1/programs/${template.id}/clients`)).map((c: any) => c.id)).toEqual([own])
    expect((await colleague.call('POST', `/api/v1/programs/${template.id}/apply`, { clientIds: [owner.clientId], publish: true })).status).toBe(404)
    expect((await colleague.ok('POST', `/api/v1/programs/${template.id}/apply`, { clientIds: [own], publish: true })).created).toBe(1)
  })

  it('richieste, numeri, marchio, squadra e pagamento restano al titolare', async () => {
    for (const [method, path, body] of [['GET', 'leads'], ['POST', 'leads', { name: 'x' }], ['GET', 'numbers'], ['GET', 'team'], ['POST', 'team/invites', { name: 'x' }], ['DELETE', `team/${colleagueId}`],
      ['PUT', 'profile', {}], ['POST', 'billing/checkout', {}], ['DELETE', `clients/${own}`]] as const) expect((await colleague.call(method, `/api/v1/${path}`, body)).status, path).toBe(403)
    expect((await colleague.call('PATCH', `/api/v1/clients/${own}`, { coachId: colleagueId })).status).toBe(403)
    const file = await colleague.ok('GET', '/api/v1/account/export')
    expect(file).toEqual({ account: expect.anything(), role: 'coach' })
  })

  it('la barriera è anche nel database, per ogni tabella che riguarda un cliente', async () => {
    const org = await orgOf(owner.clientId)
    const { rows: tables } = await db.execute<{ t: string }>(sql`select table_name as t from information_schema.columns where table_schema = 'public' and column_name = 'client_id'`)
    const { rows: guarded } = await db.execute<{ t: string }>(sql`select tablename as t from pg_policies where permissive = 'RESTRICTIVE'`)
    expect(tables.map(x => x.t).filter(t => !guarded.some(g => g.t === t)), 'tabelle senza la regola dei collaboratori').toEqual([])
    await withOrganization(db, org, async (tx) => {
      for (const { t } of tables) {
        const { rows } = await tx.execute<{ n: number }>(sql`select count(*)::int as n from ${sql.identifier(t)} where client_id = ${owner.clientId}`)
        expect(rows[0]!.n, t).toBe(0)
      }
      expect((await tx.execute<{ n: number }>(sql`select count(*)::int as n from client`)).rows[0]!.n).toBe(1)
    }, colleagueId)
    await expect(withOrganization(db, org, tx => tx.execute(sql`update client set coach_id = 'altro' where id = ${own}`), colleagueId)).rejects.toThrow()
    await expect(withOrganization(db, org, tx => tx.execute(sql`insert into program (organization_id, client_id, name, draft) values (${org}, ${owner.clientId}, 'x', '{}')`), colleagueId)).rejects.toThrow()
  })

  it('dei colleghi il database mostra solo nome ed email, mai di altri studi', async () => {
    const other = await createCoach('Estranea')
    await withOrganization(db, await orgOf(owner.clientId), async (tx) => {
      const { rows } = await tx.execute<{ email: string }>(sql`select email from "user"`)
      expect(rows.map(r => r.email)).toContain(colleague.email)
      expect(rows.map(r => r.email)).not.toContain(other.email)
      expect(rows.map(r => r.email)).not.toContain(owner.trainee.email)
    })
    await expect(withOrganization(db, await orgOf(owner.clientId), tx => tx.execute(sql`select * from session`))).rejects.toThrow()
  })

  it('il titolare affida un cliente, e chi lo seguiva non lo vede più', async () => {
    const moved = (await colleague.ok('POST', '/api/v1/clients', { name: 'Da spostare' })).id
    const group = (await colleague.ok('POST', '/api/v1/groups', { name: 'Gruppo di Carla' })).id
    await colleague.ok('PUT', `/api/v1/groups/${group}/members`, { clientIds: [moved, own] })
    const { user } = await owner.coach.ok('GET', '/api/v1/me')
    await owner.coach.ok('PATCH', `/api/v1/clients/${moved}`, { coachId: user.id })
    expect((await colleague.call('GET', `/api/v1/clients/${moved}`)).status).toBe(404)
    expect((await owner.coach.ok('GET', `/api/v1/groups/${group}`)).members.map((m: any) => m.id)).toEqual([own])
    expect((await owner.coach.call('PATCH', `/api/v1/clients/${moved}`, { coachId: 'nessuno' })).status).toBe(404)
  })

  it('senza piano Studio i collaboratori leggono e non modificano, il titolare continua', async () => {
    const team = await createTeam('Ridotto')
    const { person } = await hire(team.coach, 'Fabio')
    await db.execute(sql`update organization set subscription_status = 'active', plan = 'pro' where id = ${await orgOf(team.clientId)}`)
    expect((await person.call('GET', '/api/v1/clients')).status).toBe(200)
    expect((await person.call('POST', '/api/v1/clients', { name: 'x' })).status).toBe(402)
    expect((await team.coach.call('POST', '/api/v1/team/invites', { name: 'x' })).status).toBe(402)
    expect((await team.coach.call('POST', '/api/v1/clients', { name: 'x' })).status).toBe(200)
  })

  it('chi lascia lo studio perde l\'accesso subito e i suoi clienti passano al titolare', async () => {
    const team = await createTeam('Uscite')
    const [removed, leaves] = [await hire(team.coach, 'Gaia'), await hire(team.coach, 'Ivo')]
    const mine = await Promise.all([removed, leaves].map(async h => (await h.person.ok('POST', '/api/v1/clients', { name: `Cliente di ${h.person.name}` })).id))
    await team.coach.ok('DELETE', `/api/v1/team/${removed.id}`)
    expect((await removed.person.call('GET', '/api/v1/clients')).status).toBe(403)
    expect((await leaves.person.call('DELETE', '/api/v1/account', { password: 'una-password-lunga' })).status).toBe(200)
    expect((await team.coach.ok('GET', '/api/v1/clients')).filter((c: any) => c.coach === 'Uscite').map((c: any) => c.id).sort()).toEqual([...mine, team.clientId].sort())
    expect((await team.coach.ok('GET', '/api/v1/team')).members).toHaveLength(1)
    const { user } = await team.coach.ok('GET', '/api/v1/me')
    expect((await team.coach.call('DELETE', `/api/v1/team/${user.id}`)).status).toBe(404)
  })
})

describe('gruppi', () => {
  let group: string
  const soon = Date.now() + 3 * 86_400_000
  const read = () => owner.coach.ok('GET', `/api/v1/groups/${group}`)
  beforeAll(async () => {
    group = (await owner.coach.ok('POST', '/api/v1/groups', { name: 'Preparazione estate' })).id
    await owner.coach.ok('PUT', `/api/v1/groups/${group}/members`, { clientIds: [owner.clientId] })
    await owner.coach.ok('POST', `/api/v1/groups/${group}/events`, { title: 'Sala 2', minutes: 60, place: 'Palestra', dates: [soon, soon + 7 * 86_400_000, soon + 14 * 86_400_000] })
  })

  it('il cliente vede i suoi incontri, risponde, e il coach lo legge', async () => {
    const { events } = await owner.trainee.ok('GET', '/api/v1/client/state')
    expect(events.map((e: any) => [e.group, e.title, e.startsAt, e.answer])).toEqual([0, 7, 14].map(d => ['Preparazione estate', 'Sala 2', soon + d * 86_400_000, null]))
    await owner.trainee.ok('PUT', `/api/v1/client/events/${events[0].id}`, { answer: 'yes' })
    await owner.trainee.ok('PUT', `/api/v1/client/events/${events[0].id}`, { answer: 'no' })
    expect((await read()).events[0].marks).toEqual([{ eventId: events[0].id, clientId: owner.clientId, answer: 'no', present: null }])
    const [listed] = (await owner.coach.ok('GET', '/api/v1/groups')).filter((g: any) => g.id === group)
    expect([listed.members.length, listed.next.startsAt, listed.marked]).toEqual([1, soon, 0])
  })

  it('l\'appello conta le presenze e non cancella la risposta', async () => {
    const { events: [first] } = await read()
    await owner.coach.ok('PUT', `/api/v1/events/${first.id}/attendance`, { present: { [owner.clientId]: true } })
    expect((await read()).members[0]).toMatchObject({ present: 1, marked: 1, workouts: 0 })
    expect((await read()).events[0].marks[0]).toMatchObject({ answer: 'no', present: true })
    await owner.coach.ok('PUT', `/api/v1/events/${first.id}/attendance`, { present: { [owner.clientId]: null } })
    expect((await read()).members[0]).toMatchObject({ present: 0, marked: 0 })
    expect((await owner.coach.call('PUT', `/api/v1/events/${first.id}/attendance`, { present: { [own]: true } })).status).toBe(404)
  })

  it('a incontro iniziato il cliente non cambia più la risposta', async () => {
    const { events: [first] } = await read()
    await owner.coach.ok('PATCH', `/api/v1/events/${first.id}`, { title: 'Sala 2', minutes: 60, place: 'Palestra', startsAt: Date.now() - 60_000 })
    expect((await owner.trainee.call('PUT', `/api/v1/client/events/${first.id}`, { answer: 'yes' })).status).toBe(409)
    expect((await owner.coach.ok('GET', '/api/v1/today')).events.map((e: any) => e.id)).toContain(first.id)
  })

  it('ripetere la stessa richiesta non raddoppia gli incontri', async () => {
    const again = await owner.coach.ok('POST', `/api/v1/groups/${group}/events`, { title: 'Sala 2', minutes: 60, place: 'Palestra', dates: [soon + 7 * 86_400_000] })
    expect(again.created).toBe(0)
  })

  it('si toglie un incontro, o anche i successivi della stessa serie', async () => {
    const { events } = await read()
    await owner.coach.ok('POST', `/api/v1/groups/${group}/events`, { minutes: 30, dates: [soon + 8 * 86_400_000] })
    await owner.coach.ok('DELETE', `/api/v1/events/${events[1].id}?next=1`)
    expect((await read()).events.map((e: any) => e.minutes)).toEqual([60, 30])
  })

  it('il modello del gruppo dice chi ha già la scheda', async () => {
    const template = await owner.coach.ok('POST', '/api/v1/programs', { name: 'Estate', clientId: null })
    await owner.coach.ok('PATCH', `/api/v1/groups/${group}`, { templateId: template.id })
    expect((await owner.coach.call('PATCH', `/api/v1/groups/${group}`, { templateId: owner.programId })).status).toBe(404)
    expect((await read()).members[0].hasProgram).toBe(false)
    await owner.coach.ok('PUT', `/api/v1/programs/${template.id}/draft`, { baseRev: 1, draft: content('Estate'), endsOn: null })
    await owner.coach.ok('POST', `/api/v1/programs/${template.id}/apply`, { clientIds: [owner.clientId], publish: true })
    expect(await read()).toMatchObject({ template: { name: 'Estate' }, members: [{ hasProgram: true }] })
  })

  it('un gruppo eliminato toglie il calendario, non le persone', async () => {
    await owner.coach.ok('DELETE', `/api/v1/groups/${group}`)
    expect((await owner.trainee.ok('GET', '/api/v1/client/state')).events).toEqual([])
    expect((await owner.coach.call('GET', `/api/v1/clients/${owner.clientId}`)).status).toBe(200)
  })
})
