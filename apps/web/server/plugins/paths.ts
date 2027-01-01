import { advanceAll } from '../services/paths.ts'

/** I percorsi avanzano anche se nessuno apre l'app. Se il server dormiva, si recupera all'avvio. */
export default defineNitroPlugin((nitro) => {
  const run = () => void advanceAll(useDatabase()).catch(e => console.error('percorsi', (e as Error).name))
  const first = setTimeout(run, 15_000)
  const every = setInterval(run, 3_600_000)
  nitro.hooks.hook('close', () => { clearTimeout(first); clearInterval(every) })
})
