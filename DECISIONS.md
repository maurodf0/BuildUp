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
