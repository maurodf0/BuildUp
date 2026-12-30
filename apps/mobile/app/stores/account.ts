import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin'
import type { RemoteExtras } from '~/db/remote'
import { seedSample } from '~/db/sample'
import { ApiError } from '~/db/sync'

const TOKEN = 'session-token'
export type Mode = 'none' | 'demo' | 'account'
interface Me { user: { name: string, email: string }, coach: unknown, client: { id: string, name: string, solo?: boolean } | null }

export const useAccountStore = defineStore('account', () => {
  const nuxt = useNuxtApp()
  const built = useRuntimeConfig().public.apiUrl
  const mode = ref<Mode>('none')
  const user = ref<{ name: string, email: string } | null>(null)
  const extras = shallowRef<RemoteExtras | null>(null)
  const apiUrl = ref(built)
  /** Sessione scaduta: i dati restano sul telefono, serve solo rientrare. */
  const expired = ref(false)
  /** Nessun coach: le schede le scrive chi si allena. */
  const solo = computed(() => mode.value === 'account' && !!extras.value?.solo)
  let token: string | null = null

  const api = createApi({
    url: () => apiUrl.value, token: () => token,
    onToken: (value) => {
      token = value
      void SecureStoragePlugin.set({ key: TOKEN, value }).catch(() => undefined)
    },
  })
  const repo = () => nuxt.$database()

  async function loadExtras() {
    const saved = await (await repo()).meta('remote')
    extras.value = saved ? JSON.parse(saved) as RemoteExtras : null
  }
  async function boot() {
    const db = await repo()
    const saved = await db.meta('mode')
    // Le prime versioni di prova contenevano solo l'esempio, senza segnarlo.
    mode.value = saved === 'demo' || saved === 'account' ? saved : await db.today() ? 'demo' : 'none'
    if (!built) apiUrl.value = await db.meta('apiUrl') ?? ''
    if (mode.value !== 'account') return
    user.value = JSON.parse(await db.meta('user') ?? 'null')
    token = await SecureStoragePlugin.get({ key: TOKEN }).then(r => r.value, () => null)
    expired.value = !token
    await loadExtras()
  }

  async function startDemo() {
    const db = await repo()
    await seedSample(db.driver, Date.now())
    await db.setMeta({ mode: 'demo' })
    mode.value = 'demo'
  }

  const lookup = (code: string) => api.call<{ coach: string, client: string }>('POST', '/api/v1/invites/lookup', { code })
  const signIn = (email: string, password: string) => api.call('POST', '/api/auth/sign-in/email', { email, password })
  const signUp = (name: string, email: string, password: string) => api.call('POST', '/api/auth/sign-up/email', { name, email, password })

  const requestReset = (email: string) => api.call('POST', '/api/auth/request-password-reset', { email })

  /** Collega il telefono all'account appena aperto. Con un codice accetta prima l'invito. */
  async function connect(code?: string, alone = false) {
    let me = await api.call<Me>('GET', '/api/v1/me')
    if (me.coach) throw new ApiError(409, 'coach_account')
    if (!me.client && code) {
      await api.call('POST', '/api/v1/invites/accept', { code })
      me = await api.call<Me>('GET', '/api/v1/me')
    }
    if (!me.client && alone) {
      await api.call('POST', '/api/v1/solo', {})
      me = await api.call<Me>('GET', '/api/v1/me')
    }
    if (!me.client) throw new ApiError(409, 'no_invite')
    const db = await repo()
    const owner = await db.meta('clientId')
    // Sul telefono ci sono gli allenamenti di un'altra persona: non si mescolano.
    if (owner && owner !== me.client.id) throw new ApiError(409, 'other_account')
    if (mode.value === 'demo') await db.wipe()
    await db.setMeta({ mode: 'account', user: JSON.stringify(me.user), clientId: me.client.id, ...(built ? {} : { apiUrl: apiUrl.value }) })
    user.value = me.user
    expired.value = false
    mode.value = 'account'
  }

  async function forget() {
    const url = apiUrl.value
    const db = await repo()
    await db.wipe()
    if (!built && url) await db.setMeta({ apiUrl: url })
    token = null
    await SecureStoragePlugin.remove({ key: TOKEN }).catch(() => undefined)
    mode.value = 'none'
    user.value = null
    extras.value = null
    expired.value = false
  }
  async function signOut() {
    // Se la rete manca la sessione sul server scade da sola: uscire dal telefono deve riuscire comunque.
    if (mode.value === 'account') await nuxt.runWithContext(() => usePush().stop()).catch(() => undefined)
    if (mode.value === 'account') await api.call('POST', '/api/auth/sign-out', {}).catch(() => undefined)
    await forget()
  }
  async function deleteAccount(password: string) {
    await api.call('DELETE', '/api/v1/account', { password })
    await forget()
  }
  return { mode, user, extras, solo, apiUrl, needsUrl: !built, expired, api, boot, loadExtras, startDemo, lookup, signIn, signUp, requestReset, connect, signOut, deleteAccount }
})
