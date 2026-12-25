<script setup lang="ts">
export interface PhoneRow { id: string, name: string, sets: number, target: string, weight: string, done: number }

/** Il telefono di chi si allena: gli stessi esercizi della scheda accanto, una serie per tocco. */
const props = defineProps<{ rows: PhoneRow[] }>()
defineEmits<{ register: [id: string], restart: [] }>()
const current = computed(() => props.rows.find(r => r.done < r.sets))
const others = computed(() => props.rows.filter(r => r.id !== current.value?.id))
</script>

<template>
  <section aria-label="Il telefono di chi alleni" class="phone num w-full max-w-[23rem] min-h-[38rem] mx-auto flex flex-col text-white">
    <span class="mx-auto mt-3 h-6 w-24 rounded-full bg-black" aria-hidden="true" />
    <div class="px-6 pt-6 flex-1">
      <template v-if="current">
        <p class="font-medium">Tocca a questo</p>
        <h2 class="mt-1 text-[1.75rem] leading-[1.1] font-bold tracking-tight text-balance min-h-[2.2em]">{{ current.name }}</h2>
        <p class="mt-2 text-lg">{{ current.target }}<template v-if="current.weight">, {{ current.weight }}</template></p>
        <div class="mt-5 flex gap-1.5" aria-hidden="true">
          <span v-for="n in current.sets" :key="n" class="flex-1 min-w-0 h-14 rounded-2xl grid place-items-center text-lg font-bold transition-colors duration-150" :class="n <= current.done ? 'bg-white text-(--tone)' : 'bg-(--tone-deep) text-white'">
            <LineIcon v-if="n <= current.done" name="check" /><template v-else>{{ n }}</template>
          </span>
        </div>
      </template>
      <template v-else>
        <p class="font-medium">Giorno 1</p>
        <h2 class="mt-1 text-[1.75rem] leading-[1.1] font-bold tracking-tight min-h-[2.2em]">{{ rows.length ? 'Allenamento finito' : 'Nessun esercizio' }}</h2>
      </template>
      <ul class="mt-7">
        <li v-for="r in others" :key="r.id" class="flex items-center justify-between gap-4 min-h-12 py-2 border-t border-white/25">
          <span class="font-medium leading-tight">{{ r.name }}</span>
          <span class="flex gap-1 shrink-0" aria-hidden="true"><span v-for="n in r.sets" :key="n" class="w-3.5 h-2 rounded-full transition-colors duration-150" :class="n <= r.done ? 'bg-white' : 'bg-white/30'" /></span>
        </li>
      </ul>
    </div>
    <div class="p-4 pt-6">
      <button v-if="current" type="button" class="pill w-full bg-white text-(--tone-deep) active:bg-(--tone-soft)" @click="$emit('register', current.id)">Registra serie {{ current.done + 1 }}</button>
      <button v-else-if="rows.length" type="button" class="pill w-full bg-white text-(--tone-deep)" @click="$emit('restart')">Ricomincia</button>
    </div>
  </section>
</template>
