import { newId } from '@buildup/shared'
import type { CheckQuestion } from '@buildup/shared'
import type { Tx } from '../db/client.ts'
import { starterPrograms } from '@buildup/shared/library'
import { checkTemplate, program } from '../db/schema.ts'

const questions: Omit<CheckQuestion, 'id'>[] = [
  { label: 'Peso di oggi', kind: 'weight', required: false },
  { label: 'Quante ore hai dormito in media?', kind: 'number', unit: 'ore', required: false },
  { label: 'Come hai dormito questa settimana?', kind: 'scale', required: true },
  { label: 'Quanta energia avevi in allenamento?', kind: 'scale', required: true },
  { label: 'Quanto hai seguito la scheda?', kind: 'scale', required: true },
  { label: 'Hai avuto dolori o fastidi?', kind: 'yesno', required: true },
  { label: 'Cosa vuoi dirmi?', kind: 'text', required: false },
]

/** Modelli di partenza: sono del coach, che può cambiarli o eliminarli. */
export async function addStarterContent(tx: Tx, organizationId: string): Promise<void> {
  await tx.insert(program).values(starterPrograms().map(({ name, days }) => ({ organizationId, name, draft: { name, exercises: [], days } })))
  await tx.insert(checkTemplate).values({ organizationId, name: 'Check settimanale', questions: questions.map(q => ({ id: newId(), ...q })) })
}
