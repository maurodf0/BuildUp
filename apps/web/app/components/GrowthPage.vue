<script setup lang="ts">
import { pageSchema, slugify } from '@buildup/shared'
import { renderSVG } from 'uqr'

/** Pagina pubblica: si scrive a sinistra, si vede com'è davvero a destra. */
const props = defineProps<{ profile: ProfileData, visits: Visit[] }>()
const emit = defineEmits<{ saved: [], brand: [] }>()
const { t } = useI18n()
const { attempt, show } = useErrors()
const toast = useToast()
const start = () => JSON.parse(JSON.stringify(props.profile.page ?? { ...props.profile.draft, slug: slugify(props.profile.brand.name) || 'la-mia-pagina', published: false })) as NonNullable<ProfileData['page']>
const form = reactive(start())
const dirty = computed(() => !props.profile.page || JSON.stringify(form) !== JSON.stringify(start()))
const issue = computed(() => { const r = pageSchema.safeParse(form); return r.success ? undefined : String(r.error.issues[0]!.path[0]) })
const busy = ref(false)
const version = ref(0)
async function save(published = form.published) {
  busy.value = true
  form.services = form.services.filter(s => s.title.trim() || s.text.trim())
  if (await attempt(() => $fetch('/api/v1/profile', { method: 'PUT', body: { page: { ...form, published } } }))) {
    form.published = published
    emit('saved')
    version.value++
    toast.add({ title: t(published ? 'page.savedPublic' : 'page.savedDraft'), icon: 'i-lucide-circle-check' })
  }
  busy.value = false
}
const url = computed(() => `${props.profile.address}${props.profile.page?.slug}`)
// L'anteprima passa da qui, non dall'indirizzo pubblico: serve l'accesso del coach.
const preview = computed(() => `/c/${props.profile.page?.slug}?anteprima&v=${version.value}`)

/* Condivisione: un link per canale, così si vede cosa porta richieste. */
const source = ref<string>(SOURCES[0])
const link = computed(() => `${url.value}?da=${source.value}`)
const copied = ref(false)
watch(link, () => { copied.value = false })
async function copy() { await navigator.clipboard.writeText(link.value); copied.value = true }
const qr = computed(() => renderSVG(link.value, { border: 2, whiteColor: '#ffffff', blackColor: '#131210' }))
const saveQr = () => download(new Blob([qr.value], { type: 'image/svg+xml' }), `qr-${source.value}.svg`)
async function image(kind: 'story' | 'post') {
  const { brand, canBrand } = props.profile
  try {
    download(await socialImage({
      name: brand.name, title: form.headline || t('page.defaultTitle', { name: brand.name }), place: [form.city, form.online ? t('page.onlineWord') : ''].filter(Boolean).join(' · '),
      address: url.value.replace('https://', ''), accent: (canBrand && brand.accent) || DEFAULT_ACCENT, logo: canBrand ? brand.logo : null, width: 1080, height: kind === 'story' ? 1920 : 1350,
    }), `${kind}.png`)
  }
  catch (e) { show(e) }
}
const { data: reviews } = useFetch<{ clientId: string, text: string, shownName: string, publishedAt: string | null }[]>('/api/v1/reviews', { key: 'reviews', default: () => [] })
</script>

<template>
  <div class="grid gap-x-14 gap-y-10 xl:grid-cols-[minmax(0,1fr)_25rem]">
    <div class="space-y-10 min-w-0">
      <form class="space-y-5" @submit.prevent="save()">
        <p class="flex items-center gap-2 font-medium" :class="profile.page?.published ? 'text-(--done)' : 'text-toned'"><UIcon :name="profile.page?.published ? 'i-lucide-globe' : 'i-lucide-eye-off'" class="size-5" />{{ t(profile.page?.published ? 'page.isPublic' : 'page.isDraft') }}</p>
        <UFormField :label="t('page.headline')" :help="t('page.headlineHelp')"><UInput v-model="form.headline" maxlength="120" class="w-full" :placeholder="t('page.defaultTitle', { name: profile.brand.name })" /></UFormField>
        <UFormField :label="t('page.bio')"><UTextarea v-model="form.bio" :rows="5" autoresize maxlength="1500" class="w-full" :placeholder="t('page.bioHint')" /></UFormField>
        <div class="flex flex-wrap items-end gap-x-6 gap-y-3"><UFormField :label="t('page.city')" class="flex-1 min-w-48"><UInput v-model="form.city" maxlength="60" class="w-full" /></UFormField><USwitch v-model="form.online" :label="t('page.online')" class="mb-2" /></div>
        <fieldset class="space-y-3">
          <legend class="font-medium text-highlighted">{{ t('page.services') }}</legend>
          <div v-for="(s, i) in form.services" :key="i" class="flex items-start gap-2">
            <div class="grid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 flex-1"><UInput v-model="s.title" maxlength="80" :aria-label="t('page.serviceTitle')" :placeholder="t('page.serviceTitleHint')" /><UInput v-model="s.text" maxlength="300" :aria-label="t('page.serviceText')" :placeholder="t('page.serviceTextHint')" /></div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" :aria-label="t('page.removeService', { n: i + 1 })" @click="form.services.splice(i, 1)" />
          </div>
          <UButton v-if="form.services.length < 6" variant="soft" size="sm" icon="i-lucide-plus" @click="form.services.push({ title: '', text: '' })">{{ t('page.addService') }}</UButton>
        </fieldset>
        <UFormField :label="t('page.address')" :error="issue === 'slug' ? t('page.addressHelp') : undefined"><div class="flex items-center gap-1 min-w-0"><span class="text-sm text-muted truncate">{{ profile.address.replace('https://', '') }}</span><UInput :model-value="form.slug" maxlength="40" required class="flex-1 min-w-32" @update:model-value="form.slug = String($event).toLowerCase()" /></div></UFormField>
        <UFormField :label="t('page.privacy')" :help="t('page.privacyHelp')" :error="issue === 'privacyUrl' ? t('page.privacyError') : undefined"><UInput v-model="form.privacyUrl" type="url" maxlength="200" placeholder="https://" class="w-full" /></UFormField>
        <p class="text-sm text-muted">{{ t('page.brandHint') }} <button type="button" class="font-semibold text-(--selected-text) underline underline-offset-4" @click="emit('brand')">{{ t('growth.tab.marchio') }}</button></p>
        <div class="flex flex-wrap gap-2">
          <template v-if="form.published"><UButton type="submit" :loading="busy" :disabled="!dirty || !!issue">{{ t('page.update') }}</UButton><UButton variant="ghost" color="neutral" :disabled="busy" @click="save(false)">{{ t('page.hide') }}</UButton></template>
          <template v-else><UButton :loading="busy" :disabled="!!issue" icon="i-lucide-globe" @click="save(true)">{{ t('page.publish') }}</UButton><UButton type="submit" variant="soft" :disabled="!dirty || !!issue || busy">{{ t('page.saveDraft') }}</UButton></template>
        </div>
      </form>

      <section class="border-t border-default pt-8" aria-labelledby="reviews">
        <h2 id="reviews" class="text-lg font-semibold text-highlighted">{{ t('review.pageTitle') }}</h2>
        <p v-if="!reviews.length" class="mt-1 max-w-prose text-muted">{{ t('review.pageEmpty') }}</p>
        <ul v-else class="mt-2"><li v-for="r in reviews" :key="r.clientId"><NuxtLink :to="`/clienti/${r.clientId}?vista=note`" class="flex flex-wrap items-baseline gap-x-5 gap-y-1 border-t border-default py-3 -mx-3 px-3 rounded-xl hover:bg-muted"><span class="flex-1 basis-64 text-highlighted line-clamp-2">{{ r.text }}</span><span class="font-medium">{{ r.shownName }}</span><span class="w-28 text-right text-sm" :class="r.publishedAt ? 'text-(--done)' : 'font-semibold text-(--selected-text)'">{{ t(r.publishedAt ? 'review.isPublished' : 'review.toRead') }}</span></NuxtLink></li></ul>
      </section>

      <section v-if="profile.page?.published" class="border-t border-default pt-8">
        <h2 class="text-lg font-semibold text-highlighted">{{ t('page.share') }}</h2>
        <p class="text-muted max-w-prose">{{ t('page.shareText') }}</p>
        <div role="group" :aria-label="t('page.channel')" class="my-4 flex flex-wrap gap-1.5"><button v-for="s in SOURCES" :key="s" type="button" :aria-pressed="source === s" class="min-h-9 px-3 rounded-full text-sm font-medium" :class="source === s ? 'bg-(--selected) text-(--selected-text)' : 'text-toned hover:bg-muted'" @click="source = s"><span class="inline-block first-letter:uppercase">{{ s }}</span></button></div>
        <div class="flex flex-wrap gap-5 items-start">
          <!-- eslint-disable-next-line vue/no-v-html -- SVG generato qui da uqr, a partire da un indirizzo nostro. -->
          <div class="size-36 shrink-0 rounded-xl overflow-hidden bg-white" role="img" :aria-label="t('page.qr')" v-html="qr" />
          <div class="min-w-0 flex-1 basis-60 space-y-3">
            <p class="text-sm break-all text-toned">{{ link }}</p>
            <div class="flex flex-wrap gap-2"><UButton :icon="copied ? 'i-lucide-check' : 'i-lucide-link'" @click="copy">{{ t(copied ? 'action.copied' : 'inviteDialog.copyLink') }}</UButton><UButton variant="soft" icon="i-lucide-qr-code" @click="saveQr">{{ t('page.saveQr') }}</UButton></div>
            <div class="flex flex-wrap gap-2"><UButton variant="soft" icon="i-lucide-smartphone" @click="image('story')">{{ t('page.story') }}</UButton><UButton variant="soft" icon="i-lucide-image" @click="image('post')">{{ t('page.post') }}</UButton></div>
          </div>
        </div>
      </section>
    </div>
    <aside v-if="profile.page" :aria-label="t('page.preview')" class="min-w-0">
      <div class="xl:sticky xl:top-6">
        <div class="flex items-center justify-between mb-2"><h2 class="font-semibold text-highlighted">{{ t('page.preview') }}</h2><UButton v-if="profile.page.published" size="sm" variant="ghost" color="neutral" trailing-icon="i-lucide-arrow-up-right" :to="url" target="_blank" external>{{ t('page.open') }}</UButton></div>
        <iframe :key="preview" :src="preview" sandbox="allow-same-origin" :title="t('page.preview')" class="w-full max-w-[25rem] h-[42rem] rounded-2xl ring ring-default bg-default" />
        <p v-if="dirty" class="mt-2 text-sm text-muted">{{ t('page.previewOld') }}</p>
      </div>
    </aside>
  </div>
</template>
