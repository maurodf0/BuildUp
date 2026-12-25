import { z } from 'zod'

/** Un errore raccontato senza i suoi dati: i messaggi possono contenere pesi, note o nomi, quindi non escono mai. */
export const problemSchema = z.object({
  app: z.enum(['mobile', 'coach']),
  version: z.string().max(20),
  name: z.string().regex(/^\w{1,40}$/),
  route: z.string().regex(/^\/[\w/:()-]{0,80}$/),
  frames: z.array(z.string().regex(/^[\w./-]{1,80}:\d+:\d+$/)).max(6),
})
export type Problem = z.infer<typeof problemSchema>

const nameOf = (error: unknown) => {
  const name = error instanceof Error ? error.name : 'Unknown'
  return /^\w{1,40}$/.test(name) ? name : 'Error'
}
/** Solo file, riga e colonna: niente messaggio, niente indirizzo del server. */
export function framesOf(error: unknown): string[] {
  const stack = error instanceof Error ? error.stack ?? '' : ''
  return [...stack.matchAll(/([\w.-]+\.(?:m?js|ts|vue)):(\d+):(\d+)/g)].slice(0, 6).map(m => `${m[1]!.slice(-60)}:${m[2]}:${m[3]}`)
}
export const describeProblem = (error: unknown, where: Pick<Problem, 'app' | 'version' | 'route'>): Problem =>
  ({ ...where, name: nameOf(error), frames: framesOf(error) })
export const errorName = nameOf

/** Al massimo qualche segnalazione per avvio, e mai due volte la stessa. */
export function createReporter(send: (problem: Problem) => void, max = 10) {
  const seen = new Set<string>()
  return (error: unknown, where: Pick<Problem, 'app' | 'version' | 'route'>) => {
    const problem = describeProblem(error, where)
    const key = `${problem.name} ${problem.frames[0]}`
    if (seen.has(key) || seen.size >= max) return
    seen.add(key)
    send(problem)
  }
}
