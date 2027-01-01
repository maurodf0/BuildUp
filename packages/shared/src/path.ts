import { z } from 'zod'
import { phaseSchema } from './phases.ts'
import { habitGoalsSchema } from './progress.ts'
import type { HabitGoals } from './progress.ts'

/* Percorsi pronti: schede, check e obiettivi con la loro settimana. Si preparano una volta e si assegnano a chiunque. */
const week = z.int().min(1).max(52)
export const pathContentSchema = z.object({
  programs: z.array(z.object({ id: z.string().min(1).max(40), week, templateId: z.uuid() })).max(20).default([]),
  /** Il check si riceve all'inizio della settimana indicata e scade alla fine. */
  checks: z.array(z.object({ id: z.string().min(1).max(40), week, templateId: z.uuid(), everyWeeks: z.int().min(1).max(12).nullable().default(null) })).max(10).default([]),
  phases: z.array(phaseSchema).max(16).default([]),
  habits: habitGoalsSchema.nullable().default(null),
  weeklyWorkouts: z.int().min(1).max(7).nullable().default(null),
})
export type PathContent = z.infer<typeof pathContentSchema>
export const pathInputSchema = z.object({ name: z.string().trim().min(1).max(120), note: z.string().trim().max(1000).default(''), weeks: week, content: pathContentSchema })
  .superRefine((p, ctx) => {
    for (const key of ['programs', 'checks'] as const) p.content[key].forEach((x, i) => { if (x.week > p.weeks) ctx.addIssue({ code: 'custom', path: ['content', key, i, 'week'], message: 'Oltre la fine' }) })
    if (new Set(p.content.programs.map(x => x.week)).size < p.content.programs.length) ctx.addIssue({ code: 'custom', path: ['content', 'programs'], message: 'Due schede nella stessa settimana' })
    if (p.content.phases.reduce((n, x) => n + x.weeks, 0) > p.weeks) ctx.addIssue({ code: 'custom', path: ['content', 'phases'], message: 'Fasi più lunghe del percorso' })
  })
export type PathInput = z.infer<typeof pathInputSchema>

const DAY = 86_400_000
export const shiftDay = (day: string, days: number): string => new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10)
export const pathEnd = (startsOn: string, weeks: number): string => shiftDay(startsOn, weeks * 7 - 1)
export interface PathStep { key: string, /** goals: abitudini e allenamenti a settimana, dal primo giorno. */ kind: 'program' | 'check' | 'goals', templateId: string, week: number, /** Giorno in cui parte. */ on: string, /** Ultimo giorno: della scheda, o per rispondere al check. */ until: string }
/** Un passo già avviato non si ripete, anche se due richieste arrivano insieme: la chiave è la stessa. */
export type AssignedStep = PathStep & { name: string, programId?: string, goals?: { habits: HabitGoals | null, weeklyWorkouts: number | null }, state: 'waiting' | 'done' | 'skipped' }
export function pathSteps(path: Pick<PathInput, 'weeks' | 'content'>, startsOn: string): PathStep[] {
  const on = (w: number) => shiftDay(startsOn, (w - 1) * 7)
  const programs = [...path.content.programs].sort((a, b) => a.week - b.week)
  const { habits, weeklyWorkouts } = path.content
  return [
    ...habits || weeklyWorkouts ? [{ key: 'goals', kind: 'goals' as const, templateId: '', week: 1, on: startsOn, until: pathEnd(startsOn, path.weeks) }] : [],
    ...programs.map((p, i) => ({ key: p.id, kind: 'program' as const, templateId: p.templateId, week: p.week, on: on(p.week), until: shiftDay(on(programs[i + 1]?.week ?? path.weeks + 1), -1) })),
    ...path.content.checks.flatMap(c => Array.from({ length: c.everyWeeks ? Math.floor((path.weeks - c.week) / c.everyWeeks) + 1 : 1 }, (_, i) => c.week + i * (c.everyWeeks ?? 0))
      .map(w => ({ key: `${c.id}:${w}`, kind: 'check' as const, templateId: c.templateId, week: w, on: on(w), until: shiftDay(on(w), 6) }))),
  ].sort((a, b) => a.on.localeCompare(b.on) || b.kind.localeCompare(a.kind))
}
/** Settimana in corso, da 1. Zero se non è ancora cominciato; oltre la durata se è finito. */
export const pathWeek = (startsOn: string, today: string): number => today < startsOn ? 0 : Math.floor((Date.parse(today) - Date.parse(startsOn)) / DAY / 7) + 1
/** Prossimo giorno in cui c'è qualcosa da avviare. */
export const nextStepOn = (steps: Pick<AssignedStep, 'on' | 'state'>[]): string | null => steps.filter(s => s.state === 'waiting').map(s => s.on).sort()[0] ?? null
