import { sql } from 'drizzle-orm'
import {
  boolean, date, foreignKey, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { ANSWERS, GOAL_KINDS, LEAD_STATES, MAX_SOURCES, PAY_METHODS } from '@buildup/shared'
import type { Block, Folds, Limits, Pain, Person, PhasePlan, SetExtra, AssignedStep, Moment, PathContent, ActivityKind, CheckAnswers, CheckQuestion, Contact, DailyKind, DaySnapshot, HabitGoals, NutritionPlan, ProgramContent, PublicPage, SyncOutcome } from '@buildup/shared'

const at = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' })
const createdAt = () => at('created_at').notNull().defaultNow()

/* Autenticazione: tabelle di Better Auth. */
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: createdAt(),
  updatedAt: at('updated_at').notNull().defaultNow(),
})
export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: at('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: createdAt(),
  updatedAt: at('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
}, t => [index().on(t.userId)])
export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: at('access_token_expires_at'),
  refreshTokenExpiresAt: at('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: createdAt(),
  updatedAt: at('updated_at').notNull().defaultNow(),
}, t => [index().on(t.userId)])
export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: at('expires_at').notNull(),
  createdAt: createdAt(),
  updatedAt: at('updated_at').notNull().defaultNow(),
}, t => [index().on(t.identifier)])

/* Organizzazione. Il modello prevede già più coach. */
export const organization = pgTable('organization', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  /** 'solo': una persona che si allena senza coach. Nessun membro, un solo cliente. */
  kind: text('kind', { enum: ['coach', 'solo'] }).notNull().default('coach'),
  trialEndsAt: at('trial_ends_at').notNull().default(sql`now() + interval '14 days'`),
  stripeCustomerId: text('stripe_customer_id').unique(),
  subscriptionStatus: text('subscription_status'),
  subscriptionEndsAt: at('subscription_ends_at'),
  /** Ricavato dal prezzo Stripe. Vuoto durante la prova, che comprende tutto. */
  plan: text('plan', { enum: ['pro', 'studio'] }),
  /** Campagna di provenienza (parametri utm), senza identificativi della persona. */
  source: text('source'),
  createdAt: createdAt(),
})
export const member = pgTable('member', {
  organizationId: uuid('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().unique().references(() => user.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['owner', 'coach'] }).notNull(),
}, t => [primaryKey({ columns: [t.organizationId, t.userId] })])
/** Invito per un collaboratore. Come per i clienti, resta l'impronta e non il codice. */
export const coachInvite = pgTable('coach_invite', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  codeHash: text('code_hash').notNull().unique(),
  expiresAt: at('expires_at').notNull(),
  createdAt: createdAt(),
})

const org = () => uuid('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' })

export const client = pgTable('client', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: org(),
  coachId: text('coach_id').notNull(),
  userId: text('user_id').unique().references(() => user.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  goal: text('goal').notNull().default(''),
  privateNote: text('private_note').notNull().default(''),
  phone: text('phone').notNull().default(''),
  tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
  /** Fine del periodo concordato con il coach. Solo un promemoria: i pagamenti restano fuori. */
  renewsOn: date('renews_on', { mode: 'string' }),
  /** Obiettivi giornalieri scelti dal coach. */
  habits: jsonb('habits').$type<HabitGoals>(),
  /** Da quando valgono: prima non si conta nulla. */
  habitsSince: at('habits_since'),
  /** Allenamenti a settimana chiesti. Vuoto: quanti sono i giorni della scheda. */
  weeklyWorkouts: integer('weekly_workouts'),
  /** Esperienza, attrezzatura, infortuni e scadenza del certificato. La compila il cliente o il coach. */
  person: jsonb('person').$type<Person>(),
  limits: jsonb('limits').$type<Limits>(),
  phases: jsonb('phases').$type<PhasePlan>(),
  /** Avvisi su telefono ed email. Li spegne il cliente dal profilo. */
  notify: boolean('notify').notNull().default(true),
  /** Può aggiungere serie, esercizi e allenamenti fuori scheda. Nasconde i pulsanti: ciò che arriva si salva sempre. */
  freeWorkouts: boolean('free_workouts').notNull().default(true),
  archivedAt: at('archived_at'),
  createdAt: createdAt(),
}, t => [unique('client_org_id').on(t.organizationId, t.id)])

/** Colonne e vincolo comuni: il database rifiuta un riferimento a un cliente di un'altra organizzazione. */
const clientColumns = () => ({ organizationId: org(), clientId: uuid('client_id').notNull() })
const clientKey = (t: { organizationId: AnyPgColumn, clientId: AnyPgColumn }) =>
  foreignKey({ columns: [t.organizationId, t.clientId], foreignColumns: [client.organizationId, client.id] }).onDelete('cascade')

export const invite = pgTable('invite', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  codeHash: text('code_hash').notNull().unique(),
  expiresAt: at('expires_at').notNull(),
  usedAt: at('used_at'),
  createdAt: createdAt(),
}, t => [clientKey(t)])

export const exercise = pgTable('exercise', {
  id: text('id').primaryKey(),
  /** Vuota per la libreria di base, uguale per tutti e in sola lettura. */
  organizationId: uuid('organization_id').references(() => organization.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  muscle: text('muscle').notNull(),
  equipment: text('equipment').notNull(),
  measure: text('measure', { enum: ['reps', 'seconds'] }).notNull().default('reps'),
  loaded: boolean('loaded').notNull().default(true),
  step: numeric('step', { precision: 6, scale: 2 }).notNull().default('2.5'),
  loadNote: text('load_note', { enum: ['each'] }),
  videoUrl: text('video_url'),
  videoKey: text('video_key'),
  archivedAt: at('archived_at'),
  createdAt: createdAt(),
}, t => [index().on(t.organizationId)])

export const program = pgTable('program', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: org(),
  /** Vuoto per i modelli. */
  clientId: uuid('client_id'),
  /** Modello da cui nasce: serve ad aggiornare più clienti insieme. Senza vincolo: la scheda sopravvive al modello. */
  templateId: uuid('template_id'),
  name: text('name').notNull(),
  draft: jsonb('draft').$type<ProgramContent>().notNull(),
  draftRev: integer('draft_rev').notNull().default(1),
  publishedRev: integer('published_rev'),
  endsOn: date('ends_on', { mode: 'string' }),
  createdAt: createdAt(),
  updatedAt: at('updated_at').notNull().defaultNow(),
}, t => [
  unique('program_org_id').on(t.organizationId, t.id),
  foreignKey({ columns: [t.organizationId, t.clientId], foreignColumns: [client.organizationId, client.id] }).onDelete('cascade'),
])

export const programVersion = pgTable('program_version', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  programId: uuid('program_id').notNull(),
  number: integer('number').notNull(),
  content: jsonb('content').$type<ProgramContent>().notNull(),
  publishedAt: at('published_at').notNull().defaultNow(),
}, t => [
  clientKey(t),
  foreignKey({ columns: [t.organizationId, t.programId], foreignColumns: [program.organizationId, program.id] }).onDelete('cascade'),
  unique().on(t.programId, t.number),
])

export const workoutSession = pgTable('workout_session', {
  id: uuid('id').primaryKey(),
  ...clientColumns(),
  /** Senza vincolo: lo storico sopravvive alla scheda. */
  programVersionId: uuid('program_version_id').notNull(),
  dayId: text('day_id').notNull(),
  snapshot: jsonb('snapshot').$type<DaySnapshot>().notNull(),
  slots: jsonb('slots').$type<Record<string, { note?: string, substituteId?: string }>>().notNull().default({}),
  startedAt: at('started_at').notNull(),
  endedAt: at('ended_at'),
  status: text('status', { enum: ['active', 'completed', 'discarded'] }).notNull().default('active'),
}, t => [clientKey(t), unique('session_client_id').on(t.organizationId, t.clientId, t.id), index().on(t.clientId, t.startedAt)])

export const setLog = pgTable('set_log', {
  id: uuid('id').primaryKey(),
  ...clientColumns(),
  sessionId: uuid('session_id').notNull(),
  slotId: text('slot_id').notNull(),
  exerciseId: text('exercise_id').notNull(),
  setIndex: integer('set_index').notNull(),
  weightKg: numeric('weight_kg', { precision: 6, scale: 2 }),
  amount: integer('amount').notNull(),
  performedAt: at('performed_at').notNull(),
  receivedAt: at('received_at').notNull().defaultNow(),
  rev: integer('rev').notNull().default(1),
  /** Ripetizioni che restavano, dette dal cliente. */
  rir: integer('rir'),
  extra: jsonb('extra').$type<SetExtra[]>().notNull().default([]),
  deletedAt: at('deleted_at'),
}, t => [
  foreignKey({ columns: [t.organizationId, t.clientId, t.sessionId], foreignColumns: [workoutSession.organizationId, workoutSession.clientId, workoutSession.id] }).onDelete('cascade'),
  index().on(t.clientId, t.exerciseId, t.performedAt),
  index().on(t.sessionId),
])

/** Ogni valore mai ricevuto per una serie. Solo aggiunte: nulla viene sovrascritto in silenzio. */
export const setLogRevision = pgTable('set_log_revision', {
  opId: uuid('op_id').primaryKey(),
  ...clientColumns(),
  setId: uuid('set_id').notNull(),
  baseRev: integer('base_rev').notNull(),
  outcome: text('outcome', { enum: ['applied', 'conflict'] }).notNull(),
  weightKg: numeric('weight_kg', { precision: 6, scale: 2 }),
  amount: integer('amount'),
  deleted: boolean('deleted').notNull().default(false),
  /** Solo per le modifiche a sforzo e mini-serie. */
  detail: jsonb('detail').$type<{ rir: number | null, extra: SetExtra[] }>(),
  receivedAt: at('received_at').notNull().defaultNow(),
}, t => [clientKey(t), index().on(t.setId)])

export const syncOp = pgTable('sync_op', {
  ...clientColumns(),
  opId: uuid('op_id').notNull(),
  kind: text('kind').notNull(),
  outcome: jsonb('outcome').$type<SyncOutcome>(),
  receivedAt: at('received_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.clientId, t.opId] }), clientKey(t)])

export const checkTemplate = pgTable('check_template', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: org(),
  name: text('name').notNull(),
  questions: jsonb('questions').$type<CheckQuestion[]>().notNull(),
  createdAt: createdAt(),
}, t => [unique('check_template_org_id').on(t.organizationId, t.id)])

export const check = pgTable('check', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  name: text('name').notNull(),
  /** Copia delle domande: cambiare il modulo non altera i check già inviati. */
  questions: jsonb('questions').$type<CheckQuestion[]>().notNull(),
  dueOn: date('due_on', { mode: 'string' }).notNull(),
  everyDays: integer('every_days'),
  answers: jsonb('answers').$type<CheckAnswers>(),
  submittedAt: at('submitted_at'),
  reply: text('reply'),
  repliedAt: at('replied_at'),
  createdAt: createdAt(),
}, t => [clientKey(t), index().on(t.clientId, t.dueOn)])

export const measurement = pgTable('measurement', {
  id: uuid('id').primaryKey(),
  ...clientColumns(),
  kind: text('kind', { enum: ['weight', 'waist', 'chest', 'hips', 'arm', 'thigh'] }).notNull(),
  value: numeric('value', { precision: 6, scale: 2 }).notNull(),
  measuredOn: date('measured_on', { mode: 'string' }).notNull(),
  /** 'health_connect' se importato. Vuoto se scritto a mano: quel valore non si sostituisce mai con uno importato. */
  source: text('source', { enum: ['health_connect'] }),
}, t => [clientKey(t), unique().on(t.clientId, t.kind, t.measuredOn)])

/** Attività di altre app, lette da Health Connect. Separate dagli allenamenti: non hanno serie né carichi. */
export const activity = pgTable('activity', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  externalId: text('external_id').notNull(),
  kind: text('kind').$type<ActivityKind>().notNull(),
  startedAt: at('started_at').notNull(),
  endedAt: at('ended_at').notNull(),
  source: text('source').notNull(),
}, t => [clientKey(t), unique().on(t.clientId, t.externalId), index().on(t.clientId, t.startedAt)])

/** Obiettivo giornaliero di calorie. Ogni modifica chiude il precedente: lo storico resta leggibile accanto al peso. */
export const nutritionTarget = pgTable('nutrition_target', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  kcal: integer('kcal').notNull(),
  protein: integer('protein').notNull(),
  carbs: integer('carbs').notNull(),
  fat: integer('fat').notNull(),
  note: text('note').notNull().default(''),
  /** Giornate diverse e integrazione. Le colonne qui sopra ne sono il riassunto. */
  plan: jsonb('plan').$type<NutritionPlan>(),
  createdAt: createdAt(),
  endedAt: at('ended_at'),
}, t => [clientKey(t), uniqueIndex().on(t.clientId).where(sql`${t.endedAt} is null`)])

/** Un totale per giorno: passi, sonno (minuti), acqua (ml), calorie. Un valore importato non sostituisce mai uno scritto a mano. */
export const dailyLog = pgTable('daily_log', {
  ...clientColumns(),
  day: date('day', { mode: 'string' }).notNull(),
  kind: text('kind').$type<DailyKind>().notNull(),
  value: integer('value').notNull(),
  source: text('source', { enum: ['health_connect'] }),
}, t => [primaryKey({ columns: [t.clientId, t.kind, t.day] }), clientKey(t)])

/** Registro di pacchetti e scadenze. Nessun incasso: solo ciò che il coach annota. */
export const clientPackage = pgTable('client_package', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  title: text('title').notNull(),
  sessions: integer('sessions'),
  price: numeric('price', { precision: 8, scale: 2 }),
  paid: numeric('paid', { precision: 8, scale: 2 }).notNull().default('0'),
  method: text('method', { enum: PAY_METHODS }),
  startsOn: date('starts_on', { mode: 'string' }).notNull(),
  endsOn: date('ends_on', { mode: 'string' }),
  note: text('note').notNull().default(''),
  /** Giorni delle sedute svolte, uno per seduta. */
  uses: jsonb('uses').$type<string[]>().notNull().default([]),
  createdAt: createdAt(),
}, t => [clientKey(t), index().on(t.clientId, t.startsOn)])

/** Cosa ha deciso il coach su un aumento proposto: non si propone due volte lo stesso. */
export const progressionDecision = pgTable('progression_decision', {
  ...clientColumns(),
  sessionId: uuid('session_id').notNull(),
  slotId: text('slot_id').notNull(),
  accepted: boolean('accepted').notNull(),
  createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.sessionId, t.slotId] }), clientKey(t)])

/** Massimali del cliente. Se ne aggiunge sempre uno nuovo: lo storico dice quanto è cresciuto. */
export const clientMax = pgTable('client_max', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  exerciseId: text('exercise_id').notNull(),
  weightKg: numeric('weight_kg', { precision: 6, scale: 2 }).notNull(),
  measuredOn: date('measured_on', { mode: 'string' }).notNull(),
  source: text('source', { enum: MAX_SOURCES }).notNull().default('manual'),
  createdAt: createdAt(),
}, t => [clientKey(t), index().on(t.clientId, t.exerciseId, t.createdAt)])

/** Pezzi di scheda da riusare: un riscaldamento, una superserie. */
export const savedBlock = pgTable('saved_block', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: org(),
  name: text('name').notNull(),
  blocks: jsonb('blocks').$type<Block[]>().notNull(),
  createdAt: createdAt(),
}, t => [index().on(t.organizationId, t.name)])

/** Percorso riutilizzabile: schede, check, fasi e obiettivi con la loro settimana. Dello studio, come i modelli. */
export const pathTemplate = pgTable('path_template', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: org(),
  name: text('name').notNull(),
  note: text('note').notNull().default(''),
  weeks: integer('weeks').notNull(),
  content: jsonb('content').$type<PathContent>().notNull(),
  createdAt: createdAt(),
  updatedAt: at('updated_at').notNull().defaultNow(),
}, t => [index().on(t.organizationId)])
/** Percorso assegnato: una copia con le date. Cambiare l'originale non lo tocca. */
export const clientPath = pgTable('client_path', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  pathId: uuid('path_id').references(() => pathTemplate.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  startsOn: date('starts_on', { mode: 'string' }).notNull(),
  weeks: integer('weeks').notNull(),
  steps: jsonb('steps').$type<AssignedStep[]>().notNull(),
  /** Prossimo giorno con qualcosa da avviare: evita di aprire ogni percorso a ogni richiesta. */
  nextOn: date('next_on', { mode: 'string' }),
  createdAt: createdAt(),
  stoppedAt: at('stopped_at'),
}, t => [clientKey(t), uniqueIndex('one_open_path').on(t.clientId).where(sql`stopped_at is null`), index().on(t.organizationId, t.nextOn)])

/** Obiettivi con una data. A che punto si è si calcola ogni volta dai risultati. */
export const clientGoal = pgTable('client_goal', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  kind: text('kind', { enum: GOAL_KINDS }).notNull(),
  exerciseId: text('exercise_id'),
  reps: integer('reps').notNull().default(1),
  /** Valore il giorno in cui è stato scritto. Vuoto: conta il primo dato che arriva. */
  start: numeric('start', { precision: 6, scale: 2 }),
  target: numeric('target', { precision: 6, scale: 2 }).notNull(),
  startsOn: date('starts_on', { mode: 'string' }).notNull(),
  dueOn: date('due_on', { mode: 'string' }).notNull(),
  createdAt: createdAt(),
}, t => [clientKey(t), index().on(t.clientId, t.dueOn)])

/** Persone che si allenano insieme: una scheda in comune e un calendario. */
export const clientGroup = pgTable('client_group', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: org(),
  coachId: text('coach_id').notNull(),
  name: text('name').notNull(),
  note: text('note').notNull().default(''),
  /** Il modello da cui nascono le schede del gruppo. */
  templateId: uuid('template_id').references((): AnyPgColumn => program.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, t => [unique('client_group_org_id').on(t.organizationId, t.id)])
const groupKey = (t: { organizationId: AnyPgColumn, groupId: AnyPgColumn }) =>
  foreignKey({ columns: [t.organizationId, t.groupId], foreignColumns: [clientGroup.organizationId, clientGroup.id] }).onDelete('cascade')
export const groupMember = pgTable('group_member', {
  groupId: uuid('group_id').notNull(),
  ...clientColumns(),
  joinedAt: at('joined_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.groupId, t.clientId] }), clientKey(t), groupKey(t), index().on(t.clientId)])
export const groupEvent = pgTable('group_event', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: org(),
  groupId: uuid('group_id').notNull(),
  /** Incontri creati insieme: si possono togliere tutti da uno in poi. */
  seriesId: uuid('series_id').notNull(),
  title: text('title').notNull().default(''),
  startsAt: at('starts_at').notNull(),
  minutes: integer('minutes').notNull(),
  place: text('place').notNull().default(''),
  createdAt: createdAt(),
}, t => [unique('group_event_org_id').on(t.organizationId, t.id), groupKey(t), index().on(t.groupId, t.startsAt)])
/** `answer` lo dice il cliente prima, `present` lo segna il coach. */
export const groupAttendance = pgTable('group_attendance', {
  eventId: uuid('event_id').notNull(),
  ...clientColumns(),
  answer: text('answer', { enum: ANSWERS }),
  present: boolean('present'),
  updatedAt: at('updated_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.eventId, t.clientId] }), clientKey(t), foreignKey({ columns: [t.organizationId, t.eventId], foreignColumns: [groupEvent.organizationId, groupEvent.id] }).onDelete('cascade'), index().on(t.clientId)])

/** Recensione chiesta dal coach. Si vede sulla pagina pubblica solo con il testo e il consenso del cliente, e l'approvazione del coach. */
export const review = pgTable('review', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  askedAt: at('asked_at').notNull().defaultNow(),
  text: text('text'),
  /** Come il cliente vuole comparire: lo scrive lui. */
  shownName: text('shown_name'),
  consentVersion: text('consent_version'),
  sentAt: at('sent_at'),
  publishedAt: at('published_at'),
}, t => [clientKey(t), unique().on(t.clientId), index().on(t.organizationId, t.publishedAt)])

/** Fastidi segnalati durante l'allenamento, anche senza rete. */
export const painReport = pgTable('pain_report', {
  id: uuid('id').primaryKey(),
  ...clientColumns(),
  sessionId: uuid('session_id'),
  exerciseId: text('exercise_id'),
  exerciseName: text('exercise_name').notNull(),
  area: text('area').$type<Pain['area']>().notNull(),
  level: integer('level').notNull(),
  note: text('note').notNull().default(''),
  at: at('at').notNull(),
  /** Il coach l'ha letto e ha deciso cosa fare. */
  handledAt: at('handled_at'),
}, t => [clientKey(t), index().on(t.clientId, t.at)])

/** Pliche in millimetri, una riga per rilevazione. Fuori da `measurement`: le app già installate non conoscono questi tipi. */
export const skinfold = pgTable('skinfold', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  measuredOn: date('measured_on', { mode: 'string' }).notNull(),
  values: jsonb('values').$type<Folds['values']>().notNull(),
}, t => [clientKey(t), unique().on(t.clientId, t.measuredOn)])

/** Video di tecnica girati dal cliente, con il commento del coach. */
export const formVideo = pgTable('form_video', {
  id: uuid('id').primaryKey(),
  ...clientColumns(),
  storageKey: text('storage_key').notNull().unique(),
  exerciseId: text('exercise_id').notNull(),
  exerciseName: text('exercise_name').notNull(),
  note: text('note').notNull().default(''),
  createdAt: createdAt(),
  uploadedAt: at('uploaded_at'),
  reply: text('reply'),
  /** Fotogrammi con i segni e una nota del coach. */
  moments: jsonb('moments').$type<Moment[]>().notNull().default([]),
  repliedAt: at('replied_at'),
}, t => [clientKey(t), index().on(t.clientId, t.createdAt)])

/** Telefoni che ricevono notifiche. Il token non dice nulla sulla persona. */
export const device = pgTable('device', {
  token: text('token').primaryKey(),
  ...clientColumns(),
  platform: text('platform', { enum: ['android', 'ios'] }).notNull(),
  updatedAt: at('updated_at').notNull().defaultNow(),
}, t => [clientKey(t), index().on(t.clientId)])

export const photo = pgTable('photo', {
  id: uuid('id').primaryKey(),
  ...clientColumns(),
  storageKey: text('storage_key').notNull(),
  pose: text('pose', { enum: ['front', 'side', 'back'] }).notNull(),
  takenOn: date('taken_on', { mode: 'string' }).notNull(),
  uploadedAt: at('uploaded_at'),
}, t => [clientKey(t), uniqueIndex().on(t.storageKey)])

export const consent = pgTable('consent', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...clientColumns(),
  kind: text('kind', { enum: ['health', 'photos', 'import', 'videos'] }).notNull(),
  textVersion: text('text_version').notNull(),
  grantedAt: at('granted_at').notNull().defaultNow(),
  revokedAt: at('revoked_at'),
}, t => [clientKey(t), uniqueIndex('one_open_consent').on(t.clientId, t.kind).where(sql`revoked_at is null`)])

/** Come il coach si presenta: marchio nell'app, contatti e pagina pubblica. Una riga per organizzazione. */
export const profile = pgTable('profile', {
  organizationId: org().primaryKey(),
  name: text('name').notNull(),
  accent: text('accent'),
  /** Immagine incorporata, al massimo 90 kB. */
  logo: text('logo'),
  contact: jsonb('contact').$type<Contact>().notNull(),
  slug: text('slug').unique(),
  published: boolean('published').notNull().default(false),
  page: jsonb('page').$type<Omit<PublicPage, 'slug' | 'published'>>().notNull(),
  updatedAt: at('updated_at').notNull().defaultNow(),
})

/** Persone interessate. Non sono clienti e non hanno accesso a nulla. */
export const lead = pgTable('lead', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: org(),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  goal: text('goal').notNull().default(''),
  message: text('message').notNull().default(''),
  /** Etichetta del link da cui arriva, per esempio "instagram". */
  source: text('source').notNull().default('diretto'),
  state: text('state', { enum: LEAD_STATES }).notNull().default('new'),
  note: text('note').notNull().default(''),
  nextOn: date('next_on', { mode: 'string' }),
  clientId: uuid('client_id').references(() => client.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: at('updated_at').notNull().defaultNow(),
}, t => [index().on(t.organizationId, t.createdAt)])

/** Visite della pagina: solo un conteggio per giorno e provenienza, nessun dato sulla persona. */
export const pageVisit = pgTable('page_visit', {
  organizationId: org(),
  day: date('day', { mode: 'string' }).notNull(),
  source: text('source').notNull(),
  count: integer('count').notNull().default(0),
}, t => [primaryKey({ columns: [t.organizationId, t.day, t.source] })])

/** Chi ha fatto cosa, senza contenuti: mai pesi, misure o risposte. */
export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id'),
  userId: text('user_id'),
  action: text('action').notNull(),
  entityId: text('entity_id'),
  createdAt: createdAt(),
}, t => [index().on(t.organizationId, t.createdAt)])
