import { z } from 'zod'

const DAY = 86_400_000
export const utcDay = (at = Date.now()) => new Date(at).toISOString().slice(0, 10)
/** Il giorno di chi scrive: in Italia, dopo mezzanotte, il server in UTC è ancora a ieri. Più di un giorno di scarto non è un fuso orario. */
export const localDay = z.iso.date().refine(d => Math.abs(Date.parse(d) - Date.parse(utcDay())) <= DAY).optional()
