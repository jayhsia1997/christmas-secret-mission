## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical roles map 1:1 to tracker labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `CONTEXT.md` + `docs/adr/`. See `docs/agents/domain.md`.

## Quick commands

| Command                          | Purpose                                       |
| -------------------------------- | --------------------------------------------- |
| `pnpm install`                   | Install dependencies                          |
| `./scripts/install-git-hooks.sh` | One-time clone setup for `.githooks`          |
| `pnpm run format`                | Apply Prettier                                |
| `pnpm run format:check`          | CI format gate                                |
| `pnpm run typecheck`             | TypeScript project build check                |
| `pnpm run test`                  | Unit tests                                    |
| `pnpm run test:e2e`              | Browser tests on fixture data (Playwright)    |
| `pnpm run preview:fixture`       | Run the app on fixture data (no Firebase)     |
| `pnpm run lint`                  | Full-tree ESLint (not required for CI/agents) |
| `pnpm run build`                 | Typecheck + production static build           |

## Browser tests

- One-time: `pnpm exec playwright install chromium`.
- Tests drive the whole Web App (`vite --mode fixture`) through `src/fixtures/`, which replaces Firebase at the `AppServices` boundary (`src/app/services.ts`). Production (`src/main.tsx`) never imports `src/fixtures/`.
- Write tests against what a person sees (roles, labels, text); use the fixture controls for phases and command results.

## Format / hooks

- Prettier is the only formatter (ADR-0008).
- Commit hook formats staged files with Prettier and runs `eslint --fix` on staged TS/JS; remaining ESLint **errors** fail the commit; warnings do not.
- Push hook validates branch names via `scripts/check-branch-name.sh`.
- Emergency bypass: `git commit --no-verify` / `git push --no-verify`.

## Do NOT

- Treat full-tree `eslint` / `pnpm run lint` as a required agent step before PR (CI does not run it).
- Add Husky or lint-staged; use `.githooks` + `core.hooksPath`.
