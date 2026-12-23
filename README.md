# Voyago

A social riding and travel app: find people for motorcycle rides and group trips, starting in Bengaluru.

So far it does one thing end to end: signing up and logging in. See [progress](docs/DEVELOPMENT_PROGRESS.md) for what is next.

| Folder            | What it is                                                         |
| ----------------- | ------------------------------------------------------------------ |
| `apps/api`        | NestJS API with PostgreSQL (Prisma) and Redis                      |
| `apps/mobile`     | Expo app for iOS, Android and the browser                          |
| `packages/shared` | Validation rules and types that the API and the app both use       |
| `infra`           | Docker Compose for local PostgreSQL and Redis                      |
| `docs`            | [Architecture](docs/ARCHITECTURE.md), [API](docs/API.md), progress |

## Run it

You need Node 22.12 or newer, pnpm 10 (`corepack enable`) and Docker Desktop, running.

```sh
pnpm install
pnpm env:create      # writes apps/api/.env with random secrets
pnpm services:up     # PostgreSQL and Redis
pnpm db:migrate
```

Then, in two terminals:

```sh
pnpm dev:api         # http://localhost:3000, docs at /api/docs
pnpm dev:mobile      # http://localhost:8081, or scan the QR code with Expo Go
```

**Codes in development:** nothing is really emailed or texted. Each code is printed in the `dev:api` terminal, on a line that says `NOT SENT, development only`.

## Checks

```sh
pnpm build           # once, and again after changing packages/shared
pnpm typecheck
pnpm lint
pnpm test            # needs the services; uses its own voyago_test database
```

## Database

Change `apps/api/prisma/schema.prisma`, then run `pnpm --filter @voyago/api db:migrate:dev --name what_changed`. `pnpm --filter @voyago/api db:reset` erases the local database and reapplies every migration.

## Going live

Production refuses to start with the development senders, placeholder secrets, or http origins. Set these for the API: `NODE_ENV=production`, `EMAIL_PROVIDER=smtp` with `SMTP_URL`, and either `SMS_PROVIDER=twilio` with its three keys or `SMS_PROVIDER=none`, which hides phone sign-in. Set `TRUST_PROXY_HOPS` to match your load balancer, or every visitor will share one rate limit. App builds need `EXPO_PUBLIC_API_URL`. All settings are described in `apps/api/.env.example`.
