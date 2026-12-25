# BUILDUP

Pannello web per personal trainer, app per i loro clienti e sito promozionale. Vedi [PLAN.md](./PLAN.md), [DECISIONS.md](./DECISIONS.md), [DESIGN.md](./DESIGN.md) e [STORE.md](./STORE.md).

Servono Node 24, pnpm 10 e PostgreSQL.

```sh
pnpm install
cp apps/web/.env.example apps/web/.env   # database e segreto
cd apps/web
node --env-file=.env scripts/migrate.ts
pnpm dev                                 # pannello e API: http://localhost:3000
node scripts/seed.ts                     # facoltativo, a server acceso: dati inventati
```

Il seed crea `coach@example.test` e `cliente1..4@example.test`, password `dimostrazione`.

App nel browser: `pnpm dev:mobile`, poi http://localhost:3100. Per collegarla al server locale avvialo con `NUXT_MOBILE_ORIGINS=http://localhost:3100`.

## Sito promozionale

`pnpm dev:site`, poi http://localhost:3300. È statico: `pnpm --filter @buildup/site build` lo scrive in `apps/site/.output/public`, da caricare su qualsiasi hosting. Variabili lette in compilazione:

| Variabile | Cosa cambia |
|---|---|
| `NUXT_PUBLIC_SITE_URL` | Indirizzo del sito, per anteprime e sitemap |
| `NUXT_PUBLIC_APP_URL` | Indirizzo del pannello, dove portano i pulsanti |
| `NUXT_PUBLIC_PRICE` | Es. `29 € al mese`. Vuota finché il prezzo non è deciso |
| `NUXT_PUBLIC_COMPANY_NAME`, `_ADDRESS`, `_EMAIL` | Titolare nell'informativa. Senza, la pagina si dichiara bozza e non viene indicizzata |

Le inserzioni sono in `apps/site/inserzioni` e si rigenerano con `node scripts/ads.mjs`. Per misurarle aggiungi al link `?utm_source=...&utm_campaign=...`: la campagna finisce nella colonna `organization.source`.

## Controlli

```sh
pnpm lint && pnpm typecheck && pnpm build
pnpm test       # richiede la build e un database che finisce in _test: TEST_DATABASE_URL; TEST_S3_ENDPOINT per foto e video
pnpm test:e2e   # richiede la build e E2E_DATABASE_URL
```

I test svuotano i propri database: non usare quello vero.

## Server

`pnpm --filter web build`, poi `node apps/web/.output/server/index.mjs` con le variabili di `.env.example`. Davanti serve un proxy HTTPS che sovrascriva `x-forwarded-for`. `GET /api/health` risponde solo se risponde anche il database. Gli errori escono come righe JSON, senza valori personali. Email: imposta `NUXT_SMTP_URL` e `NUXT_SMTP_FROM`, altrimenti recupero password e verifica dell'indirizzo restano spenti. Il bucket S3 deve ammettere PUT da `https://localhost`, `capacitor://localhost` e dal dominio del pannello.

## APK

Servono Java 21 e Android SDK 37.

```sh
cd apps/mobile
NUXT_PUBLIC_API_URL=https://... pnpm build   # senza, l'app chiede l'indirizzo
npx cap sync android
cd android && ./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
```

## Messa online

`render.yaml` descrive database, server e sito su Render, a Francoforte. Dal pannello di Render: New, Blueprint, scegli il repository e il branch. Le voci lasciate vuote (email, archivio, Stripe) spengono solo la loro funzione.

Le migrazioni partono a ogni avvio. L'utente del database deve poter creare ruoli, perché l'isolamento tra coach usa `buildup_app`: se non può, l'avvio si ferma con "permission denied to create role".

Con un dominio proprio imposta `NUXT_PUBLIC_URL` (server) e `NUXT_PUBLIC_SITE_URL` e `NUXT_PUBLIC_APP_URL` (sito), poi ricompila l'APK con `NUXT_PUBLIC_API_URL`.
