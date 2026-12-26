import { newId } from '@buildup/shared'
import type { CheckQuestion, Day } from '@buildup/shared'
import type { Tx } from '../db/client.ts'
import { baseExercises } from '@buildup/shared/library'
import { checkTemplate, program } from '../db/schema.ts'

type Row = [exercise: string, sets: number, reps: string, rest: number]
const programs: [name: string, days: [name: string, rows: Row[]][]][] = [
  ['Tre giorni, tutto il corpo', [
    ['Corpo intero A', [['Squat con bilanciere', 3, '6-8', 150], ['Panca piana con bilanciere', 3, '6-8', 150], ['Lat machine presa larga', 3, '8-10', 90], ['Stacco rumeno', 3, '8-10', 120], ['Alzate laterali', 3, '12-15', 60], ['Plank', 3, '30-45', 60]]],
    ['Corpo intero B', [['Stacco da terra', 3, '5', 180], ['Lento avanti con manubri', 3, '8-10', 120], ['Rematore con manubrio', 3, '8-10', 90], ['Leg extension', 3, '10-12', 75], ['Curl con manubri', 3, '10-12', 60], ['Crunch al cavo', 3, '12-15', 60]]],
    ['Corpo intero C', [['Pressa a 45 gradi', 3, '8-10', 120], ['Panca inclinata con manubri', 3, '8-10', 120], ['Pulley basso', 3, '8-10', 90], ['Leg curl sdraiato', 3, '10-12', 75], ['Estensioni tricipiti al cavo', 3, '10-12', 60], ['Calf in piedi', 3, '12-15', 60]]],
  ]],
  ['Quattro giorni, sopra e sotto', [
    ['Parte alta, forza', [['Panca piana con bilanciere', 4, '5-6', 180], ['Rematore con bilanciere', 4, '6-8', 150], ['Lento avanti con bilanciere', 3, '6-8', 120], ['Trazioni alla sbarra', 3, '6-10', 120], ['Curl con bilanciere', 3, '8-10', 75], ['French press', 3, '8-10', 75]]],
    ['Parte bassa, forza', [['Squat con bilanciere', 4, '5-6', 180], ['Stacco rumeno', 4, '6-8', 150], ['Affondi indietro', 3, '8-10', 90], ['Leg curl seduto', 3, '8-10', 90], ['Calf in piedi', 4, '8-10', 60], ['Pallof press', 3, '10-12', 60]]],
    ['Parte alta, volume', [['Panca inclinata con manubri', 4, '8-12', 120], ['Lat machine presa stretta', 4, '8-12', 90], ['Croci ai cavi', 3, '12-15', 60], ['Alzate laterali', 4, '12-15', 60], ['Curl a martello', 3, '10-12', 60], ['Estensioni sopra la testa al cavo', 3, '10-12', 60]]],
    ['Parte bassa, volume', [['Pressa a 45 gradi', 4, '10-12', 120], ['Hip thrust', 4, '8-12', 120], ['Leg extension', 3, '12-15', 75], ['Leg curl sdraiato', 3, '12-15', 75], ['Calf seduto', 4, '12-15', 60], ['Crunch inverso', 3, '12-15', 60]]],
  ]],
]
const questions: Omit<CheckQuestion, 'id'>[] = [
  { label: 'Peso di oggi', kind: 'weight', required: false },
  { label: 'Quante ore hai dormito in media?', kind: 'number', unit: 'ore', required: false },
  { label: 'Come hai dormito questa settimana?', kind: 'scale', required: true },
  { label: 'Quanta energia avevi in allenamento?', kind: 'scale', required: true },
  { label: 'Quanto hai seguito la scheda?', kind: 'scale', required: true },
  { label: 'Hai avuto dolori o fastidi?', kind: 'yesno', required: true },
  { label: 'Cosa vuoi dirmi?', kind: 'text', required: false },
]

function toDays(days: [string, Row[]][]): Day[] {
  return days.map(([name, rows]) => ({
    id: newId(), name, week: 1, estimatedMinutes: 1,
    blocks: rows.map(([exercise, sets, reps, restSeconds]) => {
      const found = baseExercises.find(e => e.name === exercise)
      if (!found) throw new Error(`Esercizio di base mancante: ${exercise}`)
      const [min, max = min] = reps.split('-').map(Number) as [number, number?]
      return { id: newId(), restSeconds, slots: [{ id: newId(), exerciseId: found.id, sets, target: { min, max }, alternatives: [] }] }
    }),
  }))
}

/** Modelli di partenza: sono del coach, che può cambiarli o eliminarli. */
export async function addStarterContent(tx: Tx, organizationId: string): Promise<void> {
  await tx.insert(program).values(programs.map(([name, days]) => ({ organizationId, name, draft: { name, exercises: [], days: toDays(days) } })))
  await tx.insert(checkTemplate).values({ organizationId, name: 'Check settimanale', questions: questions.map(q => ({ id: newId(), ...q })) })
}
