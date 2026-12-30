import type { SqlDriver, Statement } from './driver'

/** Solo aggiunte: una migrazione pubblicata non si modifica mai. */
const migrations: string[][] = [
  [
    `CREATE TABLE program_version (
      id TEXT PRIMARY KEY, program_id TEXT NOT NULL, number INTEGER NOT NULL,
      content TEXT NOT NULL, published_at INTEGER NOT NULL)`,
    `CREATE TABLE workout_session (
      id TEXT PRIMARY KEY, program_version_id TEXT NOT NULL REFERENCES program_version(id),
      day_id TEXT NOT NULL, snapshot TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER,
      status TEXT NOT NULL CHECK (status IN ('active','completed','discarded')), current_slot_id TEXT NOT NULL)`,
    `CREATE UNIQUE INDEX one_active_session ON workout_session(status) WHERE status = 'active'`,
    `CREATE TABLE set_log (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES workout_session(id),
      slot_id TEXT NOT NULL, exercise_id TEXT NOT NULL, set_index INTEGER NOT NULL,
      weight_kg TEXT, amount INTEGER NOT NULL, performed_at INTEGER NOT NULL,
      rev INTEGER NOT NULL, deleted_at INTEGER)`,
    `CREATE UNIQUE INDEX one_set_per_place ON set_log(session_id, slot_id, set_index) WHERE deleted_at IS NULL`,
    `CREATE INDEX set_log_exercise ON set_log(exercise_id, session_id)`,
    `CREATE TABLE input_draft (
      session_id TEXT NOT NULL, slot_id TEXT NOT NULL, set_index INTEGER NOT NULL,
      weight TEXT NOT NULL, amount TEXT NOT NULL, PRIMARY KEY (session_id, slot_id, set_index))`,
    `CREATE TABLE slot_state (
      session_id TEXT NOT NULL, slot_id TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', substitute_id TEXT,
      PRIMARY KEY (session_id, slot_id))`,
    `CREATE TABLE rest_timer (
      id INTEGER PRIMARY KEY CHECK (id = 1), session_id TEXT NOT NULL,
      ends_at INTEGER NOT NULL, duration_seconds INTEGER NOT NULL)`,
    `CREATE TABLE outbox (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, op_id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL,
      entity_id TEXT NOT NULL, operation TEXT NOT NULL, created_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL DEFAULT 0,
      state TEXT NOT NULL DEFAULT 'pending')`,
  ],
  [
    // session_id: sapere con una sola query se una sessione ha ancora qualcosa da inviare.
    'ALTER TABLE outbox ADD COLUMN session_id TEXT',
    // Esito ricevuto dal server quando l'operazione richiede una scelta.
    'ALTER TABLE outbox ADD COLUMN outcome TEXT',
    'CREATE INDEX outbox_session ON outbox(session_id)',
    'CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
    // Copia di ciò che vive sul server, per leggerlo offline.
    'CREATE TABLE remote_check (id TEXT PRIMARY KEY, data TEXT NOT NULL)',
    'CREATE TABLE check_draft (check_id TEXT PRIMARY KEY, answers TEXT NOT NULL)',
  ],
  [
    // Sforzo percepito e mini-serie dopo la principale. Non cambiano la revisione della serie.
    'ALTER TABLE set_log ADD COLUMN rir INTEGER',
    `ALTER TABLE set_log ADD COLUMN extra TEXT NOT NULL DEFAULT '[]'`,
    'CREATE TABLE pain_report (id TEXT PRIMARY KEY, session_id TEXT, data TEXT NOT NULL)',
  ],
]

export async function migrate(driver: SqlDriver): Promise<void> {
  await driver.transaction([{ sql: 'CREATE TABLE IF NOT EXISTS schema_migration (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)' }])
  const [row] = await driver.query<{ version: number | null }>('SELECT max(version) AS version FROM schema_migration')
  for (let version = (row?.version ?? 0) + 1; version <= migrations.length; version++) {
    const statements: Statement[] = migrations[version - 1]!.map(sql => ({ sql }))
    statements.push({ sql: 'INSERT INTO schema_migration (version, applied_at) VALUES (?, ?)', params: [version, Date.now()] })
    await driver.transaction(statements)
  }
}
