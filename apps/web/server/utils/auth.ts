import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { bearer } from 'better-auth/plugins'
import * as schema from '../db/schema.ts'

function create() {
  const config = useRuntimeConfig()
  if (config.authSecret.length < 32) throw new Error('NUXT_AUTH_SECRET deve avere almeno 32 caratteri')
  return betterAuth({
    baseURL: config.publicUrl,
    basePath: '/api/auth',
    secret: config.authSecret,
    database: drizzleAdapter(useDatabase(), { provider: 'pg', schema }),
    trustedOrigins: config.mobileOrigins.split(','),
    emailAndPassword: { enabled: true, minPasswordLength: 10, maxPasswordLength: 128 },
    session: { expiresIn: 60 * 60 * 24 * 90, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, window: 60, max: 60, customRules: { '/sign-in/email': { window: 60, max: 8 }, '/sign-up/email': { window: 60, max: 8 } } },
    // L'app mobile usa un token conservato nel Keychain o nel Keystore, non i cookie.
    plugins: [bearer()],
    advanced: { ipAddress: { ipAddressHeaders: [config.ipHeader] } },
    telemetry: { enabled: false },
  })
}
let auth: ReturnType<typeof create> | undefined
export const useAuth = () => auth ??= create()
