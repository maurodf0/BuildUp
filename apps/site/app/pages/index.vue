<script setup lang="ts">
const { href, link, signIn } = useSignUp()
const { price, siteUrl } = useRuntimeConfig().public
const SECTIONS = [{ id: 'scrivi', label: 'Scrivi' }, { id: 'allena', label: 'Allena' }, { id: 'segui', label: 'Segui' }, { id: 'marchio', label: 'Marchio' }, { id: 'inizia', label: 'Inizia' }]
const INCLUDED = [
  ['Scrivere', 'Superserie, circuiti, drop set e rest-pause. Fasi di lavoro con settimane di scarico. Incolli una scheda da Excel o da un messaggio, e aggiorni un modello su più clienti insieme.'],
  ['Allenarsi', 'Recupero con avviso a schermo spento, esercizi da sostituire quando lo permetti, storico sempre a portata di mano. Peso e attività arrivano da Health Connect.'],
  ['Seguire', 'Aumenti di carico proposti, che confermi tu. Check con le tue domande, misure con il consenso, calorie diverse per giorno, passi, sonno e acqua. Un avviso quando qualcuno rallenta.'],
  ['Farti trovare', 'Una pagina pubblica che raccoglie le richieste, inviti con link o QR, pacchetti di sedute con le scadenze, schede e report in PDF.'],
] as const
const GYM = [
  { id: 'dischi', title: 'I dischi, già contati', text: 'Dal carico escono le serie di riscaldamento e i dischi da mettere per lato.', alt: 'Riscaldamento e dischi per lato, calcolati dal carico' },
  { id: 'sforzo', title: 'Quante ne restavano', text: 'Un tocco dopo la serie. Chi arriva al limite non riceve un aumento.', alt: 'Dopo la serie l\'app chiede quante ripetizioni restavano' },
  { id: 'drop', title: 'Drop set, senza conti', text: 'L\'app propone il carico ridotto e tiene insieme tutta la serie.', alt: 'Un drop set con il carico successivo già proposto' },
] as const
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
    <a href="#contenuto" class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 bg-ink text-page focus:px-4 focus:py-3 rounded-full font-bold">Vai al contenuto</a>
    <SiteHeader class="header-dark">
      <nav aria-label="Sezioni" class="max-lg:hidden"><ul class="flex gap-1"><li v-for="d in SECTIONS" :key="d.id"><a :href="`#${d.id}`" class="flex items-center h-11 px-4 rounded-full font-medium hover:bg-soft hover:text-ink">{{ d.label }}</a></li></ul></nav>
      <a :href="signIn" class="ml-auto max-sm:hidden flex items-center h-11 px-3 rounded-full font-medium hover:bg-soft hover:text-ink">Accedi</a>
      <a :href="href" class="max-sm:ml-auto pill pill-ink min-h-11 px-5 text-base">Prova gratis</a>
    </SiteHeader>

    <main id="contenuto">
      <!-- Su telefono e tablet due schermi dell'app su fondo scuro; da 1024 px il pannello del coach, con il telefono davanti. -->
      <section class="hero">
        <div class="wrap relative z-10 pt-7 md:pt-14 lg:text-center">
          <h1 class="text-[clamp(2.75rem,8.4vw,4.75rem)] leading-[0.98] tracking-[-0.04em] font-bold text-ink text-balance lg:max-w-[52rem] lg:mx-auto">L'app che i tuoi clienti aprono in palestra.</h1>
          <p class="mt-4 lg:mt-5 text-xl text-pretty max-w-[34rem] lg:mx-auto">Tu scrivi la scheda dal computer. Loro si allenano dal telefono. I risultati ti arrivano da soli.</p>
          <a :href="href" class="pill mt-6 lg:mt-7 max-sm:w-full max-lg:bg-white max-lg:text-[#111] max-lg:hover:bg-[#dfe4ff] lg:bg-(--tone) lg:text-white lg:hover:bg-(--tone-deep)">Prova 14 giorni, senza carta</a>
        </div>
        <div class="lg:hidden relative mx-auto w-full max-w-[36rem] mt-9 h-[clamp(24rem,92vw,37rem)]">
          <div class="device absolute w-[58%] -left-[1%] top-[17%] -rotate-7"><img src="/app/oggi-chiaro.webp" width="780" height="1688" alt="L'app di chi si allena: la scheda di oggi con i suoi esercizi"></div>
          <div class="device absolute w-[58%] -right-[5%] top-3 rotate-7"><img src="/app/allenamento-scuro.webp" width="780" height="1688" fetchpriority="high" alt="L'app durante l'allenamento: serie registrate, recupero, peso e ripetizioni"></div>
        </div>
        <div class="wrap max-lg:hidden relative mt-14 pb-28">
          <picture>
            <source srcset="/pannello/editor-scuro.webp" media="(prefers-color-scheme: dark)">
            <img src="/pannello/editor-chiaro.webp" width="1440" height="810" fetchpriority="high" class="w-[87%] h-auto rounded-2xl shadow-[0_0_0_1px_var(--ui-border),0_40px_90px_-30px_rgb(10_15_80/0.4)]" alt="Il pannello del coach con una scheda di tre giorni. Dati inventati.">
          </picture>
          <div class="device absolute w-[23%] right-[clamp(1.25rem,4vw,3rem)] -top-14">
            <picture>
              <source srcset="/app/allenamento-scuro.webp" media="(prefers-color-scheme: dark)">
              <img src="/app/allenamento-chiaro.webp" width="780" height="1688" alt="L'app durante l'allenamento: serie registrate, recupero, peso e ripetizioni">
            </picture>
          </div>
        </div>
      </section>

      <section id="scrivi" class="wrap py-20 md:py-28 lg:pt-12">
        <div class="mb-12 grid lg:grid-cols-2 gap-x-16 gap-y-4 items-end">
          <h2 class="title">Scrivi una riga. L'esercizio è in scheda.</h2>
          <p class="text-xl text-pretty lg:justify-self-end max-w-lg">È lo stesso editor del pannello. Provalo qui: se la scheda ti piace, la ritrovi nel tuo account.</p>
        </div>
        <PlanWriter />
      </section>

      <section id="allena" class="bg-soft">
        <div class="wrap py-20 md:py-28">
          <OfflineDemo />
          <ul class="mt-16 md:mt-20 grid md:grid-cols-3 gap-x-10 gap-y-7 border-t border-line pt-8">
            <li><strong class="block text-ink text-lg">Prima il telefono, poi la rete</strong>Ogni serie è salvata nel momento in cui la tocchi.</li>
            <li><strong class="block text-ink text-lg">Arriva una volta sola</strong>Se la risposta si perde per strada, l'app riprova senza creare doppioni.</li>
            <li><strong class="block text-ink text-lg">Riparte da dov'era</strong>App chiusa, batteria finita: stesso esercizio, stessa serie, recupero ancora giusto.</li>
          </ul>
          <p class="mt-8 text-sm text-quiet">La prova qui sopra è una simulazione con dati di esempio.</p>
        </div>
      </section>

      <section class="gym" aria-labelledby="palestra">
        <div class="wrap relative">
          <h2 id="palestra" class="title max-w-[15ch]">Tra una serie e l'altra pensa a tutto l'app.</h2>
          <ul class="gym-row">
            <li v-for="g in GYM" :key="g.id">
              <h3 class="text-2xl font-bold text-ink">{{ g.title }}</h3>
              <p class="mt-1.5 text-lg text-pretty max-w-[24rem]">{{ g.text }}</p>
              <div class="device gym-phone"><img :src="`/app/${g.id}.webp`" width="780" height="1688" loading="lazy" decoding="async" :alt="g.alt"></div>
            </li>
          </ul>
        </div>
      </section>

      <section id="segui" class="wrap py-20 md:py-28">
        <div class="mb-12 grid lg:grid-cols-2 gap-x-16 gap-y-4 items-end">
          <h2 class="title">Trovi solo ciò che chiede una decisione.</h2>
          <p class="text-xl text-pretty lg:justify-self-end max-w-lg">Le serie arrivano da sole. Tu apri il pannello, sistemi quello che serve e torni ad allenare.</p>
        </div>
        <PanelViews />
      </section>

      <section id="marchio" class="border-t border-line">
        <div class="wrap py-20 md:py-28"><BrandTry /></div>
      </section>

      <section class="wrap pb-20 md:pb-28" aria-labelledby="compreso">
        <h2 id="compreso" class="title mb-10">Tutto dal primo giorno.</h2>
        <dl>
          <div v-for="[name, text] in INCLUDED" :key="name" class="grid gap-x-16 gap-y-1.5 border-t border-line py-6 md:py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <dt class="text-2xl md:text-3xl font-bold tracking-tight text-ink">{{ name }}</dt><dd class="text-xl text-pretty max-w-[42rem]">{{ text }}</dd>
          </div>
          <div class="grid gap-x-16 gap-y-1.5 border-y border-line py-6 md:py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <dt class="text-2xl md:text-3xl font-bold tracking-tight text-quiet">Non c'è</dt><dd class="text-xl text-pretty max-w-[42rem]">Piani alimentari, chat e incassi dai tuoi clienti. Se li vuoi in un unico posto, BUILDUP non fa per te. Se vuoi schede che funzionano sempre, sì.</dd>
          </div>
        </dl>
      </section>

      <section id="inizia" class="night">
        <div class="wrap py-20 md:py-28 grid lg:grid-cols-2 gap-x-20 gap-y-16">
          <div>
            <h2 class="title">Allena il primo cliente questa settimana.</h2>
            <p class="mt-5 text-xl text-pretty">14 giorni con tutto incluso. <template v-if="price">Poi {{ price }}, solo se decidi di continuare.</template><template v-else>Non chiediamo la carta, quindi alla fine non parte nessun addebito: l'abbonamento lo attivi tu, e il prezzo lo vedi prima.</template></p>
            <form class="mt-8" @submit.prevent="start">
              <label for="email" class="block mb-2 font-semibold text-ink">La tua email</label>
              <div class="flex flex-wrap gap-3">
                <input id="email" v-model="email" type="email" required autocomplete="email" placeholder="nome@esempio.it" class="flex-1 min-w-60 h-14 rounded-full bg-white px-6 text-lg font-medium text-[#111] placeholder:text-[#666]">
                <button type="submit" class="pill max-sm:w-full pill-main hover:bg-white hover:text-[#111]">Crea il tuo account</button>
              </div>
            </form>
          </div>
          <div>
            <h3 class="text-2xl font-bold text-ink mb-3">Prima di iniziare</h3>
            <details v-for="[q, a] in FAQ" :key="q" class="group border-t border-line last:border-b">
              <summary class="flex items-center justify-between gap-4 min-h-16 py-3 text-lg font-semibold text-ink cursor-pointer list-none [&::-webkit-details-marker]:hidden">{{ q }}<LineIcon name="chevron" class="transition-transform duration-150 group-open:rotate-180" /></summary>
              <p class="pb-5 text-lg text-pretty max-w-prose">{{ a }}</p>
            </details>
          </div>
        </div>
      </section>
    </main>
    <SiteFooter />
  </div>
</template>
