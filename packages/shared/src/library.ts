import { newId } from './ids.ts'
import type { Day } from './program.ts'

/** Libreria di base in italiano, comune a tutti i coach e in sola lettura. Gli id non cambiano mai. */
type Row = [name: string, muscle: string, equipment: string, step: string, flags?: string]

const rows: Row[] = [
  ['Panca piana con bilanciere', 'petto', 'bilanciere', '2.5'],
  ['Panca inclinata con bilanciere', 'petto', 'bilanciere', '2.5'],
  ['Panca piana con manubri', 'petto', 'manubri', '2', 'e'],
  ['Panca inclinata con manubri', 'petto', 'manubri', '2', 'e'],
  ['Panca inclinata al multipower', 'petto', 'multipower', '2.5'],
  ['Panca declinata con bilanciere', 'petto', 'bilanciere', '2.5'],
  ['Chest press', 'petto', 'macchina', '5'],
  ['Croci con manubri', 'petto', 'manubri', '1', 'e'],
  ['Croci ai cavi', 'petto', 'cavi', '2.5'],
  ['Pectoral machine', 'petto', 'macchina', '5'],
  ['Piegamenti a terra', 'petto', 'corpo libero', '1', 'b'],
  ['Dip alle parallele', 'petto', 'corpo libero', '1', 'b'],
  ['Trazioni alla sbarra', 'schiena', 'corpo libero', '1', 'b'],
  ['Trazioni presa supina', 'schiena', 'corpo libero', '1', 'b'],
  ['Lat machine presa larga', 'schiena', 'cavi', '5'],
  ['Lat machine presa stretta', 'schiena', 'cavi', '5'],
  ['Pulley basso', 'schiena', 'cavi', '5'],
  ['Rematore con bilanciere', 'schiena', 'bilanciere', '2.5'],
  ['Rematore con manubrio', 'schiena', 'manubri', '2', 'e'],
  ['Rematore al T-bar', 'schiena', 'bilanciere', '2.5'],
  ['Rematore alla macchina', 'schiena', 'macchina', '5'],
  ['Pullover al cavo', 'schiena', 'cavi', '2.5'],
  ['Stacco da terra', 'schiena', 'bilanciere', '5'],
  ['Stacco sumo', 'glutei', 'bilanciere', '5'],
  ['Iperestensioni', 'schiena', 'corpo libero', '1', 'b'],
  ['Scrollate con manubri', 'schiena', 'manubri', '2', 'e'],
  ['Lento avanti con bilanciere', 'spalle', 'bilanciere', '2.5'],
  ['Lento avanti con manubri', 'spalle', 'manubri', '2', 'e'],
  ['Shoulder press', 'spalle', 'macchina', '5'],
  ['Arnold press', 'spalle', 'manubri', '1', 'e'],
  ['Alzate laterali', 'spalle', 'manubri', '1', 'e'],
  ['Alzate laterali al cavo', 'spalle', 'cavi', '1.25'],
  ['Alzate frontali', 'spalle', 'manubri', '1', 'e'],
  ['Alzate posteriori', 'spalle', 'manubri', '1', 'e'],
  ['Reverse pec deck', 'spalle', 'macchina', '5'],
  ['Face pull', 'spalle', 'cavi', '2.5'],
  ['Tirate al mento', 'spalle', 'bilanciere', '2.5'],
  ['Curl con bilanciere', 'bicipiti', 'bilanciere', '2.5'],
  ['Curl con manubri', 'bicipiti', 'manubri', '1', 'e'],
  ['Curl a martello', 'bicipiti', 'manubri', '1', 'e'],
  ['Curl su panca inclinata', 'bicipiti', 'manubri', '1', 'e'],
  ['Curl alla panca Scott', 'bicipiti', 'bilanciere', '2.5'],
  ['Curl al cavo', 'bicipiti', 'cavi', '2.5'],
  ['Curl concentrato', 'bicipiti', 'manubri', '1', 'e'],
  ['Estensioni tricipiti al cavo', 'tricipiti', 'cavi', '2.5'],
  ['Estensioni sopra la testa al cavo', 'tricipiti', 'cavi', '2.5'],
  ['French press', 'tricipiti', 'bilanciere', '2.5'],
  ['Panca presa stretta', 'tricipiti', 'bilanciere', '2.5'],
  ['Kick back', 'tricipiti', 'manubri', '1', 'e'],
  ['Dip tra panche', 'tricipiti', 'corpo libero', '1', 'b'],
  ['Squat con bilanciere', 'quadricipiti', 'bilanciere', '2.5'],
  ['Front squat', 'quadricipiti', 'bilanciere', '2.5'],
  ['Hack squat', 'quadricipiti', 'macchina', '5'],
  ['Goblet squat', 'quadricipiti', 'manubri', '2'],
  ['Pressa a 45 gradi', 'quadricipiti', 'macchina', '10'],
  ['Leg extension', 'quadricipiti', 'macchina', '5'],
  ['Affondi in camminata', 'quadricipiti', 'manubri', '2', 'e'],
  ['Affondi indietro', 'quadricipiti', 'manubri', '2', 'e'],
  ['Squat bulgaro', 'quadricipiti', 'manubri', '2', 'e'],
  ['Step up', 'quadricipiti', 'manubri', '2', 'e'],
  ['Stacco rumeno', 'femorali', 'bilanciere', '2.5'],
  ['Stacco rumeno con manubri', 'femorali', 'manubri', '2', 'e'],
  ['Stacco a gambe tese', 'femorali', 'bilanciere', '2.5'],
  ['Good morning', 'femorali', 'bilanciere', '2.5'],
  ['Leg curl sdraiato', 'femorali', 'macchina', '5'],
  ['Leg curl seduto', 'femorali', 'macchina', '5'],
  ['Nordic curl', 'femorali', 'corpo libero', '1', 'b'],
  ['Hip thrust', 'glutei', 'bilanciere', '5'],
  ['Ponte glutei', 'glutei', 'corpo libero', '1', 'b'],
  ['Kickback al cavo', 'glutei', 'cavi', '1.25'],
  ['Abductor machine', 'glutei', 'macchina', '5'],
  ['Adductor machine', 'adduttori', 'macchina', '5'],
  ['Calf in piedi', 'polpacci', 'macchina', '5'],
  ['Calf seduto', 'polpacci', 'macchina', '2.5'],
  ['Calf alla pressa', 'polpacci', 'macchina', '10'],
  ['Plank', 'addome', 'corpo libero', '1', 's'],
  ['Plank laterale', 'addome', 'corpo libero', '1', 's'],
  ['Crunch', 'addome', 'corpo libero', '1', 'b'],
  ['Crunch al cavo', 'addome', 'cavi', '2.5'],
  ['Crunch inverso', 'addome', 'corpo libero', '1', 'b'],
  ['Sollevamento gambe alla sbarra', 'addome', 'corpo libero', '1', 'b'],
  ['Russian twist', 'addome', 'corpo libero', '1', 'b'],
  ['Ruota per addominali', 'addome', 'corpo libero', '1', 'b'],
  ['Pallof press', 'addome', 'cavi', '2.5'],
  ['Dead bug', 'addome', 'corpo libero', '1', 'b'],
  ['Farmer walk', 'corpo intero', 'manubri', '2', 'se'],
  ['Kettlebell swing', 'corpo intero', 'kettlebell', '4'],
  ['Turkish get up', 'corpo intero', 'kettlebell', '4'],
  ['Thruster', 'corpo intero', 'bilanciere', '2.5'],
  ['Burpee', 'corpo intero', 'corpo libero', '1', 'b'],
  ['Tapis roulant', 'cardio', 'macchina', '1', 's'],
  ['Cyclette', 'cardio', 'macchina', '1', 's'],
  ['Vogatore', 'cardio', 'macchina', '1', 's'],
  ['Corda', 'cardio', 'attrezzi vari', '1', 's'],
  ['Rotazioni esterne al cavo', 'spalle', 'cavi', '1.25'],
  ['Scapular pull up', 'schiena', 'corpo libero', '1', 'b'],
]

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')

export const baseExercises = rows.map(([name, muscle, equipment, step, flags = '']) => ({
  id: `base-${slug(name)}`,
  name,
  muscle,
  equipment,
  step,
  /** b: corpo libero. s: a tempo. e: peso riferito al singolo manubrio. */
  measure: flags.includes('s') ? 'seconds' as const : 'reps' as const,
  loaded: !flags.includes('b') && flags !== 's',
  loadNote: flags.includes('e') ? 'each' as const : null,
}))

type StarterRow = [exercise: string, sets: number, reps: string, rest: number]
const starters: [name: string, days: [name: string, rows: StarterRow[]][]][] = [
  ['Tre giorni, tutto il corpo', [
    ['Corpo intero A', [['Squat con bilanciere', 3, '6-8', 150], ['Panca piana con bilanciere', 3, '6-8', 150], ['Lat machine presa larga', 3, '8-10', 90], ['Stacco rumeno', 3, '8-10', 120], ['Alzate laterali', 3, '12-15', 60], ['Plank', 3, '30-45', 60]]],
    ['Corpo intero B', [['Stacco da terra', 3, '5', 180], ['Lento avanti con manubri', 3, '8-10', 120], ['Rematore con manubrio', 3, '8-10', 90], ['Leg extension', 3, '10-12', 75], ['Curl con manubri', 3, '10-12', 60], ['Crunch al cavo', 3, '12-15', 60]]],
    ['Corpo intero C', [['Pressa a 45 gradi', 3, '8-10', 120], ['Panca inclinata con manubri', 3, '8-10', 120], ['Pulley basso', 3, '8-10', 90], ['Leg curl sdraiato', 3, '10-12', 75], ['Estensioni tricipiti al cavo', 3, '10-12', 60], ['Calf in piedi', 3, '12-15', 60]]],
  ]],
  ['Quattro giorni, sopra e sotto', [
    ['Parte alta, forza', [['Panca piana con bilanciere', 4, '5-6', 180], ['Rematore con bilanciere', 4, '6-8', 150], ['Lento avanti con bilanciere', 3, '6-8', 120], ['Trazioni alla sbarra', 3, '6-10', 120], ['Curl con bilanciere', 3, '8-10', 75], ['French press', 3, '8-10', 75]]],
    ['Parte bassa, forza', [['Squat con bilanciere', 4, '5-6', 180], ['Stacco rumeno', 4, '6-8', 150], ['Affondi indietro', 3, '8-10', 90], ['Leg curl seduto', 3, '8-10', 90], ['Calf in piedi', 4, '8-10', 60], ['Pallof press', 3, '10-12', 60]]],
    ['Parte alta, volume', [['Panca inclinata con manubri', 4, '8-12', 120], ['Lat machine presa stretta', 4, '8-12', 90], ['Croci ai cavi', 3, '12-15', 60], ['Alzate laterali', 4, '12-15', 60], ['Curl a martello', 3, '10-12', 60], ['Estensioni sopra la testa al cavo', 3, '10-12', 60]]],
    ['Parte bassa, volume', [['Pressa a 45 gradi', 4, '10-12', 120], ['Hip thrust', 4, '8-12', 120], ['Leg extension', 3, '12-15', 75], ['Leg curl sdraiato', 3, '12-15', 75], ['Calf seduto', 4, '12-15', 60], ['Crunch inverso', 3, '12-15', 60]]],
  ]],
]
function toDays(days: [string, StarterRow[]][]): Day[] {
  return days.map(([name, rows]) => ({
    id: newId(), name, week: 1, estimatedMinutes: 1,
    blocks: rows.map(([exercise, sets, reps, restSeconds]) => {
      const found = baseExercises.find(e => e.name === exercise)
      if (!found) throw new Error(`Esercizio di base mancante: ${exercise}`)
      const [min, max = min] = reps.split('-').map(Number) as [number, number?]
      return { id: newId(), restSeconds, slots: [{ id: newId(), exerciseId: found.id, sets, target: { min, max }, alternatives: [] }] }
    }),
  }))
}

/** Schede di partenza, con id nuovi a ogni chiamata. */
export const starterPrograms = (): { name: string, days: Day[] }[] => starters.map(([name, days]) => ({ name, days: toDays(days) }))
