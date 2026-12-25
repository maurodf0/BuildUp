<script setup lang="ts">
const id = String(useRoute().params.id)
const { data, error, status, refresh } = useFetch<ProgramData>(`/api/v1/programs/${id}`, { key: `program-${id}`, getCachedData: () => undefined })
const { exercises, error: libraryError, refresh: refreshLibrary, status: libraryStatus } = useExercises()
const version = ref(0)
/** Dopo un conflitto si riparte dalla copia del server, con un editor nuovo. */
async function reload() { await refresh(); version.value++ }
</script>

<template>
  <div>
    <ProgramEditor v-if="data && exercises.length" :key="version" :program="data" @reload="reload" />
    <div v-else class="px-5 md:px-8 pt-8">
      <PageState :pending="status === 'pending' || libraryStatus === 'pending'" :error="error ?? libraryError" :has-data="false" @retry="refresh(); refreshLibrary()" />
    </div>
  </div>
</template>
