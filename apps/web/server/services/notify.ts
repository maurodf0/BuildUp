import { and, eq, isNull } from 'drizzle-orm'
import { withOrganization } from '../db/client.ts'
import { check, client, device, user } from '../db/schema.ts'
import { useJobs } from './jobs.ts'
import { hasMail, sendNotice } from './mail.ts'
import { hasPush, sendPush } from './push.ts'

/** Testi volutamente generici: compaiono a schermo bloccato. Mai nomi, misure o contenuto delle risposte. */
export const NOTICES = {
  program: { title: 'La tua scheda è aggiornata', body: 'Aprila per vedere cosa cambia.', open: '/' },
  check: { title: 'Hai un check da compilare', body: 'Bastano pochi minuti.', open: '/check' },
  reply: { title: 'Il tuo coach ha risposto', body: 'Trovi la risposta nei check.', open: '/check' },
  review: { title: 'Il tuo coach ti chiede una recensione', body: 'Se ti va, bastano due righe.', open: '/recensione' },
  video: { title: 'Il tuo coach ha commentato un video', body: 'Trovi il commento in Tecnica.', open: '/tecnica' },
} as const
export type Notice = keyof typeof NOTICES
export interface NoticeJob { organizationId: string, clientId: string, kind: Notice, checkId?: string }

/** Prima il telefono. L'email parte solo se nessun telefono la riceve. */
export async function deliver({ organizationId, clientId, kind, checkId }: NoticeJob): Promise<void> {
  const db = useDatabase()
  const found = await withOrganization(db, organizationId, async (tx) => {
    const [person] = await tx.select({ userId: client.userId }).from(client).where(and(eq(client.organizationId, organizationId), eq(client.id, clientId), eq(client.notify, true), isNull(client.archivedAt)))
    if (!person?.userId) return undefined
    if (checkId) {
      const [open] = await tx.select({ id: check.id }).from(check).where(and(eq(check.organizationId, organizationId), eq(check.id, checkId), isNull(check.submittedAt)))
      if (!open) return undefined
    }
    return { userId: person.userId, tokens: (await tx.select({ token: device.token }).from(device).where(and(eq(device.organizationId, organizationId), eq(device.clientId, clientId)))).map(d => d.token) }
  })
  if (!found) return
  let reached = 0
  if (hasPush()) {
    for (const token of found.tokens) {
      if (await sendPush(token, NOTICES[kind])) reached++
      else await db.delete(device).where(eq(device.token, token))
    }
  }
  if (reached || !hasMail()) return
  const [account] = await db.select({ email: user.email }).from(user).where(eq(user.id, found.userId))
  if (account) await sendNotice(account.email, NOTICES[kind])
}

/** Mette in coda un avviso. Più pubblicazioni ravvicinate ne fanno uno solo. */
export async function notify(organizationId: string, clientId: string, kind: Exclude<Notice, 'check'>): Promise<void> {
  if (!hasPush() && !hasMail()) return
  await (await useJobs()).send('notify', { organizationId, clientId, kind } satisfies NoticeJob, { startAfter: 20, singletonKey: `${clientId}:${kind}`, singletonSeconds: 600 })
}
/** Al mattino del giorno previsto, oppure subito se è già arrivato. */
export async function notifyCheck(organizationId: string, clientId: string, checkId: string, dueOn: string): Promise<void> {
  if (!hasPush() && !hasMail()) return
  await (await useJobs()).send('notify', { organizationId, clientId, kind: 'check', checkId } satisfies NoticeJob, { startAfter: new Date(Math.max(Date.now() + 20_000, Date.parse(`${dueOn}T07:00:00Z`))) })
}
