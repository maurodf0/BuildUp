import type { Adherence, AdherenceArea, Part } from '@buildup/shared'

export interface AdherenceRow extends Omit<Adherence, 'weeks' | 'filled'> { id: string, name: string, joined: boolean, perWeek: number | null, before?: number, line: number[] }
export interface AdherenceDetail extends Adherence { perWeek: number | null, custom: boolean, joined: boolean, before?: number }
export const percentOf = (p: Part): number => p.of ? Math.min(100, Math.round(p.done / p.of * 100)) : 0
/** Un solo colore, più pieno dove si è più vicini a ciò che era chiesto. La cifra è sempre scritta. */
export const heat = (p: Part) => p.of ? { background: `color-mix(in oklab, var(--ui-primary) ${Math.round(4 + percentOf(p) * 0.3)}%, transparent)` } : {}
export const AREA_VIEW: Partial<Record<AdherenceArea, string>> = { calories: 'calorie', checks: 'check', habits: 'abitudini' }
