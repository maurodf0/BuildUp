import { createHash, randomInt } from 'node:crypto'
import { z } from 'zod'

export const inviteCode = z.string().transform(v => v.toUpperCase().replace(/[^A-Z0-9]/g, '')).pipe(z.string().length(10))
// Senza caratteri che si confondono (0/O, 1/I/L): il codice si può anche dettare.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const newInviteCode = () => Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
/** Nel database resta l'impronta, non il codice. */
export const hashCode = (code: string) => createHash('sha256').update(code).digest('hex')
export const inviteExpiry = () => new Date(Date.now() + 7 * 86_400_000)
