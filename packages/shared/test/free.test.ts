import { describe, expect, it } from 'vitest'
import { addedBlock, canRemove, freeSnapshot, isFree, proposeLoads, withExercise, withoutSlot, withSets } from '../src/index.ts'
import type { DaySnapshot, Exercise } from '../src/index.ts'
import { starterPrograms } from '../src/library.ts'

const bench: Exercise = { id: 'panca', name: 'Panca', measure: 'reps', loaded: true, step: '2.5' }
const calf: Exercise = { id: 'calf', name: 'Calf', measure: 'reps', loaded: true, step: '5' }
const day: DaySnapshot = {
  day: { id: 'a', name: 'A', week: 1, estimatedMinutes: 10, blocks: [{ id: 'b1', restSeconds: 90, slots: [{ id: 's1', exerciseId: 'panca', sets: 3, target: { min: 6, max: 8 }, alternatives: [], progression: { step: '2.5', when: 'top' } }] }] },
  exercises: [bench],
}
const slot = (s: DaySnapshot, id: string) => s.day.blocks.flatMap(b => b.slots).find(x => x.id === id)

describe('fuori scheda', () => {
  it('una serie in più ricorda quante ne prevedeva la scheda e non scende sotto', () => {
    const more = withSets(day, 's1', 4, 3)
    expect(slot(more, 's1')).toMatchObject({ sets: 4, planned: 3 })
    expect(slot(withSets(more, 's1', 3, 3), 's1')).toMatchObject({ sets: 3, planned: 3 })
    expect(slot(withSets(more, 's1', 1, 0), 's1')!.sets).toBe(3)
    expect(slot(withSets(more, 's1', 3, 4), 's1')!.sets).toBe(4)
    expect(slot(day, 's1')!.sets).toBe(3)
  })

  it('un esercizio aggiunto due volte con lo stesso id resta uno, e si può togliere', () => {
    const block = addedBlock(calf)
    const more = withExercise(day, block, calf)
    expect(withExercise(more, block, calf)).toBe(more)
    expect(more.exercises.map(e => e.id)).toEqual(['panca', 'calf'])
    const added = block.slots[0]!.id
    expect(slot(more, added)!.added).toBe(true)
    expect(canRemove(more, added)).toBe(true)
    expect(canRemove(more, 's1')).toBe(false)
    expect(withoutSlot(more, added).day.blocks).toHaveLength(1)
    expect(withoutSlot(more, 's1')).toBe(more)
  })

  it('un allenamento libero non resta mai vuoto', () => {
    const free = freeSnapshot('Allenamento libero', [bench])
    expect(withoutSlot(free, free.day.blocks[0]!.slots[0]!.id).day.blocks).toHaveLength(1)
    expect(isFree({ id: 'x', programVersionId: 'x' })).toBe(true)
  })

  it('la serie in più, anche se leggera, non blocca l\'aumento proposto', () => {
    const sets = [8, 8, 8, 3].map((amount, setIndex) => ({ id: String(setIndex), slotId: 's1', exerciseId: 'panca', setIndex, weightKg: setIndex === 3 ? '40' : '60', amount, performedAt: 1, rev: 1 }))
    const session = { id: 'x', startedAt: 1, status: 'completed', snapshot: withSets(day, 's1', 4, 4), sets }
    expect(proposeLoads(session, [day.day])).toMatchObject([{ from: '60', to: '62.5' }])
    expect(proposeLoads({ ...session, sets: sets.slice(1) }, [day.day])).toEqual([])
  })

  it('le schede di partenza hanno id sempre nuovi', () => {
    expect(starterPrograms()[0]!.days[0]!.id).not.toBe(starterPrograms()[0]!.days[0]!.id)
  })
})
