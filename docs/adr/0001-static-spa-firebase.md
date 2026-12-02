# Static React SPA with Firebase (no app server)

For a one-shot Dec 13 party Game with a short build window, we use a Vite + React + TypeScript static SPA (no app server) with Firestore as the system of record and Firebase Hosting for delivery. Realtime Host Live Dashboard and Player screens subscribe to Firestore. Firebase Auth is Kahoot-style: Host Email Link, Player Anonymous (see ADR-0003). Document shape and Security Rules must assume the browser is hostile.

## Considered Options

- Next.js + Supabase (server or RLS-backed)
- React + Firebase / Firestore, static hosting only ← **chosen**
- Single Node server + SQLite on Render

## Consequences

- All authorization must be enforced in Firestore Security Rules (and careful document shape). Client code cannot be trusted to hide holder mappings or Score writes.
- Auth UIDs come from Host Email Link + Player Anonymous (ADR-0003); rules key off those UIDs.
- No server-side job runner: timers, assignment, and scoring run in clients under rules that restrict which fields each actor may write.
