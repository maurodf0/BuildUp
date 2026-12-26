/**
 * Dati dimostrativi, creati passando dalle API vere: node scripts/seed.ts [indirizzo]
 * Solo su un server locale. Coach: coach@example.test, clienti: cliente1@example.test e seguenti.
 */
import { daySlots, newId } from '@buildup/shared'
import type { ProgramContent, SyncOperation } from '@buildup/shared'

const base = process.argv[2] ?? 'http://localhost:3000'
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('I dati dimostrativi si creano solo in locale')
const PASSWORD = 'dimostrazione'
const DAY = 86_400_000

function person(index: number) {
  let token = ''
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const response = await fetch(base + path, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'origin': base, 'x-forwarded-for': `10.9.0.${index}`, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    })
    token = response.headers.get('set-auth-token') ?? token
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`)
    return await response.json() as T
  }
  return call
}

const coach = person(1)
await coach('POST', '/api/auth/sign-up/email', { name: 'Marta Conti', email: 'coach@example.test', password: PASSWORD })
await coach('POST', '/api/v1/setup', { name: 'Marta Conti' })
const templates = await coach<{ id: string, name: string }[]>('GET', '/api/v1/programs')
const [check] = await coach<{ id: string }[]>('GET', '/api/v1/check-templates')

interface Person { name: string, goal: string, template: number, days: number[], join: boolean, ends?: number, check?: 'sent' | 'answered', active?: boolean }
const people: Person[] = [
  { name: 'Giulia Ferri', goal: 'Tornare a 80 kg di squat dopo la pausa', template: 1, days: [28, 25, 23, 21, 18, 16, 14, 11, 9, 7, 4, 2, 0], join: true, check: 'answered', active: true },
  { name: 'Davide Sala', goal: 'Prima trazione completa', template: 0, days: [20, 17, 15, 13, 10, 8, 6, 3, 1], join: true, ends: 4 },
  { name: 'Nadia Benali', goal: 'Forza generale, due sere a settimana', template: 0, days: [30, 26, 22, 19, 13], join: true, check: 'sent' },
  { name: 'Paolo Riva', goal: 'Preparazione alla stagione di sci', template: 1, days: [12, 9, 6, 5, 1], join: true, check: 'answered' },
  { name: 'Irene Costa', goal: '', template: 0, days: [], join: false },
]
for (const [index, p] of people.entries()) {
  const { id: clientId } = await coach<{ id: string }>('POST', '/api/v1/clients', { name: p.name, goal: p.goal })
  const template = templates[p.template]!
  const { id: programId } = await coach<{ id: string }>('POST', '/api/v1/programs', { name: template.name, clientId, copyOf: template.id })
  const program = await coach<{ draft: ProgramContent, draftRev: number }>('GET', `/api/v1/programs/${programId}`)
  const endsOn = p.ends === undefined ? null : new Date(Date.now() + p.ends * DAY).toISOString().slice(0, 10)
  await coach('PUT', `/api/v1/programs/${programId}/draft`, { baseRev: program.draftRev, draft: program.draft, endsOn })
  await coach('POST', `/api/v1/programs/${programId}/publish`)
  if (!p.join) continue
  if (index !== 2) await coach('PUT', `/api/v1/clients/${clientId}/nutrition`, { kcal: 2100, protein: 125, carbs: 245, fat: 69, note: 'Distribuisci le proteine nei pasti principali. Nei giorni di riposo resta uguale.' })
  const { code } = await coach<{ code: string }>('POST', `/api/v1/clients/${clientId}/invite`)
  const trainee = person(index + 2)
  await trainee('POST', '/api/auth/sign-up/email', { name: p.name, email: `cliente${index + 1}@example.test`, password: PASSWORD })
  await trainee('POST', '/api/v1/invites/accept', { code })
  const state = await trainee<{ program: { id: string, content: ProgramContent } }>('GET', '/api/v1/client/state')
  const { content, id: programVersionId } = state.program
  for (const [n, ago] of p.days.entries()) {
    const day = content.days[n % content.days.length]!
    const startedAt = ago === 0 ? Date.now() - 35 * 60_000 : new Date(Date.now() - ago * DAY).setHours(18, 10 + n, 0, 0)
    const sessionId = newId()
    const op = (kind: string, entityId: string, payload: unknown, extra = {}) => ({ kind, opId: newId(), entityId, createdAt: startedAt, payload, ...extra }) as SyncOperation
    const operations = [op('session.start', sessionId, { programVersionId, startedAt, snapshot: { day, exercises: content.exercises } })]
    const unfinished = p.active && ago === 0
    let at = startedAt
    for (const [i, slot] of daySlots(day).entries()) {
      const exercise = content.exercises.find(e => e.id === slot.exerciseId)!
      const start = ['60', '40', '20', '30', '10', '12.5'][i % 6]!
      const step = Number(exercise.step)
      const weight = Math.round((Number(start) + Math.floor(n / content.days.length) * step) / step) * step
      for (let setIndex = 0; setIndex < slot.sets; setIndex++) {
        if (unfinished && (i > 2 || (i === 2 && setIndex > 0))) break
        at += 150_000
        operations.push(op('set.put', newId(), {
          sessionId, slotId: slot.id, exerciseId: slot.exerciseId, setIndex, performedAt: at,
          weightKg: exercise.loaded ? String(weight) : null, amount: Math.max(slot.target.min, slot.target.max - setIndex),
        }, { baseRev: 0 }))
      }
    }
    if (n === 3) operations.push(op('session.note', sessionId, { slotId: daySlots(day)[0]!.id, text: 'Ultima serie più pesante del previsto' }))
    if (!unfinished) operations.push(op('session.finish', sessionId, { endedAt: at + 60_000, status: 'completed' }))
    const { results } = await trainee<{ results: { outcome: { status: string } }[] }>('POST', '/api/v1/client/sync', { operations })
    if (results.some(r => r.outcome.status !== 'applied')) throw new Error(JSON.stringify(results.find(r => r.outcome.status !== 'applied')))
  }
  if (p.check) {
    await coach('POST', `/api/v1/clients/${clientId}/checks`, { templateId: check!.id, dueOn: new Date().toISOString().slice(0, 10), everyDays: 7 })
    await trainee('POST', '/api/v1/client/consents', { kind: 'health', granted: true, textVersion: '1' })
    for (const [i, value] of ['64.2', '63.8', '63.9', '63.1', '62.7'].entries()) await trainee('PUT', '/api/v1/client/measurements', { id: newId(), kind: 'weight', value, measuredOn: new Date(Date.now() - (5 - i) * 7 * DAY).toISOString().slice(0, 10) })
  }
  if (p.check === 'answered') {
    const { checks } = await trainee<{ checks: { id: string, questions: { id: string, kind: string }[] }[] }>('GET', '/api/v1/client/state')
    const values: Record<string, unknown> = { weight: '62.5', scale: 7, number: '7.5', yesno: false, text: 'Settimana buona. Il venerdì faccio fatica a finire in un\'ora.' }
    await trainee('POST', `/api/v1/client/checks/${checks[0]!.id}`, { answers: Object.fromEntries(checks[0]!.questions.map(q => [q.id, { kind: q.kind, value: values[q.kind] }])) })
  }
}
console.log(`Pronto. Accedi con coach@example.test e password "${PASSWORD}"`)
