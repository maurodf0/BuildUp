/** Segnale breve: tre bassi per il conto alla rovescia, uno alto quando cambia la fase. Il contesto audio nasce da un tocco, come chiede il sistema. */
export function useBeep() {
  let audio: AudioContext | undefined
  const wake = () => {
    try { audio ??= new AudioContext(); void audio.resume() }
    catch { audio = undefined }
  }
  function beep(high = false) {
    if (!audio || audio.state !== 'running') return
    const at = audio.currentTime
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = high ? 1180 : 740
    volume.gain.setValueAtTime(0.0001, at)
    volume.gain.exponentialRampToValueAtTime(0.35, at + 0.01)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + (high ? 0.45 : 0.14))
    tone.connect(volume).connect(audio.destination)
    tone.start(at)
    tone.stop(at + 0.5)
  }
  onBeforeUnmount(() => { void audio?.close().catch(() => undefined) })
  return { wake, beep }
}
