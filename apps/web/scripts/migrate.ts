import { migrateDatabase } from '../server/db/migrate.ts'

const url = process.env.NUXT_DATABASE_URL
if (!url) throw new Error('Manca NUXT_DATABASE_URL')
await migrateDatabase(url)
console.log('Migrazioni applicate')
