import { describe, expect, it } from 'vitest'
import { MAX_EVENTS, participation, recurringDates } from '../src/group.ts'

describe('incontri di gruppo', () => {
  it('ripete giorni e ora per più settimane, a partire dalla prima data', () => {
    const dates = recurringDates(new Date(2026, 2, 23, 18, 30), [1, 4], 2).map(d => new Date(d))
    expect(dates.map(d => [d.getDate(), d.getDay(), d.getHours(), d.getMinutes()])).toEqual([[23, 1, 18, 30], [26, 4, 18, 30], [30, 1, 18, 30], [2, 4, 18, 30]])
  })
  it('la prima data c\'è sempre, anche se il suo giorno non è scelto', () => {
    expect(recurringDates(new Date(2026, 0, 6, 9), [], 3)).toHaveLength(3)
    expect(recurringDates(new Date(2026, 0, 6, 9), [0, 1, 2, 3, 4, 5, 6], 52)).toHaveLength(MAX_EVENTS)
  })
  it('un incontro senza appello non conta come assenza', () => {
    const mark = (present: boolean | null) => ({ clientId: 'a', eventId: String(present), answer: null, present })
    expect(participation([mark(true), mark(false), mark(null)]).get('a')).toEqual({ present: 1, marked: 2 })
  })
})
