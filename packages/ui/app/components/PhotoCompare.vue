<script setup lang="ts">
interface Photo { id: string, pose: string, takenOn: string, url: string }
/** Due date della stessa posa, una accanto all'altra. Si parte dalla prima e dall'ultima. */
const props = defineProps<{ photos: Photo[], date: (day: string) => string, pose: (pose: string) => string, labels: { before: string, after: string, title: string } }>()
const ORDER = ['front', 'side', 'back']
const series = computed(() => [...Map.groupBy([...props.photos].sort((a, b) => a.takenOn.localeCompare(b.takenOn)), p => p.pose)]
  .filter(([, list]) => new Set(list.map(p => p.takenOn)).size > 1).sort(([a], [b]) => ORDER.indexOf(a) - ORDER.indexOf(b)))
const chosen = ref<string>()
const current = computed(() => series.value.find(([p]) => p === chosen.value) ?? series.value[0])
const picked = reactive<{ before?: string, after?: string }>({})
watch(() => current.value?.[0], () => { picked.before = picked.after = undefined })
const sides = computed(() => {
  const list = current.value?.[1] ?? []
  return [
    { key: 'before' as const, list, photo: list.find(p => p.id === picked.before) ?? list[0] },
    { key: 'after' as const, list, photo: list.find(p => p.id === picked.after) ?? list.at(-1) },
  ]
})
</script>

<template>
  <section v-if="current" :aria-label="labels.title">
    <div v-if="series.length > 1" role="group" :aria-label="labels.title" class="mb-3 flex gap-2">
      <button v-for="[p] in series" :key="p" type="button" :aria-pressed="p === current[0]" class="min-h-12 px-4 rounded-full font-medium" :class="p === current[0] ? 'bg-(--selected) text-(--selected-text)' : 'text-toned hover:bg-muted'" @click="chosen = p">{{ pose(p) }}</button>
    </div>
    <div class="grid grid-cols-2 gap-2">
      <figure v-for="s in sides" :key="s.key">
        <img v-if="s.photo" :src="s.photo.url" :alt="`${labels[s.key]}, ${pose(s.photo.pose)}, ${date(s.photo.takenOn)}`" class="aspect-[3/4] w-full rounded-2xl object-cover bg-muted">
        <figcaption>
          <label class="relative mt-1 flex items-center gap-2 min-h-12"><span class="text-sm text-muted">{{ labels[s.key] }}</span>
            <select :value="s.photo?.id" class="flex-1 min-w-0 min-h-12 bg-transparent font-semibold text-highlighted" @change="picked[s.key] = ($event.target as HTMLSelectElement).value"><option v-for="p in s.list" :key="p.id" :value="p.id" class="text-black">{{ date(p.takenOn) }}</option></select>
          </label>
        </figcaption>
      </figure>
    </div>
  </section>
</template>
