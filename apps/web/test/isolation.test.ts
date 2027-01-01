import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { newId } from '@buildup/shared'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase, withOrganization } from '../server/db/client.ts'
import { createTeam, setOperation, startOperation, sync } from './helpers.ts'
import type { Team } from './helpers.ts'
import { TEST_URL } from './server.ts'

const db = createDatabase(TEST_URL)
afterAll(() => db.pool.end())
let a: Team
let b: Team
let ids: Record<string, string>

const TABLES = ['client', 'invite', 'program', 'program_version', 'workout_session', 'set_log', 'set_log_revision', 'sync_op', 'check_template', 'check', 'measurement', 'activity', 'nutrition_target', 'lead', 'page_visit', 'profile', 'photo', 'consent', 'client_package', 'daily_log', 'progression_decision', 'form_video', 'device', 'pain_report', 'skinfold', 'review', 'client_max', 'saved_block', 'path_template', 'client_path', 'client_goal', 'client_group', 'group_member', 'group_event', 'group_attendance', 'coach_invite', 'member', 'exercise', 'organization']
const orgOf = async (team: Team) => (await db.execute<{ id: string }>(sql`select organization_id as id from client where id = ${team.clientId}`)).rows[0]!.id
/** Fotografia di tutti i dati di un'organizzazione, per provare che nessuna richiesta li ha cambiati. */
async function fingerprint(team: Team) {
  const org = await orgOf(team)
  const rows = await Promise.all(TABLES.map(t => db.execute(sql`select to_jsonb(x) as row from ${sql.identifier(t)} x where ${t === 'organization' ? sql`id` : sql`organization_id`} = ${org} order by 1`)))
  return JSON.stringify(rows.map(r => r.rows))
}

beforeAll(async () => {
  a = await createTeam('Anna')
  b = await createTeam('Bruno')
  const template = await a.coach.ok('POST', '/api/v1/check-templates', { name: 'Segreto', questions: [{ id: 'q', label: 'Come va?', kind: 'text', required: true }] })
  const check = await a.coach.ok('POST', `/api/v1/clients/${a.clientId}/checks`, { templateId: template.id, dueOn: '2026-12-25', everyDays: null })
  const exercise = await a.coach.ok('POST', '/api/v1/exercises', { name: 'Esercizio segreto', muscle: 'petto', equipment: 'cavi', measure: 'reps', loaded: true, step: '2.5', loadNote: null, videoUrl: null })
  await a.trainee.ok('POST', '/api/v1/client/consents', { kind: 'health', granted: true, textVersion: '1' })
  await a.trainee.ok('PUT', '/api/v1/client/measurements', { id: newId(), kind: 'weight', value: '71.5', measuredOn: '2026-12-24' })
  await a.trainee.ok('POST', '/api/v1/client/consents', { kind: 'import', granted: true, textVersion: '1' })
  await a.trainee.ok('POST', '/api/v1/client/health', { weights: [], activities: [{ externalId: 'segreto', kind: 'running', startedAt: Date.UTC(2026, 10, 1), endedAt: Date.UTC(2026, 10, 1, 1), source: 'com.strava' }] })
  await a.coach.ok('PUT', `/api/v1/clients/${a.clientId}/nutrition`, { kcal: 2150, protein: 140, carbs: 240, fat: 70, note: 'segreto' })
  const session = newId()
  await sync(a.trainee, [startOperation(a, session), setOperation(session, 0)])
  const lead = await a.coach.ok('POST', '/api/v1/leads', { name: 'Interessata segreta', phone: '3331234567' })
  await a.coach.ok('PUT', '/api/v1/profile', { contact: { phone: '', email: '', instagram: '', website: '' } })
  await db.execute(sql`insert into page_visit (organization_id, day, source, count) values (${await orgOf(a)}, '2026-12-01', 'segreto', 3)`)
  const pack = await a.coach.ok('POST', `/api/v1/clients/${a.clientId}/packages`, { title: 'Pacchetto segreto', sessions: 10, price: '400', startsOn: '2026-12-01', endsOn: null })
  await a.trainee.ok('PUT', '/api/v1/client/daily', { items: [{ day: new Date().toISOString().slice(0, 10), kind: 'steps', value: 8123 }] })
  const org = await orgOf(a)
  const video = newId()
  await db.execute(sql`insert into form_video (id, organization_id, client_id, storage_key, exercise_id, exercise_name, uploaded_at) values (${video}, ${org}, ${a.clientId}, 'segreto', 'x', 'Segreto', now())`)
  await db.execute(sql`insert into device (token, organization_id, client_id, platform) values ('telefono-segreto-di-anna', ${org}, ${a.clientId}, 'android')`)
  const report = newId()
  await db.execute(sql`insert into pain_report (id, organization_id, client_id, exercise_name, area, level, note, at) values (${report}, ${org}, ${a.clientId}, 'Segreto', 'knee', 2, 'segreto', now())`)
  await a.coach.ok('PUT', `/api/v1/clients/${a.clientId}/folds`, { measuredOn: '2026-12-01', values: { chest: 71.5 } })
  await a.coach.ok('PATCH', `/api/v1/clients/${a.clientId}`, { limits: { areas: [{ area: 'knee', note: 'segreto' }], avoid: [] } })
  const { folds: [fold] } = await a.coach.ok('GET', `/api/v1/clients/${a.clientId}`)
  const block = await a.coach.ok('POST', '/api/v1/blocks', { name: 'Riscaldamento segreto', blocks: [{ id: 'b', restSeconds: 60, slots: [{ id: 's', exerciseId: exercise.id, sets: 2, target: { min: 10, max: 10 }, alternatives: [] }] }] })
  await a.coach.ok('POST', `/api/v1/clients/${a.clientId}/review`)
  await a.coach.ok('POST', `/api/v1/clients/${a.clientId}/maxes`, { maxes: [{ exerciseId: 'base-squat-con-bilanciere', weightKg: '71.5', measuredOn: '2026-12-01' }] })
  await a.trainee.ok('PUT', '/api/v1/client/review', { text: 'Recensione segreta di Anna', shownName: 'A.', consent: true })
  const group = await a.coach.ok('POST', '/api/v1/groups', { name: 'Gruppo segreto' })
  await a.coach.ok('PUT', `/api/v1/groups/${group.id}/members`, { clientIds: [a.clientId] })
  await a.coach.ok('POST', `/api/v1/groups/${group.id}/events`, { title: 'Incontro segreto', minutes: 60, place: 'Sala segreta', dates: [Date.now() + 86_400_000] })
  const { events: [event] } = await a.coach.ok('GET', `/api/v1/groups/${group.id}`)
  await a.trainee.ok('PUT', `/api/v1/client/events/${event.id}`, { answer: 'yes' })
  const coachInvite = await a.coach.ok('POST', '/api/v1/team/invites', { name: 'Collega segreto' })
  const { user } = await a.coach.ok('GET', '/api/v1/me')
  const path = await a.coach.ok('POST', '/api/v1/paths', { name: 'Percorso segreto', weeks: 4, content: { checks: [{ id: 'c', week: 1, templateId: template.id, everyWeeks: null }] } })
  await a.coach.ok('POST', `/api/v1/paths/${path.id}/assign`, { clientIds: [a.clientId], startsOn: new Date().toISOString().slice(0, 10) })
  const goal = await a.coach.ok('POST', `/api/v1/clients/${a.clientId}/goals`, { kind: 'lift', exerciseId: exercise.id, target: '71.5', startsOn: '2026-12-01', dueOn: '2030-01-01' })
  ids = { 'goal': goal.id, 'client/goals': goal.id, 'paths': path.id, 'groups': group.id, 'events': event.id, 'client/events': event.id, 'team/invites': coachInvite.id, 'team': user.id, 'blocks': block.id, 'pains': report, 'folds': fold.id, 'packages': pack.id, 'form-videos': video, 'client/videos': video, 'leads': lead.id, 'clients': a.clientId, 'programs': a.programId, 'check-templates': template.id, 'checks': check.id, 'client/checks': check.id, 'client/photos': newId(), 'exercises': exercise.id, 'videos': exercise.id }
})

/** Le rotte con un id si leggono dai file: una rotta nuova entra da sola nel test. */
const root = fileURLToPath(new URL('../server/api/v1', import.meta.url))
const routes = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts') && f.includes('[id]')).map((file) => {
  const [, path, method] = /^(.*)\.(get|post|put|patch|delete)\.ts$/.exec(file)!
  return { path: path!.replace(/\/index$/, ''), method: method!.toUpperCase() }
})
const bodies: Record<string, () => unknown> = {
  'PATCH leads/[id]': () => ({ state: 'lost' }),
  'PATCH clients/[id]': () => ({ name: 'Rubato' }),
  'POST clients/[id]/checks': () => ({ templateId: ids['check-templates'], dueOn: '2027-01-01', everyDays: null }),
  'PUT clients/[id]/nutrition': () => ({ kcal: 900, protein: 1, carbs: 1, fat: 1, note: 'Rubato' }),
  'POST clients/[id]/packages': () => ({ title: 'Rubato', sessions: 1, price: null, startsOn: '2027-01-01', endsOn: null }),
  'PATCH clients/[id]/review': () => ({ published: true }),
  'POST clients/[id]/increases': () => ({ accept: [], dismiss: [] }),
  'POST clients/[id]/stalls': () => ({ exerciseId: 'base-panca-piana-con-bilanciere', choice: 'keep' }),
  'POST clients/[id]/goals': () => ({ kind: 'weight', target: '50', startsOn: '2026-12-01', dueOn: '2030-01-01' }),
  'PUT paths/[id]': () => ({ name: 'Rubato', weeks: 1, content: {} }),
  'POST paths/[id]/assign': () => ({ clientIds: [b.clientId], startsOn: new Date().toISOString().slice(0, 10) }),
  'POST clients/[id]/maxes': () => ({ maxes: [{ exerciseId: 'base-squat-con-bilanciere', weightKg: '5', measuredOn: '2026-12-01' }] }),
  'POST clients/[id]/tests': () => ({ sessionId: newId(), slotId: 'x', accept: true }),
  'PUT packages/[id]': () => ({ title: 'Rubato', sessions: 1, price: null, startsOn: '2027-01-01', endsOn: null }),
  'POST packages/[id]/uses': () => ({ day: '2027-01-01' }),
  'PUT clients/[id]/folds': () => ({ measuredOn: '2026-12-01', values: { chest: 5 } }),
  'PATCH groups/[id]': () => ({ name: 'Rubato' }),
  'PUT groups/[id]/members': () => ({ clientIds: [b.clientId] }),
  'POST groups/[id]/events': () => ({ minutes: 60, dates: [Date.now() + 1000] }),
  'PATCH events/[id]': () => ({ startsAt: Date.now(), minutes: 5 }),
  'PUT events/[id]/attendance': () => ({ present: { [b.clientId]: true } }),
  'PUT client/events/[id]': () => ({ answer: 'no' }),
  'PATCH pains/[id]': () => ({ handled: true }),
  'POST programs/[id]/apply': () => ({ clientIds: [b.clientId], publish: false }),
  'POST form-videos/[id]/reply': () => ({ reply: 'Rubato' }),
  'PUT programs/[id]/draft': () => ({ baseRev: 2, draft: { name: 'Rubata', days: [] }, endsOn: null }),
  'PUT check-templates/[id]': () => ({ name: 'Rubato', questions: [{ id: 'q', label: 'x', kind: 'text', required: false }] }),
  'POST checks/[id]/reply': () => ({ reply: 'Rubato' }),
  'PATCH exercises/[id]': () => ({ name: 'Rubato' }),
  'POST client/checks/[id]': () => ({ answers: { q: { kind: 'text', value: 'Rubato' } } }),
}

describe('accettazione 7: un coach non raggiunge i dati di un altro', () => {
  it('trova tutte le rotte con un id', () => expect(routes.length).toBeGreaterThanOrEqual(66))

  it.each(routes)('$method $path', async ({ path, method }) => {
    const prefix = path.split('/[id]')[0]!
    expect(ids[prefix], `manca un id di prova per ${prefix}`).toBeTruthy()
    const url = `/api/v1/${path.replace('[id]', ids[prefix]!).replace('[goalId]', ids.goal!)}`
    const body = bodies[`${method} ${path}`]?.()
    const before = await fingerprint(a)
    const isClient = path.startsWith('client/')
    if (isClient) await b.trainee.ok('POST', '/api/v1/client/consents', { kind: 'health', granted: true, textVersion: '1' })
    const other = await (isClient ? b.trainee : b.coach).call(method, url, body)
    expect(other.status).toBe(404)
    expect(other.text).not.toMatch(/Anna|segreto|71\.5/i)
    // I video caricati si aprono da link, senza ruoli: vedi files.test.ts.
    if (prefix === 'videos') return
    const wrongRole = await (isClient ? b.coach : a.trainee).call(method, url, body)
    expect(wrongRole.status).toBe(403)
    expect(await fingerprint(a)).toBe(before)
  })

  it('gli elenchi non mescolano le organizzazioni', async () => {
    for (const path of ['today', 'clients', 'programs', 'exercises', 'check-templates', 'leads', 'numbers', 'profile', 'groups', 'team', 'adherence', 'paths']) {
      expect((await b.coach.call('GET', `/api/v1/${path}`)).text).not.toMatch(/Anna|segreto/i)
    }
    expect((await b.trainee.call('GET', '/api/v1/client/state')).text).not.toMatch(/Anna/)
    expect((await b.coach.call('GET', '/api/v1/account/export')).text).not.toMatch(/Anna|segreto/i)
  })

  it('non si copia una scheda altrui, né la si assegna a un cliente altrui', async () => {
    expect((await b.coach.call('POST', '/api/v1/programs', { name: 'x', clientId: null, copyOf: a.programId })).status).toBe(404)
    expect((await b.coach.call('POST', '/api/v1/programs', { name: 'x', clientId: a.clientId })).status).toBe(404)
  })

  it('un esercizio altrui non entra in una scheda pubblicata', async () => {
    const draft = structuredClone(b.program.content)
    draft.days[0]!.blocks[0]!.slots[0]!.exerciseId = ids.exercises!
    const { id } = await b.coach.ok('POST', '/api/v1/programs', { name: 'x', clientId: b.clientId })
    await b.coach.ok('PUT', `/api/v1/programs/${id}/draft`, { baseRev: 1, draft, endsOn: null })
    expect((await b.coach.call('POST', `/api/v1/programs/${id}/publish`)).status).toBe(422)
  })

  it('una scheda incollata non può citare un esercizio altrui, e se fallisce non lascia nulla', async () => {
    const before = await fingerprint(b)
    const days = structuredClone(b.program.content.days)
    days[0]!.blocks[0]!.slots[0]!.exerciseId = ids.exercises!
    const reply = await b.coach.call('POST', '/api/v1/programs', { name: 'x', clientId: null, days, newExercises: [{ id: 'nuovo:0', name: 'Nuovo', measure: 'reps' }] })
    expect(reply.status).toBe(422)
    expect(await fingerprint(b)).toBe(before)
  })

  it('un cliente non scrive nella sessione di un altro', async () => {
    const before = await fingerprint(a)
    const { rows: [mine] } = await db.execute<{ session_id: string, id: string }>(sql`select session_id, id from set_log where client_id = ${a.clientId}`)
    const { results } = await sync(b.trainee, [
      startOperation(a, mine!.session_id), startOperation(b, mine!.session_id),
      setOperation(mine!.session_id, 1), setOperation(mine!.session_id, 0, { entityId: mine!.id, baseRev: 1 }),
      { kind: 'set.delete', opId: newId(), entityId: mine!.id, createdAt: Date.now(), baseRev: 1, payload: { sessionId: mine!.session_id } },
      { kind: 'session.finish', opId: newId(), entityId: mine!.session_id, createdAt: Date.now(), payload: { endedAt: Date.now(), status: 'discarded' } },
    ])
    expect(results.map((r: any) => r.outcome.status)).toEqual(Array(6).fill('rejected'))
    expect(await fingerprint(a)).toBe(before)
  })

  it('senza accesso non si legge nulla', async () => {
    const { Person } = await import('./helpers.ts')
    for (const path of ['me', 'today', 'clients', `clients/${a.clientId}`, 'client/state', 'account/export']) expect((await new Person('x').call('GET', `/api/v1/${path}`)).status).toBe(401)
  })
})

describe('seconda barriera: PostgreSQL', () => {
  it('anche una query senza filtri vede solo la propria organizzazione', async () => {
    const [orgA, orgB] = [await orgOf(a), await orgOf(b)]
    await withOrganization(db, orgB, async (tx) => {
      for (const t of TABLES) {
        const column = t === 'organization' ? sql`id` : sql`organization_id`
        const { rows } = await tx.execute<{ n: number }>(sql`select count(*)::int as n from ${sql.identifier(t)} where ${column} = ${orgA}`)
        expect(rows[0]!.n, t).toBe(0)
      }
    })
    await expect(withOrganization(db, orgB, tx => tx.execute(sql`insert into program (organization_id, name, draft) values (${orgA}, 'x', '{}')`))).rejects.toThrow()
  })

  it('un riferimento incrociato è impossibile', async () => {
    const orgB = await orgOf(b)
    await expect(db.execute(sql`insert into program (organization_id, client_id, name, draft) values (${orgB}, ${a.clientId}, 'x', '{}')`)).rejects.toThrow()
  })
})
