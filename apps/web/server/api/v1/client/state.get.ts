import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { check, client, consent, exercise, measurement, organization, programVersion, review } from '../../../db/schema.ts'
import { activitiesOf, sessionsOf } from '../../../services/history.ts'
import { calendarOf } from '../../../services/groups.ts'
import { goalsOf } from '../../../services/goals.ts'
import { advancePaths, pathOf } from '../../../services/paths.ts'
import { dailyOf } from '../../../services/daily.ts'
import { maxesOf } from '../../../services/maxes.ts'
import { nutritionOf } from '../../../services/nutrition.ts'
import { appBrandOf } from '../../../services/profile.ts'
import { packagesOf } from '../../../services/packages.ts'
import { foldsOf, painsOf } from '../../../services/person.ts'
import { hasMail } from '../../../services/mail.ts'
import { hasPush } from '../../../services/push.ts'
import { hasStorage } from '../../../services/storage.ts'

/** Tutto ciò che serve al telefono per lavorare offline. Le note private del coach non ci sono. */
export default clientHandler({}, async ({ tx, organizationId, clientId }) => {
  const mine = <T extends { organizationId: AnyPgColumn, clientId: AnyPgColumn }>(t: T) => and(eq(t.organizationId, organizationId), eq(t.clientId, clientId))
  await advancePaths(tx, organizationId, clientId)
  const path = await pathOf(tx, organizationId, clientId)
  const [coach] = await tx.select({ name: organization.name, kind: organization.kind }).from(organization).where(eq(organization.id, organizationId))
  const [version] = await tx.select().from(programVersion).where(mine(programVersion)).orderBy(desc(programVersion.publishedAt)).limit(1)
  const [target] = await nutritionOf(tx, organizationId, clientId)
  const [person] = await tx.select({ habits: client.habits, notify: client.notify, freeWorkouts: client.freeWorkouts, person: client.person, phases: client.phases }).from(client).where(and(eq(client.organizationId, organizationId), eq(client.id, clientId)))
  const sessions = await sessionsOf(tx, organizationId, clientId, 90)
  const used = [...new Set(sessions.flatMap(s => s.sets.map(x => x.exerciseId)))]
  const muscles = used.length ? await tx.select({ id: exercise.id, muscle: exercise.muscle }).from(exercise).where(inArray(exercise.id, used)) : []
  const [asked] = await tx.select({ text: review.text, shownName: review.shownName, sentAt: review.sentAt, publishedAt: review.publishedAt }).from(review).where(mine(review))
  const [current] = await packagesOf(tx, organizationId, clientId)
  const own = await tx.select().from(exercise).where(and(eq(exercise.organizationId, organizationId), isNull(exercise.archivedAt)))
  const solo = coach!.kind === 'solo'
  const versions = solo
    ? await tx.selectDistinctOn([programVersion.programId]).from(programVersion).where(mine(programVersion)).orderBy(programVersion.programId, desc(programVersion.publishedAt))
    : []
  return {
    coach: solo ? '' : coach!.name,
    solo,
    freeWorkouts: person!.freeWorkouts,
    /** Esercizi del coach, per aggiungerne uno fuori scheda. Quelli di base sono già nell'app. */
    library: own.map(e => ({ ...toExercise(e), muscle: e.muscle })),
    /** Tutte le schede di chi si allena da solo, ognuna nella versione più recente. */
    programs: versions.map(v => ({ id: v.id, programId: v.programId, number: v.number, content: v.content, publishedAt: v.publishedAt.getTime() })),
    ...await appBrandOf(tx, organizationId),
    program: version ? { id: version.id, programId: version.programId, number: version.number, content: version.content, publishedAt: version.publishedAt.getTime() } : null,
    sessions,
    muscles: Object.fromEntries(muscles.map(m => [m.id, m.muscle])),
    habits: person!.habits,
    person: person!.person,
    phases: person!.phases,
    /** Il cliente rivede ciò che ha segnalato. Le limitazioni decise dal coach restano nel pannello. */
    pains: await painsOf(tx, organizationId, clientId, 30),
    folds: await foldsOf(tx, organizationId, clientId),
    maxes: await maxesOf(tx, organizationId, clientId),
    goals: await goalsOf(tx, organizationId, clientId),
    /** Solo a che punto è: cosa arriverà dopo resta al coach. La settimana la calcola il telefono, che può essere senza rete. */
    path: path && { name: path.name, startsOn: path.startsOn, weeks: path.weeks },
    daily: await dailyOf(tx, organizationId, clientId),
    /** Solo sedute e scadenza: i pagamenti restano tra il coach e il suo registro. */
    review: asked ? { text: asked.text, shownName: asked.shownName, sent: !!asked.sentAt, published: !!asked.publishedAt } : null,
    pack: current ? { title: current.title, sessions: current.sessions, uses: current.uses, endsOn: current.endsOn } : null,
    notify: person!.notify,
    pushAvailable: hasPush(),
    noticesAvailable: hasPush() || hasMail(),
    checks: await tx.select({ id: check.id, name: check.name, questions: check.questions, dueOn: check.dueOn, answers: check.answers, submittedAt: check.submittedAt, reply: check.reply, repliedAt: check.repliedAt })
      .from(check).where(mine(check)).orderBy(desc(check.dueOn)).limit(30),
    measurements: (await tx.select({ id: measurement.id, kind: measurement.kind, value: measurement.value, measuredOn: measurement.measuredOn }).from(measurement).where(mine(measurement)).orderBy(measurement.measuredOn))
      .map(m => ({ ...m, value: String(Number(m.value)) })),
    activities: await activitiesOf(tx, organizationId, clientId),
    nutrition: target && target.until === null ? { kcal: target.kcal, protein: target.protein, carbs: target.carbs, fat: target.fat, note: target.note, plan: target.plan, since: target.since } : null,
    consents: await tx.select({ kind: consent.kind, textVersion: consent.textVersion, grantedAt: consent.grantedAt }).from(consent).where(and(mine(consent), isNull(consent.revokedAt))),
    events: await calendarOf(tx, organizationId, clientId),
    photosAvailable: hasStorage(),
  }
})
