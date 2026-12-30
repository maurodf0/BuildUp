import { newId } from '@buildup/shared'
import type { ProgramContent } from '@buildup/shared'
import { describe, expect, it } from 'vitest'
import { content, createTeam, setOperation, startOperation, sync } from './helpers.ts'
import type { Team } from './helpers.ts'

const BENCH = 'base-panca-piana-con-bilanciere'
const today = new Date().toISOString().slice(0, 10)
const slotOf = (c: ProgramContent, day = 0) => c.days[day]!.blocks[0]!.slots[0]!
async function publish(team: Team, edit: (draft: ProgramContent) => void) {
  const draft = content()
  edit(draft)
  const { draftRev: rev } = await team.coach.ok('GET', `/api/v1/programs/${team.programId}`)
  await team.coach.ok('PUT', `/api/v1/programs/${team.programId}/draft`, { baseRev: rev, draft, endsOn: null })
  await team.coach.ok('POST', `/api/v1/programs/${team.programId}/publish`)
}
const state = async (team: Team) => (await team.trainee.ok('GET', '/api/v1/client/state'))
const max = (weightKg: string) => ({ maxes: [{ exerciseId: BENCH, weightKg, measuredOn: today }] })

describe('percentuali del massimale', () => {
  it('il cliente riceve i chili, e un massimale nuovo ricalcola la scheda in uso senza toccare la bozza', async () => {
    const team = await createTeam('Piero')
    await publish(team, (d) => { slotOf(d).percent = 80; slotOf(d, 1).load = '40' })
    expect(slotOf((await state(team)).program.content)).toMatchObject({ percent: 80 })
    expect(slotOf((await state(team)).program.content).load).toBeUndefined()

    expect(await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/maxes`, max('100'))).toEqual({ changed: 1 })
    const first = (await state(team)).program
    expect(slotOf(first.content)).toMatchObject({ percent: 80, load: '80' })
    expect(slotOf(first.content, 1).load).toBe('40')

    // Un allenamento già cominciato conserva i suoi carichi.
    const session = newId()
    team.program = first
    await sync(team.trainee, [startOperation(team, session)])
    const { draftRev } = await team.coach.ok('GET', `/api/v1/programs/${team.programId}`)
    const draft = content()
    slotOf(draft).percent = 90
    await team.coach.ok('PUT', `/api/v1/programs/${team.programId}/draft`, { baseRev: draftRev, draft, endsOn: null })
    expect(await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/maxes`, max('112.5'))).toEqual({ changed: 1 })
    const now = await state(team)
    expect(slotOf(now.program.content)).toMatchObject({ percent: 80, load: '90' })
    expect(slotOf({ days: [now.sessions[0].snapshot.day] } as any).load).toBe('80')
    expect(now.maxes).toEqual([expect.objectContaining({ exerciseId: BENCH, weightKg: '112.5', previous: '100', source: 'manual' })])
    const program = await team.coach.ok('GET', `/api/v1/programs/${team.programId}`)
    expect([slotOf(program.draft).percent, slotOf(program.draft).load, program.maxes[BENCH]]).toEqual([90, undefined, '112.5'])
    expect(await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/maxes`, max('112.5'))).toEqual({ changed: 0 })
  })

  it('un modello con le percentuali dà a ogni cliente i suoi chili', async () => {
    const team = await createTeam('Rita')
    const { id: other } = await team.coach.ok('POST', '/api/v1/clients', { name: 'Secondo', goal: '' })
    await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/maxes`, max('100'))
    await team.coach.ok('POST', `/api/v1/clients/${other}/maxes`, max('60'))
    const { id: template } = await team.coach.ok('POST', '/api/v1/programs', { name: 'Forza', clientId: null })
    const draft = content()
    for (const i of [0, 1]) slotOf(draft, i).percent = 75
    await team.coach.ok('PUT', `/api/v1/programs/${template}/draft`, { baseRev: 1, draft, endsOn: null })
    await team.coach.ok('POST', `/api/v1/programs/${template}/apply`, { clientIds: [team.clientId, other], publish: true })
    expect(slotOf((await state(team)).program.content).load).toBe('75')
    await team.coach.ok('POST', `/api/v1/clients/${other}/maxes`, max('80'))
    const { code } = await team.coach.ok('POST', `/api/v1/clients/${other}/invite`)
    const { Person } = await import('./helpers.ts')
    const second = await Person.create('Secondo')
    await second.ok('POST', '/api/v1/invites/accept', { code })
    expect(slotOf((await second.ok('GET', '/api/v1/client/state')).program.content).load).toBe('60')
  })

  it('rifiuta esercizi sconosciuti o senza carico; toglierne uno lascia i carichi pubblicati', async () => {
    const team = await createTeam('Lia')
    for (const exerciseId of ['inventato', 'base-plank']) {
      expect((await team.coach.call('POST', `/api/v1/clients/${team.clientId}/maxes`, { maxes: [{ exerciseId, weightKg: '10', measuredOn: today }] })).status).toBe(400)
    }
    await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/maxes`, max('100'))
    await publish(team, (d) => { slotOf(d).percent = 80 })
    await team.coach.ok('DELETE', `/api/v1/clients/${team.clientId}/maxes/${BENCH}`)
    const now = await state(team)
    expect(now.maxes).toEqual([])
    expect(slotOf(now.program.content).load).toBe('80')
  })
})

describe('test del massimale', () => {
  it('il coach conferma il risultato, e i carichi seguono', async () => {
    const team = await createTeam('Tea')
    await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/maxes`, max('100'))
    await publish(team, (d) => { Object.assign(slotOf(d), { test: 3, sets: 3, target: { min: 3, max: 3 } }); slotOf(d, 1).percent = 80 })
    team.program = (await state(team)).program
    const session = newId()
    await sync(team.trainee, [startOperation(team, session), setOperation(session, 0, { weightKg: '95', amount: 3 }), setOperation(session, 1, { weightKg: '100', amount: 3 }),
      { kind: 'session.finish', opId: newId(), entityId: session, createdAt: Date.now(), payload: { status: 'completed', endedAt: Date.now() } }])
    const { tests: [found] } = await team.coach.ok('GET', '/api/v1/today')
    expect(found).toMatchObject({ clientId: team.clientId, exerciseId: BENCH, from: '100', to: '110' })
    const confirm = () => team.coach.ok('POST', `/api/v1/clients/${team.clientId}/tests`, { sessionId: found.sessionId, slotId: found.slotId, accept: true })
    expect(await confirm()).toEqual({ changed: 1 })
    expect(await confirm()).toEqual({ changed: 0 })
    const now = await state(team)
    expect(slotOf(now.program.content, 1).load).toBe('87.5')
    expect(now.maxes).toEqual([expect.objectContaining({ weightKg: '110', previous: '100', source: 'test' })])
    expect((await team.coach.ok('GET', '/api/v1/today')).tests).toEqual([])
  })
  it('scartarlo non cambia nulla e non lo ripropone', async () => {
    const team = await createTeam('Ugo')
    await publish(team, (d) => { Object.assign(slotOf(d), { test: 1, sets: 3, target: { min: 1, max: 1 } }) })
    team.program = (await state(team)).program
    const session = newId()
    await sync(team.trainee, [startOperation(team, session), setOperation(session, 0, { weightKg: '90', amount: 1 }),
      { kind: 'session.finish', opId: newId(), entityId: session, createdAt: Date.now(), payload: { status: 'completed', endedAt: Date.now() } }])
    const { tests: [found] } = await team.coach.ok('GET', `/api/v1/clients/${team.clientId}`)
    expect(found).toMatchObject({ from: null, to: '90' })
    await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/tests`, { sessionId: found.sessionId, slotId: found.slotId, accept: false })
    const after = await team.coach.ok('GET', `/api/v1/clients/${team.clientId}`)
    expect([after.tests, after.maxes]).toEqual([[], []])
  })
})

describe('blocchi a tempo e obiettivi', () => {
  it('il tempo arriva al telefono, gli obiettivi per muscolo restano al coach', async () => {
    const team = await createTeam('Zoe')
    await publish(team, (d) => { d.days[0]!.blocks[0]!.timer = { kind: 'emom', every: 60 }; (d as any).volume = { petto: { min: 8, max: 12 } } })
    const now = await state(team)
    expect(now.program.content.days[0].blocks[0].timer).toEqual({ kind: 'emom', every: 60 })
    expect(JSON.stringify(now.program)).not.toContain('volume')
    expect((await team.coach.ok('GET', `/api/v1/programs/${team.programId}`)).draft.volume).toEqual({ petto: { min: 8, max: 12 } })
    const pdf = await team.coach.call('GET', `/api/v1/programs/${team.programId}/pdf`)
    expect([pdf.status, pdf.text.slice(0, 5)]).toEqual([200, '%PDF-'])
  })
})
