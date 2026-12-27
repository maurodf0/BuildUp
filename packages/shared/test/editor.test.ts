import { describe, expect, it } from 'vitest'
import {
  addDay, addSlot, duplicateDay, duplicateWeek, fillLoads, raiseLoads, formatEffort, groupSlots, insertBlocks, moveDay, moveSlots, nudgeSlots, parseEffort, parseQuickAdd, parseRest, parseTarget, pickBlocks,
  removeDay, removeSlots, removeWeek, setsByMuscle, ungroupSlots, updateRest, updateSlots, weekCount,
} from '../src/index.ts'
import type { Day } from '../src/index.ts'

const day = (id: string, week: number, ...blocks: string[]): Day => ({
  id, name: id, week, estimatedMinutes: 1,
  blocks: blocks.map(b => ({ id: `b${b}`, restSeconds: 60, slots: [...b].map(s => ({ id: s, exerciseId: `ex-${s}`, sets: 3, target: { min: 8, max: 10 }, alternatives: [] })) })),
})
const shape = (days: Day[]) => days.map(d => d.blocks.map(b => b.slots.map(s => s.exerciseId.slice(3)).join('')).join(' '))
const start = () => [day('X', 1, 'a', 'b', 'cd'), day('Y', 1, 'e')]

describe('righe', () => {
  it('non modifica mai i giorni di partenza', () => {
    const days = start()
    const copy = structuredClone(days)
    removeSlots(updateRest(updateSlots(groupSlots(days, ['a', 'b']), ['a'], { sets: 9 }), ['a'], 5), ['c'])
    expect(days).toEqual(copy)
  })
  it('aggiunge sotto la riga indicata ereditandone i valori', () => {
    const days = updateSlots(start(), ['a'], { sets: 5, target: { min: 3, max: 3 }, rir: 1 })
    const added = addSlot(days, 'X', 'ex-z', 'a')
    expect(shape(added.days)[0]).toBe('a z b cd')
    expect(added.days[0]!.blocks[1]!.slots[0]).toMatchObject({ id: added.slotId, sets: 5, target: { min: 3, max: 3 }, rir: 1 })
  })
  it('sposta tra giorni, anche una sola riga di una superserie', () => {
    expect(shape(moveSlots(start(), ['a'], 'Y', 'be'))).toEqual(['b cd', 'a e'])
    expect(shape(moveSlots(start(), ['d'], 'X', 'ba'))).toEqual(['d a b c', 'e'])
    expect(shape(moveSlots(start(), ['a', 'c', 'd'], 'Y', null))).toEqual(['b', 'e a cd'])
    expect(shape(moveSlots(start(), ['a'], 'X', 'ba'))).toEqual(['a b cd', 'e'])
    expect(shape(moveSlots(start(), ['c', 'd'], 'X', 'bcd'))).toEqual(['a b cd', 'e'])
  })
  it('gli id restano unici dopo ogni spostamento', () => {
    const ids = moveSlots(start(), ['d'], 'Y', null).flatMap(d => d.blocks).map(b => b.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('su e giù da tastiera', () => {
    expect(shape(nudgeSlots(start(), ['b'], -1))[0]).toBe('b a cd')
    expect(shape(nudgeSlots(start(), ['a'], 1))[0]).toBe('b a cd')
    expect(shape(nudgeSlots(start(), ['b'], 1))[0]).toBe('a cd b')
    expect(shape(nudgeSlots(start(), ['c'], 1))[0]).toBe('a b dc')
    expect(shape(nudgeSlots(start(), ['c', 'd'], -1))[0]).toBe('a cd b')
    expect(shape(nudgeSlots(start(), ['a'], -1))[0]).toBe('a b cd')
  })
  it('superserie: unisce e separa', () => {
    expect(shape(groupSlots(start(), ['b']))[0]).toBe('ab cd')
    expect(shape(groupSlots(start(), ['a', 'b', 'c']))[0]).toBe('abcd')
    expect(shape(groupSlots(start(), ['a']))[0]).toBe('a b cd')
    expect(shape(ungroupSlots(start(), ['c']))[0]).toBe('a b c d')
  })
  it('copia e incolla con id nuovi', () => {
    const days = start()
    const pasted = insertBlocks(days, pickBlocks(days, ['a', 'd']), 'Y', 'e')
    expect(shape(pasted.days)).toEqual(['a b cd', 'e a d'])
    expect(pasted.slotIds).toEqual(pasted.days[1]!.blocks.slice(1).flatMap(b => b.slots).map(s => s.id))
    expect(pasted.slotIds).not.toContain('a')
  })
  it('elimina i blocchi rimasti vuoti e svuota un campo', () => {
    expect(shape(removeSlots(start(), ['a', 'c']))[0]).toBe('b d')
    expect(updateSlots(updateSlots(start(), ['a'], { rir: 2 }), ['a'], { rir: undefined })[0]!.blocks[0]!.slots[0]!.rir).toBeUndefined()
  })
})

describe('giorni e settimane', () => {
  it('duplica una settimana spostando le successive', () => {
    const days = duplicateWeek([day('X', 1, 'a'), day('Z', 2, 'z')], 1)
    expect(days.map(d => [d.week, d.name])).toEqual([[1, 'X'], [2, 'X'], [3, 'Z']])
    expect(new Set(days.map(d => d.id)).size).toBe(3)
    expect(new Set(days.flatMap(d => d.blocks).flatMap(b => b.slots).map(s => s.id)).size).toBe(3)
  })
  it('togliere una settimana non lascia buchi', () => {
    const days = [day('X', 1), day('Y', 2), day('Z', 3)]
    expect(removeWeek(days, 2).map(d => [d.name, d.week])).toEqual([['X', 1], ['Z', 2]])
    expect(removeDay(days, 'X').map(d => d.week)).toEqual([1, 2])
  })
  it('aggiunge, duplica e riordina i giorni nella loro settimana', () => {
    const days = addDay([day('X', 1), day('Z', 2)], 1)
    expect(days.map(d => d.name)).toEqual(['X', 'Giorno 2', 'Z'])
    expect(duplicateDay(days, 'X').map(d => d.name)).toEqual(['X', 'X (copia)', 'Giorno 2', 'Z'])
    expect(moveDay(days, 'Z', -1).map(d => d.name)).toEqual(['X', 'Giorno 2', 'Z'])
    expect(moveDay(days, 'X', 1).map(d => d.name)).toEqual(['Giorno 2', 'X', 'Z'])
    expect(weekCount(days)).toBe(2)
  })
  it('conta le serie per muscolo', () => {
    expect(setsByMuscle(start(), id => id === 'ex-a' ? 'petto' : 'schiena')).toEqual([['schiena', 12], ['petto', 3]])
  })
})

describe('celle', () => {
  it.each([['8-10', { min: 8, max: 10 }], ['8', { min: 8, max: 8 }], [' 8 – 10 ', { min: 8, max: 10 }], ['10-8', null], ['0', null], ['x', null], ['', null]])('ripetizioni "%s"', (text, value) => expect(parseTarget(text)).toEqual(value))
  it.each([['90', 90], ['1:30', 90], ['1\'30', 90], ['2\'', 120], ['2', 120], ['0', 0], ['90s', 90], ['1:75', null], ['2000', null], ['x', null]])('recupero "%s"', (text, value) => expect(parseRest(text)).toBe(value))
  it.each([['2', 'rir', { rir: 2 }], ['8,5', 'rpe', { rpe: 8.5 }], ['RPE 8', 'rir', { rpe: 8 }], ['@9', 'rir', { rpe: 9 }], ['rir 0', 'rpe', { rir: 0 }], ['2.5', 'rir', null], ['11', 'rpe', null]] as const)('sforzo "%s" in %s', (text, unit, value) => expect(parseEffort(text, unit)).toEqual(value))
  it('scrive lo sforzo con la virgola', () => expect(formatEffort({ rpe: 8.5 }, 'it-IT')).toBe('RPE 8,5'))
  it('aggiunta rapida', () => {
    expect(parseQuickAdd('panca piana 4x8-10 82,5')).toEqual({ query: 'panca piana', patch: { sets: 4, target: { min: 8, max: 10 }, load: '82.5' } })
    expect(parseQuickAdd('squat 5 x 5')).toEqual({ query: 'squat', patch: { sets: 5, target: { min: 5, max: 5 } } })
    expect(parseQuickAdd('pressa a 45 gradi')).toEqual({ query: 'pressa a 45 gradi', patch: {} })
  })
})

it('carichi: si riempiono solo i vuoti, e la settimana dopo si aumentano del passo', () => {
  let days = addDay([], 1)
  days = addSlot(days, days[0]!.id, 'panca', undefined, { load: '80' }).days
  days = addSlot(days, days[0]!.id, 'curl').days
  days = addSlot(days, days[0]!.id, 'plank').days
  const loads = (d: typeof days, week: number) => d.filter(x => x.week === week).flatMap(x => x.blocks).map(b => b.slots[0]!.load)
  days = fillLoads(days, 1, id => ({ panca: '70', curl: '12.5' } as Record<string, string>)[id])
  expect(loads(days, 1)).toEqual(['80', '12.5', undefined])
  days = raiseLoads(duplicateWeek(days, 1), 2, id => id === 'panca' ? '2.5' : '1')
  expect([loads(days, 1), loads(days, 2)]).toEqual([['80', '12.5', undefined], ['82.5', '13.5', undefined]])
})
