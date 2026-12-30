type Early = { values: Map<HTMLInputElement, string>, form?: HTMLFormElement, stop: () => void }

/**
 * Con una rete lenta si può scrivere prima che la pagina sia pronta: il testo andrebbe perso e Invio la ricaricherebbe.
 * Un piccolo script nel documento li tiene da parte, e appena la pagina risponde li rimette al loro posto.
 */
const KEEP = `(()=>{const values=new Map();const early=window.__early={values};const input=e=>{if(e.target.matches('input:not([type=radio])'))values.set(e.target,e.target.value)};const submit=e=>{e.preventDefault();early.form=e.target};document.addEventListener('input',input,true);document.addEventListener('submit',submit,true);early.stop=()=>{document.removeEventListener('input',input,true);document.removeEventListener('submit',submit,true)}})()`

export default defineNuxtPlugin((nuxt) => {
  if (import.meta.server) {
    useHead({ script: [{ innerHTML: KEEP, tagPosition: 'head' }] })
    return
  }
  nuxt.hook('app:suspense:resolve', async () => {
    const early = (window as unknown as { __early?: Early }).__early
    if (!early) return
    early.stop()
    for (const [field, value] of early.values) {
      field.value = value
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }
    await nextTick()
    early.form?.requestSubmit()
    early.values.clear()
    early.form = undefined
  })
})
