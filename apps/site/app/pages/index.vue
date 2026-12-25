<script setup lang="ts">
const { href, link, signIn } = useSignUp()
const { price, siteUrl } = useRuntimeConfig().public
const DAYS = [{ id: 'scrivi', label: 'Scrivi' }, { id: 'allena', label: 'Allena' }, { id: 'segui', label: 'Segui' }, { id: 'inizia', label: 'Inizia' }]
const FAQ = [
  ['Chi alleno deve pagare?', 'No. L\'app è gratuita per i tuoi clienti: entrano con un codice o un QR che mandi tu.'],
  ['Cosa succede quando finisce la prova?', 'Se non attivi l\'abbonamento il pannello passa in sola lettura. Non perdi nulla e chi alleni continua a registrare gli allenamenti.'],
  ['In palestra non prende. Funziona lo stesso?', 'Sì. L\'allenamento lavora interamente sul telefono: scheda, serie, storico e recupero. Appena torna la rete, le serie arrivano a te.'],
  ['Se cambio la scheda mentre qualcuno si allena?', 'Chi è in palestra finisce quella con cui ha iniziato. La nuova vale dal prossimo allenamento, e lo storico non cambia mai.'],
  ['Su quali telefoni funziona?', 'Android 8 o successivo. La versione per iPhone è in preparazione.'],
  ['Posso portare via i miei dati?', 'Sì, quando vuoi: li scarichi dal pannello in un file. Puoi anche eliminare l\'account da solo.'],
] as const
const email = ref('')
const start = () => { location.href = link(email.value) }
const title = 'BUILDUP: schede per personal trainer, app per chi alleni'
const description = 'Prepari la scheda in pochi minuti, chi alleni registra ogni serie anche senza rete. 14 giorni di prova, senza carta.'
useSeoMeta({ title, description, ogTitle: title, ogDescription: description, ogImage: `${siteUrl}/og.png`, ogImageWidth: 1200, ogImageHeight: 630, ogType: 'website', ogUrl: siteUrl, ogLocale: 'it_IT', twitterCard: 'summary_large_image' })
useHead({
  link: [{ rel: 'canonical', href: siteUrl }],
  script: [{ type: 'application/ld+json', innerHTML: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': FAQ.map(([name, text]) => ({ '@type': 'Question', name, 'acceptedAnswer': { '@type': 'Answer', text } })) }) }],
})
</script>

<template>
  <div>
    <a href="#contenuto" class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 bg-white text-(--tone-deep) px-4 py-3 rounded-full font-bold">Vai al contenuto</a>
    <header data-tone="0" class="sticky top-0 z-40 bg-(--tone) text-white">
      <div class="wrap flex items-center gap-8 h-18">
        <NuxtLink to="/" class="flex rounded-lg focus-visible:outline-white" aria-label="BUILDUP, inizio pagina"><BrandMark /></NuxtLink>
        <nav aria-label="Sezioni" class="max-lg:hidden"><ul class="flex gap-1"><li v-for="d in DAYS" :key="d.id"><a :href="`#${d.id}`" class="flex items-center h-11 px-4 rounded-full font-medium hover:bg-white/15 focus-visible:outline-white">{{ d.label }}</a></li></ul></nav>
        <a :href="signIn" class="ml-auto max-sm:hidden flex items-center h-11 px-3 rounded-full font-medium hover:bg-white/15 focus-visible:outline-white">Accedi</a>
        <a :href="href" class="max-sm:ml-auto pill pill-light min-h-11 px-5 text-base focus-visible:outline-white">Prova gratis</a>
      </div>
    </header>

    <main id="contenuto">
      <section id="scrivi" data-tone="0" class="day-field" style="--bloom-w: 44%; --bloom-h: 46%">
        <div class="wrap pt-10 md:pt-14 pb-16 md:pb-20">
          <h1 class="text-[clamp(2.75rem,7.2vw,6rem)] leading-[0.98] tracking-[-0.035em] font-extrabold"><span class="block">La scheda in pochi minuti.</span> <span class="block">Nessuna serie persa.</span></h1>
          <div class="mt-6 md:mt-8 mb-10 md:mb-12 flex flex-wrap items-center gap-x-10 gap-y-5">
            <p class="text-xl max-w-xl text-pretty">Il pannello per personal trainer, con l'app per chi alleni. Funziona anche nella palestra dove il telefono non prende.</p>
            <div class="max-sm:w-full"><a :href="href" class="pill pill-light max-sm:w-full">Prova gratis per 14 giorni</a><p class="mt-2 text-center">Senza carta</p></div>
          </div>
          <PlanWriter />
        </div>
      </section>

      <section id="allena" data-tone="1" class="day-field">
        <div class="wrap pt-20 md:pt-28 dawn">
          <h2 class="title max-w-4xl">Stacca la rete. Continua a registrare.</h2>
          <p class="mt-5 mb-12 text-xl max-w-2xl text-pretty">Chi alleni tocca una volta per ogni serie. Prova tu: togli la connessione, registra, chiudi l'app e riaprila.</p>
          <OfflineDemo />
        </div>
      </section>

      <section id="segui" data-tone="2" class="bg-page text-body overflow-hidden">
        <div class="wrap py-20 md:py-28">
          <h2 class="title text-ink max-w-4xl">Sai a chi scrivere prima di finire il caffè.</h2>
          <p class="mt-5 mb-12 text-xl max-w-2xl text-pretty">Le serie arrivano da sole. Tu apri il pannello e trovi solo ciò che chiede una decisione.</p>
          <PanelViews />
          <div class="mt-20 grid md:grid-cols-[3fr_2fr] gap-x-16 gap-y-10 border-t border-line pt-12">
            <div>
              <h3 class="text-2xl font-bold text-ink">Cosa trovi dal primo giorno</h3>
              <ul class="mt-5 grid sm:grid-cols-2 gap-x-10 gap-y-3 text-lg">
                <li v-for="x in ['Superserie, circuiti e settimane', 'Libreria di esercizi in italiano', 'I tuoi esercizi, con i tuoi video', 'Modelli già pronti da adattare', 'Check periodici con le tue domande', 'Misure e foto, solo con consenso', 'Recupero con avviso a schermo spento', 'Inviti con link o codice QR']" :key="x" class="flex gap-2.5"><LineIcon name="check" class="mt-1 text-(--done)" />{{ x }}</li>
              </ul>
            </div>
            <div>
              <h3 class="text-2xl font-bold text-ink">Cosa non trovi</h3>
              <p class="mt-5 text-lg text-pretty">Piani alimentari, chat e incassi dai tuoi clienti. Se ti servono in un unico posto, BUILDUP non fa per te. Se ti serve che le schede funzionino sempre, sì.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="inizia" data-tone="3" class="day-field">
        <div class="wrap pt-20 md:pt-28 dawn grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-20 gap-y-16">
          <div>
            <h2 class="title">Allena il primo cliente questa settimana.</h2>
            <p class="mt-5 text-xl text-pretty">14 giorni con tutto incluso. <template v-if="price">Poi {{ price }}, solo se decidi di continuare.</template><template v-else>Non chiediamo la carta, quindi alla fine non parte nessun addebito: l'abbonamento lo attivi tu, e il prezzo lo vedi prima.</template></p>
            <form class="mt-8" @submit.prevent="start">
              <label for="email" class="block mb-2 font-semibold">La tua email</label>
              <div class="flex flex-wrap gap-3">
                <input id="email" v-model="email" type="email" required autocomplete="email" placeholder="nome@esempio.it" class="flex-1 min-w-60 h-14 rounded-full bg-white px-6 text-lg font-medium text-(--tone-deep) placeholder:text-[#8a5a40] focus-visible:outline-3">
                <button type="submit" class="pill max-sm:w-full bg-(--tone-deep) text-white hover:bg-black/70">Crea il tuo account</button>
              </div>
            </form>
          </div>
          <div>
            <h3 class="text-2xl font-bold mb-3">Prima di iniziare</h3>
            <details v-for="[q, a] in FAQ" :key="q" class="group border-t border-white/35 last:border-b">
              <summary class="flex items-center justify-between gap-4 min-h-16 py-3 text-lg font-semibold cursor-pointer list-none [&::-webkit-details-marker]:hidden">{{ q }}<LineIcon name="chevron" class="transition-transform duration-150 group-open:rotate-180" /></summary>
              <p class="pb-5 text-lg text-pretty max-w-prose">{{ a }}</p>
            </details>
          </div>
        </div>
      </section>
    </main>
    <SiteFooter />
  </div>
</template>
