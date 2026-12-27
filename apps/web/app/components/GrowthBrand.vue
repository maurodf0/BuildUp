<script setup lang="ts">
import { brandSchema, brandTones, contactSchema, contrast, toneStyle } from '@buildup/shared'

/** Marchio e contatti, con l'app del cliente accanto che cambia mentre si sceglie. */
const props = defineProps<{ profile: ProfileData }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { refresh } = useMe()
const toast = useToast()
const start = () => JSON.parse(JSON.stringify({ brand: props.profile.brand, contact: props.profile.contact })) as Pick<ProfileData, 'brand' | 'contact'>
const form = reactive(start())
const dirty = computed(() => JSON.stringify(form) !== JSON.stringify(start()))
const issue = computed(() => { const c = contactSchema.safeParse(form.contact); return !brandSchema.safeParse(form.brand).success ? 'name' : c.success ? undefined : String(c.error.issues[0]!.path[0]) })
const COLORS = ['#2443f5', '#0f766e', '#15803d', '#b45309', '#c2410c', '#be123c', '#a21caf', '#334155']
const accent = computed(() => form.brand.accent ?? DEFAULT_ACCENT)
const tones = computed(() => brandTones(accent.value))
const adjusted = computed(() => form.brand.accent && contrast(form.brand.accent, '#ffffff') < 5.2)
const logoError = ref(false)
async function pick(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  logoError.value = false
  try { form.brand.logo = await shrinkLogo(file) }
  catch { logoError.value = true }
  input.value = ''
}
const busy = ref(false)
async function save() {
  busy.value = true
  form.contact.instagram = form.contact.instagram.trim().replace(/^.*instagram\.com\//, '').replace(/^@|\/.*$/g, '')
  if (await attempt(() => $fetch('/api/v1/profile', { method: 'PUT', body: form }))) {
    emit('saved')
    await refresh().catch(() => {})
    toast.add({ title: t('brand.saved'), icon: 'i-lucide-circle-check' })
  }
  busy.value = false
}
</script>

<template>
  <form class="grid gap-x-14 gap-y-10 xl:grid-cols-[minmax(0,1fr)_22rem]" @submit.prevent="save">
    <div class="space-y-10 min-w-0">
      <section class="space-y-5">
        <div><h2 class="text-lg font-semibold text-highlighted">{{ t('brand.title') }}</h2><p class="text-muted max-w-prose">{{ t('brand.text') }}</p></div>
        <UFormField :label="t('brand.name')"><UInput v-model="form.brand.name" required maxlength="60" class="w-full" /></UFormField>
        <p v-if="!profile.canBrand" class="rounded-xl bg-(--selected) text-(--selected-text) px-4 py-3">{{ t('brand.locked') }} <NuxtLink to="/impostazioni" class="font-semibold underline underline-offset-4">{{ t('brand.seePlans') }}</NuxtLink></p>
        <fieldset :disabled="!profile.canBrand" class="space-y-5" :class="{ 'opacity-60': !profile.canBrand }">
          <div>
            <p class="font-medium text-highlighted mb-2">{{ t('brand.logo') }}</p>
            <div class="flex flex-wrap items-center gap-4">
              <span class="size-20 shrink-0 rounded-2xl bg-white ring ring-default grid place-items-center overflow-hidden"><img v-if="form.brand.logo" :src="form.brand.logo" alt="" class="max-w-full max-h-full object-contain p-1.5"><UIcon v-else name="i-lucide-image-plus" class="size-7 text-neutral-500" /></span>
              <label class="inline-flex items-center gap-2 min-h-10 px-4 rounded-full bg-(--selected) text-(--selected-text) font-semibold cursor-pointer focus-within:outline-2 focus-within:outline-primary outline-offset-2"><UIcon name="i-lucide-upload" class="size-4" />{{ t(form.brand.logo ? 'brand.change' : 'brand.upload') }}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="sr-only" @change="pick"></label>
              <UButton v-if="form.brand.logo" variant="ghost" color="neutral" @click="form.brand.logo = null">{{ t('brand.removeLogo') }}</UButton>
            </div>
            <p class="mt-2 text-sm" :class="logoError ? 'text-error font-medium' : 'text-muted'" :role="logoError ? 'alert' : undefined">{{ t(logoError ? 'brand.logoError' : 'brand.logoHelp') }}</p>
          </div>
          <div>
            <p class="font-medium text-highlighted mb-2">{{ t('brand.color') }}</p>
            <div class="flex flex-wrap items-center gap-2">
              <button v-for="c in COLORS" :key="c" type="button" :aria-label="t('brand.useColor', { color: c })" :aria-pressed="accent === c" class="size-10 rounded-full grid place-items-center text-white" :style="{ background: c }" @click="form.brand.accent = c"><UIcon v-if="accent === c" name="i-lucide-check" class="size-5" /></button>
              <label class="flex items-center gap-2 ml-2 text-sm text-toned"><input type="color" :value="accent" class="size-10 rounded-full bg-transparent cursor-pointer" @input="form.brand.accent = ($event.target as HTMLInputElement).value">{{ t('brand.ownColor') }}</label>
            </div>
            <p v-if="adjusted" class="mt-2 text-sm text-muted">{{ t('brand.adjusted') }}</p>
          </div>
        </fieldset>
      </section>
      <section class="space-y-5 border-t border-default pt-8">
        <div><h2 class="text-lg font-semibold text-highlighted">{{ t('brand.contacts') }}</h2><p class="text-muted max-w-prose">{{ t('brand.contactsText') }}</p></div>
        <div class="grid sm:grid-cols-2 gap-4">
          <UFormField :label="t('growth.field.phone')"><UInput v-model="form.contact.phone" type="tel" maxlength="30" class="w-full" /></UFormField>
          <UFormField :label="t('growth.field.email')"><UInput v-model="form.contact.email" type="email" maxlength="200" class="w-full" /></UFormField>
          <UFormField label="Instagram"><UInput v-model="form.contact.instagram" maxlength="80" placeholder="nome.utente" class="w-full" /></UFormField>
          <UFormField :label="t('brand.website')"><UInput v-model="form.contact.website" type="url" maxlength="200" placeholder="https://" class="w-full" /></UFormField>
        </div>
      </section>
      <div class="flex items-center gap-3"><UButton type="submit" :loading="busy" :disabled="!dirty">{{ t('action.save') }}</UButton><p v-if="issue && issue !== 'instagram'" class="text-sm text-error">{{ t('error.invalid_input') }}</p></div>
    </div>
    <aside :aria-label="t('brand.preview')">
      <div class="xl:sticky xl:top-6">
        <h2 class="font-semibold text-highlighted mb-3">{{ t('brand.preview') }}</h2>
        <div class="w-full max-w-72 rounded-[2.25rem] p-2 bg-neutral-900 dark:ring dark:ring-default" :style="toneStyle(tones)" aria-hidden="true">
          <div class="rounded-[1.8rem] overflow-hidden bg-(--ui-bg) flex flex-col h-[33rem]">
            <div class="tone-field text-white px-5 pt-6 pb-16">
              <p class="flex items-center gap-2.5 font-semibold"><span v-if="form.brand.logo" class="h-9 min-w-9 rounded-lg bg-white grid place-items-center p-1"><img :src="form.brand.logo" alt="" class="h-7 max-w-24 object-contain"></span><span class="truncate">{{ form.brand.name }}</span></p>
              <p class="mt-9 text-sm">{{ t('brand.sampleDay') }}</p><p class="text-3xl font-bold tracking-tight">{{ t('brand.sampleWorkout') }}</p>
            </div>
            <ul class="px-5 -mt-7 flex-1"><li v-for="n in [1, 2, 3]" :key="n" class="py-2.5 border-b border-default text-sm"><span class="block font-semibold text-highlighted">{{ t(`brand.sample${n}`) }}</span><span class="num text-muted">4 × 8</span></li></ul>
            <p class="m-4 min-h-13 rounded-full grid place-items-center text-white font-bold" :style="{ background: tones.tone }">{{ t('brand.sampleStart') }}</p>
          </div>
        </div>
        <p class="mt-3 text-sm text-muted max-w-72">{{ t('brand.scope') }}</p>
      </div>
    </aside>
  </form>
</template>
