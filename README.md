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

Auth (Host Email Link / Player Anonymous) and Game play are not implemented in this shell ticket.

## Domain language

Product vocabulary lives in [`CONTEXT.md`](./CONTEXT.md). Architecture decisions are under [`docs/adr/`](./docs/adr/).
