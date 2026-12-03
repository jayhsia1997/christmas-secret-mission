# Prettier is the formatter

This SPA had no project-owned formatter; oxlint is a linter, not a formatter. Prettier is the only frontend formatter for configured file types. Commit-time enforcement uses `.githooks` via `core.hooksPath`, not Husky or lint-staged. Staged script files also run `eslint --fix`; remaining ESLint **errors** fail the commit; warnings do not. `eslint-config-prettier` disables stylistic ESLint rules that conflict with Prettier. Shared Prettier options with sibling Newlife frontends: double quotes, semicolons, `trailingComma: "es5"`, `arrowParens: "always"`, `printWidth: 120`. oxlint is removed in favor of ESLint so agents and hooks share one lint stack.

TypeScript 7 does not yet expose a stable compiler API for typescript-eslint, so the repo follows the side-by-side install: `typescript` is aliased to `@typescript/typescript6` (API + `tsc6`), and `@typescript/native` is aliased to `typescript@7` (`tsc`). Build/typecheck keep using `tsc` from the native package.

## Considered Options

- **Keep oxlint + add Prettier only** — would leave two lint tools and weaken parity with the org format-on-commit story.
- **Biome** — would replace both formatting and linting; larger migration than needed.
- **Husky + lint-staged** — conflicts with the `.githooks` / `core.hooksPath` convention.

## Consequences

- `pnpm run format` / `pnpm run format:check`; CI runs format check, typecheck, tests, and script tests.
- Clone once: `./scripts/install-git-hooks.sh`. Emergency: `git commit --no-verify`.
