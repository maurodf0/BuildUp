import { z } from 'zod'

export const inviteCode = z.string().transform(v => v.toUpperCase().replace(/[^A-Z0-9]/g, '')).pipe(z.string().length(10))
