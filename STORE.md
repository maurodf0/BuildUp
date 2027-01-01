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
| Calorie mangiate | Solo con consenso | No |
| Obiettivi con una data, anche di peso | Funzione scelta dal coach o dall'utente | No |
| Foto | Solo con consenso | No |
| Recensione e nome da mostrare | Solo con consenso; diventa pubblica | No |
| Errori tecnici, senza identificativi | Affidabilità | Sì |

Nessuna pubblicità, nessun tracciamento, nessun dato a terzi oltre ai fornitori di hosting.

## Testi
- **Nome**: BUILDUP
- **Sottotitolo**: La scheda del tuo coach, anche offline
- **Descrizione**: Registra ogni serie con un tocco, con il risultato della volta scorsa accanto. Funziona senza rete: tutto resta sul telefono e arriva a chi ti allena appena torni online. Entri con l'invito di un coach, oppure ti alleni da solo e scrivi le tue schede.

## Da provare su telefono reale
1. Venti serie in modalità aereo, chiusura forzata, riapertura.
2. Avviso di fine recupero a schermo spento, con e senza risparmio energetico.
3. Accesso conservato dopo il riavvio del telefono.
4. Link d'invito aperto da un messaggio.
5. Foto da fotocamera e galleria.
6. Promemoria allenamento all'ora scelta, anche dopo un riavvio e con il risparmio energetico.
7. Commento su un video: il tocco su un momento porta al fotogramma giusto e i segni sono al loro posto.
8. TalkBack e VoiceOver, testo ingrandito, uso con una mano.

## Notifiche del coach
Il codice è pronto e resta spento finché mancano questi passaggi, tutti gratuiti.
1. Su console.firebase.google.com crea un progetto. Google Analytics non serve: lascialo spento.
2. Aggiungi un'app Android con nome del pacchetto `app.buildup.client` e scarica `google-services.json`.
3. Metti il file in `apps/mobile/android/app/` sul computer che compila l'APK. È già escluso da git.
4. Impostazioni progetto, Account di servizio, "Genera nuova chiave privata": scarica il file JSON. **È un segreto**: va solo su Render.
5. Su Render, nel servizio `buildup-app`, aggiungi `NUXT_FIREBASE_KEY` e incolla tutto il contenuto di quel file.
6. Compila un nuovo APK. Dal profilo dell'app compare "Avvisi dal coach".

Da provare su telefono: avviso ad app chiusa, tocco sull'avviso, uscita dall'account (gli avvisi devono fermarsi).

## Health Connect
- Compilare in Play Console la dichiarazione delle app per la salute, voce Health Connect. Google la esamina: senza approvazione l'app non può essere pubblicata con questi permessi.
- Permessi da dichiarare, tutti in sola lettura: `READ_WEIGHT` (andamento del peso), `READ_EXERCISE` (attività svolte fuori dalla scheda), `READ_STEPS` e `READ_SLEEP` (obiettivi di passi e sonno dati dal coach), `READ_TOTAL_CALORIES_BURNED` (consumo giornaliero), `READ_NUTRITION` (solo il totale di calorie del giorno, accanto all'obiettivo), `READ_HEART_RATE` (battito medio e massimo nel riepilogo di fine allenamento, solo sul telefono), `READ_HEALTH_DATA_HISTORY` (storico oltre 30 giorni).
- L'informativa indicata in `privacy_url` (`android/app/src/main/res/values/strings.xml`) deve essere quella definitiva, sul dominio definitivo.
- Più permessi significano un esame più severo: se Google rifiuta `READ_HEART_RATE`, `READ_NUTRITION` o `READ_TOTAL_CALORIES_BURNED`, si tolgono dal manifest e dal ponte e il resto continua a funzionare.
- Da provare su telefono: calorie, battito e passi nel riepilogo dopo un allenamento vero con l'orologio, e quanto tardano ad arrivare.
- Da provare su telefono: passi, sonno e calorie reali confrontati con l'app di origine, finestra dei permessi, storico oltre 30 giorni, link alle norme sulla privacy dentro Health Connect, permesso tolto e ridato.
