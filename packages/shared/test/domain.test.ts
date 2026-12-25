import { describe, expect, it } from 'vitest'
import {
  adjustTimer, buildSteps, compareBest, daySchema, formatClock, formatDecimal, nextDay, nextSetIndex, nextStep,
  parseDecimal, remainingSeconds, snapshotDay, stepDecimal, suggestSet,
} from '../src/index.ts'
import type { LoggedSet, ProgramContent, Slot } from '../src/index.ts'

const slot = (id: string, over: Partial<Slot> = {}): Slot =>
  ({ id, exerciseId: `ex-${id}`, sets: 3, target: { min: 8, max: 10 }, alternatives: [], ...over })
const logged = (slotId: string, setIndex: number, weightKg: string | null = '20', amount = 10): LoggedSet =>
  ({ id: `${slotId}${setIndex}`, slotId, exerciseId: `ex-${slotId}`, setIndex, weightKg, amount, performedAt: 1, rev: 1 })

describe('decimali', () => {
  it.each([
    ['12,5', '12.5'], ['12.5', '12.5'], ['12,50', '12.5'], [' 100 ', '100'], ['0,25', '0.25'],
    [',5', '0.5'], ['12,', '12'], ['007', '7'], ['0', '0'], ['9999,99', '9999.99'],
  ])('%s vale %s', (input, value) => expect(parseDecimal(input)).toEqual({ ok: true, value }))

  it.each([
    ['', 'empty'], [',', 'format'], ['1.250,5', 'format'], ['1.250', 'decimals'], ['-5', 'format'],
    ['1e3', 'format'], ['12 5', 'format'], ['10000', 'range'],
  ])('rifiuta "%s"', (input, reason) => expect(parseDecimal(input)).toEqual({ ok: false, reason }))

  it('somma senza errori di virgola mobile', () => {
    let v = '0'
    for (let i = 0; i < 30; i++) v = stepDecimal(v, '0.1', 1)
    expect(v).toBe('3')
    expect(stepDecimal('1', '2.5', -1)).toBe('0')
  })

  it('mostra il separatore della lingua', () => {
    expect(formatDecimal('12.5', 'it-IT')).toBe('12,5')
    expect(formatDecimal('1250', 'it-IT')).toBe('1250')
    expect(formatDecimal('12.5', 'en-GB')).toBe('12.5')
  })
})

describe('ordine delle serie', () => {
  const day = daySchema.parse({
    id: 'd', name: 'D', estimatedMinutes: 40, blocks: [
      { id: 'b1', restSeconds: 120, slots: [slot('a', { sets: 2 })] },
      { id: 'b2', restSeconds: 60, slots: [slot('b', { sets: 3 }), slot('c', { sets: 2 })] },
    ],
  })
  const steps = buildSteps(day)

  it('alterna gli esercizi della superserie e recupera a fine giro', () => {
    expect(steps.map(s => `${s.slotId}${s.setIndex}/${s.restSeconds}`))
      .toEqual(['a0/120', 'a1/120', 'b0/0', 'c0/60', 'b1/0', 'c1/60', 'b2/60'])
  })

  it('dopo una serie prosegue, poi torna a quelle saltate', () => {
    expect(nextStep(steps, [])?.slotId).toBe('a')
    expect(nextStep(steps, [logged('b', 0)], { slotId: 'b', setIndex: 0 })?.slotId).toBe('c')
    const allButFirst = steps.slice(1).map(s => logged(s.slotId, s.setIndex))
    expect(nextStep(steps, allButFirst, { slotId: 'b', setIndex: 2 })).toMatchObject({ slotId: 'a', setIndex: 0 })
    expect(nextStep(steps, steps.map(s => logged(s.slotId, s.setIndex)))).toBeUndefined()
  })

  it('riempie il buco lasciato da una serie eliminata', () => {
    expect(nextSetIndex(steps, [logged('b', 0), logged('b', 2)], 'b')).toBe(1)
  })
})

describe('valori proposti', () => {
  const previous = [logged('a', 0, '22.5', 10), logged('a', 1, '22.5', 9), logged('a', 2, '20', 8)]

  it('ripropone la stessa serie della volta prima', () => {
    expect(suggestSet(slot('a'), 2, [logged('a', 0, '22.5'), logged('a', 1, '22.5')], previous))
      .toEqual({ weightKg: '20', amount: 8 })
  })
  it('segue il carico cambiato oggi', () => {
    expect(suggestSet(slot('a'), 1, [logged('a', 0, '25')], previous)).toEqual({ weightKg: '25', amount: 9 })
  })
  it('il carico prescritto vince sulla volta prima', () => {
    expect(suggestSet(slot('a', { load: '30' }), 0, [], previous).weightKg).toBe('30')
    expect(suggestSet(slot('a', { load: '30' }), 1, [logged('a', 0, '27.5')], previous).weightKg).toBe('27.5')
  })
  it('senza storico non inventa un carico', () => {
    expect(suggestSet(slot('a'), 0, [], [])).toEqual({ weightKg: null, amount: 10 })
    expect(suggestSet(slot('a'), 1, [logged('a', 0, '15')], []).weightKg).toBe('15')
  })
})

describe('scheda', () => {
  const content: ProgramContent = {
    name: 'P',
    exercises: [{ id: 'ex-a', name: 'A', measure: 'reps', loaded: true, step: '2.5' }],
    days: ['x', 'y', 'z'].map(id => ({
      id, name: id, week: 1, estimatedMinutes: 30, blocks: [{ id: 'b', restSeconds: 60, slots: [slot('a')] }],
    })),
  }
  it('procede in sequenza e ricomincia', () => {
    expect(nextDay(content).id).toBe('x')
    expect(nextDay(content, 'x').id).toBe('y')
    expect(nextDay(content, 'z').id).toBe('x')
  })
  it('la copia della sessione non cambia con la scheda', () => {
    const copy = snapshotDay(content, 'x')
    content.days[0]!.blocks[0]!.slots[0]!.sets = 9
    expect(copy.day.blocks[0]!.slots[0]!.sets).toBe(3)
  })
})

describe('timer', () => {
  const timer = { sessionId: 's', endsAt: 100_000, durationSeconds: 90 }
  it('dipende solo dall\'orario di fine', () => {
    expect(remainingSeconds(timer, 10_000)).toBe(90)
    expect(remainingSeconds(timer, 99_001)).toBe(1)
    expect(remainingSeconds(timer, 500_000)).toBe(0)
  })
  it('si allunga e si accorcia senza andare sotto zero', () => {
    expect(adjustTimer(timer, 15, 10_000)).toMatchObject({ endsAt: 115_000, durationSeconds: 105 })
    expect(adjustTimer(timer, -15, 95_000).endsAt).toBe(95_000)
    expect(adjustTimer(timer, 15, 200_000).endsAt).toBe(215_000)
  })
  it('formatta', () => expect([formatClock(84), formatClock(5), formatClock(600)]).toEqual(['1:24', '0:05', '10:00']))
})

describe('confronto', () => {
  it('guarda prima il carico, poi le ripetizioni', () => {
    expect(compareBest([logged('a', 0, '25', 6)], [logged('a', 0, '22.5', 10)])).toEqual({ kind: 'weight', direction: 'up', difference: '2.5' })
    expect(compareBest([logged('a', 0, null, 40)], [logged('a', 0, null, 45)])).toEqual({ kind: 'amount', direction: 'down', difference: '5' })
    expect(compareBest([], [logged('a', 0)])).toBeUndefined()
  })
})
