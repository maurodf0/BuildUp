<script setup lang="ts">
import { AREAS, EQUIPMENT, limitsSchema, personSchema } from '@buildup/shared'
import type { Area, Limits, Person } from '@buildup/shared'
import { useDebounceFn } from '@vueuse/core'

/** Ciò che serve sapere prima di scrivere una scheda: fastidi, limitazioni e punto di partenza. */
const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ save: [patch: { person?: Person, limits?: Limits }], changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { relative, date } = useWhen()
const { exercises, byId } = useExercises()

const person = ref<Person>(personSchema.parse(props.data.person ?? {}))
const limits = ref<Limits>(limitsSchema.parse(props.data.limits ?? {}))
const savePerson = useDebounceFn(() => emit('save', { person: { ...person.value, certificateOn: person.value.certificateOn || null } }), 600)
const saveLimits = useDebounceFn(() => emit('save', { limits: limits.value }), 600)
const setPerson = (patch: Partial<Person>) => { person.value = { ...person.value, ...patch }; void savePerson() }
const setLimits = (patch: Partial<Limits>) => { limits.value = { ...limits.value, ...patch }; void saveLimits() }
const has = (area: Area) => limits.value.areas.some(a => a.area === area)
const toggleArea = (area: Area) => setLimits({ areas: has(area) ? limits.value.areas.filter(a => a.area !== area) : [...limits.value.areas, { area, note: '' }] })
const toggleEquipment = (e: Person['equipment'][number]) => setPerson({ equipment: person.value.equipment.includes(e) ? person.value.equipment.filter(x => x !== e) : [...person.value.equipment, e] })
const avoid = (id: string) => { if (!limits.value.avoid.includes(id)) setLimits({ avoid: [...limits.value.avoid, id] }) }

const open = computed(() => props.data.pains.filter(p => !p.handled))
const past = computed(() => props.data.pains.filter(p => p.handled))
const all = ref(false)
const handle = async (id: string, handled: boolean) => { if (await attempt(() => $fetch(`/api/v1/pains/${id}` as string, { method: 'PATCH', body: { handled } }))) emit('changed') }
const expired = computed(() => !!person.value.certificateOn && person.value.certificateOn < isoDay())
const chip = (on: boolean) => ['min-h-9 px-3.5 rounded-full font-medium transition-colors duration-100', on ? 'bg-(--selected) text-(--selected-text)' : 'text-toned ring ring-inset ring-default hover:bg-muted']
</script>

<template>
  <div class="max-w-3xl space-y-12">
    <section v-if="open.length" aria-labelledby="pains" class="rounded-3xl bg-(--selected) p-5 md:p-6">
      <h2 id="pains" class="text-lg font-semibold text-highlighted">{{ t('start.pains', { n: open.length }, open.length) }}</h2>
      <ul class="mt-2">
        <li v-for="p in open" :key="p.id" class="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 border-t border-(--ui-border-accented)">
          <span class="flex-1 min-w-52"><span class="block font-medium text-highlighted">{{ t(`area.${p.area}`) }}, {{ t(`start.level.${p.level}`) }}</span><span class="block text-toned">{{ p.exerciseName }}, {{ relative(p.at) }}</span><span v-if="p.note" class="block text-highlighted">{{ p.note }}</span></span>
          <span class="flex flex-wrap gap-1"><UButton v-if="p.exerciseId && !limits.avoid.includes(p.exerciseId)" variant="ghost" color="neutral" @click="avoid(p.exerciseId)">{{ t('start.avoidThis') }}</UButton><UButton v-if="!has(p.area)" variant="ghost" color="neutral" @click="toggleArea(p.area)">{{ t('start.addArea') }}</UButton><UButton variant="outline" @click="handle(p.id, true)">{{ t('start.handled') }}</UButton></span>
        </li>
      </ul>
    </section>

    <section aria-labelledby="limits">
      <h2 id="limits" class="text-lg font-semibold text-highlighted">{{ t('start.limits') }}</h2>
      <p class="text-toned max-w-prose text-pretty">{{ t('start.limitsText') }}</p>
      <div role="group" aria-labelledby="limits" class="mt-3 flex flex-wrap gap-1.5"><button v-for="a in AREAS" :key="a" type="button" :aria-pressed="has(a)" :class="chip(has(a))" @click="toggleArea(a)">{{ t(`area.${a}`) }}</button></div>
      <div v-if="limits.areas.length" class="mt-4 grid gap-3 sm:grid-cols-2"><UFormField v-for="a in limits.areas" :key="a.area" :label="t(`area.${a.area}`)"><UInput :model-value="a.note" maxlength="300" class="w-full" :placeholder="t('start.limitHint')" @update:model-value="v => setLimits({ areas: limits.areas.map(x => x.area === a.area ? { ...x, note: String(v) } : x) })" /></UFormField></div>
      <h3 class="mt-6 font-medium text-highlighted">{{ t('start.avoid') }}</h3>
      <ul v-if="limits.avoid.length" class="mt-2 flex flex-wrap gap-1.5"><li v-for="id in limits.avoid" :key="id" class="inline-flex items-center rounded-full bg-(--selected) text-(--selected-text) pl-3.5 font-medium">{{ byId.get(id)?.name ?? t('editor.unknown') }}<button type="button" class="size-9 grid place-items-center rounded-full" :aria-label="t('start.allow', { name: byId.get(id)?.name })" @click="setLimits({ avoid: limits.avoid.filter(x => x !== id) })"><UIcon name="i-lucide-x" class="size-4" /></button></li></ul>
      <ExerciseInput class="mt-2 max-w-md" :exercises="exercises.filter(e => !limits.avoid.includes(e.id))" :label="t('start.addAvoid')" :placeholder="t('start.addAvoid')" @pick="e => avoid(e.id)" />
    </section>

    <section aria-labelledby="start" class="space-y-5">
      <div><h2 id="start" class="text-lg font-semibold text-highlighted">{{ t('start.title') }}</h2><p class="text-toned max-w-prose text-pretty">{{ t(data.person ? 'start.text' : 'start.empty') }}</p></div>
      <div class="grid gap-5 sm:grid-cols-3">
        <UFormField :label="t('start.levelLabel')"><USelect :model-value="person.level ?? undefined" :placeholder="t('start.unknown')" :items="(['new', 'some', 'advanced'] as const).map(v => ({ value: v, label: t(`start.levels.${v}`) }))" class="w-full" @update:model-value="v => setPerson({ level: v })" /></UFormField>
        <UFormField :label="t('start.days')"><USelect :model-value="person.days ?? undefined" :placeholder="t('start.unknown')" :items="[1, 2, 3, 4, 5, 6, 7]" class="num w-full" @update:model-value="v => setPerson({ days: v })" /></UFormField>
        <UFormField :label="t('start.minutes')"><USelect :model-value="person.minutes ?? undefined" :placeholder="t('start.unknown')" :items="[30, 45, 60, 75, 90, 120]" class="num w-full" @update:model-value="v => setPerson({ minutes: v })" /></UFormField>
      </div>
      <div role="group" :aria-label="t('start.equipment')"><h3 class="text-sm font-medium text-highlighted">{{ t('start.equipment') }}</h3><p class="text-sm text-muted">{{ t('start.equipmentHelp') }}</p><div class="mt-2 flex flex-wrap gap-1.5"><button v-for="e in EQUIPMENT" :key="e" type="button" :aria-pressed="person.equipment.includes(e)" :class="chip(person.equipment.includes(e))" @click="toggleEquipment(e)"><span class="inline-block first-letter:uppercase">{{ e }}</span></button></div></div>
      <UFormField :label="t('start.injuries')"><UTextarea :model-value="person.injuries" autoresize :rows="2" maxlength="1000" class="w-full" @update:model-value="v => setPerson({ injuries: String(v) })" /></UFormField>
      <div class="grid gap-5 sm:grid-cols-2">
        <UFormField :label="t('start.sports')"><UInput :model-value="person.sports" maxlength="300" class="w-full" @update:model-value="v => setPerson({ sports: String(v) })" /></UFormField>
        <UFormField :label="t('start.certificate')" :help="expired ? undefined : t('start.certificateHelp')" :error="expired ? t('start.expired') : undefined"><UInput :model-value="person.certificateOn ?? ''" type="date" class="w-full" @update:model-value="v => setPerson({ certificateOn: String(v) || null })" /></UFormField>
      </div>
    </section>

    <section v-if="past.length" aria-labelledby="past">
      <h2 id="past" class="text-lg font-semibold text-highlighted mb-1">{{ t('start.past') }}</h2>
      <ul><li v-for="p in all ? past : past.slice(0, 5)" :key="p.id" class="flex flex-wrap items-baseline gap-x-4 border-b border-default py-2.5"><span class="flex-1 min-w-44 font-medium text-highlighted">{{ t(`area.${p.area}`) }}, {{ t(`start.level.${p.level}`) }}</span><span class="text-toned">{{ p.exerciseName }}</span><span class="num text-muted">{{ date(p.at) }}</span><p v-if="p.note" class="w-full text-toned">{{ p.note }}</p></li></ul>
      <UButton v-if="past.length > 5 && !all" variant="ghost" class="mt-1 -ml-2" @click="all = true">{{ t('today.showAll', { n: past.length }) }}</UButton>
    </section>
  </div>
</template>
