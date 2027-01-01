# Decisioni

Scelte minori, prese senza chiedere conferma. Quelle costose da cambiare sono in PLAN.md, sezione 10.

| Data | Decisione | Motivo |
|---|---|---|
| 2026-12-25 | La demo mobile è la fase 1; Oggi del coach ed editor diventano la fase 2 | Richiesta esplicita |
| 2026-12-25 | La demo è `apps/mobile` vera, con scheda di esempio locale | Prova presto l'affidabilità ed evita codice da buttare |
| 2026-12-25 | TypeScript 6.0.3 invece di 7.1 | typescript-eslint supporta solo versioni < 6.1 |
| 2026-12-25 | Drizzle 0.45 invece di 1.0 | La 1.0 è ancora beta |
| 2026-12-25 | Node 24, non 26 | È già disponibile nell'ambiente e soddisfa tutti i requisiti |
| 2026-12-25 | Versioni esatte e lockfile | Build ripetibili |
| 2026-12-25 | Identificativi UUIDv7 generati dal telefono | Unici offline e ordinabili nel tempo |
| 2026-12-25 | Pesi come testo decimale in SQLite e nelle API, `numeric` in PostgreSQL | Nessun errore di virgola mobile |
| 2026-12-25 | Solo kg nella prima versione | Non richieste altre unità |
| 2026-12-25 | Al massimo due decimali; separatore delle migliaia rifiutato | "1.250" è ambiguo |
| 2026-12-25 | Il coach non modifica le serie registrate | Elimina un'intera classe di conflitti |
| 2026-12-25 | L'abbonamento scaduto del coach non blocca mai la registrazione del cliente | Promessa del prodotto |
| 2026-12-25 | Browser: SQLite WASM solo per sviluppo e test | L'app distribuita è quella nativa |
| 2026-12-25 | Tre colori con un compito (cobalto azione, verde fatto, giallo recupero) al posto del solo accento petrolio | Richiesta di colori più accesi |
| 2026-12-25 | Font Hanken Grotesk | Leggibile, compatto, cifre tabulari verificate |
| 2026-12-25 | Capacitor 9.2.0 e non 9.2.1; Playwright 1.63.0 | Si adottano versioni pubblicate da almeno 3 giorni; Playwright combacia con il browser disponibile |
| 2026-12-25 | SQLite con journal predefinito e `synchronous=FULL`, senza WAL | Stessa durabilità, meno comportamenti diversi tra piattaforme |
| 2026-12-25 | Una serie dopo un salvataggio fallito si riprova con lo stesso pulsante | Il database rifiuta due serie nello stesso posto, quindi non nascono doppioni |
| 2026-12-25 | Nell'app si registrano peso e ripetizioni; il RIR è solo mostrato | Tiene la serie a un tocco. Da rivedere con i coach |
| 2026-12-25 | Id dell'app `app.buildup.client`, provvisorio | Va confermato prima della pubblicazione: poi non si cambia |
| 2026-12-25 | Backup di Android disattivato | Dati potenzialmente sanitari fuori dal cloud personale |
| 2026-12-25 | Colore per giorno, sfumature e pila di serie; sostituisce l'accento unico | Richiesta di un aspetto più particolare, sul modello di Deep Music |
| 2026-12-25 | Il pannello è reso solo nel browser (`ssr: false`) | Sta tutto dietro l'accesso; un solo modello mentale con l'app |
| 2026-12-25 | Row Level Security con ruolo `buildup_app`, oltre ai filtri nelle query | Un filtro dimenticato non espone dati |
| 2026-12-25 | Limite di richieste in memoria, per istanza | Basta per un server solo; con più istanze va spostato su PostgreSQL |
| 2026-12-25 | Note e sostituzioni di una sessione: vale l'ultima scrittura | Le serie hanno revisioni e conflitti, le note no: il rischio è minore |
| 2026-12-25 | Una serie contesa resta fuori dalla coda finché il cliente non sceglie | Due correzioni offline di fila potevano sovrascrivere in silenzio l'altro telefono |
| 2026-12-25 | Check, misure e foto si inviano solo con la rete; la bozza del check resta sul telefono | L'offline garantito riguarda l'allenamento |
| 2026-12-25 | `capacitor-secure-storage-plugin` per il token | L'alternativa aveva una versione troppo recente per la regola dei 3 giorni |
| 2026-12-25 | Monitoraggio errori interno: righe JSON nei log, senza messaggi né valori | Nessun fornitore esterno riceve dati; i messaggi del database contengono nomi e pesi |
| 2026-12-25 | Le foto vengono ridisegnate sul telefono prima dell'invio | Toglie posizione e metadati e riduce il peso |
| 2026-12-25 | La demo si sceglie all'ingresso ed è etichettata; chi aveva la prima versione resta nella demo | Le serie già registrate non spariscono con l'aggiornamento |
| 2026-12-25 | Nelle versioni di prova l'app chiede l'indirizzo del server; `NUXT_PUBLIC_API_URL` lo fissa in compilazione | Non c'è ancora un server pubblico |
| 2026-12-25 | I video caricati si aprono con un link che non richiede l'accesso | Si guardano nel browser del telefono, dove non c'è una sessione. L'id è casuale e sono dimostrazioni, non dati dei clienti |
| 2026-12-25 | La verifica dell'email è chiesta ma non blocca | Chi riceve un invito in palestra deve potersi allenare subito |
| 2026-12-25 | Il sito è un'app separata e statica, senza Nuxt UI | Si carica in fretta e resta in piedi anche se il server ha problemi |
| 2026-12-25 | Scheda ed email passano dal sito al pannello dopo il `#` | Non arrivano nei log di nessun server |
| 2026-12-25 | Provenienza delle iscrizioni salvata come nome della campagna, senza cookie | Misura le inserzioni senza tracciare le persone |
| 2026-12-25 | Sito in bianco e nero con un solo blu; sostituisce la versione a campi di colore | Richiesta: troppo colore |
| 2026-12-25 | `render.yaml` per pubblicare su Render, a Francoforte | Regione UE, database gestito, nessun server da amministrare |
| 2026-12-26 | Piani gratuiti di Render per la prima prova online | Scelta di chi commissiona; da passare ai piani a pagamento prima dei clienti veri |
| 2026-12-26 | L'app aspetta il server fino a 75 secondi | Sul piano gratuito si addormenta e impiega circa un minuto a ripartire |
| 2026-12-26 | Dati da altre app solo tramite Health Connect, non con le API di Google Fit | Le API di Fit chiudono a fine 2026 e non accettano nuovi sviluppatori |
| 2026-12-26 | Ponte Android scritto da noi (`HealthHistoryPlugin.kt`), in sola lettura | Il plugin pronto dichiarava una cinquantina di permessi e leggeva anche calorie e distanza |
| 2026-12-26 | Un peso importato non sostituisce mai uno scritto a mano nello stesso giorno | Vince ciò che la persona ha inserito |
| 2026-12-26 | Le attività importate stanno in una tabella a parte e non contano come allenamenti | Non hanno serie né carichi: mescolarle falserebbe storico e record |
| 2026-12-26 | Importazione con un consenso separato; ritirarlo elimina anche i dati importati | Un solo gesto, senza dati orfani |
| 2026-12-26 | Obiettivo giornaliero di calorie e macronutrienti, senza pasti, alimenti o diario | Richiesta; i piani alimentari restano fuori dalla prima versione |
| 2026-12-26 | Ogni modifica dell'obiettivo ne chiude uno e ne apre un altro | Il coach può leggere il peso accanto a ciò che aveva indicato |
| 2026-12-26 | Sotto 1.200 kcal il pannello avvisa ma non blocca; il minimo accettato è 800 | La responsabilità è del coach, l'avviso deve essere chiaro |
| 2026-12-26 | Andamenti calcolati dai check già inviati, una serie per domanda | Nessun dato nuovo da raccogliere, funziona anche con lo storico |
| 2026-12-26 | Nessuna media tra domande diverse di un check | Un 8 di energia e un 8 di stress hanno significati opposti |
| 2026-12-26 | "Fermo da 4 allenamenti": stesso carico massimo nelle ultime quattro sedute, entro 3 settimane | Segnale semplice da capire e da verificare |
| 2026-12-27 | "Incolla la scheda" legge il testo nel pannello e chiede conferma solo sugli esercizi incerti | CoachPlus non ha esportazione; nessun accesso con le credenziali altrui |
| 2026-12-27 | Nell'editor sforzo, tempo e note sono nascosti finché la scheda non li usa | Quattro colonne bastano quasi sempre e si compila più in fretta |
| 2026-12-27 | Gli ultimi carichi del cliente sono suggerimenti: si compilano solo su richiesta e solo dove è vuoto | Un carico non deve mai comparire in una scheda senza che il coach lo decida |
| 2026-12-27 | Calorie: un piano di giornate (uguale, giorni on e off, sette giorni) accanto ai vecchi campi, che restano il riassunto | Le app già installate continuano a leggere il valore principale |
| 2026-12-27 | L'integrazione spuntata resta solo sul telefono | È un promemoria personale: al coach non serve, e sarebbe un dato sulla salute in più |
| 2026-12-27 | Marchio del coach dentro l'app BUILDUP, non un'app separata nello store | Un'app per coach richiede account, revisione e aggiornamenti dedicati |
| 2026-12-27 | Il marchio è del piano Studio ed è compreso nella prova; chi torna a Pro lo conserva ma non lo mostra | Si vede prima di scegliere e non si perde nulla |
| 2026-12-27 | Se il colore scelto è troppo chiaro si scurisce da solo | Il testo bianco dei pulsanti deve restare leggibile |
| 2026-12-27 | Pagina pubblica in HTML dal server, senza JavaScript né cookie; si contano le visite, non le persone | Veloce, leggibile nelle anteprime dei link, nessun tracciamento |
| 2026-12-27 | I messaggi pronti si inviano dal WhatsApp o dalla posta del coach | BUILDUP non spedisce nulla a nome suo e non serve un altro fornitore |
| 2026-12-30 | La progressione automatica propone, non cambia: il carico sale solo quando il coach conferma | Un carico non deve mai comparire senza che il coach lo decida |
| 2026-12-30 | La proposta nasce dall'ultimo allenamento di ogni giorno, solo se tutte le serie sono fatte, con lo stesso esercizio e almeno al carico previsto | Un risultato parziale non dice che il peso è pronto a salire |
| 2026-12-30 | Confermare un aumento pubblica solo quel carico, partendo dalla versione che il cliente ha già | Le modifiche che il coach sta ancora scrivendo restano in bozza |
| 2026-12-30 | Massimale stimato con Epley, solo fino a 12 ripetizioni | Oltre, la stima non è affidabile |
| 2026-12-30 | Pacchetti e pagamenti sono un registro del coach; il cliente vede sedute e scadenza, non gli importi | Nessun incasso in BUILDUP |
| 2026-12-30 | Passi, sonno e acqua si salvano come totale del giorno, prima sul telefono | Rimandare lo stesso valore non può sommarlo due volte |
| 2026-12-30 | Da Health Connect anche passi, sonno, calorie bruciate e totale delle mangiate; mai i singoli alimenti | Richiesta; il totale basta per confrontarlo con l'obiettivo |
| 2026-12-30 | Passi, sonno e calorie: al massimo l'ultimo anno | Bastano per le tendenze e la prima lettura resta veloce |
| 2026-12-30 | Dati nuovi, consenso nuovo: il testo ha una versione e si chiede di nuovo | Chi aveva accettato peso e attività non ha accettato il sonno |
| 2026-12-30 | Notifiche con Firebase, chiamato direttamente dal server senza la sua libreria; testi generici | Android non offre altro canale affidabile. A schermo bloccato non si deve leggere nulla di personale |
| 2026-12-30 | L'email parte solo se nessun telefono ha ricevuto l'avviso | Un avviso solo, non due |
| 2026-12-30 | PDF creati dal server, con il carattere e il marchio del coach | Stesso risultato da ogni browser, e un file vero da inviare |
| 2026-12-30 | Quando torna la rete o si riapre l'app, l'attesa tra i tentativi riparte da 2 secondi | I tentativi falliti senza rete facevano aspettare fino a 15 minuti anche a rete tornata |
| 2026-12-30 | Lo sforzo si chiede dopo la serie, con un tocco, e si può ignorare | La serie è già salvata: la domanda non deve mai rallentare chi si allena |
| 2026-12-30 | Con sforzo riferito più alto del previsto la progressione non propone l'aumento | Le ripetizioni da sole non dicono quanto margine c'era |
| 2026-12-30 | Le mini-serie di drop set, rest-pause e cluster stanno dentro la serie principale | Il conteggio delle serie e i confronti con la volta prima restano corretti; il volume le comprende |
| 2026-12-30 | Con le mini-serie il recupero parte dopo l'ultima; rest-pause e cluster hanno la loro pausa breve | È così che si eseguono |
| 2026-12-30 | Le zone impegnate da un esercizio si ricavano dal nome; l'editor avvisa e non blocca | Vale anche per gli esercizi del coach, senza compilare altro; decide il coach |
| 2026-12-30 | Il cliente non vede le limitazioni scritte dal coach, ma le trova nell'esportazione | Sono appunti di lavoro, ma restano dati suoi |
| 2026-12-30 | Fasi una dopo l'altra, con una sola data di inizio | Allungarne una sposta le altre da sola |
| 2026-12-30 | Settimana di scarico: circa 60% delle serie e 90% dei carichi, modificabile | Un punto di partenza sensato, pronto in un tocco |
| 2026-12-30 | Delle pliche si mostra la somma, non la percentuale di grasso | La formula chiederebbe età e sesso e darebbe una precisione che non ha |
| 2026-12-30 | "Si allena meno del solito" confronta ciascuno con le sue ultime sei settimane | Due allenamenti sono pochi per qualcuno e giusti per un altro |
| 2026-12-30 | Applicare un modello a più clienti riesce per tutti o per nessuno, e conserva i carichi di ognuno | Un errore a metà lascerebbe schede diverse senza saperlo |
| 2026-12-30 | In Oggi tutto ciò che ha una data sta in un solo elenco | Dodici sezioni da una riga si leggono peggio di una |
| 2026-12-30 | La durata di un allenamento concluso molto dopo si ferma all'ultima serie | Chi dimentica di concludere vedeva migliaia di minuti |
| 2026-12-30 | Oggi raggruppa per persona e non per tipo di avviso | Lo stesso cliente compariva fino a otto volte in elenchi diversi |
| 2026-12-30 | Il quinto colore passa da acciaio a oceano | Era spento accanto agli altri quattro |
| 2026-12-30 | Le chiavi dei testi si controllano con un test | Un testo mancante si vedeva come codice interno, e nessun altro controllo lo segnalava |
| 2026-12-30 | Il sito non elenca più le foto dei progressi | Finché non c'è un archivio file la funzione è spenta |
| 2026-12-30 | Lo sforzo si chiede sotto la serie appena fatta, non nella barra in basso | Su un telefono piccolo, durante il recupero, le serie sparivano |
| 2026-12-30 | Un tocco su Registra durante un altro salvataggio aspetta invece di essere ignorato | Il tocco si perdeva senza avviso; il doppio tocco resta bloccato |
| 2026-12-30 | Un carico vuoto ha il bordo tratteggiato | Il suggerimento in grigio sembrava un valore già scritto |
| 2026-12-30 | L'editor dice quando il cliente vede ancora la versione precedente | "Salvato" faceva pensare che le modifiche fossero già arrivate |
| 2026-12-30 | Nella striscia dei giorni: numero, esercizi e durata al posto della pila di barre | In piccolo la pila sembrava un'icona senza significato |
| 2026-12-30 | La pila di barre è tolta da pannello, app, sito e inserzioni | Non si capiva cosa rappresentasse; al suo posto cifre, nomi degli esercizi e schermate vere |
| 2026-12-30 | Serie ed esercizi aggiunti entrano nella copia del giorno di quell'allenamento | La scheda non cambia e lo storico resta fedele; il giorno successivo resta quello previsto |
| 2026-12-30 | Il coach può spegnere ciò che è fuori scheda, cliente per cliente; di base è acceso | Chi vuole far seguire solo la scheda può farlo |
| 2026-12-30 | Chi si allena da solo ha uno spazio suo, con le stesse tabelle e lo stesso isolamento | Nessun percorso speciale da mantenere: sincronizzazione, versioni ed esportazione sono le stesse |
| 2026-12-30 | L'uso senza coach è gratuito e senza scadenza, finché non c'è un prezzo | Nessun limite nascosto e nessuna schermata finta di acquisto |
| 2026-12-30 | Una scheda scritta sul telefono si usa subito, anche senza rete, e arriva al server con la stessa coda delle serie | Chi si allena da solo non deve aspettare la connessione per iniziare |
| 2026-12-30 | I promemoria si programmano sul telefono per quattro settimane e si rinnovano a ogni apertura | Funzionano senza rete e senza servizi esterni; chi non apre l'app per un mese smette di riceverli |
| 2026-12-30 | Il file Excel si legge nel browser, senza una libreria | Il file del coach non viene caricato: al server arrivano solo le righe confermate |
| 2026-12-30 | Una recensione si pubblica solo con il consenso del cliente e la scelta del coach; il cliente può ritirarla | Serve l'accordo di entrambi, e ritirarla deve essere facile quanto darla |
| 2026-12-30 | Ciò che il server aggiunge allo stato si conserva sul telefono senza elencarlo campo per campo | Un campo dimenticato nell'elenco faceva sparire la richiesta di recensione |
| 2026-12-30 | Il sito dice che l'app Android è in prova e non è sul Play Store | Chi si allena da solo cercherebbe un'app che non trova |
| 2026-12-31 | Percentuali del massimale: i chili si calcolano sul server alla pubblicazione | L'app riceve carichi già pronti e funziona senza rete anche nelle versioni precedenti |
| 2026-12-31 | I collaboratori sono separati anche nel database, con regole che valgono per ogni tabella dei clienti | Una dimenticanza nel codice non deve mostrare i clienti di un collega |
| 2026-12-31 | Una sola app per cliente e coach, con il ruolo deciso dall'account | Un solo aggiornamento e una sola scheda negli store; nessuno vede le schermate dell'altro |
| 2026-12-31 | Sul telefono del coach i dati dei clienti restano solo in memoria | Un telefono perso non deve contenere dati sulla salute di altre persone; in cambio al coach serve la rete |
| 2026-12-31 | Se una scheda è stata modificata altrove, il telefono non la sovrascrive: chiede di ricaricarla | Due bozze non si fondono da sole senza rischiare di perdere una modifica |
| 2026-12-31 | I kg spostati non contano gli esercizi a tempo né il corpo libero | Moltiplicare i kg per i secondi dava un numero senza significato |
| 2026-12-31 | I dati salute del riepilogo si rileggono ogni volta e non si salvano | Un orologio li consegna in ritardo, e il battito non serve al server |
| 2026-12-31 | L'aderenza si calcola ogni volta dai dati e non si salva | Correggere un allenamento corregge anche il conto; nessun punteggio resta archiviato |
| 2026-12-31 | Gli allenamenti chiesti sono i giorni di una settimana della scheda, se il coach non indica altro | La scheda è in sequenza e non ha giorni fissi: è il numero più vicino a ciò che è stato chiesto |
| 2026-12-31 | La settimana in corso non entra nell'aderenza, e un allenamento in più non compensa una settimana saltata | Chi si allena il venerdì non è in ritardo il mercoledì |
| 2027-01-01 | Un percorso assegnato è una copia: cambiare il modello non tocca chi lo sta seguendo | Nessuna sorpresa a metà programma; il coach riassegna se vuole |
| 2027-01-01 | Del percorso parte subito solo la prima scheda; le altre restano bozze fino al loro giorno | Il coach può adattarle a ogni persona prima che arrivino |
| 2027-01-01 | Su un carico fermo BUILDUP propone, il coach sceglie | La scheda non cambia mai da sola |
| 2027-01-01 | In una settimana di scarico un carico non è mai "fermo" | È previsto che non salga |
| 2027-01-01 | Il salto del carico di lavoro è un segnale, senza percentuali di rischio | Non ci sono basi per prevedere un infortunio da questi numeri |
| 2027-01-01 | Un obiettivo si dice raggiunto solo con una serie vera; la stima oltre il traguardo è "ci siamo" | Una stima non è un carico sollevato |
| 2027-01-01 | I segni sul video sono dati disegnati sopra, non un nuovo file | Nessuna copia del video di una persona, e il commento arriva subito |
| 2027-01-01 | Passando da un modo all'altro delle calorie tornano i numeri di partenza; se sono stati cambiati vale la media della settimana | Tornare a "Uguale ogni giorno" prendeva la giornata più ricca di carboidrati e a ogni giro le calorie salivano |
| 2027-01-01 | Il sito non promette i video di tecnica commentati | Online restano spenti finché manca l'archivio dei file |
