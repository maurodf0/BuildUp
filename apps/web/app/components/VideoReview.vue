<script setup lang="ts">
import { filledMoments, momentTime, SHAPES } from '@buildup/shared'
import type { Moment, Shape, ShapeKind } from '@buildup/shared'

/** Fermi l'immagine, ci disegni sopra e scrivi cosa guardare. Si disegna a tocchi, o con le frecce e Invio. */
const props = defineProps<{ src: string, label: string }>()
const moments = defineModel<Moment[]>({ required: true })
const { t } = useI18n()
type Point = Shape['points'][number]
const video = useTemplateRef<HTMLVideoElement>('video')
const board = useTemplateRef<HTMLElement>('board')
const note = useTemplateRef<{ inputRef: HTMLInputElement }>('note')
const ratio = ref<number>()
const [time, length, playing, failed] = [ref(0), ref(0), ref(false), ref(false)]
const speed = ref(1)
const active = ref<number>()
const tool = ref<ShapeKind>()
const pending = ref<Point[]>([])
const cursor = ref<Point>()
const moment = computed(() => active.value === undefined ? undefined : moments.value[active.value])
const TOOLS: { kind: ShapeKind, icon: string }[] = [{ kind: 'line', icon: 'i-lucide-slash' }, { kind: 'angle', icon: 'i-lucide-chevron-right' }, { kind: 'circle', icon: 'i-lucide-circle' }]
const SPEEDS = [1, 0.5, 0.25]
/** Un fotogramma a 30 al secondo: con 60 se ne salta uno, e va bene lo stesso. */
const FRAME = 1 / 30
function ready() {
  const v = video.value!
  if (v.videoWidth) ratio.value = v.videoHeight / v.videoWidth
  length.value = Number.isFinite(v.duration) ? v.duration : 0
}
const clear = () => { pending.value = []; tool.value = cursor.value = undefined }
function leave() { active.value = undefined; clear() }
function toggle() {
  const v = video.value!
  if (!v.paused) { v.pause(); return }
  leave()
  v.playbackRate = speed.value
  void v.play().catch(() => {})
}
function seek(to: number) { leave(); video.value!.pause(); time.value = video.value!.currentTime = Math.min(length.value, Math.max(0, to)) }
watch(speed, (v) => { if (video.value) video.value.playbackRate = v })
function open(index: number) { seek(moments.value[index]!.at); active.value = index }
async function mark() {
  const v = video.value!
  v.pause()
  const at = Math.round(v.currentTime * 100) / 100
  const same = moments.value.findIndex(m => Math.abs(m.at - at) < FRAME)
  const next = same === -1 ? [...moments.value, { at, note: '', shapes: [] }].sort((a, b) => a.at - b.at) : moments.value
  moments.value = next
  active.value = same === -1 ? next.findIndex(m => m.at === at) : same
  await nextTick()
  note.value?.inputRef.focus({ preventScroll: true })
}
const change = (patch: Partial<Moment>) => { moments.value = moments.value.map((m, i) => i === active.value ? { ...m, ...patch } : m) }
const drop = () => { const at = active.value; leave(); moments.value = moments.value.filter((_, i) => i !== at) }
async function pick(kind: ShapeKind) {
  pending.value = []
  cursor.value = undefined
  tool.value = tool.value === kind ? undefined : kind
  await nextTick()
  // Su uno schermo basso lo strumento può aver portato il video fuori vista.
  board.value?.scrollIntoView({ block: 'nearest' })
  board.value?.focus({ preventScroll: true })
}
function put(point: Point) {
  if (!tool.value || !moment.value) return
  const last = pending.value.at(-1)
  // Due tocchi nello stesso punto sono uno solo.
  if (last && Math.hypot(last[0] - point[0], last[1] - point[1]) < 0.015) return
  pending.value = [...pending.value, point]
  if (pending.value.length < SHAPES[tool.value]) return
  change({ shapes: [...moment.value.shapes, { kind: tool.value, points: pending.value }].slice(0, 12) })
  pending.value = []
}
const round = (n: number) => Math.round(n * 1000) / 1000
function tap(e: PointerEvent) {
  const box = board.value!.getBoundingClientRect()
  cursor.value = undefined
  put([round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))), round(Math.min(ratio.value!, Math.max(0, (e.clientY - box.top) / box.width)))])
}
const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
function key(e: KeyboardEvent) {
  const move = STEPS[e.key]
  const from = cursor.value ?? [0.5, ratio.value! / 2]
  if (move) { const by = e.shiftKey ? 0.1 : 0.02; cursor.value = [round(Math.min(1, Math.max(0, from[0] + move[0] * by))), round(Math.min(ratio.value!, Math.max(0, from[1] + move[1] * by)))] }
  else if ((e.key === 'Enter' || e.key === ' ') && cursor.value) put(cursor.value)
  else if (e.key === 'Escape') clear()
  else return
  e.preventDefault()
  e.stopPropagation()
}
const count = computed(() => filledMoments(props.src ? moments.value : []).length)
const tick = () => { if (video.value) time.value = video.value.currentTime }
</script>

<template>
  <div>
    <p v-if="failed" role="alert" class="mb-2 font-medium text-error">{{ t('marks.failed') }}</p>
    <div class="relative mx-auto overflow-hidden rounded-2xl bg-black" :style="ratio ? { aspectRatio: `1 / ${ratio}`, /* Video e strumenti stanno insieme nella finestra: si disegna senza scorrere. */ maxWidth: `calc(clamp(16rem, 100dvh - 24rem, 34rem) / ${ratio})` } : { minHeight: '12rem' }">
      <video ref="video" :src="src" playsinline preload="auto" class="block size-full object-contain" :class="{ 'cursor-pointer': !tool }" :aria-label="label" @loadedmetadata="ready" @durationchange="ready" @timeupdate="tick" @play="playing = true" @pause="playing = false; tick()" @error="failed = true" @click="toggle" />
      <VideoMarks v-if="ratio && moment" class="pointer-events-none" :shapes="moment.shapes" :ratio="ratio" :pending="pending" :cursor="cursor" />
      <div v-if="tool && ratio" ref="board" tabindex="0" role="application" :aria-label="t(`marks.hint.${tool}`)" class="absolute inset-0 cursor-crosshair touch-manipulation outline-offset-[-4px]" @pointerdown.prevent="board!.focus({ preventScroll: true }); tap($event)" @keydown="key" />
    </div>

    <div class="mt-3 flex items-center gap-1">
      <UButton :icon="playing ? 'i-lucide-pause' : 'i-lucide-play'" variant="soft" :aria-label="t(playing ? 'marks.pause' : 'marks.play')" @click="toggle" />
      <UButton icon="i-lucide-chevron-left" variant="ghost" color="neutral" :aria-label="t('marks.back')" @click="seek(time - FRAME)" />
      <UButton icon="i-lucide-chevron-right" variant="ghost" color="neutral" :aria-label="t('marks.forward')" @click="seek(time + FRAME)" />
      <input type="range" min="0" :max="length || 1" step="0.01" :value="time" class="flex-1 min-w-0 h-8 accent-(--ui-primary)" :aria-label="t('marks.position')" :aria-valuetext="momentTime(time)" @input="seek(Number(($event.target as HTMLInputElement).value))">
      <span class="num w-14 text-right text-toned">{{ momentTime(time) }}</span>
    </div>
    <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
      <div role="group" :aria-label="t('marks.speed')" class="inline-flex gap-1 p-1 rounded-full bg-muted">
        <button v-for="s in SPEEDS" :key="s" type="button" :aria-pressed="speed === s" class="num min-h-9 px-3 rounded-full font-medium" :class="speed === s ? 'tone-button text-white' : 'text-toned hover:text-highlighted'" @click="speed = s">{{ t('marks.times', { n: String(s).replace('.', ',') }) }}</button>
      </div>
      <UButton icon="i-lucide-map-pin" :disabled="!length || moments.length >= 12" @click="mark">{{ t('marks.add') }}</UButton>
    </div>

    <div v-if="moment" class="mt-4 rounded-2xl bg-(--selected) p-4">
      <div class="flex items-center justify-between gap-2"><p class="num font-semibold text-highlighted">{{ t('marks.moment', { time: momentTime(moment.at) }) }}</p><UButton size="sm" variant="ghost" color="neutral" icon="i-lucide-trash-2" @click="drop">{{ t('marks.drop') }}</UButton></div>
      <UInput ref="note" :model-value="moment.note" maxlength="300" class="mt-2 w-full" :aria-label="t('marks.note')" :placeholder="t('marks.notePlaceholder')" @update:model-value="v => change({ note: String(v) })" @keydown.enter.prevent />
      <div class="mt-3 flex flex-wrap items-center gap-1.5">
        <UButton v-for="x in TOOLS" :key="x.kind" :icon="x.icon" :variant="tool === x.kind ? 'solid' : 'outline'" :aria-pressed="tool === x.kind" :disabled="moment.shapes.length >= 12" @click="pick(x.kind)">{{ t(`marks.kind.${x.kind}`) }}</UButton>
        <UButton v-if="moment.shapes.length" icon="i-lucide-undo-2" variant="ghost" color="neutral" @click="pending = []; change({ shapes: moment!.shapes.slice(0, -1) })">{{ t('marks.undo') }}</UButton>
      </div>
      <p v-if="tool" role="status" class="mt-2 text-sm text-toned">{{ t(`marks.hint.${tool}`) }}</p>
    </div>
    <div v-if="moments.length" class="mt-4">
      <p class="text-sm text-muted">{{ t('marks.list', { n: count }, count) }}</p>
      <ul class="mt-1 flex flex-wrap gap-1.5"><li v-for="(m, i) in moments" :key="m.at"><button type="button" :aria-pressed="active === i" :aria-label="t('marks.open', { time: momentTime(m.at), note: m.note })" class="num h-10 max-w-64 truncate px-4 rounded-full font-medium" :class="active === i ? 'tone-button text-white' : 'bg-muted text-highlighted hover:bg-accented'" @click="open(i)">{{ momentTime(m.at) }}<template v-if="m.note"> {{ m.note }}</template></button></li></ul>
    </div>
  </div>
</template>
