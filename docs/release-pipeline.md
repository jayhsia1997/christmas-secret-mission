# Release Candidate Validation and Artifact Pipeline

> **Current status (Slice 1 / Issue #80):** This pipeline validates tagged release candidates and builds a verifiable, revision-bound production artifact. **Production deployment is not activated** by this slice; no workflow or script in this slice mutates Firebase Hosting, Firestore Rules, or Game data.

## Tag Policy & Immutability

- **Accepted format:** Canonical numeric `MAJOR.MINOR.PATCH` (`^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$`), such as `1.2.3` or `0.10.0`.
- **Rejected forms:** `v` prefixes (`v1.2.3`), leading zeroes (`01.2.3`), prerelease suffixes (`1.2.3-rc.1`), build metadata (`1.2.3+meta`), and malformed strings.
- **Comparison semantics:** Components are compared numerically (`1.10.0 > 1.2.0`), never lexicographically.
- **Branch pushes:** Pushing to `main` or any branch runs [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) only and never publishes.
- **Ancestry & exact revision:** Every tag is dereferenced to its underlying commit (`refs/tags/<tag>^{commit}`), checked with `git merge-base --is-ancestor` against current `origin/main`, and checked out in isolation so all gates and the production build execute on that exact commit.
- **Conflicting recorded tag identity:** If durable release metadata already maps `<tag>` to a different commit SHA, validation fails immediately before running gates.

### Required GitHub Immutable-Tag Protection

Before enabling live production deployment (Issues #81–#85), configure a **GitHub Repository Tag Ruleset** in **Settings → Rules → Rulesets**:

- **Target tags:** All tags (`~ALL`) or release tags matching `[0-9]*.[0-9]*.[0-9]*`.
- **Rules:** Enable **Restrict updates** and **Restrict deletions** (no force-pushing or deleting pushed release tags).
- **Enforcement status:** `Active`.

## Explicit Production Input Contract

All production target identifiers, public Firebase Web configuration, and OIDC identity parameters must be explicitly configured in the GitHub `production` environment. The validator (`scripts/release/validate-production-contract.mjs`) rejects missing, blank, conflicting, or placeholder/local-default values (including `demo-christmas-secret-mission`, `example`, and `localhost`).

| Variable                              | Kind             | Required Format / Rule                                                              | Passed to Browser Build? |
| ------------------------------------- | ---------------- | ----------------------------------------------------------------------------------- | ------------------------ |
| `FIREBASE_PROJECT_ID`                 | Env var          | Valid GCP project ID (`^[a-z][a-z0-9-]{4,28}[a-z0-9]$`)                             | No                       |
| `FIREBASE_HOSTING_SITE`               | Env var          | Valid Firebase Hosting site ID                                                      | No                       |
| `PRODUCTION_URL`                      | Env var          | Origin-only `https://` URL (no path/query/hash)                                     | No                       |
| `FIREBASE_FIRESTORE_DATABASE_ID`      | Env var          | Must equal `xmas-secret-mission` and match `firebase.json`                          | No                       |
| `GCP_WORKLOAD_IDENTITY_PROVIDER`      | Env var / Secret | `projects/<num>/locations/global/workloadIdentityPools/<pool>/providers/<provider>` | **Never**                |
| `GCP_SERVICE_ACCOUNT`                 | Env var / Secret | `*@*.iam.gserviceaccount.com`                                                       | **Never**                |
| `VITE_FIREBASE_API_KEY`               | Env var          | Non-empty Firebase Web API key                                                      | Yes (public)             |
| `VITE_FIREBASE_AUTH_DOMAIN`           | Env var          | Non-empty Firebase Auth domain                                                      | Yes (public)             |
| `VITE_FIREBASE_PROJECT_ID`            | Env var          | Must equal `FIREBASE_PROJECT_ID`                                                    | Yes (public)             |
| `VITE_FIREBASE_STORAGE_BUCKET`        | Env var          | Non-empty Firebase Storage bucket                                                   | Yes (public)             |
| `VITE_FIREBASE_MESSAGING_SENDER_ID`   | Env var          | Non-empty sender ID                                                                 | Yes (public)             |
| `VITE_FIREBASE_APP_ID`                | Env var          | Non-empty Firebase Web App ID                                                       | Yes (public)             |
| `VITE_FIREBASE_FIRESTORE_DATABASE_ID` | Env var          | Must equal `FIREBASE_FIRESTORE_DATABASE_ID` (`xmas-secret-mission`)                 | Yes (public)             |

- Legacy `FIREBASE_TOKEN` is explicitly prohibited.
- During `RELEASE_BUILD=1`, Vite disables local `.env` / `.env.local` fallback (`envDir: "src/fixtures"`) so builds cannot silently inherit local developer values.

## Durable Release Metadata Contract

Subsequent deployment and rollback slices (Issues #81–#83) persist release metadata outside Firestore Game data using `schemaVersion: 1`:

```json
{
  "schemaVersion": 1,
  "knownTags": {
    "1.2.3": "0123456789abcdef0123456789abcdef01234567"
  },
  "activeRelease": {
    "tag": "1.2.3",
    "commit": "0123456789abcdef0123456789abcdef01234567",
    "hostingVersion": "sites/<site>/versions/<id>",
    "rulesetName": "projects/<project>/rulesets/<id>"
  },
  "previousSuccessfulRelease": null,
  "lastOperation": {
    "type": "deploy",
    "outcome": "verified"
  }
}
```

In this slice, `validate-production-contract.mjs` validates the schema and enforces `knownTags[tag] === commit` whenever `--metadata-file` is provided.

## Required Gates & Pinned Tooling

Toolchain versions are pinned in [`scripts/release/toolchain.env`](../scripts/release/toolchain.env) (`NODE_VERSION=22`, `FIREBASE_TOOLS_VERSION=15.38.1`, `EXPECTED_FIRESTORE_DATABASE_ID=xmas-secret-mission`), and dependencies are always installed with `pnpm install --frozen-lockfile`.

`scripts/release/release-candidate.sh` runs all required gates on the exact tagged commit before packaging an artifact:

1. Format check (`pnpm run format:check`)
2. Type check (`pnpm run typecheck`)
3. Unit tests (`pnpm run test`)
4. Black-box script tests (`for test in scripts/*.test.sh; do "$test"; done`)
5. Fixture browser tests (`pnpm run test:e2e`)
6. Firebase Emulator integration tests (`pnpm run test:firebase`)
7. Sanitized production build (`RELEASE_BUILD=1 RELEASE_TAG=<tag> RELEASE_COMMIT=<sha> pnpm run build`)

Any gate failure aborts the run, removes any partial artifact directory, writes a failure summary, and exits non-zero.

## Revision-Bound Artifact & Identity Verification

A passing candidate produces a packaged directory (`release-artifact/`, uploaded in GitHub Actions as `release-artifact-<tag>-<short-sha>`):

- `dist/index.html` — contains injected `<meta name="app-release-tag" content="<tag>" />` and `<meta name="app-release-commit" content="<commit>" />`.
- `dist/assets/index-*.js` — embeds `APP_RELEASE_IDENTITY` (`window.__APP_RELEASE_IDENTITY__`) with exact `tag` and `commit`.
- `dist/release-identity.json` — JSON document containing `schemaVersion`, `tag`, `commit`, `entryScript`, and `indexHtmlSha256`.
- `firestore.rules` and `firebase.json` — copied from the exact tagged revision for downstream Rules/Hosting deployment.
- `release-artifact-manifest.json` — target metadata and SHA-256 checksums for every packaged file.

### Credential Isolation

- Before running `pnpm run build`, `release-candidate.sh` strips `GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_OAUTH_ACCESS_TOKEN`, `FIREBASE_TOKEN`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `GITHUB_TOKEN`, and `ACTIONS_ID_TOKEN_REQUEST_TOKEN` from the build subprocess environment.
- `scripts/release/verify-artifact-identity.mjs` scans every file in `dist/` to ensure none of those credential values or private key markers entered the client bundle.
- Validation scripts and summaries never log raw credential or OIDC values.

### Defeating SPA Fallback During Verification

Because `firebase.json` rewrites `**` to `/index.html`, requesting a missing `/release-identity.json` returns `200 OK` with `text/html`. `verify-artifact-identity.mjs --http-base-url <url>` prevents false positives by requiring:

1. `GET /release-identity.json` returns `200` with `Content-Type: application/json` and valid JSON matching `tag` and `commit`.
2. `GET /` (`index.html`) contains matching `<meta name="app-release-tag">` and `<meta name="app-release-commit">` tags, references `entryScript`, and matches `indexHtmlSha256`.

## Running Tests Locally

```bash
./scripts/release-candidate.test.sh
```
