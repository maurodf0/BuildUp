<script setup lang="ts">
import { momentTime } from '@buildup/shared'
import type { Moment } from '@buildup/shared'

/** Il video con i momenti commentati. Un tocco porta al punto esatto, ferma l'immagine e mostra i segni. */
const props = defineProps<{ src: string, label: string, moments: Moment[], /** Titolo dell'elenco. */ title: string, goTo: (time: string) => string }>()
const video = useTemplateRef<HTMLVideoElement>('video')
const ratio = ref<number>()
const active = ref<number>()
const loaded = () => { const v = video.value; if (v?.videoWidth) ratio.value = v.videoHeight / v.videoWidth }
function show(index: number) {
  const v = video.value!
  v.pause()
  v.currentTime = props.moments[index]!.at
  active.value = index
}
/** Chi si sposta nel video lascia il fotogramma: i segni lì non avrebbero senso. */
const moved = () => { const m = props.moments[active.value ?? -1]; if (m && Math.abs(video.value!.currentTime - m.at) > 0.15) active.value = undefined }
</script>

<template>
  <div>
    <div class="relative mx-auto overflow-hidden rounded-2xl bg-black" :style="ratio ? { aspectRatio: `1 / ${ratio}`, maxWidth: `calc(28rem / ${ratio})` } : undefined">
      <video ref="video" :src="src" controls playsinline preload="metadata" class="block size-full object-contain" :class="{ 'max-h-96': !ratio }" :aria-label="label" @loadedmetadata="loaded" @play="active = undefined" @seeked="moved" />
      <VideoMarks v-if="active !== undefined && ratio" class="pointer-events-none" :shapes="moments[active]!.shapes" :ratio="ratio" />
    </div>
    <template v-if="moments.length">
      <p class="mt-4 mb-1 text-sm text-muted">{{ title }}</p>
      <ol>
        <li v-for="(m, i) in moments" :key="i">
          <button type="button" :aria-pressed="active === i" :aria-label="`${goTo(momentTime(m.at))}. ${m.note}`" class="w-full flex items-baseline gap-3 min-h-12 px-3 py-2.5 rounded-xl text-left transition-colors duration-100" :class="active === i ? 'bg-(--selected)' : 'hover:bg-muted active:bg-muted'" @click="show(i)">
            <span class="num shrink-0 font-semibold text-(--selected-text)">{{ momentTime(m.at) }}</span><span class="text-highlighted text-pretty">{{ m.note || goTo(momentTime(m.at)) }}</span>
          </button>
        </li>
      </ol>
    </template>
  </div>
</template>
