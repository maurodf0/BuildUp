import { expect, it } from 'vitest'
import { addDay, addSlot } from '../src/editor.ts'
import { readHandoff, writeHandoff } from '../src/handoff.ts'

it('scheda ed email passano dal sito al pannello intatte', () => {
  const days = addDay([], 1)
  const draft = { name: 'Più forza', exercises: [], days: addSlot(days, days[0]!.id, 'base-panca', undefined, { sets: 4, load: '12.5' }).days }
  expect(readHandoff(writeHandoff({ email: 'marta@example.test', draft }))).toEqual({ email: 'marta@example.test', draft })
  expect(writeHandoff({})).toBe('')
})
it.each(['', '#altro', '#sito=%%%', '#sito=bm9uLWpzb24', `#sito=${btoa('{"draft":{"name":""}}').replaceAll('=', '')}`])('un indirizzo alterato viene ignorato: %s', hash => expect(readHandoff(hash)).toBeNull())
