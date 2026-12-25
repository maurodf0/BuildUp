import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { bearer } from 'better-auth/plugins'
import * as schema from '../db/schema.ts'
import { hasMail, sendMail } from '../services/mail.ts'

function create() {
  const config = useRuntimeConfig()
  if (config.authSecret.length < 32) throw new Error('NUXT_AUTH_SECRET deve avere almeno 32 caratteri')
  return betterAuth({
    baseURL: config.publicUrl,
    basePath: '/api/auth',
    secret: config.authSecret,
    database: drizzleAdapter(useDatabase(), { provider: 'pg', schema }),
    trustedOrigins: config.mobileOrigins.split(','),
    emailAndPassword: {
      enabled: true, minPasswordLength: 10, maxPasswordLength: 128, revokeSessionsOnPasswordReset: true, resetPasswordTokenExpiresIn: 60 * 60,
      // Il token sta dopo il cancelletto: non arriva ai log del server né ad altri siti.
      ...(hasMail() ? { sendResetPassword: async ({ user, token }) => sendMail(user.email, 'reset', `${config.publicUrl}/nuova-password#${token}`) } : {}),
    },
    emailVerification: {
      sendOnSignUp: hasMail(), expiresIn: 60 * 60 * 24, autoSignInAfterVerification: false,
      ...(hasMail() ? { sendVerificationEmail: async ({ user, token }) => sendMail(user.email, 'verify', `${config.publicUrl}/verifica#${token}`) } : {}),
    },
    session: { expiresIn: 60 * 60 * 24 * 90, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, window: 60, max: 60, customRules: { '/sign-in/email': { window: 60, max: 8 }, '/sign-up/email': { window: 60, max: 8 }, '/request-password-reset': { window: 60, max: 4 }, '/send-verification-email': { window: 60, max: 4 } } },
    // L'app mobile usa un token conservato nel Keychain o nel Keystore, non i cookie.
    plugins: [bearer()],
    advanced: { ipAddress: { ipAddressHeaders: [config.ipHeader] } },
    telemetry: { enabled: false },
  })
}
let auth: ReturnType<typeof create> | undefined
export const useAuth = () => auth ??= create()
