import { z } from 'zod'

/* Fastidi e limitazioni */
export const AREAS = ['neck', 'shoulder', 'elbow', 'wrist', 'upperback', 'lowerback', 'hip', 'knee', 'ankle', 'other'] as const
export type Area = typeof AREAS[number]
export const painSchema = z.object({
  sessionId: z.uuid().nullable(),
  exerciseId: z.string().min(1).max(80).nullable(),
  exerciseName: z.string().max(120),
  area: z.enum(AREAS),
  /** 1 lieve, 2 fa male, 3 ho dovuto fermarmi. */
  level: z.int().min(1).max(3),
  note: z.string().trim().max(500),
  at: z.int().positive(),
})
export type Pain = z.infer<typeof painSchema>
export const limitsSchema = z.object({
  areas: z.array(z.object({ area: z.enum(AREAS), note: z.string().trim().max(300).default('') })).max(10).default([]),
  /** Esercizi che il coach non vuole più in scheda. */
  avoid: z.array(z.string().min(1).max(80)).max(200).default([]),
})
export type Limits = z.infer<typeof limitsSchema>

const STRESS: [Area, RegExp][] = [
  ['neck', /scrollate|tirate al mento|lento|shoulder press|^crunch$/],
  ['shoulder', /panca (piana|inclinata|declinata|presa)|chest press|croci|\bdip\b|lento|shoulder press|arnold|alzate|tirate|pectoral|trazioni|lat machine|pullover|thruster|get up|sopra la testa|piegamenti|french|ruota/],
  ['elbow', /french|estensioni (tricipiti|sopra)|\bdip\b|presa stretta|kick ?back$|trazioni|curl (con|a martello|su panca|alla panca|al cavo|concentrato)|piegamenti/],
  ['wrist', /curl con bilanciere|piegamenti|front squat|french|panca .*bilanciere|farmer|burpee|swing/],
  ['upperback', /rematore|pulley|scrollate|tirate al mento|face pull|pec deck/],
  ['lowerback', /stacco|rematore (con bilanciere|al t-bar)|good morning|squat con bilanciere|front squat|iperestensioni|swing|thruster|sollevamento gambe|vogatore/],
  ['hip', /squat|affondi|stacco|hip thrust|pressa|adductor|abductor|step up|swing|good morning|thruster/],
  ['knee', /squat|affondi|pressa a|leg extension|leg curl|step up|nordic|burpee|corda|tapis|thruster|cyclette/],
  ['ankle', /calf|corda|burpee|tapis|affondi|squat/],
]
/** Articolazioni che l'esercizio può sollecitare, dedotte dal nome. È un promemoria per il coach, non una valutazione. */
export const stressOf = (name: string): Area[] => STRESS.filter(([, pattern]) => pattern.test(name.toLowerCase())).map(([area]) => area)
export function limitFor(exercise: { id: string, name: string }, limits: Limits | null | undefined): { avoid: boolean, areas: Area[] } | undefined {
  if (!limits) return undefined
  const limited = new Set(limits.areas.map(a => a.area))
  const areas = stressOf(exercise.name).filter(a => limited.has(a))
  const avoid = limits.avoid.includes(exercise.id)
  return avoid || areas.length ? { avoid, areas } : undefined
}

/* Scheda iniziale */
export const EQUIPMENT = ['bilanciere', 'manubri', 'kettlebell', 'cavi', 'macchina', 'multipower', 'corpo libero', 'attrezzi vari'] as const
export const personSchema = z.object({
  level: z.enum(['new', 'some', 'advanced']).nullable().default(null),
  days: z.int().min(1).max(7).nullable().default(null),
  minutes: z.int().min(15).max(240).nullable().default(null),
  /** Vuoto: palestra completa, nessun limite. */
  equipment: z.array(z.enum(EQUIPMENT)).max(8).default([]),
  sports: z.string().trim().max(300).default(''),
  injuries: z.string().trim().max(1000).default(''),
  /** Solo la scadenza: il documento resta al coach. */
  certificateOn: z.iso.date().nullable().default(null),
})
export type Person = z.infer<typeof personSchema>
export const hasEquipment = (equipment: string, person: Pick<Person, 'equipment'> | null | undefined): boolean =>
  !person?.equipment.length || equipment === 'corpo libero' || (person.equipment as string[]).includes(equipment)

/* Plicometro */
export const FOLD_SITES = ['chest', 'axilla', 'triceps', 'subscapular', 'abdomen', 'suprailiac', 'thigh'] as const
export type FoldSite = typeof FOLD_SITES[number]
export const foldsSchema = z.object({
  measuredOn: z.iso.date(),
  /** Millimetri. */
  values: z.partialRecord(z.enum(FOLD_SITES), z.number().min(2).max(100).multipleOf(0.5)).refine(v => Object.keys(v).length > 0),
})
export type Folds = z.infer<typeof foldsSchema>
export const foldSum = (values: Folds['values']): number => Math.round(Object.values(values).reduce((n, v) => n + v, 0) * 10) / 10
/** Solo le rilevazioni con gli stessi punti dell'ultima: sommare punti diversi darebbe un andamento falso. */
export function comparableFolds<T extends Folds>(list: T[]): T[] {
  const sorted = [...list].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn))
  const key = (f: Folds) => Object.keys(f.values).sort().join()
  const last = sorted.at(-1)
  return last ? sorted.filter(f => key(f) === key(last)) : []
}
