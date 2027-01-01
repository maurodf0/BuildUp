import type { CheckAnswers, CheckQuestion, ClientMax, Day, Days, DaySnapshot, EventMark, Exercise, GroupEvent, Limits, LoggedSet, Pain, Person, PhaseKind, Stall, StallChoice, StallPatch } from '@buildup/shared'

/** Ciò che l'app legge dal pannello. Gli stessi indirizzi, solo i campi che servono qui. */
interface Named { id: string, name: string }
export interface CoachEvent extends GroupEvent { id: string, groupId: string, group: string, marks: EventMark[] }
export interface CoachToday {
  events: CoachEvent[]
  clients: number
  waiting: Named[]
  idle: (Named & { lastWorkoutAt: string | null })[]
  slowing: (Named & { recent: number, before: number })[]
  trained: { id: string, clientId: string, name: string, day: Day, done: Record<string, number>, startedAt: string, status: 'active' | 'completed' }[]
  checks: { id: string, clientId: string, name: string, title: string, submittedAt: string }[]
  increases: (Named & { count: number })[]
  tests: (CoachTest & { clientId: string, client: string })[]
  pains: (Named & { clientId: string, exercise: string, area: string, level: number, at: string })[]
  expiring: { id: string, clientId: string, name: string, title: string, endsOn: string }[]
  phases: (Named & { kind: PhaseKind, startsOn: string })[]
  /** Assenti nei server precedenti. */
  stalls?: (Named & { exercises: string[] })[]
  jumps?: (Named & { kind: 'sets' | 'volume', value: number, usual: number })[]
  paths?: (Named & { title: string, programId: string | null, on: string, state: 'late' | 'ending' })[]
  requests: Named[]
  videos: Named[]
  reviews: Named[]
  packages: Named[]
  renewals: Named[]
  certificates: Named[]
}
export interface CoachClientRow extends Named { goal: string, archived: boolean, joined: boolean, tags: string[], lastWorkoutAt: string | null, program: string | null }
export interface CoachIncrease { sessionId: string, slotId: string, exercise: string, day: string, from: string, to: string, at: number }
export interface CoachTest { sessionId: string, slotId: string, exerciseId: string, exercise: string, from: string | null, to: string, at: number }
export type QuickChoice = Exclude<StallChoice, 'variant'>
export interface CoachStall extends Stall { exerciseId: string, exercise: string, advice: QuickChoice, previews: Record<QuickChoice, StallPatch> }
export interface CoachCheck { id: string, name: string, questions: CheckQuestion[], dueOn: string, answers: CheckAnswers | null, submittedAt: string | null, reply: string | null }
export interface CoachSession { id: string, snapshot: DaySnapshot, startedAt: number, endedAt: number | null, status: string, slots: Record<string, { note?: string }>, sets: LoggedSet[] }
export interface CoachClient extends Named {
  goal: string
  phone: string
  privateNote: string
  archivedAt: string | null
  joined: boolean
  limits: Limits | null
  pains: (Pain & { id: string, handled: boolean })[]
  increases: CoachIncrease[]
  stalls?: CoachStall[]
  tests: CoachTest[]
  maxes: (ClientMax & { name: string })[]
  programs: { id: string, name: string, draftRev: number, publishedRev: number | null, endsOn: string | null }[]
  sessions: CoachSession[]
  checks: CoachCheck[]
}
export interface CoachProgram { id: string, name: string, clientId: string | null, clientName: string | null, draft: { name: string, days: Days }, draftRev: number, publishedRev: number | null, endsOn: string | null, limits: Limits | null, person: Person | null, maxes: Record<string, string>, last: Record<string, { startedAt: number, sets: { weightKg: string | null, amount: number }[] }> }
export type CoachExercise = Exercise & { muscle: string }
export interface CoachGroupRow extends Named { members: Named[], next: CoachEvent | null, present: number, marked: number }
export interface CoachGroup extends Named { events: CoachEvent[], members: (Named & { workouts: number, present: number, marked: number })[] }
