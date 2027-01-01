import { and, eq } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import type { Tx } from '../db/client.ts'
import { auditLog, check, client, consent, measurement, photo, programVersion, review } from '../db/schema.ts'
import { dailyOf } from './daily.ts'
import { formVideosOf } from './form-videos.ts'
import { goalsOf } from './goals.ts'
import { pathOf } from './paths.ts'
import { calendarOf } from './groups.ts'
import { activitiesOf, sessionsOf } from './history.ts'
import { nutritionOf } from './nutrition.ts'
import { maxesOf } from './maxes.ts'
import { foldsOf, painsOf } from './person.ts'
import { packagesOf } from './packages.ts'
import { hasStorage, useStorageBucket } from './storage.ts'

/** Tutto ciò che riguarda un cliente, tranne le note private del coach (vedi PLAN.md, punti da verificare). */
export async function exportClient(tx: Tx, organizationId: string, clientId: string) {
  const mine = <T extends { organizationId: AnyPgColumn, clientId: AnyPgColumn }>(t: T) => and(eq(t.organizationId, organizationId), eq(t.clientId, clientId))
  const [profile] = await tx.select({ name: client.name, goal: client.goal, phone: client.phone, renewsOn: client.renewsOn, habits: client.habits, person: client.person, limits: client.limits, phases: client.phases, createdAt: client.createdAt }).from(client).where(and(eq(client.organizationId, organizationId), eq(client.id, clientId)))
  const photos = await tx.select().from(photo).where(mine(photo))
  return {
    exportedAt: new Date(),
    profile,
    programs: await tx.select({ number: programVersion.number, publishedAt: programVersion.publishedAt, content: programVersion.content }).from(programVersion).where(mine(programVersion)),
    workouts: await sessionsOf(tx, organizationId, clientId, 10_000),
    checks: await tx.select({ name: check.name, questions: check.questions, answers: check.answers, submittedAt: check.submittedAt, reply: check.reply }).from(check).where(mine(check)),
    measurements: await tx.select({ kind: measurement.kind, value: measurement.value, measuredOn: measurement.measuredOn, source: measurement.source }).from(measurement).where(mine(measurement)),
    activities: await activitiesOf(tx, organizationId, clientId, 100_000),
    daily: await dailyOf(tx, organizationId, clientId, 3650),
    packages: await packagesOf(tx, organizationId, clientId),
    pains: await painsOf(tx, organizationId, clientId, 10_000),
    skinfolds: await foldsOf(tx, organizationId, clientId),
    maxes: await maxesOf(tx, organizationId, clientId),
    goals: await goalsOf(tx, organizationId, clientId),
    path: await pathOf(tx, organizationId, clientId),
    groupEvents: await calendarOf(tx, organizationId, clientId, new Date(0)),
    techniqueVideos: hasStorage() ? await formVideosOf(tx, organizationId, clientId) : [],
    nutrition: await nutritionOf(tx, organizationId, clientId),
    review: (await tx.select({ text: review.text, shownName: review.shownName, askedAt: review.askedAt, sentAt: review.sentAt, publishedAt: review.publishedAt, consentVersion: review.consentVersion }).from(review).where(mine(review)))[0] ?? null,
    consents: await tx.select({ kind: consent.kind, textVersion: consent.textVersion, grantedAt: consent.grantedAt, revokedAt: consent.revokedAt }).from(consent).where(mine(consent)),
    photos: await Promise.all(photos.filter(p => p.uploadedAt).map(async p => ({ pose: p.pose, takenOn: p.takenOn, url: hasStorage() ? await useStorageBucket().downloadUrl(p.storageKey) : null }))),
  }
}

export const audit = (tx: Tx, organizationId: string, userId: string, action: string, entityId?: string) =>
  tx.insert(auditLog).values({ organizationId, userId, action, entityId })
