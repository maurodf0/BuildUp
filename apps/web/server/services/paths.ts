import { nextStepOn, pathEnd, pathSteps, pathWeek } from '@buildup/shared'
import type { AssignedStep, PathInput } from '@buildup/shared'
import { and, asc, eq, inArray, isNull, lte } from 'drizzle-orm'
import { withOrganization } from '../db/client.ts'
import type { Database, Tx } from '../db/client.ts'
import { check, checkTemplate, client, clientPath, pathTemplate, program } from '../db/schema.ts'
import { notifyCheck } from './notify.ts'
import { publishProgram } from './programs.ts'

const incomplete = (fields: string[]) => createError({ statusCode: 422, statusMessage: 'path_incomplete', data: { fields } })
export async function findPath(tx: Tx, organizationId: string, id: string) {
  const [found] = await tx.select().from(pathTemplate).where(and(eq(pathTemplate.organizationId, organizationId), eq(pathTemplate.id, id)))
  if (!found) throw notFound()
  return found
}
/** Modelli e moduli citati devono essere dello studio. Uno eliminato dopo si salta, ma non si può aggiungere. */
export async function checkPath(tx: Tx, organizationId: string, { content }: PathInput): Promise<void> {
  const [programs, checks] = await sourcesOf(tx, organizationId, content)
  if ([...content.programs].some(p => !programs.has(p.templateId)) || content.checks.some(c => !checks.has(c.templateId))) throw notFound()
}
async function sourcesOf(tx: Tx, organizationId: string, content: PathInput['content']) {
  const [programIds, checkIds] = [content.programs.map(p => p.templateId), content.checks.map(c => c.templateId)]
  const programs = programIds.length ? await tx.select({ id: program.id, name: program.name, draft: program.draft }).from(program).where(and(eq(program.organizationId, organizationId), isNull(program.clientId), inArray(program.id, programIds))) : []
  const checks = checkIds.length ? await tx.select({ id: checkTemplate.id, name: checkTemplate.name }).from(checkTemplate).where(and(eq(checkTemplate.organizationId, organizationId), inArray(checkTemplate.id, checkIds))) : []
  return [new Map(programs.map(p => [p.id, p])), new Map(checks.map(c => [c.id, c]))] as const
}

/**
 * Assegna un percorso. Le schede nascono subito come bozze, così il coach può adattarle prima che partano;
 * il cliente le riceve alla data prevista. Un percorso già aperto si chiude.
 */
export async function assignPath(tx: Tx, organizationId: string, id: string, clientIds: string[], startsOn: string, renew: boolean): Promise<void> {
  const path = await findPath(tx, organizationId, id)
  const [programs, checks] = await sourcesOf(tx, organizationId, path.content)
  const plan = pathSteps(path, startsOn)
  const missing = plan.filter(s => s.kind === 'program' ? !programs.has(s.templateId) : s.kind === 'check' && !checks.has(s.templateId))
  if (!plan.length || missing.length) throw incomplete(missing.length ? ['deleted'] : [])
  const empty = [...programs.values()].filter(p => !p.draft.days.length || p.draft.days.some(d => !d.blocks.length))
  if (empty.length) throw incomplete(empty.map(p => p.name))
  const people = await tx.select().from(client).where(and(eq(client.organizationId, organizationId), inArray(client.id, clientIds), isNull(client.archivedAt))).for('update')
  if (people.length !== clientIds.length) throw notFound()
  const today = utcDay()
  for (const person of people) {
    await stopPath(tx, organizationId, person.id)
    const steps: AssignedStep[] = []
    const lastDue = plan.findLast(s => s.kind === 'program' && s.on <= today)
    for (const step of plan) {
      const source = step.kind === 'program' ? programs.get(step.templateId)! : checks.get(step.templateId)
      // Cominciato nel passato: vale solo l'ultima scheda, e un check già scaduto non si manda.
      const gone = step.kind === 'program' ? step.on <= today && step !== lastDue : step.kind === 'check' && step.until < today
      const name = source?.name ?? ''
      if (gone) steps.push({ ...step, name, state: 'skipped' })
      else if (step.kind === 'program') {
        const [created] = await tx.insert(program).values({ organizationId, clientId: person.id, templateId: step.templateId, name, draft: programs.get(step.templateId)!.draft, endsOn: step.until }).returning({ id: program.id })
        steps.push({ ...step, name, programId: created!.id, state: 'waiting' })
      }
      else steps.push({ ...step, name, state: 'waiting', ...(step.kind === 'goals' ? { goals: { habits: path.content.habits, weeklyWorkouts: path.content.weeklyWorkouts } } : {}) })
    }
    await tx.insert(clientPath).values({ organizationId, clientId: person.id, pathId: path.id, name: path.name, startsOn, weeks: path.weeks, steps, nextOn: nextStepOn(steps) })
    const changes = { ...(path.content.phases.length ? { phases: { startsOn, phases: path.content.phases } } : {}), ...(renew ? { renewsOn: pathEnd(startsOn, path.weeks) } : {}) }
    if (Object.keys(changes).length) await tx.update(client).set(changes).where(and(eq(client.organizationId, organizationId), eq(client.id, person.id)))
    await advancePaths(tx, organizationId, person.id)
  }
}
/** Ciò che è già partito resta. Le schede non ancora inviate rimangono bozze. */
export async function stopPath(tx: Tx, organizationId: string, clientId: string): Promise<boolean> {
  const stopped = await tx.update(clientPath).set({ stoppedAt: new Date(), nextOn: null }).where(and(eq(clientPath.organizationId, organizationId), eq(clientPath.clientId, clientId), isNull(clientPath.stoppedAt))).returning({ id: clientPath.id })
  return stopped.length > 0
}

/**
 * Avvia ciò che è arrivato alla sua data. Si chiama quando il cliente sincronizza, quando il coach apre il pannello e ogni ora:
 * anche se il server dormiva, nessun passo si perde. La riga bloccata e lo stato del passo impediscono di farlo due volte.
 */
export async function advancePaths(tx: Tx, organizationId: string, clientId?: string): Promise<void> {
  const today = utcDay()
  const due = await tx.select({ path: clientPath }).from(clientPath).innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, clientPath.clientId), isNull(client.archivedAt)))
    .where(and(eq(clientPath.organizationId, organizationId), clientId ? eq(clientPath.clientId, clientId) : undefined, isNull(clientPath.stoppedAt), lte(clientPath.nextOn, today))).orderBy(asc(clientPath.nextOn)).for('update', { of: clientPath })
  for (const { path } of due) {
    const last = path.steps.findLast(s => s.kind === 'program' && s.on <= today)
    const steps: AssignedStep[] = []
    for (const step of path.steps) steps.push(step.state === 'waiting' && step.on <= today ? { ...step, state: await start(tx, organizationId, path.clientId, step, step === last, today) } : step)
    // Una scheda che non si può pubblicare resta in attesa: si riprova, e intanto il coach la vede in Oggi.
    await tx.update(clientPath).set({ steps, nextOn: nextStepOn(steps) }).where(and(eq(clientPath.organizationId, organizationId), eq(clientPath.id, path.id)))
  }
}
async function start(tx: Tx, organizationId: string, clientId: string, step: AssignedStep, isLast: boolean, today: string): Promise<AssignedStep['state']> {
  const own = and(eq(client.organizationId, organizationId), eq(client.id, clientId))
  if (step.kind === 'goals') {
    const [found] = await tx.select({ since: client.habitsSince }).from(client).where(own)
    await tx.update(client).set({ id: clientId, ...(step.goals?.habits ? { habits: step.goals.habits, habitsSince: found?.since ?? new Date() } : {}), ...(step.goals?.weeklyWorkouts ? { weeklyWorkouts: step.goals.weeklyWorkouts } : {}) }).where(own)
    return 'done'
  }
  if (step.kind === 'check') {
    const [template] = await tx.select().from(checkTemplate).where(and(eq(checkTemplate.organizationId, organizationId), eq(checkTemplate.id, step.templateId)))
    if (!template || step.until < today) return 'skipped'
    const [created] = await tx.insert(check).values({ organizationId, clientId, name: template.name, questions: template.questions, dueOn: step.until, everyDays: null }).returning({ id: check.id })
    await notifyCheck(organizationId, clientId, created!.id, step.until)
    return 'done'
  }
  if (!isLast) return 'skipped'
  const [found] = await tx.select({ publishedRev: program.publishedRev }).from(program).where(and(eq(program.organizationId, organizationId), eq(program.clientId, clientId), eq(program.id, step.programId!)))
  if (!found) return 'skipped'
  // Il coach l'ha già pubblicata in anticipo.
  if (found.publishedRev !== null) return 'done'
  try {
    await tx.transaction(inner => publishProgram(inner, organizationId, step.programId!))
    return 'done'
  }
  catch (e) {
    if ((e as { statusCode?: number }).statusCode === 422) return 'waiting'
    throw e
  }
}
/** Tutti gli studi con qualcosa da avviare. Uno alla volta: un errore in uno non ferma gli altri. */
export async function advanceAll(db: Database): Promise<void> {
  const due = await db.selectDistinct({ id: clientPath.organizationId }).from(clientPath).where(and(isNull(clientPath.stoppedAt), lte(clientPath.nextOn, utcDay())))
  for (const { id } of due) {
    try { await withOrganization(db, id, tx => advancePaths(tx, id)) }
    catch (e) { console.error('percorsi', (e as Error).name) }
  }
}

export async function pathOf(tx: Tx, organizationId: string, clientId: string) {
  const [found] = await tx.select().from(clientPath).where(and(eq(clientPath.organizationId, organizationId), eq(clientPath.clientId, clientId), isNull(clientPath.stoppedAt)))
  return found ? { id: found.id, pathId: found.pathId, name: found.name, startsOn: found.startsOn, endsOn: pathEnd(found.startsOn, found.weeks), weeks: found.weeks, week: pathWeek(found.startsOn, utcDay()), steps: found.steps } : null
}
