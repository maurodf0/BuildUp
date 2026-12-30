import { averageOf, bestEstimate, lastDays, setsPerMuscle, splitOddWeights, trainingBetween } from '@buildup/shared'
import { and, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { exercise, measurement } from '../../../../db/schema.ts'
import { audit } from '../../../../services/account.ts'
import { adherenceOf } from '../../../../services/adherence.ts'
import { dailyOf } from '../../../../services/daily.ts'
import { sessionsOf } from '../../../../services/history.ts'
import { createPdf, pdfDate, pdfNumber } from '../../../../services/pdf.ts'
import { profileOf } from '../../../../services/profile.ts'

const DAY = 86_400_000
const KINDS = { weight: 'Peso', waist: 'Vita', chest: 'Torace', hips: 'Fianchi', arm: 'Braccio', thigh: 'Coscia' } as Record<string, string>
const AREAS = { workouts: 'Allenamenti', sets: 'Serie completate', calories: 'Giorni in linea', checks: 'Check inviati', habits: 'Obiettivi' } as Record<string, string>
/** Riassunto per il cliente: solo risultati. Note private, etichette e pagamenti non ci entrano mai. */
export default coachHandler({ params: idParams, query: z.object({ days: z.coerce.number().int().min(7).max(366).default(28) }) }, async (context, { params, query }) => {
  const { event, tx, organizationId, userId } = context
  const person = await findClient(context, params.id)
  await audit(tx, organizationId, userId, 'client.report', params.id)
  const now = Date.now()
  const from = now - query.days * DAY
  const all = await sessionsOf(tx, organizationId, params.id, 400)
  const [period, previous] = [trainingBetween(all, from, now), trainingBetween(all, from - query.days * DAY, from)]
  const pdf = await createPdf(await profileOf(tx, organizationId), 'I tuoi progressi', [person.name, `Dal ${pdfDate(from)} al ${pdfDate(now)}`])
  const note = (n: string) => previous.workouts ? `periodo prima: ${n}` : ''
  pdf.figures([
    { label: 'Allenamenti', value: String(period.workouts), note: note(String(previous.workouts)) },
    { label: 'Serie', value: pdfNumber(period.sets), note: note(pdfNumber(previous.sets)) },
    { label: 'Chili sollevati', value: pdfNumber(period.volume, 0), note: note(pdfNumber(previous.volume, 0)) },
    { label: 'Tempo', value: `${pdfNumber(period.minutes / 60)} h`, note: note(`${pdfNumber(previous.minutes / 60)} h`) },
  ])

  const done = all.filter(s => s.status === 'completed' && s.startedAt > from).toReversed()
  const plan = (await adherenceOf(tx, organizationId, Math.max(4, Math.min(26, Math.round(query.days / 7))), params.id))[0]
  const areas = Object.entries(plan?.areas ?? {})
  if (areas.length) {
    pdf.heading('Quanto hai seguito il piano', 'Contato sulle settimane intere del periodo.')
    pdf.figures(areas.slice(0, 4).map(([area, p]) => ({ label: AREAS[area]!, value: `${p.done} di ${p.of}` })))
  }
  const lifts = new Map<string, { name: string, points: number[] }>()
  for (const s of done) {
    for (const [id, sets] of Map.groupBy(s.sets, x => x.exerciseId)) {
      const best = bestEstimate(sets)
      if (best === undefined) continue
      const lift = lifts.get(id) ?? { name: s.snapshot.exercises.find(e => e.id === id)?.name ?? '', points: [] }
      lift.points.push(best)
      lifts.set(id, lift)
    }
  }
  const rows = [...lifts.values()].filter(l => l.name && l.points.length > 1).map((l) => {
    const change = l.points.at(-1)! - l.points[0]!
    return [l.name, `${pdfNumber(l.points[0]!)} kg`, `${pdfNumber(l.points.at(-1)!)} kg`, change ? `${change > 0 ? '+' : '−'}${pdfNumber(Math.abs(change))} kg` : 'uguale']
  })
  if (rows.length) {
    pdf.heading('Forza', 'Massimale stimato dalle serie fino a 12 ripetizioni. È un calcolo, non una prova.')
    pdf.table([{ title: 'Esercizio', width: 271 }, { title: 'All\'inizio', width: 80, align: 'right' }, { title: 'Adesso', width: 80, align: 'right' }, { title: 'Differenza', width: 80, align: 'right' }], rows.slice(0, 20))
  }
  const ids = [...new Set(done.flatMap(s => s.sets.map(x => x.exerciseId)))]
  const muscles = new Map((ids.length ? await tx.select({ id: exercise.id, muscle: exercise.muscle }).from(exercise).where(inArray(exercise.id, ids)) : []).map(e => [e.id, e.muscle]))
  const weeks = Math.max(1, Math.round(query.days / 7))
  const volume = setsPerMuscle(done, id => muscles.get(id), weeks, now)
  if (volume.length) {
    pdf.heading('Serie per muscolo', '', 60 + volume.length * 24)
    pdf.table([{ title: 'Muscolo', width: 271 }, { title: 'Totale', width: 120, align: 'right' }, { title: 'Media a settimana', width: 120, align: 'right' }], volume.map(v => [v.muscle.charAt(0).toUpperCase() + v.muscle.slice(1), String(v.total), pdfNumber(v.total / weeks)]))
  }
  const measures = Map.groupBy(await tx.select().from(measurement).where(and(eq(measurement.organizationId, organizationId), eq(measurement.clientId, params.id))).orderBy(measurement.measuredOn), m => m.kind)
  for (const [kind, list] of measures) {
    const { points } = splitOddWeights(list.map(m => ({ at: Date.parse(m.measuredOn), value: Number(m.value) })).filter(p => p.at > from - DAY))
    if (points.length < 2) continue
    pdf.heading(KINDS[kind] ?? kind, '', 150)
    pdf.line(points, v => `${pdfNumber(v, 2)} ${kind === 'weight' ? 'kg' : 'cm'}`, pdfDate)
  }
  const daily = await dailyOf(tx, organizationId, params.id, query.days)
  const mean = (kind: 'steps' | 'sleep' | 'water') => averageOf(lastDays(daily, kind, query.days, utcDay()))
  const [steps, sleep, water] = [mean('steps'), mean('sleep'), mean('water')]
  const habits = [
    ...(steps === null ? [] : [{ label: 'Passi al giorno', value: pdfNumber(steps, 0) }]),
    ...(sleep === null ? [] : [{ label: 'Sonno', value: `${Math.floor(sleep / 60)} h ${String(sleep % 60).padStart(2, '0')}` }]),
    ...(water === null ? [] : [{ label: 'Acqua', value: `${pdfNumber(water / 1000)} l` }]),
  ]
  if (habits.length) {
    pdf.heading('Abitudini', 'Media dei giorni con un dato.')
    pdf.figures(habits)
  }
  if (!period.workouts && !habits.length) pdf.paragraph('Nessun allenamento registrato in questo periodo.')
  setResponseHeaders(event, { 'content-type': 'application/pdf', 'cache-control': 'private, no-store', 'content-disposition': 'attachment; filename="progressi.pdf"' })
  return pdf.done()
})
