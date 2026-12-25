<script setup lang="ts">
const { appUrl, company } = useRuntimeConfig().public
useSeoMeta({ title: 'Eliminare l\'account, BUILDUP', description: 'Come eliminare l\'account BUILDUP e i dati collegati, dall\'app o dal web.' })
</script>

<template>
  <PlainPage title="Eliminare l'account">
    <h2>Dall'app</h2>
    <p>Apri Profilo, poi "Elimina account", e conferma con la password.</p>
    <h2>Dal web, anche senza l'app</h2>
    <ol><li><a :href="`${appUrl}/accesso`">Accedi</a> con la tua email.</li><li>Scegli "Elimina account" e conferma con la password.</li></ol>
    <p>Non ricordi la password? <a :href="`${appUrl}/password-dimenticata`">Scegline una nuova</a>.</p>
    <h2>Cosa viene cancellato</h2>
    <p><strong>Se ti alleni:</strong> allenamenti, misure, check, foto e account.</p>
    <p><strong>Se alleni:</strong> anche schede, esercizi, video e tutti i dati dei tuoi clienti. Avvisali prima, così possono scaricare i loro.</p>
    <p>L'eliminazione è immediata e non si può annullare.</p>
    <p v-if="company.email">Se non riesci, scrivi a <a :href="`mailto:${company.email}`">{{ company.email }}</a>.</p>
  </PlainPage>
</template>
