# Design

Strumento di lavoro, non app motivazionale. L'energia sta nel colore, e ogni colore ha un compito.

| Colore | Significato | Token |
|---|---|---|
| Cobalto | Azione, selezione, ciò che resta da fare | `--action`, `--selected`, `--ui-primary` |
| Verde | Fatto, salvato | `--done`, `--done-field` |
| Giallo | Recupero in corso | `--rest`, `--rest-fill` |
| Rosso | Solo errori ed eliminazioni | `--ui-error` |

Il colore non è mai l'unico segnale: c'è sempre un testo o un'icona.

- **Neutri** quasi bianchi (`ash`), appena caldi. Il tema scuro ha valori propri: i pannelli si avvicinano schiarendosi.
- **Testo**: Hanken Grotesk, incluso nell'app. Cifre tabulari (`num`) per carichi, serie e timer.
- **Struttura**: spazio, allineamento e linee sottili. Niente card annidate né etichette sopra i titoli.
- **Testata piena** nelle schermate di inizio e fine: cobalto in Oggi, verde nel riepilogo.
- **Tocco**: almeno 48 px, azione principale in basso, una per schermata.
- **Movimento**: sotto i 200 ms e solo per i cambi di stato. Si annulla con `prefers-reduced-motion`.

I token sono in `packages/ui/app/assets/css/main.css`.
