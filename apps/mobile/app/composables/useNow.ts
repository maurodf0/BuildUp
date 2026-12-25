/** Orologio per il timer. Al ritorno in primo piano si riallinea subito. */
export function useNow(interval = 250) {
  const now = ref(Date.now())
  const tick = () => { now.value = Date.now() }
  let handle: ReturnType<typeof setInterval>
  onMounted(() => {
    handle = setInterval(tick, interval)
    document.addEventListener('visibilitychange', tick)
  })
  onBeforeUnmount(() => {
    clearInterval(handle)
    document.removeEventListener('visibilitychange', tick)
  })
  return now
}
