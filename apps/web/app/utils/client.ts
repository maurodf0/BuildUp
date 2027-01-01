import type { Activity, AssignedStep, CheckAnswers, CheckQuestion, ClientMax, Daily, DaySnapshot, HabitGoals, LoggedSet, Folds, GoalView, Limits, NutritionTarget, PackageInput, Pain, Person, PhasePlan, Stall, StallChoice, StallPatch } from '@buildup/shared'

/** Risposta di GET /api/v1/clients/:id, condivisa dalle viste della pagina. */
export interface ClientSession { id: string, dayId: string, programVersionId: string, snapshot: DaySnapshot, slots: Record<string, { note?: string, substituteId?: string }>, startedAt: number, endedAt: number | null, status: string, sets: LoggedSet[] }
export interface ClientCheck { id: string, name: string, questions: CheckQuestion[], dueOn: string, everyDays: number | null, answers: CheckAnswers | null, submittedAt: string | null, reply: string | null, repliedAt: string | null }
export type ClientPackage = PackageInput & { id: string, clientId: string, uses: string[] }
export interface ClientIncrease { sessionId: string, slotId: string, exercise: string, day: string, from: string, to: string, at: number }
export interface ClientTest { sessionId: string, slotId: string, exerciseId: string, exercise: string, from: string | null, to: string, at: number }
export interface ClientStall extends Stall { exerciseId: string, exercise: string, advice: Exclude<StallChoice, 'variant'>, previews: Record<Exclude<StallChoice, 'variant'>, StallPatch> }
export type ClientPain = Pain & { id: string, handled: boolean }
export interface ClientDetail {
  person: Person | null
  limits: Limits | null
  phases: PhasePlan | null
  pains: ClientPain[]
  folds: (Folds & { id: string })[]
  habits: HabitGoals | null
  daily: Daily[]
  packages: ClientPackage[]
  increases: ClientIncrease[]
  stalls: ClientStall[]
  goals: GoalView[]
  path: { id: string, pathId: string | null, name: string, startsOn: string, endsOn: string, weeks: number, /** Da 1; zero se non è ancora cominciato. */ week: number, steps: AssignedStep[] } | null
  maxes: (ClientMax & { name: string })[]
  tests: ClientTest[]
  review: { askedAt: string, text: string | null, shownName: string | null, sentAt: string | null, publishedAt: string | null } | null
  freeWorkouts: boolean
  /** Allenamenti a settimana chiesti. Null: quanti sono i giorni della scheda. */
  weeklyWorkouts: number | null
  coachId: string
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
/** Scarica un PDF. L'errore resta nella pagina, invece di aprirne una bianca. */
export const downloadPdf = async (path: string, name: string) => download(await $fetch<Blob>(path, { responseType: 'blob' }), `${name}.pdf`)
export const measurePoints = (list: ClientDetail['measurements'], kind: string) =>
  list.filter(m => m.kind === kind).map(m => ({ at: new Date(`${m.measuredOn}T12:00`).getTime(), value: Number(m.value) }))
