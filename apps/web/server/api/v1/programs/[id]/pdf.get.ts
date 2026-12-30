import { resolveLoads, formatClock, formatEffort, formatTarget, slugify, usedExerciseIds, weekCount } from '@buildup/shared'
import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import { client, exercise, program } from '../../../../db/schema.ts'
import { createPdf, describeCircuit, describeTechnique, pdfDate } from '../../../../services/pdf.ts'
import { maxLookup } from '../../../../services/maxes.ts'
import { profileOf } from '../../../../services/profile.ts'

/** La scheda come la vede il coach adesso, da stampare o inviare. */
export default coachHandler({ params: idParams }, async ({ event, tx, organizationId }, { params }) => {
  const [found] = await tx.select().from(program).where(and(eq(program.organizationId, organizationId), eq(program.id, params.id)))
  if (!found) throw notFound()
  const [person] = found.clientId ? await tx.select({ name: client.name }).from(client).where(and(eq(client.organizationId, organizationId), eq(client.id, found.clientId))) : []
  const ids = usedExerciseIds(found.draft)
  const names = new Map((ids.length ? await tx.select().from(exercise).where(and(inArray(exercise.id, ids), or(isNull(exercise.organizationId), eq(exercise.organizationId, organizationId)))) : []).map(e => [e.id, e]))
  const pdf = await createPdf(await profileOf(tx, organizationId), found.name, [person?.name ?? 'Modello', [`Aggiornata il ${pdfDate(found.updatedAt)}`, found.endsOn ? `valida fino al ${pdfDate(found.endsOn)}` : ''].filter(Boolean).join(', ')])
  const maxOf = found.clientId ? await maxLookup(tx, organizationId, found.clientId) : () => undefined
  const days = resolveLoads(found.draft.days, maxOf, exerciseId => String(Number(names.get(exerciseId)?.step ?? 2.5)))
  const weeks = weekCount(found.draft.days)
  for (const day of days) {
    if (!day.blocks.length) continue
    let group = 0
    const rows = day.blocks.flatMap((block) => {
      const timed = block.timer ? describeCircuit(block.timer) : ''
      const letter = block.slots.length > 1 ? String.fromCharCode(65 + group++ % 26) : ''
      return block.slots.map((slot, i) => {
        const e = names.get(slot.exerciseId)
        const share = slot.percent === undefined ? '' : `${String(slot.percent).replace('.', ',')}%`
        const load = slot.load === undefined ? share : `${slot.load.replace('.', ',')} kg${e?.loadNote ? ' per lato' : ''}${share ? ` (${share})` : ''}`
        const notes = [slot.test ? `Test del massimale su ${slot.test} ${slot.test === 1 ? 'ripetizione' : 'ripetizioni'}` : '', formatEffort(slot, 'it-IT'), slot.technique ? describeTechnique(slot.technique) : '', slot.tempo ? `Tempo ${slot.tempo}` : '', slot.note ?? '', i === 0 ? timed : ''].filter(Boolean).join('\n')
        return [`${letter ? `${letter}${i + 1}  ` : ''}${e?.name ?? ''}`, String(slot.sets), `${formatTarget(slot.target)}${e?.measure === 'seconds' ? ' s' : ''}`, load, i === block.slots.length - 1 && block.restSeconds ? formatClock(block.restSeconds) : '', notes]
      })
    })
    // Un giorno resta su una pagina sola, se ci sta.
    pdf.heading(day.name, weeks > 1 ? `Settimana ${day.week}` : '', Math.min(700, 60 + rows.length * 30))
    pdf.table([{ title: 'Esercizio', width: 185 }, { title: 'Serie', width: 40 }, { title: 'Ripetizioni', width: 62 }, { title: 'Carico', width: 74 }, { title: 'Recupero', width: 54 }, { title: 'Note', width: 96 }], rows)
  }
  setResponseHeaders(event, { 'content-type': 'application/pdf', 'cache-control': 'private, no-store', 'content-disposition': `attachment; filename="${slugify(found.name) || 'scheda'}.pdf"` })
  return pdf.done()
})
