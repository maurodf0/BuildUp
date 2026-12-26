# Preparazione agli store

Nulla qui equivale a una dichiarazione di conformità: le verifiche legali sono in PLAN.md, sezione 9.

## Prima dell'invio
- [ ] Confermare l'id `app.buildup.client`: dopo la pubblicazione non si cambia.
- [ ] Server pubblico in HTTPS e build con `NUXT_PUBLIC_API_URL`: così sparisce il campo "Indirizzo del server".
- [ ] Informativa: `/privacy` sul sito è una bozza da completare con un legale. La pagina `/elimina-account`, richiesta da Google Play, è pronta.
- [ ] Account di prova per i revisori, con scheda e storico: l'app è su invito.
- [ ] Prove su telefoni reali: elenco sotto.
- [ ] Rileggere le regole aggiornate degli store su abbonamenti venduti fuori dall'app. Nell'app non ci sono prezzi né link di acquisto.

## Android
Chiave di pubblicazione dalle variabili `BUILDUP_KEYSTORE`, `BUILDUP_KEYSTORE_PASSWORD`, `BUILDUP_KEY_ALIAS`, poi `./gradlew bundleRelease`. Conservarla in un luogo sicuro: serve per ogni aggiornamento. Aumentare `versionCode` a ogni invio.

## iOS
Serve un Mac con Xcode: qui il progetto è stato generato ma mai compilato.

## Dati da dichiarare nei moduli
| Dato | Perché | Obbligatorio |
|---|---|---|
| Nome, email | Account | Sì |
| Allenamenti e note | Funzione principale | Sì |
| Misure, risposte ai check | Solo con consenso | No |
| Foto | Solo con consenso | No |
| Errori tecnici, senza identificativi | Affidabilità | Sì |

Nessuna pubblicità, nessun tracciamento, nessun dato a terzi oltre ai fornitori di hosting.

## Testi
- **Nome**: BUILDUP
- **Sottotitolo**: La scheda del tuo coach, anche offline
- **Descrizione**: Registra ogni serie con un tocco, con il risultato della volta scorsa accanto. Funziona senza rete: tutto resta sul telefono e arriva a chi ti allena appena torni online. Serve l'invito di un coach che usa BUILDUP.

## Da provare su telefono reale
1. Venti serie in modalità aereo, chiusura forzata, riapertura.
2. Avviso di fine recupero a schermo spento, con e senza risparmio energetico.
3. Accesso conservato dopo il riavvio del telefono.
4. Link d'invito aperto da un messaggio.
5. Foto da fotocamera e galleria.
6. TalkBack e VoiceOver, testo ingrandito, uso con una mano.

## Health Connect
- Compilare in Play Console la dichiarazione delle app per la salute, voce Health Connect. Google la esamina: senza approvazione l'app non può essere pubblicata con questi permessi.
- Permessi da dichiarare, tutti in sola lettura: `READ_WEIGHT` (andamento del peso), `READ_EXERCISE` (attività svolte fuori dalla scheda), `READ_HEALTH_DATA_HISTORY` (storico oltre 30 giorni).
- L'informativa indicata in `privacy_url` (`android/app/src/main/res/values/strings.xml`) deve essere quella definitiva, sul dominio definitivo.
- Da provare su telefono: finestra dei permessi, storico oltre 30 giorni, link alle norme sulla privacy dentro Health Connect, permesso tolto e ridato.
