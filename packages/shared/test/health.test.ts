import { describe, expect, it } from 'vitest'
import { HEALTH_BATCH, healthImportSchema, prepareHealthImport, sourceName } from '../src/index.ts'

const at = (day: number, hour = 8) => new Date(2026, 10, day, hour).getTime()
const session = (n: number) => ({ id: `s${n}`, kind: 'running', start: at(1) + n * 60_000, end: at(1) + (n + 30) * 60_000, source: 'com.strava' })

describe('importazione da Health Connect', () => {
  it('tiene l\'ultimo peso del giorno, arrotondato, e scarta i valori impossibili', () => {
    const [batch] = prepareHealthImport({ weights: [{ at: at(2, 21), kg: 71.004999 }, { at: at(2, 7), kg: 72 }, { at: at(3), kg: 0 }, { at: at(4), kg: Number.NaN }, { at: at(5), kg: 70.45 }], sessions: [] })
    expect(batch!.weights).toEqual([{ measuredOn: '2026-11-02', value: '71' }, { measuredOn: '2026-11-05', value: '70.45' }])
  })
  it('un tipo sconosciuto diventa "altro"; durate nulle o invertite si scartano', () => {
    const [batch] = prepareHealthImport({ weights: [], sessions: [{ ...session(1), kind: 'quidditch' }, { ...session(2), end: session(2).start }, { ...session(3), id: '' }] })
    expect(batch!.activities.map(a => a.kind)).toEqual(['other'])
  })
  it('divide lo storico lungo in blocchi validi senza perdere nulla', () => {
    const batches = prepareHealthImport({ weights: [{ at: at(2), kg: 70 }], sessions: Array.from({ length: HEALTH_BATCH * 2 + 1 }, (_, i) => session(i)) })
    expect(batches).toHaveLength(3)
    expect(batches.every(b => healthImportSchema.safeParse(b).success)).toBe(true)
    expect(new Set(batches.flatMap(b => b.activities.map(a => a.externalId))).size).toBe(HEALTH_BATCH * 2 + 1)
  })
  it('senza dati non c\'è nulla da inviare', () => expect(prepareHealthImport({ weights: [], sessions: [] })).toEqual([]))
  it('dà un nome alle app note', () => expect([sourceName('com.google.android.apps.fitness'), sourceName('it.sconosciuta')]).toEqual(['Google Fit', 'it.sconosciuta']))
})
