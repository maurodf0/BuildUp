<script setup lang="ts">
import { ApiError } from '~/db/sync'

definePageMeta({ layout: 'focus' })
type Step = 'start' | 'code' | 'signup' | 'solo' | 'signin' | 'forgot'
const { t } = useI18n()
const route = useRoute()
const account = useAccountStore()
const store = useWorkoutStore()
const sync = useSyncStore()
const problem = useProblem()
const step = ref<Step>(account.expired ? 'signin' : 'start')
const code = ref('')
const invite = ref<{ coach: string, client: string }>()
const form = reactive({ name: '', email: account.user?.email ?? '', password: '' })
const url = ref(account.apiUrl)
const error = ref('')
const mailSent = ref(false)
const busy = ref(false)
/** Entrato, ma senza un coach: può proseguire da solo. */
const alone = ref(false)
watch(() => route.query.codice, (value) => {
  if (typeof value !== 'string') return
  code.value = value
  step.value = 'code'
}, { immediate: true })

async function attempt(job: () => Promise<unknown>) {
  busy.value = true
  error.value = ''
  try {
    if (account.needsUrl) {
      if (!/^https?:\/\/[^/]+/.test(url.value.trim())) throw new ApiError(400, 'bad_url')
      account.apiUrl = new URL(url.value.trim()).origin
    }
    await job()
  }
  catch (e) {
    error.value = problem(e)
    alone.value = e instanceof ApiError && e.code === 'no_invite'
  }
  finally { busy.value = false }
}
const check = () => attempt(async () => {
  const found = await account.lookup(code.value)
  invite.value = found
  form.name = found.client
  step.value = 'signup'
})
async function enter(withoutCoach = false) {
  await account.connect(invite.value && code.value, withoutCoach)
  if (account.mode === 'coach') return navigateTo('/coach', { replace: true })
  await sync.run(true)
  await store.loadToday()
  if (store.today?.active) await store.resume(store.today.active.id)
  await navigateTo('/', { replace: true })
}
const signUp = () => attempt(async () => { await account.signUp(form.name, form.email, form.password); await enter(step.value === 'solo') })
const goAlone = () => attempt(() => enter(true))
const signIn = () => attempt(async () => { await account.signIn(form.email, form.password); await enter() })
async function demo() {
  busy.value = true
  await account.startDemo()
  await store.loadToday()
  await navigateTo('/', { replace: true })
}
const forgot = () => attempt(async () => {
  await account.requestReset(form.email)
  mailSent.value = true
})
const creating = computed(() => step.value === 'signup' || step.value === 'solo')
const go = (to: Step) => {
  error.value = ''
  alone.value = false
  if (to === 'solo') invite.value = undefined
  step.value = to
}
const back = () => go(step.value === 'signup' ? 'code' : step.value === 'forgot' ? 'signin' : 'start')
const input = 'w-full h-14 rounded-2xl bg-muted px-4 text-lg text-highlighted focus:outline-2 outline-primary'
</script>

<template>
  <div class="min-h-dvh flex flex-col">
    <header class="tone-field text-white">
      <div class="mx-auto max-w-xl px-5 pt-[calc(var(--inset-top)+1rem)] pb-16" :class="{ 'pt-[calc(var(--inset-top)+3.5rem)] pb-24': step === 'start' }">
        <button v-if="step === 'forgot' || (step !== 'start' && !account.expired)" type="button" class="-ml-3 size-12 grid place-items-center rounded-full active:bg-white/15 focus-visible:outline-white" :aria-label="t('access.back')" @click="back"><UIcon name="i-lucide-arrow-left" class="size-6" /></button>
        <BrandMark v-if="step === 'start'" class="mb-12 text-xl" />
        <h1 class="mt-2 text-4xl font-bold tracking-tight text-balance">{{ step === 'signup' && invite ? t('access.invitedBy', { coach: invite.coach }) : t(account.expired && step === 'signin' ? 'access.again' : `access.title.${step}`) }}</h1>
        <p class="mt-2 text-lg text-pretty">{{ t(account.expired && step === 'signin' ? 'access.againText' : `access.text.${step}`) }}</p>
      </div>
    </header>

    <main class="flex-1 flex flex-col w-full mx-auto max-w-xl px-5 pb-[max(1.25rem,var(--inset-bottom))]">
      <label v-if="account.needsUrl && step !== 'start'" class="block mb-4"><span class="block mb-1 text-sm text-muted">{{ t('access.server') }}</span><input v-model="url" type="url" inputmode="url" autocapitalize="none" placeholder="https://" :class="input"></label>

      <div v-if="step === 'start'" class="mt-auto space-y-3">
        <UButton size="xl" block :label="t('access.haveCode')" @click="go('code')" />
        <UButton size="xl" block variant="soft" :label="t('solo.start')" @click="go('solo')" />
        <UButton size="xl" block variant="outline" color="neutral" :label="t('access.haveAccount')" @click="go('signin')" />
        <UButton size="xl" block variant="ghost" color="neutral" :loading="busy" :label="t('access.demo')" @click="demo" />
        <p class="text-center text-sm text-toned text-pretty">{{ t('access.forCoaches') }}</p>
      </div>

      <form v-else-if="step === 'code'" class="flex-1 flex flex-col gap-4" @submit.prevent="check">
        <label><span class="block mb-1 text-sm text-muted">{{ t('access.code') }}</span><input v-model="code" required autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="14" class="num uppercase tracking-widest font-semibold" :class="input"></label>
        <p v-if="error" role="alert" class="text-error">{{ error }}</p>
        <UButton class="mt-auto" type="submit" size="xl" block :loading="busy" :label="t('access.next')" />
      </form>

      <form v-else-if="step === 'forgot'" class="flex-1 flex flex-col gap-4" @submit.prevent="forgot">
        <p v-if="mailSent" role="status" class="text-lg text-highlighted text-pretty">{{ t('access.mailSent') }}</p>
        <template v-else>
          <label><span class="block mb-1 text-sm text-muted">{{ t('access.email') }}</span><input v-model="form.email" type="email" required autocomplete="email" autocapitalize="none" :class="input"></label>
          <p v-if="error" role="alert" class="text-error">{{ error }}</p>
          <UButton class="mt-auto" type="submit" size="xl" block :loading="busy" :label="t('access.sendLink')" />
        </template>
      </form>

      <form v-else class="flex-1 flex flex-col gap-4" @submit.prevent="creating ? signUp() : signIn()">
        <label v-if="creating"><span class="block mb-1 text-sm text-muted">{{ t('access.name') }}</span><input v-model="form.name" required maxlength="80" autocomplete="name" :class="input"></label>
        <label><span class="block mb-1 text-sm text-muted">{{ t('access.email') }}</span><input v-model="form.email" type="email" required autocomplete="email" autocapitalize="none" :class="input"></label>
        <label><span class="block mb-1 text-sm text-muted">{{ t(creating ? 'access.newPassword' : 'access.password') }}</span><input v-model="form.password" type="password" required :minlength="creating ? 10 : undefined" maxlength="128" :autocomplete="creating ? 'new-password' : 'current-password'" :class="input"></label>
        <p v-if="error" role="alert" class="text-error">{{ error }}</p>
        <UButton v-if="alone" size="xl" block variant="soft" :loading="busy" :label="t('solo.continue')" @click="goAlone" />
        <button v-if="creating" type="button" class="self-start min-h-12 font-semibold text-(--selected-text) underline underline-offset-4" @click="go('signin')">{{ t('access.already') }}</button>
        <button v-if="step === 'signin'" type="button" class="self-start min-h-12 font-semibold text-(--selected-text) underline underline-offset-4" @click="mailSent = false; go('forgot')">{{ t('access.forgot') }}</button>
        <UButton class="mt-auto" type="submit" size="xl" block :loading="busy" :label="t(creating ? 'access.create' : 'access.enter')" />
      </form>
    </main>
  </div>
</template>
