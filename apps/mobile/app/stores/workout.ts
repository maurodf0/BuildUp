import {
  adjustTimer, blockOf, buildSteps, canRemove, circuitPhases, circuitSets, daySlots, formatDecimal, freeSnapshot, newId, extraRounds, nextSetIndex, nextStep, parseDecimal, stepDecimal, stepKey, suggestAttempt, suggestExtra, suggestSet, techniqueAt,
} from '@buildup/shared'
import type { Area, DecimalError, Exercise, LoggedSet, RestTimer, SetExtra, Slot, Technique } from '@buildup/shared'
import type { Draft, PastPerformance, Repository, SessionDetail, Today } from '~/db/repository'

export type FieldError = DecimalError | 'amount'

export const useWorkoutStore = defineStore('workout', () => {
  const nuxt = useNuxtApp()
  const alert = useRestAlert()
  const sync = useSyncStore()

  const today = shallowRef<Today | null>(null)
  const session = shallowRef<SessionDetail | null>(null)
  /** Per ogni esercizio della sessione, le ultime volte in cui è stato svolto. */
  const past = shallowRef<Record<string, PastPerformance[]>>({})
  const saving = ref<'saved' | 'saving' | 'error'>('saved')
  const editing = shallowRef<LoggedSet | null>(null)
  /** Serie a cui si è scelto di non aggiungere altre mini-serie. */
  const enough = ref<string>()
  const input = ref<Draft>({ weight: '', amount: '' })
  const errors = ref<{ weight?: FieldError, amount?: FieldError }>({})

  const repo = (): Promise<Repository> => nuxt.$database()
  const language = () => nuxt.$i18n.localeProperties.value.language ?? 'it-IT'
  const show = (value: string | null) => value === null ? '' : formatDecimal(value, language())

  const steps = computed(() => session.value ? buildSteps(session.value.snapshot.day) : [])
  const slots = computed(() => session.value ? daySlots(session.value.snapshot.day) : [])
  const slot = computed(() => slots.value.find(s => s.id === session.value?.currentSlotId))
  const block = computed(() => slot.value && blockOf(session.value!.snapshot.day, slot.value.id))
  const setsOf = (slotId: string) => (session.value?.sets ?? []).filter(s => s.slotId === slotId).sort((a, b) => a.setIndex - b.setIndex)
  const exerciseById = (id: string): Exercise => session.value!.snapshot.exercises.find(e => e.id === id)!
  const exerciseOf = (s: Slot): Exercise => exerciseById(session.value?.slots[s.id]?.substituteId ?? s.exerciseId)
  const exercise = computed(() => slot.value && exerciseOf(slot.value))
  const previousSets = computed(() => (exercise.value && past.value[exercise.value.id]?.[0]?.sets) ?? [])
  const openIndex = computed(() => slot.value && nextSetIndex(steps.value, session.value!.sets, slot.value.id))
  const upcoming = computed(() => nextStep(steps.value, session.value?.sets ?? [], slot.value && { slotId: slot.value.id, setIndex: slot.value.sets - 1 }))
  const remaining = computed(() => steps.value.filter(s => !session.value!.sets.some(d => d.slotId === s.slotId && d.setIndex === s.setIndex)).length)

  const slotById = (id: string) => slots.value.find(s => s.id === id)
  /** L'ultima serie registrata: è quella di cui si chiede lo sforzo. */
  const last = computed(() => (session.value?.sets ?? []).reduce<LoggedSet | undefined>((a, b) => !a || b.performedAt >= a.performedAt ? b : a, undefined))
  /** Mini-serie ancora da fare. Si ricava dai dati salvati: se l'app si chiude, si riprende da qui. */
  const mini = computed<{ set: LoggedSet, technique: Technique, round: number, rounds: number } | undefined>(() => {
    const set = last.value
    const place = set && slotById(set.slotId)
    if (!set || !place || place.id !== slot.value?.id || enough.value === set.id || set.exerciseId !== exercise.value?.id) return undefined
    const technique = techniqueAt(place, set.setIndex)
    const rounds = extraRounds(technique)
    const round = set.extra?.length ?? 0
    return technique && round < rounds ? { set, technique, round, rounds } : undefined
  })
  /** Dove si va dopo una serie, e quanto si recupera. */
  function after(here: { slotId: string, setIndex: number }, sets: { slotId: string, setIndex: number }[], now: number): { slotId: string, timer: RestTimer | null } {
    const next = nextStep(steps.value, sets, here)
    const rest = steps.value.find(s => s.slotId === here.slotId && s.setIndex === here.setIndex)!.restSeconds
    return { slotId: next?.slotId ?? here.slotId, timer: next && rest > 0 ? { sessionId: session.value!.id, endsAt: now + rest * 1000, durationSeconds: rest } : null }
  }
  /** Rest-pause e cluster hanno pause di pochi secondi, il drop set nessuna. */
  const shortRest = (technique: Technique, now: number): RestTimer | null => technique.kind === 'drop' ? null : { sessionId: session.value!.id, endsAt: now + technique.seconds * 1000, durationSeconds: technique.seconds }

  /** Ogni scrittura passa da qui: si rilegge dal database e lo stato mostrato è sempre quello vero. */
  let writing: Promise<unknown> = Promise.resolve()
  function write(job: (repo: Repository) => Promise<unknown>): Promise<boolean> {
    const run = perform(job)
    writing = run
    return run
  }
  let registering = false
  /**
   * Un tocco su Registra non si perde mai: se l'app sta ancora salvando altro (sforzo, timer, nota) aspetta e poi registra.
   * Un secondo tocco sulla stessa serie, invece, non conta.
   */
  async function once(job: () => Promise<boolean>): Promise<boolean> {
    if (registering) return false
    registering = true
    try {
      await writing
      return await job()
    }
    finally { registering = false }
  }
  async function perform(job: (repo: Repository) => Promise<unknown>): Promise<boolean> {
    saving.value = 'saving'
    try {
      const db = await repo()
      await job(db)
      if (session.value) session.value = await db.session(session.value.id)
      if (editing.value) editing.value = session.value?.sets.find(s => s.id === editing.value!.id) ?? null
      saving.value = 'saved'
      sync.request()
      return true
    }
    catch {
      saving.value = 'error'
      return false
    }
  }

  function fillInput() {
    errors.value = {}
    if (!slot.value) return
    if (editing.value) {
      input.value = { weight: show(editing.value.weightKg), amount: String(editing.value.amount) }
      return
    }
    if (mini.value) {
      const proposed = suggestExtra(mini.value.technique, mini.value.set, mini.value.set.extra ?? [], exercise.value!.step)
      input.value = { weight: show(proposed.weightKg), amount: String(proposed.amount) }
      return
    }
    if (openIndex.value === undefined) return
    const draft = session.value!.drafts[stepKey(slot.value.id, openIndex.value)]
    if (draft) {
      input.value = { ...draft }
      return
    }
    const done = setsOf(slot.value.id).filter(s => s.exerciseId === exercise.value!.id)
    const suggestion = slot.value.test
      ? suggestAttempt(slot.value, done, account.extras?.maxes?.find(m => m.exerciseId === exercise.value!.id)?.weightKg, exercise.value!.step)
      : suggestSet(slot.value, openIndex.value, done, previousSets.value)
    input.value = { weight: show(suggestion.weightKg), amount: String(suggestion.amount) }
  }

  async function loadToday() {
    today.value = await (await repo()).today()
  }

  /** Dopo uno scaricamento: si aggiorna ciò che si vede, mai ciò che si sta scrivendo. */
  async function refresh() {
    await loadToday()
    const busy = () => saving.value === 'saving'
    if (!session.value || busy()) return
    const latest = await (await repo()).session(session.value.id)
    if (busy()) return
    const before = openIndex.value
    session.value = latest?.status === 'active' ? latest : null
    if (session.value && openIndex.value !== before && !editing.value) fillInput()
  }

  async function resume(id: string) {
    const db = await repo()
    const loaded = await db.session(id)
    if (!loaded) return
    past.value = Object.fromEntries(await Promise.all(loaded.snapshot.exercises.map(async e =>
      [e.id, await db.history(e.id, loaded.startedAt, 6)] as const)))
    session.value = loaded
    editing.value = null
    enough.value = undefined
    fillInput()
    // Se l'app è stata chiusa tra il salvataggio e la notifica, questa viene ricreata.
    if (loaded.timer && loaded.timer.endsAt > Date.now()) void alert.schedule(loaded.timer.endsAt).catch(() => undefined)
    if (loaded.circuit) phaseAlerts()
  }

  const begin = (open: (db: Repository) => Promise<string>) => once(async () => {
    let id: string | undefined
    const ok = await write(async (db) => { id = await open(db) })
    if (ok) await resume(id!)
    return ok
  })
  async function start(): Promise<boolean> {
    const plan = today.value
    if (!plan?.programVersionId) return false
    return begin(db => db.startSession(plan.programVersionId!, plan.content, plan.day.id, Date.now()))
  }

  /* Fuori scheda. La scheda non cambia mai: cambia solo la copia del giorno di questo allenamento. */
  const account = useAccountStore()
  const reminder = useReminder()
  const mayAdd = computed(() => account.mode !== 'account' || account.extras?.freeWorkouts !== false)
  const startFree = (exercises: Exercise[]) => begin(db => db.startFree(freeSnapshot(nuxt.$i18n.t('free.name'), exercises), Date.now()))
  const addExercises = (exercises: Exercise[]) => once(async () => {
    if (!session.value || !exercises.length) return false
    const { startedAt } = session.value
    const db = await repo()
    past.value = { ...past.value, ...Object.fromEntries(await Promise.all(exercises.map(async e => [e.id, await db.history(e.id, startedAt, 6)] as const))) }
    if (!await write(db => db.addExercises(session.value!.id, exercises, Date.now()))) return false
    edit(null)
    return true
  })
  /** Serie che si possono togliere: solo quelle in più e non ancora registrate. */
  const spare = computed(() => !!slot.value && slot.value.sets > Math.max(slot.value.added ? 1 : slot.value.planned ?? slot.value.sets, (setsOf(slot.value.id).at(-1)?.setIndex ?? -1) + 1))
  const removable = computed(() => !!slot.value && canRemove(session.value!.snapshot, slot.value.id) && !setsOf(slot.value.id).length)
  async function changeSets(by: 1 | -1) {
    const current = slot.value
    if (current && await write(db => db.changeSets(session.value!.id, current.id, current.sets + by, Date.now()))) edit(null)
  }
  async function removeSlot() {
    const current = slot.value
    if (current && await write(db => db.removeSlot(session.value!.id, current.id, Date.now()))) edit(null)
  }

  function readInput(): { weightKg: string | null, amount: number } | null {
    errors.value = {}
    const weight = exercise.value!.loaded ? parseDecimal(input.value.weight) : null
    if (weight && !weight.ok) errors.value.weight = weight.reason
    const amount = /^\d{1,4}$/.test(input.value.amount.trim()) ? Number(input.value.amount) : 0
    if (amount < 1) errors.value.amount = 'amount'
    if (errors.value.weight || errors.value.amount) return null
    return { weightKg: weight?.ok ? weight.value : null, amount }
  }

  const register = () => once(async () => {
    if (!session.value || !slot.value || openIndex.value === undefined) return false
    const values = readInput()
    if (!values) return false
    const now = Date.now()
    const { id: sessionId, sets } = session.value
    const here = { slotId: slot.value.id, setIndex: openIndex.value }
    const set = { id: newId(), ...here, exerciseId: exercise.value!.id, ...values, performedAt: now }
    const technique = techniqueAt(slot.value, here.setIndex)
    // Con le mini-serie il recupero vero parte dopo l'ultima.
    const next = extraRounds(technique) ? { slotId: here.slotId, timer: shortRest(technique!, now) } : after(here, [...sets, here], now)

    const ok = await write(async (db) => {
      // Dopo una risposta persa la serie può essere già sul disco: in quel caso si tiene quella.
      if ((await db.session(sessionId))?.sets.some(s => s.slotId === here.slotId && s.setIndex === here.setIndex)) return
      await db.logSet(sessionId, set, next)
    })
    if (!ok) return false
    settle()
    return true
  })
  function settle() {
    fillInput()
    const saved = session.value?.timer
    void (saved ? alert.schedule(saved.endsAt) : alert.cancel()).catch(() => undefined)
  }

  const registerMini = () => once(async () => {
    const current = mini.value
    if (!session.value || !current) return false
    const values = readInput()
    if (!values) return false
    const now = Date.now()
    const { set, technique, round, rounds } = current
    const extra = [...set.extra ?? [], values]
    const next = round + 1 < rounds ? { slotId: set.slotId, timer: shortRest(technique, now) } : after(set, session.value.sets, now)
    if (!await write(db => db.saveDetail(session.value!.id, set, { rir: set.rir ?? null, extra }, now, next))) return false
    settle()
    return true
  })
  /** Basta mini-serie: da adesso si recupera. */
  async function stopMini() {
    const current = mini.value
    if (!current || !session.value) return
    if (!await write(db => db.moveOn(session.value!.id, after(current.set, session.value!.sets, Date.now())))) return
    enough.value = current.set.id
    settle()
  }
  async function rate(set: LoggedSet, rir: number | null) {
    const ok = await write(db => db.saveDetail(session.value!.id, set, { rir, extra: set.extra ?? [] }, Date.now()))
    // In un test il prossimo tentativo dipende da quanto margine restava.
    if (ok && slot.value?.test && !editing.value) fillInput()
    return ok
  }
  const dropExtra = async (set: LoggedSet, index: number) => {
    if (!await write(db => db.saveDetail(session.value!.id, set, { rir: set.rir ?? null, extra: (set.extra ?? []).filter((_: SetExtra, i) => i !== index) }, Date.now()))) return
    enough.value = set.id
  }
  const reportPain = (pain: { area: Area, level: number, note: string }) => write(db => db.reportPain({ ...pain, sessionId: session.value!.id, exerciseId: exercise.value!.id, exerciseName: exercise.value!.name, at: Date.now() }))

  function edit(set: LoggedSet | null) {
    editing.value = set
    fillInput()
  }

  async function saveEdit() {
    const set = editing.value
    const values = set && readInput()
    if (!set || !values) return
    if (await write(db => db.editSet(session.value!.id, { ...set, ...values }, Date.now()))) edit(null)
  }

  async function removeEdited() {
    const set = editing.value
    if (set && await write(db => db.deleteSet(session.value!.id, set, Date.now()))) edit(null)
  }

  /** I valori digitati si salvano a ogni modifica, così sopravvivono alla chiusura dell'app. */
  async function type(field: keyof Draft, value: string) {
    input.value = { ...input.value, [field]: value }
    errors.value = { ...errors.value, [field]: undefined }
    if (editing.value || mini.value || !slot.value || openIndex.value === undefined) return
    const [sessionId, slotId, index, draft] = [session.value!.id, slot.value.id, openIndex.value, { ...input.value }]
    try {
      await (await repo()).saveDraft(sessionId, slotId, index, draft)
      session.value!.drafts[stepKey(slotId, index)] = draft
    }
    catch {
      saving.value = 'error'
    }
  }

  function step(field: keyof Draft, direction: 1 | -1) {
    if (field === 'weight') {
      const current = parseDecimal(input.value.weight)
      return type('weight', show(stepDecimal(current.ok ? current.value : '0', exercise.value!.step, direction)))
    }
    const by = exercise.value!.measure === 'seconds' ? 5 : 1
    return type('amount', String(Math.max(1, (Number.parseInt(input.value.amount) || 0) + direction * by)))
  }

  async function goTo(slotId: string) {
    if (await write(db => db.setPosition(session.value!.id, slotId))) edit(null)
  }

  async function changeTimer(timer: RestTimer | null) {
    if (!await write(db => db.setTimer(timer))) return
    await (timer ? alert.schedule(timer.endsAt) : alert.cancel()).catch(() => undefined)
  }
  const adjustRest = (delta: number) => {
    const timer = session.value?.timer
    return timer ? changeTimer(adjustTimer(timer, delta, Date.now())) : undefined
  }
  const skipRest = () => changeTimer(null)

  /* Test del massimale: finisce quando non si può più salire. */
  const attempts = computed(() => slot.value?.test ? setsOf(slot.value.id).length : 0)
  const atLimit = computed(() => {
    const last = slot.value?.test ? setsOf(slot.value.id).at(-1) : undefined
    return !!last && (last.amount < slot.value!.test! || last.rir === 0)
  })
  const endTest = () => once(async () => {
    const current = slot.value
    if (!current?.test || !attempts.value) return false
    if (!await write(db => db.changeSets(session.value!.id, current.id, attempts.value, Date.now()))) return false
    const next = nextStep(steps.value, session.value!.sets, { slotId: current.id, setIndex: attempts.value - 1 })
    if (next && next.slotId !== current.id) await write(db => db.setPosition(session.value!.id, next.slotId))
    await write(db => db.setTimer(null))
    await alert.cancel().catch(() => undefined)
    edit(null)
    return true
  })

  /* Blocchi a tempo */
  const run = computed(() => session.value?.circuit?.blockId === block.value?.id ? session.value!.circuit : null)
  /** Si apre il timer finché non c'è nulla di registrato; poi le serie si leggono e si correggono come tutte le altre. */
  const timed = computed(() => !!block.value?.timer && !editing.value && (!!run.value || !block.value.slots.some(s => setsOf(s.id).length)))
  const unfinished = computed(() => session.value?.circuit ? session.value.snapshot.day.blocks.find(b => b.id === session.value!.circuit!.blockId) : undefined)
  const afterBlock = computed(() => { const ids = block.value?.slots.map(s => s.id) ?? []; return slots.value.slice(slots.value.findIndex(s => s.id === ids.at(-1)) + 1).find(s => setsOf(s.id).length < s.sets) })
  const slotInCircuit = (slotId: string) => !!session.value && !!blockOf(session.value.snapshot.day, slotId)?.timer
  const laps = computed(() => block.value ? Math.min(...block.value.slots.map(s => setsOf(s.id).length)) : 0)
  const isTimed = (id: string) => session.value?.snapshot.exercises.find(e => e.id === id)?.measure === 'seconds'
  function circuitWeight(s: Slot): string | null {
    if (!exerciseOf(s).loaded) return null
    const draft = parseDecimal(session.value!.drafts[stepKey(s.id, 0)]?.weight ?? '')
    return draft.ok ? draft.value : suggestSet(s, 0, [], past.value[exerciseOf(s).id]?.[0]?.sets ?? []).weightKg ?? '0'
  }
  const stepCircuitWeight = (s: Slot, direction: 1 | -1) => write(db => db.saveDraft(session.value!.id, s.id, 0, { weight: stepDecimal(circuitWeight(s) ?? '0', exerciseOf(s).step, direction), amount: String(s.target.max) }))
  function phaseAlerts(from = 0) {
    const current = session.value?.circuit
    const phases = unfinished.value ? circuitPhases(unfinished.value) : []
    if (!current || current.pausedAt) return void alert.cancelPhases().catch(() => undefined)
    const name = (slotId?: string) => { const s = slotId && slotById(slotId); return s ? exerciseOf(s).name : nuxt.$i18n.t('circuit.go') }
    // Ogni avviso arriva quando finisce una fase, e dice quella che comincia.
    const list = phases.slice(from).map((p, i) => {
      const next = phases[from + i + 1]
      return { at: current.startedAt + p.to * 1000, title: !next ? nuxt.$i18n.t('circuit.over') : next.kind === 'rest' ? nuxt.$i18n.t('circuit.pause') : name(next.slotId) }
    })
    void alert.schedulePhases(list).catch(() => undefined)
  }
  /** Ogni venti fasi si riempie di nuovo la coda degli avvisi. */
  const renewCircuitAlerts = (index: number) => { if (index % 20 === 0) phaseAlerts(index) }
  const setRun = async (next: Parameters<Repository['setCircuit']>[0]) => {
    if (!await write(db => db.setCircuit(next))) return false
    void alert.cancel().catch(() => undefined)
    phaseAlerts()
    return true
  }
  const startCircuit = () => once(async () => !!block.value?.timer && !session.value!.circuit && setRun({ sessionId: session.value!.id, blockId: block.value.id, startedAt: Date.now(), pausedAt: null }))
  const pauseCircuit = () => once(async () => !!run.value && !run.value.pausedAt && setRun({ ...run.value, pausedAt: Date.now() }))
  const resumeCircuit = () => once(async () => !!run.value?.pausedAt && setRun({ ...run.value, startedAt: run.value.startedAt + Date.now() - run.value.pausedAt, pausedAt: null }))
  const dropCircuit = () => once(async () => setRun(null))
  const circuitReady = (elapsed: number) => block.value ? circuitSets(block.value, elapsed, isTimed) : []
  const roundSet = (slotId: string, setIndex: number, amount: number, now: number) => {
    const s = slotById(slotId)!
    return { id: newId(), slotId, setIndex, exerciseId: exerciseOf(s).id, weightKg: circuitWeight(s), amount, performedAt: now }
  }
  /** Un giro finito si salva subito, come una serie. */
  const lap = () => once(async () => {
    const current = block.value
    const index = laps.value
    if (!current || !run.value || index >= 20) return false
    const now = Date.now()
    const weights = current.slots.map(s => roundSet(s.id, index, s.target.max, now))
    // Dopo il primo giro la bozza è stata usata: il carico è quello già registrato.
    if (index) for (const w of weights) w.weightKg = setsOf(w.slotId).at(-1)?.weightKg ?? w.weightKg
    return write(db => db.logRounds(session.value!.id, weights, Object.fromEntries(current.slots.map(s => [s.id, index + 1])), now, { slotId: current.slots[0]!.id, run: run.value }))
  })
  const closeCircuit = () => once(async () => {
    const current = block.value
    if (!current || !run.value) return false
    const now = Date.now()
    const { id, circuit } = session.value!
    const done = circuitReady((circuit!.pausedAt ?? now) - circuit!.startedAt)
    const sets = done.map(d => roundSet(d.slotId, d.setIndex, d.amount, now))
    const counts = Object.fromEntries(current.slots.filter(s => sets.some(x => x.slotId === s.id)).map(s => [s.id, sets.filter(x => x.slotId === s.id).length]))
    const all = [...session.value!.sets, ...sets]
    const next = all.some(s => s.slotId === current.slots[0]!.id) ? afterBlock.value : undefined
    if (!await write(db => db.logRounds(id, sets, counts, now, { slotId: next?.id ?? current.slots[0]!.id, run: null }))) return false
    phaseAlerts()
    edit(null)
    return true
  })

  const saveNote = (slotId: string, text: string) => write(db => db.saveNote(session.value!.id, slotId, text.trim(), Date.now()))
  async function substitute(exerciseId: string) {
    if (await write(db => db.substitute(session.value!.id, slot.value!.id, exerciseId, Date.now()))) edit(null)
  }

  /** Senza serie registrate l'allenamento non conta e la sequenza non avanza. */
  async function finish(): Promise<string | null> {
    const current = session.value
    if (!current) return null
    const status = current.sets.length ? 'completed' : 'discarded'
    if (!await write(db => db.finish(current.id, status, Date.now()))) return null
    await alert.cancel().catch(() => undefined)
    await alert.cancelPhases().catch(() => undefined)
    session.value = null
    await loadToday()
    void reminder.refresh().catch(() => undefined)
    return status === 'completed' ? current.id : ''
  }

  return {
    today, session, past, saving, editing, input, errors, steps, slots, slot, block, exercise, previousSets, openIndex, upcoming, remaining, last, mini,
    registerMini, stopMini, rate, dropExtra, reportPain, slotById,
    setsOf, exerciseOf, exerciseById, loadToday, refresh, resume, start, register, edit, saveEdit, removeEdited, type, step, goTo,
    adjustRest, skipRest, saveNote, substitute, finish, mayAdd, startFree, addExercises, spare, removable, changeSets, removeSlot,
    slotInCircuit, attempts, atLimit, endTest, run, timed, unfinished, afterBlock, laps, circuitWeight, stepCircuitWeight, startCircuit, pauseCircuit, resumeCircuit, dropCircuit, lap, closeCircuit, circuitReady, renewCircuitAlerts,
  }
})
