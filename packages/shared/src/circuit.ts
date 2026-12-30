import { z } from 'zod'
import type { Block } from './program.ts'

/**
 * Blocco a tempo. interval: lavoro e pausa alternati. emom: un esercizio allo scoccare di ogni intervallo. amrap: più giri possibile.
 * I giri sono le serie: chi ha un'app vecchia vede lo stesso blocco come serie normali.
 */
export const circuitSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('interval'), work: z.int().min(5).max(3600), rest: z.int().min(0).max(600) }),
  z.object({ kind: z.literal('emom'), every: z.int().min(20).max(600) }),
  z.object({ kind: z.literal('amrap'), seconds: z.int().min(60).max(3600) }),
])
export type Circuit = z.infer<typeof circuitSchema>
export const CIRCUITS = ['interval', 'emom', 'amrap'] as const

/** Secondi per prepararsi dopo aver toccato Inizia. */
export const LEAD_IN = 10
/** Partenza salvata sul telefono. In pausa il tempo si ferma a `pausedAt`; ripartire sposta in avanti l'inizio. */
export const circuitRunSchema = z.object({ sessionId: z.string(), blockId: z.string(), startedAt: z.number(), pausedAt: z.number().nullable() })
export type CircuitRun = z.infer<typeof circuitRunSchema>
export interface CircuitPhase { kind: 'ready' | 'work' | 'rest', /** Vuoto per amrap: si gira su tutti. */ slotId?: string, round: number, /** Secondi dall'inizio. */ from: number, to: number }

export const roundsOf = (block: Block): number => Math.max(...block.slots.map(s => s.sets))
/** Tutta la sequenza, calcolata in partenza: a schermo spento basta sapere quando si è cominciato. */
export function circuitPhases(block: Block): CircuitPhase[] {
  const timer = block.timer
  if (!timer) return []
  const phases: CircuitPhase[] = [{ kind: 'ready', round: 0, from: 0, to: LEAD_IN }]
  let at = LEAD_IN
  const push = (kind: 'work' | 'rest', seconds: number, round: number, slotId?: string) => {
    if (seconds <= 0) return
    phases.push({ kind, round, from: at, to: at + seconds, ...(slotId ? { slotId } : {}) })
    at += seconds
  }
  if (timer.kind === 'amrap') {
    push('work', timer.seconds, 0)
    return phases
  }
  for (let round = 0; round < roundsOf(block); round++) {
    for (const slot of block.slots.filter(s => round < s.sets)) {
      push('work', timer.kind === 'interval' ? timer.work : timer.every, round, slot.id)
      if (timer.kind === 'interval') push('rest', timer.rest, round, slot.id)
    }
  }
  // Dopo l'ultimo lavoro non c'è nulla da recuperare.
  while (phases.at(-1)?.kind === 'rest') phases.pop()
  return phases
}
export const circuitSeconds = (block: Block): number => circuitPhases(block).at(-1)?.to ?? 0

export interface CircuitNow { phase: CircuitPhase, index: number, /** Secondi che restano, arrotondati per eccesso. */ left: number, next?: CircuitPhase }
/** A che punto si è. `undefined` quando è finito. */
export function circuitAt(phases: CircuitPhase[], elapsedMs: number): CircuitNow | undefined {
  const at = Math.max(0, elapsedMs / 1000)
  const index = phases.findIndex(p => at < p.to)
  const phase = phases[index]
  if (!phase) return undefined
  return { phase, index, left: Math.max(1, Math.ceil(phase.to - at)), ...(phases[index + 1] ? { next: phases[index + 1]! } : {}) }
}

export interface CircuitSet { slotId: string, setIndex: number, amount: number }
/** Serie da registrare quando ci si ferma. Conta solo il lavoro finito; negli intervalli a tempo anche metà di quello in corso. */
export function circuitSets(block: Block, elapsedMs: number, isTimed: (exerciseId: string) => boolean): CircuitSet[] {
  const timer = block.timer
  if (!timer || timer.kind === 'amrap') return []
  const at = elapsedMs / 1000
  return circuitPhases(block).flatMap((p) => {
    const slot = p.kind === 'work' ? block.slots.find(s => s.id === p.slotId) : undefined
    if (!slot) return []
    const done = Math.min(p.to, at) - p.from
    const timed = isTimed(slot.exerciseId)
    if (done < p.to - p.from && !(timed && timer.kind === 'interval' && done >= (p.to - p.from) / 2)) return []
    return [{ slotId: slot.id, setIndex: p.round, amount: timed && timer.kind === 'interval' ? Math.round(done) : slot.target.max }]
  })
}

/** Il blocco pronto per il tempo scelto: giri uguali per tutti, e secondi scritti dove l'esercizio si misura così. */
export function withCircuit(block: Block, timer: Circuit | undefined, rounds: number, isTimed: (exerciseId: string) => boolean): Block {
  if (!timer) {
    const { timer: _, ...rest } = block
    return { ...rest, restSeconds: rest.restSeconds || 90 }
  }
  return {
    ...block, timer, restSeconds: timer.kind === 'interval' ? timer.rest : 0,
    slots: block.slots.map(({ technique: _, progression: __, test: ___, ...s }) => ({
      ...s, sets: timer.kind === 'amrap' ? 1 : Math.min(20, Math.max(1, rounds)),
      ...(timer.kind === 'interval' && isTimed(s.exerciseId) ? { target: { min: timer.work, max: timer.work } } : {}),
    })),
  }
}
