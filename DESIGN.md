# Design

Strumento di lavoro, non app motivazionale. L'energia sta nel colore, e ogni colore dice qualcosa.

**Ogni giorno della scheda ha il suo colore**, che tinge testata, sfondo, selezione e pulsanti. L'idea viene da Deep Music, dove la copertina ritinge l'interfaccia. Qui la copertina è l'allenamento.

| Giorno | Colore e luce |
|---|---|
| 1 | Cobalto e azzurro |
| 2 | Magenta e arancio |
| 3 | Petrolio e lime |
| 4 | Rame e oro |
| 5 | Oceano e acqua |

Dal sesto giorno si ricomincia. Tre colori non cambiano mai: **verde** per fatto e salvato, **giallo** per il recupero, **rosso** solo per errori ed eliminazioni.

**A che punto è** lo dicono le cifre, con una barra sola accanto (`MeterBar`): "7 serie su 18". La pila di segmenti disegnata dai dati è stata tolta ovunque: era bella ma chi la vedeva non capiva cosa fosse. Resta solo nel logo. Un giorno si riconosce da numero, colore, nome ed esercizi.

**Le sfumature** (`tone-field`, `tone-halo`, `tone-button`) nascono da tre valori per colore: tono, luce, profondità. Testata piena in Oggi e nel riepilogo; durante l'allenamento la testata è piena (`tone-bar`, `tone-cover`) e le serie sono barre: tinta quando è fatta, bordo pieno quella di adesso, bordo sottile quelle che mancano. L'arancio resta solo al recupero. `e2e/contrast.mjs` misura il contrasto del testo sui pixel reali.

Il colore non è mai l'unico segnale: c'è sempre un testo o un'icona.

- **Neutri** appena tinti dal colore del giorno. Il tema scuro ha valori propri: i pannelli si avvicinano schiarendosi.
- **Testo**: Hanken Grotesk, incluso nell'app. Cifre tabulari (`num`) per carichi, serie e timer.
- **Struttura**: spazio, allineamento e linee sottili. Niente card annidate né etichette sopra i titoli.
- **Tocco**: almeno 48 px, azione principale in basso, una per schermata.
- **Movimento**: sotto i 200 ms e solo per i cambi di stato. Si annulla con `prefers-reduced-motion`.

## Pannello

Denso e calmo: il colore non riempie, segna. In Oggi una persona compare una volta sola, con tutto ciò che la riguarda, dalla cosa più urgente; i filtri servono a chi vuole sbrigare insieme tutte le risposte. Nei modelli ogni giorno elenca i suoi primi esercizi. Una fascia (`tone-rail`) dice di quale giorno o cliente si parla. Nell'editor ogni giorno ha lo stesso colore che il cliente vedrà nell'app, e lo mantiene di settimana in settimana. Nell'editor una striscia fissa porta a ogni giorno e indica dove finisce ciò che si aggiunge; una cella tratteggiata è vuota, anche se mostra un suggerimento.

## Sito promozionale

Bianco e nero, un solo blu. Il colore non decora: segna l'azione principale, la riga che hai appena scritto e le serie arrivate al coach. L'apertura ha un solo testo e due composizioni con schermate vere: da 1024 px il pannello del coach con il telefono davanti, su fondo della pagina; sotto, due telefoni inclinati su fondo scuro con luce blu. L'editor da provare viene subito dopo. Le sezioni scure sono due: "palestra di sera", con tre telefoni che escono dal bordo basso e la stessa luce blu dell'apertura, e quella finale. Chi arriva con clienti da un altro programma e chi si allena da solo hanno una sezione ciascuno, su grigio chiaro, con le loro schermate. L'unico altro colore lo sceglie chi visita, provando il proprio marchio. Nessun numero, cliente o giudizio inventato.

Il percorso si prova scorrendo dodici settimane: cambia solo ciò che parte. Carichi fermi e obiettivi sono ritagli veri del pannello, con una versione stretta per il telefono.

## Grafici

Una sola serie, nel colore corrente, con l'ultimo valore scritto in chiaro e una tabella equivalente per lettori di schermo (`LineChart`).

Aderenza: un solo colore, più pieno dove si è più vicini a ciò che era chiesto, con la cifra sempre scritta. Niente rosso: un allenamento saltato non è un errore.

Obiettivi: una barra dalla partenza al traguardo e una tacca dove si dovrebbe essere oggi; lo stato è sempre scritto. Segni sui video: gialli con contorno scuro, leggibili su qualunque immagine.

I token sono in `packages/ui/app/assets/css/tokens.css`.
