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
    <p>Nome, email, password in forma cifrata, schede, esercizi, video caricati e note. Dal telefono i dati dei clienti si leggono dal server e non si salvano sul dispositivo. I pagamenti sono gestiti da Stripe: non vediamo i numeri delle carte.</p>
    <h2>Chi si allena</h2>
    <ul>
      <li>Nome, email, allenamenti registrati, massimali e obiettivi con una data, compreso quello di peso se chi ti allena lo fissa. Li vedono chi ti allena e il titolare del suo studio. Gli altri collaboratori dello studio no.</li>
      <li>Da questi dati chi ti allena vede quanto segui il piano: allenamenti fatti e saltati, giorni segnati e una percentuale. È un conteggio che legge una persona, non prende decisioni da solo.</li>
      <li>Se fai parte di un gruppo, se ci sarai agli incontri e se eri presente. Gli altri del gruppo non lo vedono.</li>
      <li>Misure, pliche e risposte ai check, solo se dai il consenso.</li>
      <li>Con lo stesso consenso: da dove parti (esperienza, attrezzatura, infortuni, scadenza del certificato medico) e i fastidi che segnali durante gli esercizi. Chi ti allena può aggiungere le zone a cui fare attenzione. Il certificato non lo chiediamo: salviamo solo la data.</li>
      <li>Dati di altre app, letti da Health Connect solo se lo colleghi e dai un consenso a parte: peso, attività (tipo, durata, orario e app di origine), passi, sonno, calorie bruciate e totale giornaliero di quelle mangiate. Non leggiamo cosa mangi. Il battito, se lo permetti, compare solo nel riepilogo dell'allenamento e non lascia il telefono. Li leggiamo soltanto, per mostrarli a te e a chi ti allena. Non li usiamo per la pubblicità e non li cediamo. Puoi eliminarli in ogni momento dall'app.</li>
      <li>Passi, sonno, acqua e calorie mangiate che scrivi a mano, e i video di tecnica che scegli di inviare. I video, e i segni che chi ti allena ci disegna sopra, li vedete solo voi due, e il file può contenere il luogo in cui è stato girato.</li>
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
