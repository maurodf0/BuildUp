import type { Activity, CheckAnswers, CheckQuestion, DaySnapshot, LoggedSet, NutritionTarget } from '@buildup/shared'

/** Risposta di GET /api/v1/clients/:id, condivisa dalle viste della pagina. */
export interface ClientSession { id: string, dayId: string, snapshot: DaySnapshot, slots: Record<string, { note?: string, substituteId?: string }>, startedAt: number, endedAt: number | null, status: string, sets: LoggedSet[] }
export interface ClientCheck { id: string, name: string, questions: CheckQuestion[], dueOn: string, everyDays: number | null, answers: CheckAnswers | null, submittedAt: string | null, reply: string | null, repliedAt: string | null }
export interface ClientDetail {
  id: string
  name: string
  goal: string
  privateNote: string
  phone: string
  tags: string[]
  renewsOn: string | null
  archivedAt: string | null
  joined: boolean
  programs: { id: string, name: string, draftRev: number, publishedRev: number | null, endsOn: string | null, updatedAt: string }[]
  sessions: ClientSession[]
  checks: ClientCheck[]
  activities: Activity[]
  nutrition: (NutritionTarget & { since: number, until: number | null })[]
  measurements: { id: string, kind: string, value: string, measuredOn: string }[]
}
export interface ClientLift { id: string, name: string, points: { at: number, value: number }[], best: LoggedSet, bestAt: number }
export const measurePoints = (list: ClientDetail['measurements'], kind: string) =>
  list.filter(m => m.kind === kind).map(m => ({ at: new Date(`${m.measuredOn}T12:00`).getTime(), value: Number(m.value) }))
