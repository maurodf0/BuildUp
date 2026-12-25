# Design

Strumento di lavoro, non app motivazionale. L'energia sta nel colore, e ogni colore dice qualcosa.

**Ogni giorno della scheda ha il suo colore**, che tinge testata, sfondo, selezione e pulsanti. L'idea viene da Deep Music, dove la copertina ritinge l'interfaccia. Qui la copertina è l'allenamento.

| Giorno | Colore e luce |
|---|---|
| 1 | Cobalto e azzurro |
| 2 | Magenta e arancio |
| 3 | Petrolio e lime |
| 4 | Rame e oro |
| 5 | Acciaio e cielo |

Dal sesto giorno si ricomincia. Tre colori non cambiano mai: **verde** per fatto e salvato, **giallo** per il recupero, **rosso** solo per errori ed eliminazioni.

**La pila** (`WorkoutStack`) è la firma visiva, la stessa dell'icona: una barra per esercizio, un segmento per serie, lungo quanto le ripetizioni previste. I segmenti si accendono quando la serie è registrata. È disegnata dai dati, mai decorativa.

**Le sfumature** (`tone-field`, `tone-halo`, `tone-button`) nascono da tre valori per colore: tono, luce, profondità. Testata piena in Oggi e nel riepilogo; durante l'allenamento resta solo un alone, perché lì comandano i numeri. `e2e/contrast.mjs` misura il contrasto del testo sui pixel reali.

Il colore non è mai l'unico segnale: c'è sempre un testo o un'icona.

- **Neutri** appena tinti dal colore del giorno. Il tema scuro ha valori propri: i pannelli si avvicinano schiarendosi.
- **Testo**: Hanken Grotesk, incluso nell'app. Cifre tabulari (`num`) per carichi, serie e timer.
- **Struttura**: spazio, allineamento e linee sottili. Niente card annidate né etichette sopra i titoli.
- **Tocco**: almeno 48 px, azione principale in basso, una per schermata.
- **Movimento**: sotto i 200 ms e solo per i cambi di stato. Si annulla con `prefers-reduced-motion`.

## Pannello

Denso e calmo: il colore non riempie, segna. Una fascia (`tone-rail`) e la pila dicono di quale giorno o cliente si parla. Nell'editor ogni giorno ha lo stesso colore che il cliente vedrà nell'app, e lo mantiene di settimana in settimana.

## Sito promozionale

Bianco e nero, un solo blu. Il colore non decora: segna l'azione principale, la riga che hai appena scritto e le serie arrivate al coach. L'apertura mostra i due lati del prodotto collegati: la scheda del coach, in cui si scrive davvero, e il telefono di chi si allena, unico oggetto acceso della pagina. Ogni serie registrata lì si accende nella scheda. Una dimostrazione di quattro secondi parte una volta, si ferma al primo tocco e non parte con prefers-reduced-motion. Una sola sezione scura, quella finale. Nessun numero, cliente o giudizio inventato.

## Grafici

Una sola serie, nel colore corrente, con l'ultimo valore scritto in chiaro e una tabella equivalente per lettori di schermo (`LineChart`).

I token sono in `packages/ui/app/assets/css/tokens.css`.
