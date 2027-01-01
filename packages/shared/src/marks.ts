import { z } from 'zod'

/* Segni del coach sopra un video. Le coordinate sono in larghezze del fotogramma: restano giuste a qualsiasi dimensione. */
export const SHAPES = { line: 2, angle: 3, circle: 2 } as const
export type ShapeKind = keyof typeof SHAPES
const point = z.tuple([z.number().min(0).max(1), z.number().min(0).max(4)])
export const shapeSchema = z.object({ kind: z.enum(['line', 'angle', 'circle']), points: z.array(point).min(2).max(3) }).refine(s => s.points.length === SHAPES[s.kind])
export type Shape = z.infer<typeof shapeSchema>
export const momentSchema = z.object({ /** Secondi dall'inizio. */ at: z.number().min(0).max(3600), note: z.string().trim().max(300).default(''), shapes: z.array(shapeSchema).max(12).default([]) })
export type Moment = z.infer<typeof momentSchema>
export const momentsSchema = z.array(momentSchema).max(12)
/** Un momento senza disegni né testo non dice nulla. */
export const filledMoments = (list: Moment[]): Moment[] => list.filter(m => m.shapes.length || m.note.trim()).sort((a, b) => a.at - b.at)

/** Gradi nel punto centrale, da 0 a 180. */
export function angleOf([a, b, c]: Shape['points']): number {
  const turn = Math.atan2(c![1] - b![1], c![0] - b![0]) - Math.atan2(a![1] - b![1], a![0] - b![0])
  const degrees = Math.abs(turn * 180 / Math.PI)
  return Math.round(degrees > 180 ? 360 - degrees : degrees)
}
export const momentTime = (at: number): string => `${Math.floor(at / 60)}:${String(Math.floor(at % 60)).padStart(2, '0')},${Math.floor(at * 10 % 10)}`
