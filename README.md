# BUILDUP

Schede per personal trainer. Stato: fase 1, demo dell'app mobile. Vedi [PLAN.md](./PLAN.md), [DECISIONS.md](./DECISIONS.md) e [DESIGN.md](./DESIGN.md).

Servono Node 24 e pnpm 10.

```sh
pnpm install
pnpm dev:mobile                        # http://localhost:3100
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm test:e2e                          # richiede la build
```

APK di prova (servono Java 21 e Android SDK 37):

```sh
cd apps/mobile
pnpm cap:sync
cd android && ./gradlew assembleDebug  # app/build/outputs/apk/debug/app-debug.apk
```
