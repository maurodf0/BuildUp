import type { EventMark, GroupEvent } from '@buildup/shared'

export interface CalendarEvent extends GroupEvent { id: string, groupId: string, group: string, seriesId: string, marks: EventMark[] }
export interface GroupRow { id: string, name: string, members: { id: string, name: string }[], next: CalendarEvent | null, present: number, marked: number }
export interface GroupMember { id: string, name: string, joined: boolean, workouts: number, lastWorkoutAt: string | null, hasProgram: boolean, present: number, marked: number }
export interface GroupDetail { id: string, name: string, note: string, coachId: string, template: { id: string, name: string } | null, events: CalendarEvent[], members: GroupMember[] }
export interface Teammate { id: string, role: 'owner' | 'coach', name: string, email: string, clients: number }
export const answersOf = (e: CalendarEvent) => ({ yes: e.marks.filter(m => m.answer === 'yes').length, no: e.marks.filter(m => m.answer === 'no').length })
/** L'appello si fa da un'ora prima: di un incontro lontano contano solo le risposte. */
export const canCall = (e: Pick<GroupEvent, 'startsAt'>) => e.startsAt - 3_600_000 < Date.now()
export const isOver = (e: Pick<GroupEvent, 'startsAt' | 'minutes'>) => e.startsAt + e.minutes * 60_000 < Date.now()
