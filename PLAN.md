# BUILDUP: piano

Stato: approvato il 25/12/2026. **Fase 1 in corso.**
Le scelte minori sono in [DECISIONS.md](./DECISIONS.md). Le domande per te sono nella sezione 10.

> Il coach prepara una scheda in pochi minuti. Il cliente non perde mai un allenamento registrato.

## 1. Ordine delle fasi

La demo dell'app mobile passa per prima. Ne consegue questo ordine:

| Fase | Contenuto | Alla fine |
|---|---|---|
| 0 | Questo piano | **Stop: approvazione** |
| **1** | **Demo app mobile**: design system di base, Oggi, allenamento attivo, riepilogo | **Stop: revisione visiva e prova su telefono** |
| 2 | Pannello coach con dati di esempio: Oggi, editor schede | **Stop: revisione visiva** |
| 3 | Database, autenticazione, inviti, isolamento dei dati | Risultati dei test |
| 4 | Editor schede e libreria esercizi, reali | Risultati dei test |
| 5 | App cliente collegata al server: login, sincronizzazione, video | Risultati dei test |
| 6 | Progressi e check | Risultati dei test |
| 7 | Abbonamento, privacy, monitoraggio errori, store | Risultati dei test |

A fine fase: lint, typecheck, test, build e screenshot a 390, 768 e 1440 px nei due temi.

### Il coach dall'app

Fatto: una sola app con due ruoli. Chi entra con un account da coach trova Oggi, clienti, risposta ai check, conferma di carichi e massimali, piccole modifiche alla scheda con pubblicazione, appello dei gruppi e aderenza. Editor completo, modelli, creazione di gruppi, richieste e abbonamento restano nel pannello. I dati dei clienti si leggono dal server e non si scrivono sul telefono: senza rete il coach vede solo ciò che ha appena letto.

## 2. Fase 1: la demo mobile

Non è un prototipo da buttare: è `apps/mobile` vera, con la scheda di esempio al posto del server.
Verifica subito la parte più rischiosa del prodotto, cioè non perdere serie.

**Dentro**
- Oggi: allenamento del giorno e un pulsante, "Inizia" oppure "Riprendi".
- Allenamento attivo:
  - serie registrabile con un tocco, valori precompilati, modifica e annullamento;
  - risultato precedente accanto a quello attuale, storico dell'esercizio in un pannello;
  - timer di recupero con notifica locale, note, superserie;
  - sostituzione tra le alternative consentite dalla scheda.
- Riepilogo a fine allenamento.
- Scrittura reale in SQLite, ripresa dal punto esatto, tema chiaro e scuro.
- Una scheda di esempio di 3 giorni e alcune sessioni passate, così lo storico non è vuoto.

**Fuori, senza pulsanti finti**: login, sincronizzazione, video, Progressi, Check, Profilo.
Senza server l'unico stato onesto è "Salvato sul telefono" (o l'errore di scrittura), quindi la demo mostra solo quello.
Ogni operazione entra comunque nella coda locale: la fase 5 aggiunge l'invio, non cambia il formato.

**Test di accettazione**

| Test | Nella demo |
|---|---|
| 1. 20 serie, chiusura forzata, riapertura | Sì: automatico nel browser, manuale su telefono |
| 4. Notifica del timer a schermo spento | Sì, solo su telefono reale |
| 5. "12,5" diventa 12,5 kg | Lato app; il pannello in fase 4 |
| 3. Scheda modificata durante la sessione | Solo la parte locale: la sessione usa la propria copia |
| 2, 6, 7 | No, servono server e pannello |

**Come la provi**
- Nel browser: subito, per flusso e aspetto. Usa SQLite WASM: utile per lo sviluppo, non prova l'affidabilità su telefono.
- Android: APK di debug. Tenterò la build in questo ambiente; se l'SDK Android non è raggiungibile, la farai con Android Studio.
- iPhone: serve un Mac con Xcode. Da qui preparo il progetto, ma non posso compilarlo né firmarlo.

## 3. Architettura

```
apps/web      Nuxt 4: pannello coach + API Nitro (/api/v1)
apps/mobile   Nuxt 4, ssr: false, statico -> Capacitor 9
packages/shared   schemi Zod, tipi, logica di dominio (nessuna dipendenza da Vue)
packages/ui       token, tema Nuxt UI, componenti condivisi

Telefono                              Server
UI -> dominio -> SQLite + coda  -->   API Nitro -> PostgreSQL
                     (dopo il commit)      |-> pg-boss (job)
                                           |-> S3 (URL firmati)
                                           |-> Stripe (solo web)
```

Regole:
- L'interfaccia mobile legge **solo** da SQLite. La rete aggiorna SQLite, mai lo schermo.
- La logica che non deve sbagliare (decimali, timer, ripresa, conflitti) sta in `packages/shared` come funzioni pure.
- L'accesso a SQLite passa da un'unica interfaccia con due driver: nativo e browser.
- Font e icone sono inclusi nell'app: nulla viene scaricato all'avvio.
- Le API sono versionate, perché sui telefoni restano in uso versioni vecchie.

## 4. Versioni

Controllate il 25/12/2026 sui metadati dei pacchetti (`engines`, `peerDependencies`).
Quelle usate dalla demo sono installate, provate insieme e bloccate; le altre lo saranno nella loro fase.

| Pacchetto | Candidata | Nota |
|---|---|---|
| Node | 24.x LTS | Capacitor CLI 9 richiede ≥ 24, Nuxt 4.7 richiede ≥ 24.15 sul ramo 24 |
| TypeScript | **6.0.3**, non 7.1 | typescript-eslint 8.77 accetta solo < 6.1 |
| Nuxt / Vue | 4.7.1 / 3.5.48 | |
| Nuxt UI / Tailwind | 4.13.3 / 4.3.5 | |
| Pinia / @pinia/nuxt | 4.1.1 / 1.0.4 | |
| Capacitor core, CLI, iOS, Android | 9.2.0 | iOS ≥ 16, Android ≥ 8 (API 26), Java 21 |
| @capacitor-community/sqlite | 9.0.0 | |
| @capacitor/local-notifications | 9.0.1 | |
| @aparajita/capacitor-secure-storage | 9.0.0 | Keychain / Keystore, dalla fase 5 |
| Drizzle ORM / Kit | 0.45.4 / 0.31.11 | Better Auth richiede ORM ≥ 0.45.2; la 1.0 è ancora beta |
| Better Auth | 1.7.32 | |
| pg-boss / Stripe | 12.43.0 / 23.4.0 | |
| Zod / @nuxtjs/i18n | 4.6.7 / 10.8.0 | |
| Vitest / Playwright | 5.1.2 / 1.63.0 | |

## 5. Schema dati

### Server (PostgreSQL)
Ogni tabella di dominio ha `organization_id`. Le chiavi esterne sono composte, `(organization_id, id)`:
il database stesso rifiuta un riferimento tra organizzazioni diverse.

| Tabella | Campi principali |
|---|---|
| `organization`, `member` | ruolo; prevede già più coach |
| `user`, `session`, `account` | gestite da Better Auth |
| `client` | `user_id` (vuoto fino all'invito accettato), `coach_id`, stato; punto di partenza, limitazioni e fasi in JSONB |
| `coach_invite` | invito di un collaboratore: hash del codice, scadenza |
| `client_group`, `group_member`, `group_event`, `group_attendance` | gruppi, calendario, risposta del cliente e appello del coach |
| `client_note` | note private; mai restituite da API lato cliente |
| `invite` | hash del token, scadenza, usato il |
| `exercise` | `organization_id` vuoto = libreria di base; muscoli, attrezzo, video |
| `program` | `client_id` (vuoto = modello), `draft` JSONB, `draft_rev` |
| `program_version` | numero, contenuto JSONB **immutabile**, pubblicata il |
| `saved_block` | blocco pronto dell'organizzazione, contenuto JSONB |
| `review` | una per cliente: testo, nome mostrato, versione del consenso, pubblicata il |
| `workout_session` | UUID del telefono, `program_version_id`, copia del giorno, inizio, fine, stato |
| `set_log` | UUID del telefono, sessione, `slot_id`, `exercise_id`, indice, `weight_kg numeric(6,2)`, `reps`, `rpe numeric(3,1)`, `rir`, `performed_at`, `received_at`, `rev`, `deleted_at` |
| `set_log_revision` | ogni valore mai ricevuto per una serie; solo aggiunte |
| `pain_report` | fastidio segnalato in allenamento: zona, intensità, nota, visto dal coach il |
| `skinfold` | pliche in millimetri, una riga per data |
| `sync_op` | `op_id` unico per cliente, esito salvato |
| `check_template`, `check_assignment`, `check_response` | domande versionate, risposta del coach |
| `measurement`, `photo` | valore numeric; chiave S3 privata |
| `consent` | tipo, versione del testo, data, revoca |
| `path_template`, `client_path` | percorso pronto; copia assegnata a un cliente, con i passi già datati e il loro stato |
| `client_goal` | carico o peso corporeo, valore numeric, inizio e scadenza |
| `form_video.moments` | istante, commento e segni sul video, come dati: il file non cambia |
| `subscription`, `audit_log` | stato Stripe; accessi ed eliminazioni, senza contenuti sensibili |

**Schede come documento.** Bozza e versioni pubblicate sono un JSONB validato da Zod
(settimane → giorni → blocchi → esercizi → serie), non cinque tabelle. Annulla/ripeti, incolla e modifiche
multiple operano su un solo oggetto, pubblicare significa congelarne una copia, e il telefono scarica un file unico.
Il costo: le ricerche dentro le schede sono meno comode. I risultati restano in tabelle normali, dove servono le analisi.

### Telefono (SQLite)
- `program_version`: schede scaricate.
- `workout_session`: include la copia del giorno e la posizione corrente.
- `set_log`: pesi come testo decimale (`"12.5"`), mai in virgola mobile.
- `pain_report`: fastidi segnalati, anche senza rete.
- `input_draft`: valori digitati ma non ancora registrati.
- `rest_timer`: `ends_at` e id della notifica.
- `outbox`: operazioni da inviare.
- `meta`: versione dello schema, id del dispositivo.

## 6. Registrazione, timer e sincronizzazione

### Registrare una serie
1. Tocco su "Registra".
2. **Una sola transazione**: `set_log` + `outbox` + posizione + `rest_timer`.
3. Dopo il commit l'interfaccia segna la serie come salvata. Se la scrittura fallisce, i valori restano a schermo con un errore e "Riprova".
4. Si programma la notifica. Parte l'invio, se c'è rete.

SQLite usa `synchronous=FULL`: il commit resiste alla chiusura forzata e, nei limiti dell'hardware, allo spegnimento.
Un secondo tocco ravvicinato non crea un doppione: slot e indice sono unici nella sessione locale.

### Ripresa
All'avvio si cerca una sessione aperta: si ripristinano esercizio, serie, valori digitati e timer.
Se `ends_at` è passato, il recupero risulta concluso. Una notifica mancante viene riprogrammata.

### Timer
Si salva l'orario di fine; lo schermo calcola `ends_at - adesso`. Allungare, accorciare o saltare aggiorna orario e notifica.
Limite noto: se l'utente cambia a mano l'ora del telefono, il timer ne risente.

### Invio
- Lotti ordinati a `POST /api/v1/client/sync`, ognuno con `op_id` (UUIDv7) come chiave di idempotenza.
- Il server, in una transazione, inserisce `op_id` e applica l'operazione. Se `op_id` esiste, restituisce l'esito già salvato.
- Un'operazione esce dalla coda solo dopo conferma esplicita. Se la risposta si perde, si reinvia senza effetti doppi.
- Nuovi tentativi: 2 s, 4 s, 8 s… fino a 5 min, con variazione casuale. Ripartono subito con rete o app in primo piano.
- Errore permanente (dato rifiutato): l'operazione resta sul telefono, visibile come errore. Non blocca le altre sessioni e non viene mai scartata.
- Token scaduto: l'allenamento continua, la coda aspetta il nuovo accesso. Prima di uscire o eliminare i dati, l'app avvisa se c'è qualcosa non inviato.
- Con l'app chiusa l'invio non è garantito: riprende alla riapertura.

### Conflitti

| Caso | Regola |
|---|---|
| Stessa operazione inviata più volte | Applicata una volta |
| Serie corretta sullo stesso telefono | Nuova revisione; la precedente resta in `set_log_revision` |
| Stessa serie corretta su due telefoni | Se `base_rev` non è l'ultima, il valore corrente non cambia. Il secondo è conservato come conflitto e il cliente sceglie |
| Più correzioni offline di una serie contesa | La serie esce dalla coda finché il cliente non sceglie: una correzione successiva non può scavalcare la scelta |
| Stessa serie registrata da due telefoni nella stessa sessione | Il server le conserva entrambe; ogni telefono mostra la propria |
| Eliminata su un telefono, corretta sull'altro | Conflitto: vale la regola del cliente che sceglie |
| Sforzo e mini-serie di una serie | Vale l'ultimo invio, senza cambiare la revisione della serie; ogni valore resta in `set_log_revision.detail` |
| Il coach pubblica una nuova versione | La sessione in corso usa la propria copia; la nuova vale dal prossimo allenamento |
| Il coach vuole correggere una serie | Non può, nella prima versione. Può commentare |

### Stato visibile
"Salvato sul telefono", "In sincronizzazione", "Sincronizzato", "Da controllare", "Errore"; "Non inviato da oltre un giorno" dopo 24 ore: testo e icona, mai solo colore.

### Decimali
Virgola e punto sono equivalenti, al massimo due decimali. "1.250" e "1.250,5" vengono **rifiutati con un messaggio**, non interpretati:
meglio un errore visibile di un peso sbagliato. Le cifre seguono la lingua: 12,5 in italiano.

## 7. Mappa delle schermate

**App cliente**
```
Accesso: invito di un coach, da solo, o dati di esempio
Oggi ── Allenamento attivo ── Riepilogo
  │          ├─ pannello: aggiungi una serie o un esercizio
  │          ├─ pannello: storico esercizio
             ├─ pannello: sostituisci
             └─ pannello: note e, dalla fase 5, video
  ├─ Allenamento libero
  ├─ La tua settimana
  ├─ Le tue schede ── Editor sul telefono (solo per chi non ha un coach)
  └─ Recensione, se il coach la chiede
Progressi (fase 6): carichi, record, misure, foto
Check (fase 6)
Profilo (fase 5): promemoria, consensi, esporta, elimina account
```
Con un account da coach: Oggi, Clienti ── cliente ── scheda (modifica leggera) e check, Gruppi ── appello, Profilo.

La barra di navigazione compare quando esistono almeno due sezioni reali.

**Pannello coach**
```
Oggi, con i primi passi per chi inizia
Clienti ── Importa da Excel
        ├─ Gruppi: calendario, appello, scheda comune
        ├─ Aderenza di tutti
        └─ Dettaglio: panoramica, aderenza, scheda, storico, progressi, check, note, recensione
Editor schede (da cliente o da modello), con i blocchi pronti
Modelli ── Percorsi pronti: schede, check, obiettivi e fasi
Libreria esercizi
Check: moduli e risposte
Impostazioni: profilo, abbonamento, dati e privacy
Menu comandi ovunque (Ctrl/Cmd K)
```

### Allenamento attivo, a 390 px
```
Spinta A                 Salvato sul telefono
Esercizio 2 di 6

Panca inclinata con manubri
3 × 8-10 · RIR 2 · recupero 2:00

     Precedente     Oggi
1    22,5 × 10      22,5 × 10   fatto
2    22,5 × 9       [22,5] × [9]
3    22,5 × 8       -

Storico    Sostituisci    Note
-------------------------------------
Recupero 1:24          -15   +15   Salta
[        Registra serie 2         ]
```

## 8. Direzione visiva
- Neutri caldi: appena percettibili. Colori accesi con un compito: cobalto per le azioni, verde per il fatto, giallo per il recupero, rosso solo per errori. Dettagli in DESIGN.md.
- Un carattere sans incluso nell'app, con cifre tabulari verificate. Scelta mostrata nella fase 1.
- Righe e allineamenti al posto dei riquadri. Icone lineari di un solo set.
- Azione principale sempre in basso, aree toccabili ≥ 48 px. Movimento < 200 ms, assente con `prefers-reduced-motion`.
- Contrasto AA verificato con strumenti sui token dei due temi. VoiceOver e TalkBack vanno provati su telefono.

## 9. Rischi

| Rischio | Contromisura |
|---|---|
| **Android 14+ nega di default gli allarmi esatti** alle nuove installazioni. `USE_EXACT_ALARM` è pensato per sveglie e calendari e limitato da Google Play | Chiedere il permesso al primo timer, spiegandolo. Se negato, la notifica può tardare e l'app lo dice |
| In Doze Android limita gli allarmi a circa uno ogni 9 minuti; alcuni produttori chiudono le app in background | Provare su più marche. Se non basta, valutare un servizio in primo piano nativo |
| Notifiche negate dall'utente | Il timer a schermo funziona; l'avviso a schermo spento no, e l'app lo segnala |
| Il plugin SQLite è mantenuto dalla comunità | È isolato dietro un'interfaccia: sostituibile |
| Migrazione locale che danneggia i dati | Migrazioni solo additive, in transazione, testate da ogni versione precedente |
| App disinstallata prima dell'invio | Dati persi, inevitabile. Avviso se restano serie non inviate da oltre 24 ore |
| Fuga di dati tra coach | Accesso ai dati solo tramite funzioni legate all'organizzazione, chiavi composte, Row Level Security, test su ogni endpoint con ID altrui |
| Abbonamento del coach scaduto | Il pannello passa in sola lettura. Il cliente può **sempre** registrare e sincronizzare |
| Rifiuto dell'App Store: abbonamento venduto fuori, app solo su invito | Nessun prezzo né link di acquisto nell'app, account di prova per i revisori. Verificare le regole 3.1.3 e 5.1.1(v) prima dell'invio |
| Editor lento con schede grandi | Prova con 12 settimane × 6 giorni prima di completare la fase 4 |

### Da provare solo su telefono reale
Notifica a schermo spento, chiusura forzata, modalità aereo, permesso allarmi, risparmio energetico, tastiera decimale, Health Connect (permessi, storico, dati reali), uso con una mano, Keychain/Keystore, VoiceOver e TalkBack.

### Da verificare con un legale
Nulla in questo piano equivale a una dichiarazione di conformità.
1. Se misure, foto e risposte ai check siano dati sulla salute, e quale sia la base giuridica.
2. Ruoli di BUILDUP e coach (titolare, responsabile) e relativo accordo.
3. Testo, prova e revoca del consenso; età minima e minorenni.
4. Conservazione, e cosa resta al coach quando un cliente elimina l'account.
5. Necessità di una valutazione d'impatto.
6. Fornitori, sede dei server, trasferimenti fuori dall'UE.
7. Termini di abbonamento, recesso, fatturazione italiana.
8. Moduli privacy degli store.
9. **Pagina pubblica e richieste:** chi scrive a un coach lascia nome e contatti. Vanno chiariti titolare e responsabile, l'informativa da mostrare (oggi il link è a carico del coach), i tempi di conservazione delle richieste non diventate clienti.
10. **Calorie per giornate e integrazione:** ciclizzazione dei carboidrati e integratori sono indicazioni più specifiche di un obiettivo giornaliero. Va verificato se e quando un personal trainer può darle.
11. **Messaggi dal pannello:** ricontattare chi non è diventato cliente può richiedere un consenso.
12. Segnalazioni tecniche degli errori: partono senza identificativi, ma vanno citate nell'informativa.
13. Diritti sui contenuti della libreria e sui video dei coach.
14. Peso e attività letti da Health Connect: testo del consenso, base giuridica e rispetto delle regole di Google per i dati sanitari.
15. Calorie e macronutrienti indicati dal coach: in Italia i piani alimentari personalizzati sono riservati a medici, dietisti e biologi nutrizionisti. Chiarire fin dove può spingersi un personal trainer, la responsabilità di BUILDUP e il testo degli avvisi.
16. **Passi, sonno e calorie importate:** sono dati in più sulla salute, letti anche in modo continuativo. Vanno rivisti testo del consenso, minimizzazione e tempi di conservazione.
17. **Video di tecnica:** il cliente si riprende in palestra, dove possono comparire altre persone. Servono conservazione massima e regole per i minorenni.
18. **Registro dei pagamenti:** non è un documento fiscale. Il coach deve sapere che ricevute e fatture restano a suo carico.
19. **Notifiche:** passano da Google Firebase, che riceve un identificativo del telefono. Va aggiunto tra i fornitori, con i trasferimenti fuori dall'UE.
20. **Progressione automatica:** è una proposta calcolata, confermata da una persona. Va descritta così nei termini.
21. **Fastidi, infortuni e limitazioni:** sono dati sulla salute. Vanno verificati base giuridica, conservazione, chi può leggerli e cosa deve fare il coach quando riceve una segnalazione. BUILDUP non valuta e non dà indicazioni mediche.
22. **Certificato medico:** si salva solo la scadenza. Va chiarito chi deve verificarlo e conservarlo, e quando è obbligatorio.
23. **Pliche:** misura fatta dal coach sul corpo del cliente. Va verificato se rientra tra le attività di un personal trainer e se serve un consenso scritto.
24. **Promemoria sugli esercizi:** le zone impegnate si ricavano dal nome dell'esercizio. Va detto nei termini che è un aiuto e non una valutazione, e che la scelta resta al coach.
25. **Uso senza coach:** qui BUILDUP è titolare diretto dei dati, senza un coach in mezzo. Servono informativa e termini propri, età minima e una decisione sul prezzo.
26. **Contatti importati da un foglio:** il coach carica nomi e telefoni di persone che non hanno ancora accettato nulla. Vanno chiariti base giuridica, informativa e tempi di conservazione. L'importazione chiede di togliere i dati sulla salute, ma non può impedirlo.
27. **Recensioni:** le scrive il cliente nell'app e il coach decide se pubblicarle. Le regole europee sulle recensioni chiedono di dire se e come se ne verifica l'autenticità, e di non mostrare solo quelle favorevoli senza dirlo. Vanno verificati testo in pagina, revoca del consenso e risultati fisici citati.
28. **Aderenza:** è una percentuale calcolata su allenamenti, calorie, check e abitudini di una persona. Va verificato se è profilazione, come descriverla nell'informativa e se il cliente debba poterla vedere. Nessuna decisione è automatica.
29. **Calorie mangiate scritte a mano e battito:** sono dati sulla salute in più. Le calorie arrivano al coach con un consenso che le nomina; il battito si mostra solo sul telefono nel riepilogo e non viene inviato.
30. **Collaboratori:** vedono solo i clienti che seguono, il titolare li vede tutti. Vanno definiti ruoli, incarichi scritti e cosa succede ai clienti quando un collaboratore se ne va.
31. **Gruppi:** risposte e presenze le vede solo il coach. Va verificata la conservazione.
32. **App del coach:** i dati dei clienti compaiono su un telefono personale, anche se non vi restano. Servono regole su blocco dello schermo e smarrimento.
33. **Test del massimale:** è uno sforzo elevato. Va verificato quali avvertenze servono e quando è richiesto un certificato.
34. **Obiettivi con una data:** il coach può fissare un peso corporeo da raggiungere. Va verificato se serve un consenso a parte e quali avvertenze dare.
35. **Percorsi che avanzano da soli:** una scheda può partire senza che il coach la riguardi quel giorno. Va chiarito nelle condizioni chi ne risponde.
36. **Salto del carico di lavoro:** è descritto come segnale da valutare. Va verificato che il testo non faccia pensare a una previsione di infortunio.
37. **Segni sui video:** commento e angoli possono descrivere la condizione fisica di una persona. Vanno inclusi nell'informativa e nella conservazione dei video.

## 10. Decisioni aperte

| # | Cosa serve | Blocca |
|---|---|---|
| 1 | Fornitore in regione UE per server, PostgreSQL e file, con un dominio HTTPS | L'app non può collegarsi fuori dai test |
| 2 | Prezzo e chiavi Stripe | Abbonamento reale. Senza chiavi resta il periodo di prova |
| 3 | Id definitivo dell'app (`app.buildup.client` è provvisorio) | Pubblicazione: dopo non si cambia |
| 4 | Servizio SMTP per le email: il codice è pronto e provato con un server di test | Recupero password |
| 5 | Database locale cifrato con SQLCipher? Proposta: no, vedi sezione 9 | Nulla |

## 11. Fonti
- Allarmi esatti: https://developer.android.com/about/versions/14/changes/schedule-exact-alarms
- Regole App Store: https://developer.apple.com/app-store/review/guidelines/ (testo aggiornato ancora da verificare)
- Limiti Doze e permessi: README di `@capacitor/local-notifications` 9.0.1
