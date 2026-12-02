# Secret Mission Christmas

Mobile-first static SPA for a one-shot Christmas party Game (Vite + React + TypeScript on Firebase Hosting).

## Setup

```bash
npm install
cp .env.example .env.local
# fill Firebase web app config values in .env.local
npm run dev
```

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Local Vite dev server |
| `npm run build` | Typecheck + production static build to `dist/` |
| `npm run preview` | Serve `dist/` locally |
| `npm test` | Unit tests (locale + Firebase env seams) |
| `npm run typecheck` | TypeScript project build check |

## Firebase Hosting

`firebase.json` publishes `dist/` as a SPA (all routes → `index.html`). Configure a Firebase project, then:

```bash
npm run build
firebase deploy --only hosting
```

Auth (Host Email Link / Player Anonymous) and Game play are not implemented in this shell ticket.

## Domain language

Product vocabulary lives in [`CONTEXT.md`](./CONTEXT.md). Architecture decisions are under [`docs/adr/`](./docs/adr/).
