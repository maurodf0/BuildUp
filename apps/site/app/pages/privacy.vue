<script setup lang="ts">
const { company } = useRuntimeConfig().public
useSeoMeta({ title: 'Privacy, BUILDUP', robots: company.name ? undefined : 'noindex' })
</script>

<template>
  <PlainPage title="Quali dati usiamo, e perché">
    <p v-if="company.name">Il titolare è {{ company.name }}, {{ company.address }}. Per qualsiasi richiesta: <a :href="`mailto:${company.email}`">{{ company.email }}</a>.</p>
    <p v-else role="note" class="rounded-2xl bg-soft p-5 text-ink">Bozza. Mancano i dati del titolare, i fornitori, i tempi di conservazione e le basi giuridiche: vanno completati e verificati da un legale prima della pubblicazione.</p>
    <h2>Questo sito</h2>
    <p>Non usa cookie né strumenti di tracciamento. Se arrivi da una nostra pubblicità, il nome della campagna viene salvato insieme all'account che crei, senza identificativi che ti riguardano.</p>
    <h2>Chi allena</h2>
    <p>Nome, email, password in forma cifrata, schede, esercizi, video caricati e note. I pagamenti sono gestiti da Stripe: non vediamo i numeri delle carte.</p>
    <h2>Chi si allena</h2>
    <ul>
      <li>Nome, email e allenamenti registrati, che vede solo chi ti allena.</li>
      <li>Misure, pliche e risposte ai check, solo se dai il consenso.</li>
      <li>Con lo stesso consenso: da dove parti (esperienza, attrezzatura, infortuni, scadenza del certificato medico) e i fastidi che segnali durante gli esercizi. Chi ti allena può aggiungere le zone a cui fare attenzione. Il certificato non lo chiediamo: salviamo solo la data.</li>
      <li>Dati di altre app, letti da Health Connect solo se lo colleghi e dai un consenso a parte: peso, attività (tipo, durata, orario e app di origine), passi, sonno, calorie bruciate e totale giornaliero di quelle mangiate. Non leggiamo cosa mangi. Li leggiamo soltanto, per mostrarli a te e a chi ti allena. Non li usiamo per la pubblicità e non li cediamo. Puoi eliminarli in ogni momento dall'app.</li>
      <li>Passi, sonno e acqua che scrivi a mano, e i video di tecnica che scegli di inviare. I video li vedete solo tu e chi ti allena, e il file può contenere il luogo in cui è stato girato.</li>
      <li>Se attivi gli avvisi dal coach, un identificativo del telefono, che passa dal servizio di notifiche di Google. Il testo degli avvisi non contiene dati personali.</li>
      <li>Foto dei progressi, solo se dai un consenso a parte. Prima dell'invio togliamo la posizione e gli altri dati nascosti nel file. Si aprono con link che scadono in pochi minuti.</li>
    </ul>
    <p>Puoi ritirare un consenso in ogni momento dal profilo dell'app.</p>
    <h2>Problemi tecnici</h2>
    <p>Quando qualcosa si rompe riceviamo il punto del programma in cui è successo, senza il tuo nome e senza ciò che stavi scrivendo.</p>
    <h2>Le tue scelte</h2>
    <p>Dall'app e dal pannello puoi scaricare i tuoi dati ed <NuxtLink to="/elimina-account">eliminare l'account</NuxtLink>.</p>
  </PlainPage>
</template>
