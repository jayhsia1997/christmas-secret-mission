# Secret Mission Christmas

Mobile-first static SPA for a one-shot Christmas party Game (Vite + React + TypeScript on Firebase Hosting).

## Setup

```bash
pnpm install
cp .env.example .env.local
# fill Firebase web app config values in .env.local
pnpm dev
```

## Scripts

| Script           | Purpose                                        |
| ---------------- | ---------------------------------------------- |
| `pnpm dev`       | Local Vite dev server                          |
| `pnpm build`     | Typecheck + production static build to `dist/` |
| `pnpm preview`   | Serve `dist/` locally                          |
| `pnpm test`      | Unit tests (locale + Firebase env seams)       |
| `pnpm typecheck` | TypeScript project build check                 |

## Firebase Hosting

`firebase.json` publishes `dist/` as a SPA (all routes → `index.html`). Configure a Firebase project, then:

```bash
pnpm build
firebase deploy --only hosting
```

Host Email Link sign-in, Game create/Setup Prizes, Game Code/QR, and Lobby are under `/host`. Players join at `/player` (or `/player?code=…`) with Anonymous Auth, nickname, and preset avatar; Host can kick or re-issue access from Lobby. Deploy Firestore rules with `firebase deploy --only firestore:rules` after configuring the Firebase project. Enable Anonymous Auth in the Firebase console.

## Domain language

Product vocabulary lives in [`CONTEXT.md`](./CONTEXT.md). Architecture decisions are under [`docs/adr/`](./docs/adr/).
