import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { clientMax } from '../../../../../db/schema.ts'

/** Toglie un massimale scritto per errore, con il suo storico. I carichi già pubblicati restano: senza un massimale non c'è nulla con cui rifare il conto. */
export default coachHandler({ params: idParams.extend({ exerciseId: z.string().min(1).max(100) }) }, async (context, { params }) => {
  await findClient(context, params.id)
  await context.tx.delete(clientMax).where(and(eq(clientMax.organizationId, context.organizationId), eq(clientMax.clientId, params.id), eq(clientMax.exerciseId, params.exerciseId)))
  return { ok: true }
})
