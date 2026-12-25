import type { ProgramContent, SyncOperation } from '@buildup/shared'
import { newId } from '@buildup/shared'
import { PORT } from './server.ts'

export const BASE = `http://localhost:${PORT}`
export interface Reply { status: number, body: any, text: string }

export class Person {
  token = ''
  constructor(readonly name: string) {}
  readonly ip = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`
  readonly email = `${newId()}@example.test`

  async call(method: string, path: string, body?: unknown): Promise<Reply> {
    const response = await fetch(BASE + path, {
      method, headers: { 'content-type': 'application/json', 'origin': BASE, 'x-forwarded-for': this.ip, ...(this.token ? { authorization: `Bearer ${this.token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    this.token = response.headers.get('set-auth-token') ?? this.token
    let json: any
    try { json = JSON.parse(text) }
    catch { json = text }
    return { status: response.status, body: json, text }
  }

  async ok(method: string, path: string, body?: unknown): Promise<any> {
    const reply = await this.call(method, path, body)
    if (reply.status !== 200) throw new Error(`${method} ${path}: ${reply.status} ${reply.text}`)
    return reply.body
  }

  static async create(name: string): Promise<Person> {
    const person = new Person(name)
    await person.ok('POST', '/api/auth/sign-up/email', { name, email: person.email, password: 'una-password-lunga' })
    return person
  }
}

export const content = (name = 'Forza'): ProgramContent => ({
  name, exercises: [],
  days: ['A', 'B'].map(id => ({
    id, name: `Giorno ${id}`, week: 1, estimatedMinutes: 1,
    blocks: [{ id: `${id}1`, restSeconds: 90, slots: [{ id: `${id}1a`, exerciseId: 'base-panca-piana-con-bilanciere', sets: 4, target: { min: 6, max: 8 }, alternatives: ['base-chest-press'] }] }],
  })),
})

export async function createCoach(name: string) {
  const coach = await Person.create(name)
  await coach.ok('POST', '/api/v1/setup', { name: `Studio ${name}` })
  return coach
}

/** Coach con un cliente attivo e una scheda pubblicata. */
export async function createTeam(name: string) {
  const coach = await createCoach(name)
  const { id: clientId } = await coach.ok('POST', '/api/v1/clients', { name: `Cliente di ${name}`, goal: `Obiettivo ${name}` })
  const { code } = await coach.ok('POST', `/api/v1/clients/${clientId}/invite`)
  const trainee = await Person.create(`Cliente di ${name}`)
  await trainee.ok('POST', '/api/v1/invites/accept', { code })
  const { id: programId } = await coach.ok('POST', '/api/v1/programs', { name: 'Forza', clientId })
  await coach.ok('PUT', `/api/v1/programs/${programId}/draft`, { baseRev: 1, draft: content(), endsOn: null })
  await coach.ok('POST', `/api/v1/programs/${programId}/publish`)
  const state = await trainee.ok('GET', '/api/v1/client/state')
  return { coach, trainee, clientId: clientId as string, programId: programId as string, code: code as string, program: state.program as { id: string, content: ProgramContent } }
}
export type Team = Awaited<ReturnType<typeof createTeam>>

export function startOperation(team: Pick<Team, 'program'>, sessionId = newId(), at = Date.now()): SyncOperation {
  const day = team.program.content.days[0]!
  return { kind: 'session.start', opId: newId(), entityId: sessionId, createdAt: at, payload: { programVersionId: team.program.id, startedAt: at, snapshot: { day, exercises: team.program.content.exercises } } }
}
export function setOperation(sessionId: string, setIndex: number, over: { entityId?: string, baseRev?: number, weightKg?: string | null, amount?: number } = {}): SyncOperation {
  const at = Date.now()
  return {
    kind: 'set.put', opId: newId(), entityId: over.entityId ?? newId(), createdAt: at, baseRev: over.baseRev ?? 0,
    payload: { sessionId, slotId: 'A1a', exerciseId: 'base-panca-piana-con-bilanciere', setIndex, weightKg: over.weightKg === undefined ? '12.5' : over.weightKg, amount: over.amount ?? 8, performedAt: at },
  }
}
export const sync = (person: Person, operations: SyncOperation[]) => person.ok('POST', '/api/v1/client/sync', { operations })
