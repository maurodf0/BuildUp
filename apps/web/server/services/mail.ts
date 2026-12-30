import { createTransport } from 'nodemailer'

const TEXTS = {
  reset: { subject: 'Nuova password per BUILDUP', lead: 'Hai chiesto di cambiare la password. Il link vale un\'ora e si può usare una volta sola.', action: 'Scegli una nuova password', end: 'Se non l\'hai chiesto tu, ignora questa email: la password resta quella di prima.' },
  verify: { subject: 'Conferma il tuo indirizzo email', lead: 'Conferma che questo indirizzo è tuo. Ci serve per farti recuperare l\'accesso.', action: 'Conferma indirizzo', end: 'Se non hai creato un account BUILDUP, ignora questa email.' },
}
export const hasMail = () => !!useRuntimeConfig().smtp.url
let transport: ReturnType<typeof createTransport> | undefined

const compose = (text: { lead: string, action: string, end: string }, link: string) => {
  const html = `<!doctype html><html lang="it"><body style="margin:0;padding:32px 20px;background:#f6f7fc;font:16px/1.5 system-ui,sans-serif;color:#1c1b19"><div style="max-width:440px;margin:auto"><p style="font-weight:700;font-size:18px;color:#1420a8">BUILDUP</p><p>${text.lead}</p><p style="margin:28px 0"><a href="${link}" style="background:#2443f5;color:#fff;text-decoration:none;font-weight:600;padding:14px 24px;border-radius:999px;display:inline-block">${text.action}</a></p><p style="color:#595650">${text.end}</p></div></body></html>`
  return { html, text: `${text.lead}\n\n${text.action}: ${link}\n\n${text.end}` }
}

/** Non attende la consegna: chi chiede non deve capire dai tempi di risposta se l'indirizzo esiste. */
export function sendMail(to: string, kind: keyof typeof TEXTS, link: string): void {
  const { smtp } = useRuntimeConfig()
  const text = TEXTS[kind]
  transport ??= createTransport(smtp.url)
  transport.sendMail({ from: smtp.from, to, subject: text.subject, ...compose(text, link) })
    // Né indirizzo né link nei log.
    .catch((e: { code?: string }) => console.error(JSON.stringify({ level: 'error', at: new Date().toISOString(), name: 'MailError', kind, code: e.code })))
}

/** Avviso per chi si allena. Parte da un lavoro in coda: se fallisce si riprova. L'errore perde i dettagli, che possono contenere l'indirizzo. */
export async function sendNotice(to: string, notice: { title: string, body: string }): Promise<void> {
  const { smtp } = useRuntimeConfig()
  transport ??= createTransport(smtp.url)
  const text = { lead: `${notice.title}. ${notice.body}`, action: 'Apri BUILDUP', end: 'Puoi spegnere questi avvisi dal profilo, nell\'app.' }
  await transport.sendMail({ from: smtp.from, to, subject: notice.title, ...compose(text, `${useRuntimeConfig().publicUrl}/apri`) })
    .catch((e: { code?: string }) => { throw new Error(`mail_${e.code ?? 'failed'}`) })
}
