import { createDatabase } from '../db/client.ts'
import type { Database } from '../db/client.ts'

let database: Database | undefined
export const useDatabase = (): Database => database ??= createDatabase(useRuntimeConfig().databaseUrl)
