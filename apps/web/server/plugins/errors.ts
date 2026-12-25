import { errorName, framesOf } from '@buildup/shared'

/**
 * Una riga JSON per ogni errore imprevisto. I messaggi di PostgreSQL e Drizzle contengono i valori della query
 * (nomi, pesi, note): questa riga sostituisce quella di Nitro, che li scriverebbe nei log.
 */
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('error', (error, { event }) => {
    const status = (error as { statusCode?: number }).statusCode ?? 500
    if (status < 500) return
    const causes: { code?: string, constraint?: string }[] = []
    for (let e: unknown = error; e instanceof Error && causes.length < 5; e = e.cause) causes.push(e as { code?: string })
    const root = causes.at(-1)
    console.error(JSON.stringify({
      level: 'error', at: new Date().toISOString(), status, method: event?.method,
      path: event?.path.split('?')[0]!.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ':id'),
      name: errorName(root), code: root?.code, constraint: root?.constraint, frames: framesOf(root),
    }))
    // Con questi segnali spenti Nitro non stampa l'errore originale. Il messaggio della risposta resta generico.
    Object.assign(error, { unhandled: false, fatal: false, message: 'Server Error', data: undefined })
  })
})
