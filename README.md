# BUILDUP

Pannello web per personal trainer e app per i loro clienti. Vedi [PLAN.md](./PLAN.md), [DECISIONS.md](./DECISIONS.md), [DESIGN.md](./DESIGN.md) e [STORE.md](./STORE.md).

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

## Controlli

```sh
pnpm lint && pnpm typecheck && pnpm build
pnpm test       # richiede la build e un database che finisce in _test: TEST_DATABASE_URL
pnpm test:e2e   # richiede la build e E2E_DATABASE_URL
```

I test svuotano i propri database: non usare quello vero.

## Server

`pnpm --filter web build`, poi `node apps/web/.output/server/index.mjs` con le variabili di `.env.example`. Davanti serve un proxy HTTPS che sovrascriva `x-forwarded-for`. `GET /api/health` risponde solo se risponde anche il database. Gli errori escono come righe JSON, senza valori personali. Il bucket S3 deve ammettere PUT da `https://localhost`, `capacitor://localhost` e dal dominio del pannello.

## APK

Servono Java 21 e Android SDK 37.

```sh
cd apps/mobile
NUXT_PUBLIC_API_URL=https://... pnpm build   # senza, l'app chiede l'indirizzo
npx cap sync android
cd android && ./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
```
