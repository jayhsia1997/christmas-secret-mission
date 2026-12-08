# Secret Mission Christmas

Mobile-first static SPA for a one-shot Christmas party Game (Vite + React + TypeScript on Firebase Hosting).

## Setup

```bash
pnpm install
./scripts/install-git-hooks.sh
cp .env.example .env.local
# fill Firebase web app config values in .env.local
pnpm dev
```

## Scripts

| Script                     | Purpose                                                               |
| -------------------------- | --------------------------------------------------------------------- |
| `pnpm dev`                 | Local Vite dev server                                                 |
| `pnpm preview:fixture`     | Real Web App shell on in-memory fixture data (no Firebase)            |
| `pnpm build`               | Typecheck + production static build to `dist/`                        |
| `pnpm preview`             | Serve `dist/` locally                                                 |
| `pnpm format`              | Apply Prettier                                                        |
| `pnpm format:check`        | Check Prettier formatting (CI gate)                                   |
| `pnpm lint`                | Full-tree ESLint (optional locally; not a CI gate)                    |
| `pnpm test`                | Unit tests (domain commands, locale, CSV mapping)                     |
| `pnpm test:e2e`            | Browser journeys on fixture data (Playwright; Chromium)               |
| `pnpm typecheck`           | TypeScript project build check                                        |
| `pnpm import:mission-bank` | Idempotent CSV → Firestore Mission Bank import (Admin SDK; see below) |

Fixture preview and design review notes: [`docs/design/prototype-review.md`](./docs/design/prototype-review.md). Stitch HTML baseline: [`docs/design/stitch/`](./docs/design/stitch/). One-time Playwright browser install: `pnpm exec playwright install chromium`.

After clone, run `./scripts/install-git-hooks.sh` once so commits format staged files (Prettier + `eslint --fix`) and pushes validate branch names. See [ADR-0008](./docs/adr/0008-prettier-is-the-formatter.md).

### Mission Bank import

Requires Application Default Credentials (or `GOOGLE_APPLICATION_CREDENTIALS` pointing at a service account JSON) and:

```bash
export FIRESTORE_DATABASE_ID=xmas-secret-mission
export GCLOUD_PROJECT=christmas-secret-mission
# needs Application Default Credentials with Firestore write access:
#   gcloud auth application-default login
pnpm import:mission-bank
```

Re-running merges the same Mission ids (safe to repeat after CSV edits).

## Firebase Hosting

`firebase.json` publishes `dist/` as a SPA (all routes → `index.html`) to site `christmas-secret-mission`. The project is already selected in `.firebaserc`:

```bash
pnpm build
firebase deploy --only hosting --project christmas-secret-mission
```

Host Email Link sign-in, Game create/Setup Prizes, Game Code/QR, Lobby, and Start Game are under `/host`. Players join at `/player` (or `/player?code=…`) with Anonymous Auth, nickname, and preset avatar; after start they see their Missions and the Mission Catalog. Deploy Firestore rules with `firebase deploy --only firestore:rules` after configuring the Firebase project. Enable Anonymous Auth in the Firebase console. Import the Mission Bank before the party (`pnpm import:mission-bank`).

Push a numeric tag such as `1.2.3` (no `v`) for a commit already on `main` to deploy Rules and Hosting through GitHub Actions. The workflow uses the `production` Web config variables and one Firebase service account JSON secret, following the personal website project's approach. See [deployment setup and publishing](./docs/release-pipeline.md).

## Domain language

Product vocabulary lives in [`CONTEXT.md`](./CONTEXT.md). Architecture decisions are under [`docs/adr/`](./docs/adr/).
