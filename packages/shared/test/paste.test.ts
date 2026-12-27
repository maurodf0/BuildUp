import { describe, expect, it } from 'vitest'
import { baseExercises } from '../src/library.ts'
import { matchExercise, parsePaste, pasteToDays, programDraftSchema } from '../src/index.ts'

const known = (q: string) => matchExercise(baseExercises, q).sure
const rows = (text: string) => parsePaste(text, known).days.flatMap(d => d.rows)
const brief = (text: string) => rows(text).map(r => [r.query, r.sets, r.target.min, r.target.max, r.load, r.restSeconds])

describe('incolla la scheda: righe', () => {
  it.each([
    ['Panca piana 4x8-10 80kg rec 90', ['Panca piana', 4, 8, 10, '80', 90]],
    ['1) Squat con bilanciere - 5 x 5 @ 100 kg - recupero 3\'', ['Squat con bilanciere', 5, 5, 5, '100', 180]],
    ['• Lat machine 3×12 rec. 1\'30"', ['Lat machine', 3, 12, 12, undefined, 90]],
    ['Curl con manubri: 3 serie da 12 ripetizioni, 12,5 kg', ['Curl con manubri', 3, 12, 12, '12.5', undefined]],
    ['Leg press 4 sets of 10 reps rest 2 min', ['Leg press', 4, 10, 10, undefined, 120]],
    ['Pressa a 45 gradi 4x10 120', ['Pressa a 45 gradi', 4, 10, 10, '120', undefined]],
    ['Stacco 3x5 100kg', ['Stacco', 3, 5, 5, '100', undefined]],
    ['Croci ai cavi 3X15 60 sec', ['Croci ai cavi', 3, 15, 15, undefined, 60]],
  ])('%s', (text, expected) => expect(brief(text)).toEqual([expected]))

  it('secondi, cedimento, piramidali, percentuali, sforzo e tempo', () => {
    expect(rows('Plank 3x45"')[0]).toMatchObject({ sets: 3, target: { min: 45, max: 45 }, seconds: true })
    expect(rows('Trazioni 4xmax')[0]).toMatchObject({ sets: 4, note: 'A cedimento', assumed: false })
    expect(rows('Panca piana 12-10-8-6')[0]).toMatchObject({ sets: 4, target: { min: 6, max: 12 }, note: 'Ripetizioni: 12, 10, 8, 6' })
    expect(rows('Squat 4x6 75% 1RM tempo 3-1-1-0 RIR 2')[0]).toMatchObject({ query: 'Squat', note: '75% 1RM', tempo: '3-1-1-0', rir: 2 })
    expect(rows('Squat 4x6 @8')[0]).toMatchObject({ rpe: 8 })
    expect(rows('Rematore 3x10 (schiena neutra) note: scapole ferme')[0]!.note).toBe('scapole ferme. schiena neutra')
  })
  it('dati su più righe', () => {
    expect(brief('Panca piana con bilanciere\n4 serie x 8 rip\nCarico: 60 kg\nRecupero: 2 min\n\nLat machine\nSerie: 3\nRipetizioni: 10-12')).toEqual([
      ['Panca piana con bilanciere', 4, 8, 8, '60', 120], ['Lat machine', 3, 10, 12, undefined, undefined]])
    expect(rows('Lat machine\nSerie: 3\nRipetizioni: 10-12')[0]!.assumed).toBe(false)
  })
  it('ciò che manca è segnalato, ciò che non si capisce è elencato', () => {
    const p = parsePaste('Scheda forza inverno\nGiorno 1\nPanca piana con bilanciere\nRicordati di bere\nSquat 3x5', known)
    expect(p.days[0]!.rows.map(r => [r.query, r.assumed])).toEqual([['Panca piana con bilanciere', true], ['Squat', false]])
    expect(p.ignored).toEqual(['Ricordati di bere'])
  })
  it('testi vuoti, enormi o ostili non bloccano nulla', () => {
    expect(parsePaste('').days).toEqual([])
    const start = Date.now()
    parsePaste(`${'1-'.repeat(20_000)}\n${'a '.repeat(20_000)}\n${'9'.repeat(20_000)}\n${'(('.repeat(9000)}`, known)
    expect(Date.now() - start).toBeLessThan(3000)
    expect(rows('Panca 99x10').every(r => r.sets <= 20)).toBe(true)
  })
})

describe('incolla la scheda: struttura', () => {
  it('giorni, settimane e titolo', () => {
    const p = parsePaste('Forza base\nSettimana 1\nGIORNO A - Petto e tricipiti:\nPanca piana 4x8\nLunedì\nSquat 5x5\nPush\nDip 3x8\nSettimana 2 - Giorno A\nPanca piana 4x6', known)
    expect(p.title).toBe('Forza base')
    expect(p.days.map(d => [d.week, d.name, d.rows.length])).toEqual([[1, 'GIORNO A - Petto e tricipiti', 1], [1, 'Lunedì', 1], [1, 'Push', 1], [2, 'Giorno A', 1]])
  })
  it('superserie con lettere, con il più e con l\'intestazione', () => {
    const groups = (text: string) => rows(text).map(r => r.group)
    expect(groups('A1) Curl con manubri 3x10\nA2) French press 3x10\nB1) Plank 3x30s')).toEqual([1, 1, null])
    expect(rows('Curl con manubri + French press 3x12').map(r => [r.query, r.sets, r.target.max, r.group])).toEqual([['Curl con manubri', 3, 12, 1], ['French press', 3, 12, 1]])
    expect(groups('Superserie:\nCurl con manubri 3x10\nFrench press 3x10\n\nPlank 3x30s')).toEqual([1, 1, null])
  })
  it('tabella copiata da Excel, con e senza intestazione', () => {
    const table = 'Giorno A\t\t\t\t\t\nEsercizio\tSerie\tRipetizioni\tCarico\tRecupero\tNote\nPanca piana con bilanciere\t4\t8-10\t72,5\t2\'\tFermo al petto\nLat machine\t3\t12\t\t90\t\nGiorno B\t\t\t\t\t\nSquat\t5\t5\t100 kg\t3:00\t'
    const p = parsePaste(table, known)
    expect(p.days.map(d => d.name)).toEqual(['Giorno A', 'Giorno B'])
    expect(brief(table)).toEqual([['Panca piana con bilanciere', 4, 8, 10, '72.5', 120], ['Lat machine', 3, 12, 12, undefined, 90], ['Squat', 5, 5, 5, '100', 180]])
    expect(p.days[0]!.rows[0]!.note).toBe('Fermo al petto')
    expect(brief('Panca piana\t4\t8\t80\t90')).toEqual([['Panca piana', 4, 8, 8, '80', 90]])
    expect(brief('Panca piana\t4x8\t80')).toEqual([['Panca piana', 4, 8, 8, '80', undefined]])
    expect(brief('Esercizio;Serie x Rip;Kg\nSquat;4x6;90')).toEqual([['Squat', 4, 6, 6, '90', undefined]])
  })
})

describe('abbinamento con la libreria', () => {
  const m = (q: string) => { const r = matchExercise(baseExercises, q); return [r.best?.name, r.sure] }
  it('riconosce varianti e nomi inglesi, e dice quando non è sicuro', () => {
    expect(m('PANCA PIANA BILANCIERE')).toEqual(['Panca piana con bilanciere', true])
    expect(m('Rematore manubrio')).toEqual(['Rematore con manubrio', true])
    expect(m('Bench press barbell')).toEqual(['Panca piana con bilanciere', true])
    expect(m('Lateral raises')[0]).toBe('Alzate laterali')
    expect(m('panca piana')).toEqual(['Panca piana con bilanciere', false])
    expect(m('Squat')).toEqual(['Squat con bilanciere', false])
    expect(m('Hip thrust alla macchina')[1]).toBe(false)
    expect(m('Camminata dell\'orso')).toEqual([undefined, false])
  })
  it('produce una bozza valida per l\'editor', () => {
    const p = parsePaste('Giorno A\nPanca piana con bilanciere 4x8 80kg rec 120\nA1) Curl con manubri 3x10 rec 30\nA2) French press 3x10 rec 90\nMossa inventata 3x10\nPlank 3x45s', known)
    const days = pasteToDays(p, r => matchExercise(baseExercises, r.query).best)
    expect(programDraftSchema.safeParse({ name: 'Prova', days }).success).toBe(true)
    expect(days[0]!.blocks.map(b => [b.slots.length, b.restSeconds])).toEqual([[1, 120], [2, 90], [1, 90]])
  })
})
