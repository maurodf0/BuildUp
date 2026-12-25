import { problemSchema } from '@buildup/shared'

/** Errori di app e pannello. Senza accesso e senza identificativi: dicono dove si è rotto, non a chi. */
export default defineEventHandler(async (event) => {
  limit(`problems:${getRequestHeader(event, useRuntimeConfig().ipHeader) ?? 'unknown'}`, 30, 60_000)
  const { body } = await readInput(event, { body: problemSchema })
  console.error(JSON.stringify({ level: 'client-error', at: new Date().toISOString(), ...body }))
  return sendNoContent(event)
})
