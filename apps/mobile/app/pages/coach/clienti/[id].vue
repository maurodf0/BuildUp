<script setup lang="ts">
import { Share } from '@capacitor/share'
import type { Adherence } from '@buildup/shared'
import { ADHERENCE_AREAS, shareOf, whatsappLink } from '@buildup/shared'

const { t } = useI18n()
const route = useRoute()
const id = String(route.params.id)
const format = useFormat()
const problem = useProblem()
const call = useCoachApi()
const source = useCoachData<CoachClient>(`clients/${id}`)
const c = computed(() => source.data)
const plan = useCoachData<Adherence>(`clients/${id}/adherence`)
const areas = computed(() => ADHERENCE_AREAS.filter(a => plan.data?.areas[a]))
useTone(() => id)
const pains = computed(() => c.value?.pains.filter(p => !p.handled) ?? [])
const unread = computed(() => c.value?.checks.filter(x => x.submittedAt && !x.reply) ?? [])
const busy = ref('')
async function run(key: string, job: () => Promise<boolean>) {
  busy.value = key
  await job()
  busy.value = ''
}
const pick = (x: { sessionId: string, slotId: string }) => ({ sessionId: x.sessionId, slotId: x.slotId })
const raise = (list: CoachIncrease[], accept: boolean, key: string) => run(key, () => source.act('POST', `clients/${id}/increases`, accept ? { accept: list.map(pick), dismiss: [] } : { accept: [], dismiss: list.map(pick) }))
const decide = (x: CoachTest, accept: boolean) => run(x.sessionId + x.slotId, () => source.act('POST', `clients/${id}/tests`, { ...pick(x), accept }))
/** Cambiare esercizio richiede di sceglierlo con calma: si fa dal pannello. */
const QUICK: QuickChoice[] = ['deload', 'reps', 'raise']
const stallText = (s: CoachStall, c: QuickChoice) => t(`coach.stall.${c}`, { kg: format.decimal(s.previews[c].load!), reps: s.previews[c].target ? `${s.previews[c].target.min}-${s.previews[c].target.max}` : '' })
const unlock = (s: CoachStall, choice: QuickChoice | 'keep') => run(`${s.exerciseId}-${choice}`, () => source.act('POST', `clients/${id}/stalls`, { exerciseId: s.exerciseId, choice }))
const handled = (pain: string) => run(pain, () => source.act('PATCH', `pains/${pain}`, { handled: true }))
const links = computed(() => c.value?.phone
  ? [{ key: 'whatsapp', icon: 'i-lucide-message-circle', href: whatsappLink(c.value.phone, '') }, { key: 'phone', icon: 'i-lucide-phone', href: `tel:${c.value.phone.replace(/[^\d+]/g, '')}` }].filter(l => l.href)
  : [])

/* Invito: il codice si detta o si manda con l'app che si preferisce. */
const inviting = ref(false)
const invite = ref<{ code: string, url: string }>()
const inviteError = ref('')
async function openInvite() {
  inviting.value = true
  inviteError.value = ''
  invite.value = undefined
  try { invite.value = await call<{ code: string, url: string }>('POST', `clients/${id}/invite`) }
  catch (e) { inviteError.value = problem(e) }
}
if (route.query.invita !== undefined) onMounted(openInvite)
// Annullare la condivisione non è un errore.
const share = () => void Share.share({ text: t('coach.inviteText', { url: invite.value!.url }) }).catch(() => undefined)

const all = ref(false)
const sessions = computed(() => (c.value?.sessions ?? []).slice(0, all.value ? 20 : 3))
const lines = (s: CoachSession) => s.snapshot.day.blocks.flatMap(b => b.slots).flatMap((slot) => {
  const sets = s.sets.filter(x => x.slotId === slot.id).sort((a, b) => a.setIndex - b.setIndex)
  const exercise = s.snapshot.exercises.find(e => e.id === (sets[0]?.exerciseId ?? slot.exerciseId))
  return sets.length && exercise ? [{ id: slot.id, name: exercise.name, exercise, sets, note: s.slots[slot.id]?.note }] : []
})

const note = ref<string>()
const noteText = computed({ get: () => note.value ?? c.value?.privateNote ?? '', set: (v) => { note.value = v } })
const saveNote = () => run('note', async () => { const ok = await source.act('PATCH', `clients/${id}`, { privateNote: noteText.value }); if (ok) note.value = undefined; return ok })
const h2 = 'text-xl font-semibold text-highlighted'
</script>

<template>
  <div class="flex-1 flex flex-col">
    <CoachHead :title="c?.name ?? ''" back="/coach/clienti">
      <p v-if="c?.goal" class="mt-1 text-lg text-pretty">{{ c.goal }}</p>
      <div v-if="links.length" class="mt-4 flex gap-2">
        <a v-for="l in links" :key="l.key" :href="l.href!" target="_blank" rel="noopener" class="inline-flex items-center gap-2 h-12 px-5 rounded-full bg-white text-(--tone-deep) font-semibold active:bg-white/85 focus-visible:outline-white"><UIcon :name="l.icon" class="size-5" />{{ t(`profile.link.${l.key}`) }}</a>
      </div>
    </CoachHead>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-4">
      <CoachState :source="source">
        <div v-if="c" class="space-y-9">
          <UButton v-if="!c.joined && !c.archivedAt" size="xl" block icon="i-lucide-send" :label="t('coach.invite')" @click="openInvite" />

          <section v-if="pains.length" aria-labelledby="pains">
            <h2 id="pains" :class="h2">{{ t('coach.pains') }}</h2>
            <div v-for="p in pains" :key="p.id" class="flex items-center gap-3 min-h-18 py-2 border-t border-default first-of-type:border-0">
              <span class="flex-1 min-w-0"><span class="block text-lg font-medium leading-snug text-highlighted">{{ t(`area.${p.area}`) }}, {{ t(`coach.level.${p.level}`) }}</span><span class="block text-toned text-pretty">{{ p.exerciseName }}, {{ format.daysAgo(p.at) }}{{ p.note ? `. ${p.note}` : '' }}</span></span>
              <UButton size="lg" variant="soft" class="min-h-12" :loading="busy === p.id" :disabled="!!busy" :label="t('coach.seen')" :aria-label="t('coach.seenOf', { area: t(`area.${p.area}`) })" @click="handled(p.id)" />
            </div>
          </section>

          <NuxtLink v-for="x in unread" :key="x.id" :to="`/coach/check/${id}?check=${x.id}`" class="flex items-center gap-4 min-h-18 px-5 py-2 rounded-3xl tone-button text-white active:brightness-90">
            <UIcon name="i-lucide-clipboard-check" class="size-6 shrink-0" /><span class="flex-1"><span class="block text-lg font-semibold">{{ t('coach.reply', { name: x.name }) }}</span><span class="block">{{ t('coach.sent', { when: format.daysAgo(new Date(x.submittedAt!).getTime()) }) }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0" />
          </NuxtLink>

          <section v-if="c.tests.length" aria-labelledby="tests">
            <h2 id="tests" :class="h2">{{ t('coach.tests') }}</h2>
            <p class="text-toned text-pretty">{{ t('coach.testsText') }}</p>
            <div v-for="x in c.tests" :key="x.sessionId + x.slotId" class="py-4 border-t border-default first-of-type:border-0">
              <p class="flex items-baseline justify-between gap-4"><span class="text-lg font-medium leading-snug text-highlighted">{{ x.exercise }}</span><span class="num shrink-0 text-toned"><template v-if="x.from">{{ format.decimal(x.from) }} → </template><strong class="text-xl font-bold text-highlighted">{{ format.decimal(x.to) }} kg</strong></span></p>
              <div class="mt-3 flex gap-2"><UButton size="xl" class="flex-1 justify-center" :loading="busy === x.sessionId + x.slotId" :disabled="!!busy" :label="t('coach.confirm')" :aria-label="t('coach.confirmOf', { name: x.exercise })" @click="decide(x, true)" /><UButton size="xl" variant="ghost" color="neutral" :disabled="!!busy" :label="t('coach.discard')" :aria-label="t('coach.discardOf', { name: x.exercise })" @click="decide(x, false)" /></div>
            </div>
          </section>

          <section v-if="c.increases.length" aria-labelledby="increases">
            <h2 id="increases" :class="h2">{{ t('coach.increases') }}</h2>
            <p class="text-toned text-pretty">{{ t('coach.increasesText') }}</p>
            <div v-for="x in c.increases" :key="x.sessionId + x.slotId" class="py-3 border-t border-default first-of-type:border-0">
              <p class="flex items-baseline justify-between gap-4"><span class="text-lg font-medium leading-snug text-highlighted">{{ x.exercise }}</span><span class="num shrink-0 text-toned">{{ format.decimal(x.from) }} → <strong class="text-xl font-bold text-highlighted">{{ format.decimal(x.to) }} kg</strong></span></p>
              <div class="mt-2 flex gap-2"><UButton size="xl" variant="soft" class="flex-1 justify-center" :loading="busy === x.slotId" :disabled="!!busy" :label="t('coach.raise')" :aria-label="t('coach.raiseOf', { name: x.exercise })" @click="raise([x], true, x.slotId)" /><UButton size="xl" variant="ghost" color="neutral" :disabled="!!busy" :label="t('coach.keep')" :aria-label="t('coach.keepOf', { name: x.exercise })" @click="raise([x], false, `no-${x.slotId}`)" /></div>
            </div>
            <UButton v-if="c.increases.length > 1" size="xl" block class="mt-2" :loading="busy === 'all'" :disabled="!!busy" :label="t('coach.raiseAll', { n: c.increases.length })" @click="raise(c.increases, true, 'all')" />
          </section>

          <section v-if="c.stalls?.length && !c.archivedAt" aria-labelledby="stalls">
            <h2 id="stalls" :class="h2">{{ t('coach.stalls') }}</h2>
            <p class="text-toned text-pretty">{{ t('coach.stallsText') }}</p>
            <div v-for="s in c.stalls" :key="s.exerciseId" class="py-4 border-t border-default first-of-type:border-0">
              <h3 class="text-lg font-medium leading-snug text-highlighted">{{ s.exercise }}</h3>
              <p class="num text-toned text-pretty">{{ t('coach.stallSince', { kg: format.decimal(s.best.weightKg), reps: s.best.amount, n: s.weeks }, s.weeks) }}{{ s.rir === null ? '' : ` ${t('coach.stallEffort', { n: format.number(s.rir) })}` }}</p>
              <div class="mt-3 space-y-2">
                <UButton v-for="choice in [s.advice, ...QUICK.filter(q => q !== s.advice)]" :key="choice" size="xl" block :variant="choice === s.advice ? 'solid' : 'soft'" :loading="busy === `${s.exerciseId}-${choice}`" :disabled="!!busy" :label="stallText(s, choice)" @click="unlock(s, choice)" />
                <UButton size="xl" block variant="ghost" color="neutral" :disabled="!!busy" :label="t('coach.keep')" :aria-label="t('coach.keepOf', { name: s.exercise })" @click="unlock(s, 'keep')" />
              </div>
            </div>
          </section>

          <section v-if="plan.data && c.programs.length" aria-labelledby="adherence">
            <div class="flex items-baseline justify-between gap-4"><h2 id="adherence" :class="h2">{{ t('coach.adherence') }}</h2><strong v-if="plan.data.score !== undefined" class="num text-3xl font-bold tracking-tight text-highlighted">{{ t('coach.share', { n: plan.data.score }) }}</strong></div>
            <p class="mb-2 text-toned">{{ t(plan.data.score === undefined ? 'coach.adherenceEarly' : 'coach.adherenceSpan') }}</p>
            <dl><div v-for="a in areas" :key="a" class="py-2.5"><div class="flex justify-between gap-4"><dt>{{ t(`coach.area.${a}`) }}</dt><dd class="num font-semibold text-highlighted">{{ t('coach.outOf', { ...plan.data.areas[a]! }) }}</dd></div><MeterBar class="mt-1.5 text-(--ui-primary)" :value="shareOf(plan.data.areas[a]!)" :total="1" /></div></dl>
          </section>

          <section aria-labelledby="plans">
            <h2 id="plans" :class="h2">{{ t('nav.plans') }}</h2>
            <p v-if="!c.programs.length" class="mt-1 text-toned text-pretty">{{ t('coach.noPlans') }}</p>
            <NuxtLink v-for="p in c.programs" :key="p.id" :to="`/coach/schede/${p.id}`" class="flex items-center gap-4 min-h-18 py-2 border-t border-default first-of-type:border-0 active:bg-muted">
              <span class="flex-1 min-w-0"><span class="block text-lg font-medium leading-snug text-highlighted">{{ p.name }}</span><span class="block text-toned">{{ t(`coach.plan.${p.publishedRev === null ? 'draft' : p.publishedRev === p.draftRev ? 'live' : 'changed'}`) }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
            </NuxtLink>
          </section>

          <section aria-labelledby="workouts">
            <h2 id="workouts" :class="h2">{{ t('coach.workouts') }}</h2>
            <p v-if="!sessions.length" class="mt-1 text-toned">{{ t('coach.task.never') }}</p>
            <details v-for="(s, i) in sessions" :key="s.id" :open="i === 0" class="group border-t border-default first-of-type:border-0">
              <summary class="flex items-center gap-3 min-h-16 cursor-pointer list-none [&::-webkit-details-marker]:hidden"><span class="flex-1"><span class="block text-lg font-medium leading-snug text-highlighted">{{ s.snapshot.day.name }}</span><span class="num block text-toned">{{ format.moment(s.startedAt) }}{{ s.status === 'active' ? `, ${t('coach.session.active')}` : '' }}</span></span><UIcon name="i-lucide-chevron-down" class="size-5 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180" /></summary>
              <ul class="pb-3">
                <li v-for="x in lines(s)" :key="x.id" class="py-1.5"><span class="block font-medium text-highlighted">{{ x.name }}</span><span class="num block text-toned">{{ x.sets.map(v => format.setValues(v, x.exercise)).join(', ') }}</span><span v-if="x.note" class="block text-toned italic">{{ x.note }}</span></li>
              </ul>
            </details>
            <UButton v-if="!all && c.sessions.length > 3" size="xl" block variant="ghost" color="neutral" :label="t('coach.more')" @click="all = true" />
          </section>

          <section v-if="c.maxes.length" aria-labelledby="maxes">
            <h2 id="maxes" :class="h2">{{ t('coach.maxes') }}</h2>
            <p v-for="m in c.maxes" :key="m.exerciseId" class="flex items-center justify-between gap-4 min-h-12 border-t border-default first-of-type:border-0"><span class="font-medium text-highlighted">{{ m.name }}</span><span class="num font-semibold text-highlighted">{{ format.decimal(m.weightKg) }} kg</span></p>
          </section>

          <section aria-labelledby="note">
            <h2 id="note" :class="h2">{{ t('coach.note') }}</h2>
            <p class="mb-2 text-toned">{{ t('coach.noteText') }}</p>
            <textarea v-model="noteText" rows="4" maxlength="10000" aria-labelledby="note" class="w-full rounded-2xl bg-muted p-4 text-lg text-highlighted focus:outline-2 outline-primary resize-none" />
            <UButton v-if="note !== undefined && note !== c.privateNote" class="mt-2" size="xl" block :loading="busy === 'note'" :label="t('coach.saveNote')" @click="saveNote" />
          </section>
        </div>
      </CoachState>
    </main>
    <USlideover v-model:open="inviting" side="bottom" :title="t('coach.invite')" :description="t('coach.inviteHelp')">
      <template #body>
        <p v-if="inviteError" role="alert" class="text-error">{{ inviteError }}</p>
        <p v-else-if="invite" class="num text-center text-4xl font-bold tracking-wider text-highlighted select-all" data-testid="invite-code">{{ invite.code.slice(0, 5) }}-{{ invite.code.slice(5) }}</p>
        <div v-else class="h-12 rounded-2xl bg-muted" />
      </template>
      <template #footer><UButton size="xl" block icon="i-lucide-share-2" :disabled="!invite" :label="t('coach.shareInvite')" @click="share" /></template>
    </USlideover>
  </div>
</template>
