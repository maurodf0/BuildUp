import { z } from 'zod'
import { adherenceOf } from '../../services/adherence.ts'

/** Tutti i clienti attivi che il coach segue, senza il dettaglio settimana per settimana. */
export default coachHandler({ query: z.object({ weeks: z.coerce.number().int().min(4).max(12).default(4) }) }, async ({ tx, organizationId }, { query }) =>
  (await adherenceOf(tx, organizationId, query.weeks)).map(({ weeks, filled: _, ...x }) => ({ ...x, line: weeks.map(w => w.workouts.done) })))
