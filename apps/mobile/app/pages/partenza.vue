<script setup lang="ts">
import { EQUIPMENT, PAIN_CONSENT, personSchema } from '@buildup/shared'
import type { Person } from '@buildup/shared'

const { t } = useI18n()
const account = useAccountStore()
const sync = useSyncStore()
const problem = useProblem()
const format = useFormat()
useTone(() => undefined)
const form = ref<Person>(personSchema.parse(account.extras?.person ?? {}))
const partial = ref(form.value.equipment.length > 0)
const busy = ref(false)
const error = ref('')
const saved = ref(false)
watch(form, () => { saved.value = false }, { deep: true })
const toggle = (e: Person['equipment'][number]) => { form.value.equipment = form.value.equipment.includes(e) ? form.value.equipment.filter(x => x !== e) : [...form.value.equipment, e] }
async function save() {
  busy.value = true
  error.value = ''
  try {
    await account.api.call('PUT', '/api/v1/client/person', { ...form.value, equipment: partial.value ? form.value.equipment : [], certificateOn: form.value.certificateOn || null })
    await sync.run(true)
    saved.value = true
  }
  catch (e) { error.value = problem(e) }
  finally { busy.value = false }
}
const chip = (on: boolean) => ['min-h-12 px-4 rounded-full font-medium', on ? 'tone-button text-white' : 'bg-muted text-highlighted']
const area = 'mt-2 w-full rounded-2xl bg-muted p-3 text-lg text-highlighted focus:outline-2 outline-primary resize-none'
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('person.title')" :done="{}"><p class="text-pretty">{{ t('person.text') }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-10 -mt-4">
      <ConsentGate kind="health" current :since="PAIN_CONSENT">
        <form class="space-y-8" @submit.prevent="save">
          <fieldset><legend class="font-semibold text-highlighted">{{ t('person.level') }}</legend><div class="mt-2 flex flex-wrap gap-2"><button v-for="l in (['new', 'some', 'advanced'] as const)" :key="l" type="button" :aria-pressed="form.level === l" :class="chip(form.level === l)" @click="form.level = l">{{ t(`person.levels.${l}`) }}</button></div></fieldset>
          <fieldset><legend class="font-semibold text-highlighted">{{ t('person.days') }}</legend><div class="num mt-2 grid grid-cols-7 gap-1.5"><button v-for="n in 7" :key="n" type="button" :aria-pressed="form.days === n" class="!px-0 !rounded-2xl" :class="chip(form.days === n)" @click="form.days = n">{{ n }}</button></div></fieldset>
          <fieldset><legend class="font-semibold text-highlighted">{{ t('person.minutes') }}</legend><div class="num mt-2 grid grid-cols-6 gap-1.5"><button v-for="n in [30, 45, 60, 75, 90, 120]" :key="n" type="button" :aria-pressed="form.minutes === n" class="!px-0 !rounded-2xl" :class="chip(form.minutes === n)" @click="form.minutes = n">{{ n }}</button></div></fieldset>
          <fieldset>
            <legend class="font-semibold text-highlighted">{{ t('person.equipment') }}</legend>
            <div class="mt-2 flex flex-wrap gap-2"><button v-for="p in [false, true]" :key="String(p)" type="button" :aria-pressed="partial === p" :class="chip(partial === p)" @click="partial = p">{{ t(p ? 'person.partial' : 'person.full') }}</button></div>
            <div v-if="partial" class="mt-4 flex flex-wrap gap-2"><button v-for="e in EQUIPMENT" :key="e" type="button" :aria-pressed="form.equipment.includes(e)" class="flex items-center gap-2 min-h-12 px-4 rounded-full font-medium first-letter:uppercase" :class="form.equipment.includes(e) ? 'bg-(--selected) text-(--selected-text)' : 'ring ring-inset ring-accented text-toned'" @click="toggle(e)"><UIcon v-if="form.equipment.includes(e)" name="i-lucide-check" class="size-4" /><span class="inline-block first-letter:uppercase">{{ e }}</span></button></div>
          </fieldset>
          <label class="block"><span class="font-semibold text-highlighted">{{ t('person.sports') }}</span><textarea v-model="form.sports" rows="2" maxlength="300" :class="area" /></label>
          <label class="block"><span class="font-semibold text-highlighted">{{ t('person.injuries') }}</span><span class="block text-sm text-muted">{{ t('person.injuriesHint') }}</span><textarea v-model="form.injuries" rows="3" maxlength="1000" :class="area" /></label>
          <label class="block"><span class="font-semibold text-highlighted">{{ t('person.certificate') }}</span><span class="block text-sm text-muted">{{ t('person.certificateHint') }}</span><input v-model="form.certificateOn" type="date" class="num mt-2 w-full h-14 rounded-2xl bg-muted px-4 text-lg text-highlighted focus:outline-2 outline-primary"></label>
          <p v-if="error" role="alert" class="text-error">{{ error }}</p>
          <UButton type="submit" size="xl" block :loading="busy" :icon="saved ? 'i-lucide-check' : undefined" :label="t(saved ? 'person.saved' : 'person.save')" />
        </form>
        <section v-if="account.extras?.pains?.length" class="mt-10">
          <h2 class="text-xl font-semibold text-highlighted">{{ t('pain.mine') }}</h2>
          <ul><li v-for="p in account.extras.pains" :key="p.id" class="border-t border-default py-3 first:border-0"><p class="font-medium text-highlighted">{{ t(`area.${p.area}`) }}, {{ t(`pain.levelShort.${p.level}`) }}</p><p class="text-toned">{{ p.exerciseName }}, {{ format.shortDay(p.at) }}</p><p class="text-sm text-muted">{{ t(p.handled ? 'pain.handled' : 'pain.open') }}</p></li></ul>
        </section>
      </ConsentGate>
      <UButton class="mt-8" size="xl" block variant="ghost" color="neutral" to="/profilo" replace :label="t('person.back')" />
    </main>
  </div>
</template>
