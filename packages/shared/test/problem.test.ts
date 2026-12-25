import { expect, it, vi } from 'vitest'
import { createReporter, describeProblem, problemSchema } from '../src/problem.ts'

const where = { app: 'mobile', version: '1.0', route: '/check/:id()' } as const
it('il messaggio, che può contenere dati personali, non esce mai', () => {
  const error = new TypeError('peso 71,4 di Giulia')
  const problem = describeProblem(error, where)
  expect(JSON.stringify(problem)).not.toMatch(/71|Giulia/)
  expect(problem.name).toBe('TypeError')
  expect(problem.frames[0]).toMatch(/^problem\.test\.ts:\d+:\d+$/)
  expect(problemSchema.safeParse(problem).success).toBe(true)
  expect(problemSchema.safeParse(describeProblem('stringa', where)).success).toBe(true)
})
it('la stessa segnalazione parte una volta sola', () => {
  const send = vi.fn()
  const report = createReporter(send)
  const error = new Error('x')
  report(error, where)
  report(error, where)
  expect(send).toHaveBeenCalledOnce()
})
