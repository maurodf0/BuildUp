<script setup lang="ts">
import { packageSchema, packageState, parseDecimal, PAY_METHODS, stepDecimal } from '@buildup/shared'

const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { date, decimal } = useWhen()
const editing = ref<string | null>()
const deleting = ref<ClientPackage>()
const empty = () => ({ title: '', sessions: undefined as number | undefined | '', price: '', paid: '', method: 'none', startsOn: isoDay(), endsOn: '', note: '' })
const form = reactive(empty())
const packs = computed(() => props.data.packages.map(p => ({ ...p, ...packageState(p, isoDay()) })))
function edit(p?: ClientPackage) {
  Object.assign(form, p ? { ...p, sessions: p.sessions ?? undefined, price: p.price ? decimal(p.price) : '', paid: p.paid === '0' ? '' : decimal(p.paid), method: p.method ?? 'none', endsOn: p.endsOn ?? '' } : empty())
  editing.value = p?.id ?? null
}
const money = (v: string) => { const r = parseDecimal(v, 99999.99); return r.ok ? r.value : undefined }
const wrong = (v: string) => v.trim() && money(v) === undefined ? t('packages.badPrice') : undefined
const parsed = computed(() => packageSchema.safeParse({ ...form, sessions: form.sessions || null, price: form.price.trim() ? money(form.price) : null, paid: form.paid.trim() ? money(form.paid) : '0', method: form.method === 'none' ? null : form.method, endsOn: form.endsOn || null }))
const busy = ref(false)
async function run(job: () => Promise<unknown>) {
  busy.value = true
  const ok = await attempt(job)
  if (ok) emit('changed')
  busy.value = false
  return ok
}
async function save() {
  if (!parsed.value.success) return
  const id = editing.value
  if (await run(() => $fetch((id ? `/api/v1/packages/${id}` : `/api/v1/clients/${props.data.id}/packages`) as string, { method: id ? 'PUT' : 'POST', body: parsed.value.data }))) editing.value = undefined
}
const use = (p: ClientPackage, day: string, remove = false) => run(() => $fetch(`/api/v1/packages/${p.id}/uses` as string, { method: 'POST', body: { day, remove } }))
const settle = (p: ClientPackage & { due: string }) => run(() => { const { id, uses: _, clientId: __, ...rest } = p; return $fetch(`/api/v1/packages/${id}` as string, { method: 'PUT', body: packageSchema.parse({ ...rest, paid: stepDecimal(p.paid, p.due, 1) }) }) })
const days = (list: string[]) => [...Map.groupBy(list, d => d)].toReversed()
</script>

<template>
  <section aria-labelledby="packages">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="packages" class="text-lg font-semibold text-highlighted">{{ t('packages.title') }}</h2><p class="text-toned max-w-prose">{{ t('packages.text') }}</p></div>
      <UButton v-if="!data.archivedAt" icon="i-lucide-plus" :variant="packs.length ? 'soft' : 'solid'" @click="edit()">{{ t('packages.add') }}</UButton>
    </div>
    <ul class="mt-4">
      <li v-for="p in packs" :key="p.id" class="border-t border-default py-5">
        <div class="flex flex-wrap items-start gap-x-8 gap-y-3">
          <div class="flex-1 min-w-52">
            <h3 class="font-semibold text-highlighted">{{ p.title }}</h3>
            <p class="text-sm text-muted">{{ p.endsOn ? t('packages.range', { from: date(p.startsOn), to: date(p.endsOn) }) : t('packages.from', { from: date(p.startsOn) }) }}</p>
            <p v-if="p.note" class="mt-1 text-toned whitespace-pre-line">{{ p.note }}</p>
          </div>
          <p v-if="p.left !== null" class="num"><strong class="text-2xl font-bold tracking-tight text-highlighted">{{ p.left }}</strong> <span class="text-toned">{{ t('packages.left', { of: p.sessions }, p.left) }}</span></p>
          <p v-if="p.price" class="num text-right">
            <strong class="block font-semibold" :class="p.due === '0' ? 'text-(--done)' : 'text-highlighted'">{{ p.due === '0' ? t('packages.settled') : t('packages.due', { n: decimal(p.due) }) }}</strong>
            <span class="block text-sm text-muted">{{ t('packages.price', { n: decimal(p.price) }) }}<template v-if="p.method">, {{ t(`packages.method.${p.method}`) }}</template></span>
          </p>
        </div>
        <p v-if="p.state !== 'open'" class="mt-2 flex items-center gap-1.5 font-medium text-highlighted"><UIcon name="i-lucide-clock-alert" class="size-4" />{{ t(`packages.state.${p.state}`) }}</p>
        <div class="mt-3 flex flex-wrap gap-1.5">
          <UButton v-if="p.left !== 0" icon="i-lucide-check" :disabled="busy" @click="use(p, isoDay())">{{ t('packages.use') }}</UButton>
          <UButton v-if="p.due !== '0'" variant="soft" :disabled="busy" @click="settle(p)">{{ t('packages.settle') }}</UButton>
          <UButton variant="ghost" color="neutral" @click="edit(p)">{{ t('packages.edit') }}</UButton>
          <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" :aria-label="t('packages.remove', { name: p.title })" @click="deleting = p" />
        </div>
        <details v-if="p.uses.length" class="mt-2">
          <summary class="min-h-8 inline-flex items-center cursor-pointer text-sm font-medium text-(--selected-text)">{{ t('packages.uses', { n: p.uses.length }, p.uses.length) }}</summary>
          <ul class="mt-1 flex flex-wrap gap-1.5"><li v-for="[day, list] in days(p.uses)" :key="day" class="num inline-flex items-center rounded-full bg-muted pl-3 text-sm">{{ date(day) }}<template v-if="list.length > 1"> × {{ list.length }}</template><button type="button" class="size-8 grid place-items-center rounded-full" :disabled="busy" :aria-label="t('packages.unuse', { date: date(day) })" @click="use(p, day, true)"><UIcon name="i-lucide-x" class="size-3.5" /></button></li></ul>
        </details>
      </li>
    </ul>
    <UModal :open="editing !== undefined" :title="t(editing ? 'packages.edit' : 'packages.add')" :description="t('packages.formText')" @update:open="v => { if (!v) editing = undefined }">
      <template #body>
        <form id="package" class="grid grid-cols-2 gap-4" @submit.prevent="save">
          <UFormField class="col-span-2" :label="t('packages.name')"><UInput v-model="form.title" required maxlength="80" autofocus class="w-full" :placeholder="t('packages.namePlaceholder')" /></UFormField>
          <UFormField class="col-span-2" :label="t('packages.sessions')" :hint="t('state.optional')" :help="t('packages.sessionsHelp')"><UInput v-model.number="form.sessions" type="number" min="1" max="500" class="num w-full" /></UFormField>
          <UFormField :label="t('packages.startsOn')"><UInput v-model="form.startsOn" type="date" required class="w-full" /></UFormField>
          <UFormField :label="t('packages.endsOn')" :hint="t('state.optional')"><UInput v-model="form.endsOn" type="date" :min="form.startsOn" class="w-full" /></UFormField>
          <UFormField :label="t('packages.total')" :hint="t('state.optional')" :error="wrong(form.price)"><UInput v-model="form.price" inputmode="decimal" class="num w-full"><template #trailing><span class="text-muted">€</span></template></UInput></UFormField>
          <UFormField :label="t('packages.paid')" :error="wrong(form.paid)"><UInput v-model="form.paid" inputmode="decimal" placeholder="0" class="num w-full"><template #trailing><span class="text-muted">€</span></template></UInput></UFormField>
          <UFormField class="col-span-2" :label="t('packages.methodLabel')"><USelect v-model="form.method" :items="['none', ...PAY_METHODS].map(m => ({ value: m, label: t(`packages.method.${m}`) }))" class="w-full" /></UFormField>
          <UFormField class="col-span-2" :label="t('packages.note')" :hint="t('state.optional')"><UTextarea v-model="form.note" autoresize :rows="2" maxlength="500" class="w-full" /></UFormField>
        </form>
      </template>
      <template #footer><UButton variant="ghost" color="neutral" @click="editing = undefined">{{ t('action.cancel') }}</UButton><UButton type="submit" form="package" :loading="busy" :disabled="!parsed.success">{{ t('packages.save') }}</UButton></template>
    </UModal>
    <ConfirmDialog :open="!!deleting" :title="t('packages.removeTitle')" :text="t('packages.removeText')" :action="t('packages.removeAction')" @update:open="v => { if (!v) deleting = undefined }" @confirm="run(() => $fetch(`/api/v1/packages/${deleting!.id}` as string, { method: 'DELETE' }))" />
  </section>
</template>
