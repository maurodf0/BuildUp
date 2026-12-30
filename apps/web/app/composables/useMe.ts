export interface Me {
  user: { id: string, name: string, email: string, emailVerified: boolean }
  coach: { name: string, role: 'owner' | 'coach', colleagues: number, canUpload: boolean, canBrand: boolean, plan: 'pro' | 'studio' | null, studioAvailable: boolean, writable: boolean, trialEndsAt: string, subscriptionStatus: string | null } | null
  client: { id: string, name: string } | null
}
export function useMe() {
  const me = useState<Me | null | undefined>('me', () => undefined)
  /** null = accesso non effettuato. Gli altri errori restano errori: la rete assente non disconnette. */
  const refresh = async () => {
    try { me.value = await $fetch<Me>('/api/v1/me') }
    catch (e) {
      if ((e as { statusCode?: number }).statusCode !== 401) throw e
      me.value = null
    }
    return me.value
  }
  const signOut = async () => {
    await $fetch('/api/auth/sign-out', { method: 'POST', body: {} })
    clearNuxtData()
    me.value = null
    await navigateTo('/accesso')
  }
  return { me, refresh, signOut }
}
