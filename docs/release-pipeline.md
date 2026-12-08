# Release Candidate Validation and Production Deployment Pipeline

> **Current status (Slice 4 / Issue #83):** Candidate validation (`release-candidate.sh`), serialized forward deployment (`deploy-release.sh`), automatic failure recovery (`recover-release.mjs`), and on-demand manual rollback (`rollback-release.sh` / `.github/workflows/rollback-production.yml`) are implemented and verified against a deterministic fake cloud boundary. **Production publishing and manual rollback remain disabled by default** via explicit activation controls (`ENABLE_PRODUCTION_TAG_DEPLOY` / `RELEASE_DEPLOY_ENABLED=true` and `ENABLE_PRODUCTION_ROLLBACK` / `RELEASE_ROLLBACK_ENABLED=true`) pending human-supervised cloud setup and live acceptance (Issue #85). Candidate validation runs on pushed tags without mutating production.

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
| `RELEASE_METADATA_BUCKET`             | Env var          | Valid non-placeholder GCS bucket name (separate from Firestore Game data)           | **Never**                |
| `RELEASE_METADATA_PREFIX`             | Env var (opt.)   | Object prefix in `RELEASE_METADATA_BUCKET` (default: `release-state`)               | **Never**                |
| `ENABLE_PRODUCTION_TAG_DEPLOY`        | Env var          | Explicit activation control (`true` to enable `deploy-production`; unset = off)     | **Never**                |
| `ENABLE_PRODUCTION_ROLLBACK`          | Env var          | Explicit activation control (`true` to enable `rollback-production`; unset = off)   | **Never**                |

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

## Operator Setup: OIDC, IAM Permissions, and Durable Metadata Storage

### 1. GitHub OIDC & Workload Identity Federation

Production deployment authenticates via `google-github-actions/auth@v2` (`token_format: access_token`, 900s lifetime) inside the `deploy-production` job only. The `validate-and-build` job never requests `id-token: write` and never receives cloud credentials.

Configure the Google Cloud Workload Identity Provider with strict attribute conditions:

- **Issuer URI:** `https://token.actions.githubusercontent.com`
- **Attribute condition:** Restrict trust to this repository, the `production` GitHub environment, and the authorized release/rollback workflows, e.g.:
  - `assertion.repository == '<owner>/<repo>'`
  - `assertion.environment == 'production'`
  - `assertion.job_workflow_ref.startsWith('<owner>/<repo>/.github/workflows/release-candidate.yml@') || (assertion.job_workflow_ref == '<owner>/<repo>/.github/workflows/rollback-production.yml@refs/heads/main' && assertion.ref == 'refs/heads/main')`
- **Long-lived keys prohibited:** Do not create JSON service account keys and do not set `FIREBASE_TOKEN`.

### 2. Restricted Service Account Permissions

Grant the deployment service account (`GCP_SERVICE_ACCOUNT`) only the permissions required for named-database Rules, Hosting, and durable release state:

| Scope                                                       | Required Permissions / Role                                                                                                                                                                                      | Explicitly Excluded                                                                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Firestore Security Rules                                    | `firebaserules.rulesets.create`, `firebaserules.rulesets.get`, `firebaserules.releases.create`, `firebaserules.releases.get`, `firebaserules.releases.update` (e.g., `roles/firebaserules.admin` or custom role) | No `datastore.entities.*` (Game / Mission Bank data), no Firestore index management |
| Firebase Hosting                                            | `firebasehosting.sites.get`, `firebasehosting.sites.update` (e.g., `roles/firebasehosting.admin` or custom role)                                                                                                 | No Functions, Storage (app bucket), or Auth admin roles                             |
| Durable Release Metadata Bucket (`RELEASE_METADATA_BUCKET`) | `roles/storage.objectUser` scoped strictly to `RELEASE_METADATA_BUCKET`                                                                                                                                          | No project-wide Storage Admin                                                       |

### 3. Durable Metadata Storage & Version Retention

- Create a dedicated GCS bucket (`RELEASE_METADATA_BUCKET`) separate from Firestore Game data and separate from the app's Firebase Storage bucket.
- Enable **Object Versioning** on `RELEASE_METADATA_BUCKET` so release metadata and per-operation progress records (`release-metadata.json`, `coordination.json`, `operations/<operationId>.json`) remain durable and auditable across workflow runs.
- **Version retention protection:** `release-metadata.json` maintains `protectedVersions.hostingVersions` and `protectedVersions.rulesets` covering the active release, previous successful release, and pre-mutation baseline. Do not configure automated cleanup that deletes Hosting versions or Rules rulesets listed in `protectedVersions`.

## Serialized Execution, State Capture & Bootstrap

- **FIFO exclusive serialization:** `deploy-production` intentionally does **not** use GitHub Actions `concurrency:` because GitHub's `concurrency` silently cancels/replaces older pending runs when more than two runs queue. Instead, `scripts/release/state-store.mjs` uses atomic GCS generation preconditions (`ifGenerationMatch`) on `coordination.json` to maintain an exclusive lock plus a FIFO queue. Active mutations are never interrupted, and queued requests are preserved in order. This coordination mechanism is shared by forward deployment, automatic recovery (Issue #82), and manual rollback (Issue #83).
- **Post-lock revalidation:** After acquiring exclusive access, `deploy-release.mjs` re-reads durable `release-metadata.json`, checks tag-to-commit immutability (`knownTags`), checks that no prior operation is unresolved (`in_progress`, `ambiguous`, `failed_partial`, `failed_verification`), inspects live Firebase Hosting and named-database Firestore Rules, stops on unexplained drift between recorded and live cloud state, and rejects ordinary releases `<=` the active identified release using numeric version comparison.
- **Bootstrap:** When prior release identity or live Hosting/Rules baselines are absent, `deploy-release.mjs` clearly reports the missing recovery components (`activeReleaseIdentity`, `hostingVersion`, `rulesetName`) before any mutation and never invents prior versions (`null`). The first verified deployment establishes a complete baseline for subsequent runs.
- **Scoped publication order:** Deploys Firestore Rules for `cloud.firestore/xmas-secret-mission` first, then uploads and releases the verified artifact to `FIREBASE_HOSTING_SITE`. Never deploys indexes or other Firebase services, never imports the Mission Bank, and never mutates Game data.

## Rules Propagation & Client Compatibility

> [!IMPORTANT]
> **Firestore Rules deployment and Firebase Hosting release are NOT atomic.**

- Updating a Firestore Rules release via the Firebase Rules API returns once the release pointer is updated, **not** once every edge node or open client connection has observed the new ruleset.
- Publication acknowledgement or an arbitrary fixed sleep is **not** proof of Rules propagation.
- All Firestore Rules changes **must remain backward-compatible** with the currently served Web App and already-open browser tabs during deployment and recovery windows so active Hosts and Players are not disrupted.

## Ambiguous Cloud Responses & Run Summaries

- Cloud mutation responses are classified explicitly as `succeeded`, `failed_before_mutation` (deterministic 4xx prior to mutation), or `ambiguous` (network error, timeout, HTTP 5xx, or unparseable body).
- An `ambiguous` response sets `mutationMayHaveOccurred: true` and never assumes no cloud mutation occurred. It does not advance `activeRelease` or `previousSuccessfulRelease`, records durable state in `operations/<operationId>.json` and `release-metadata.json`, and causes subsequent runs to stop for reconciliation until resolved.
- Every run writes a Markdown summary (`--summary-file` / `${GITHUB_STEP_SUMMARY}`) containing operation identity, targets, pre-mutation baseline, bootstrap coverage notice, stage-by-stage resource references, verification results, and actionable next steps.

## Automatic Deployment Recovery & Manual Takeover

> [!WARNING]
> **Automatic recovery is best-effort and is NOT guaranteed** if Google Cloud / Firebase APIs are unavailable, OIDC credentials expire mid-operation, or the GitHub Actions runner is interrupted. Operators must inspect durable state whenever recovery is not `verified`.

### Trigger Conditions & Execution Order

- **When triggered:** Any failure during Firestore Rules deployment, Firebase Hosting deployment, or post-publication public build-identity verification automatically invokes `scripts/release/recover-release.mjs` while still holding the exclusive production coordination lock (`coordination.json`). Pre-mutation rejections (validation, drift, downgrade, moved tag) do not mutate production and do not trigger recovery.
- **Inspect before restoring:** After any failure or timeout, recovery inspects actual live Hosting (`getLiveHostingRelease`) and named-database Firestore Rules (`getLiveRulesRelease`) before deciding what changed—covering ambiguous API responses that succeeded remotely despite a 5xx or timeout.
- **Compatibility-preserving restore order:** Recovery restores **Firebase Hosting FIRST** to the exact captured `baseline.hostingVersion`, then restores **Firestore Rules SECOND** to the exact captured `baseline.rulesetName` (without rebuilding an old commit or assuming the preceding Git tag was deployed).
- **Independent per-resource attempts:** Hosting and Rules recovery run independently with bounded retries and timeouts (`--recovery-max-attempts`, `--recovery-retry-delay-ms`, `--recovery-max-wait-ms`). A failure restoring Hosting never skips attempting Rules recovery.
- **Failed attempt stays failed:** Even when automatic recovery is completely verified, the deployment workflow exits non-zero and never advances `activeRelease`, `previousSuccessfulRelease`, `releaseHistory`, or `knownTags`.

### Interpreting Recovery Outcomes

| Outcome (`lastOperation.outcome`) | Per-Resource Recovery Statuses                                          | Blocks Next Release? | Meaning & Required Action                                                                                                                                  |
| --------------------------------- | ----------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `failed_recovered`                | Both `hosting` and `rules` are `verified` or `unchanged`                | No                   | Production is verified back to the exact pre-attempt baseline (including previous served identity if known). Fix the deployment failure and cut a new tag. |
| `recovery_failed`                 | At least one resource is `failed`                                       | **Yes**              | Automatic restore failed or live state still differs from baseline. Manual takeover required before next release.                                          |
| `recovery_unconfirmed`            | At least one resource is `unconfirmed` (none `failed`)                  | **Yes**              | Cloud API error, expired credentials, GCS persistence error, or public verification timeout prevented confirming restoration.                              |
| `recovery_incomplete`             | At least one mutated resource is `missing_baseline` (bootstrap/partial) | **Yes**              | Known baseline components were restored where possible; mutated components without a prior baseline were not guessed or deleted.                           |
| `in_progress` / `recovering`      | Runner interrupted before completion                                    | **Yes**              | Check `coordination.json` for an expired lease (`stale_lock`) and inspect `operations/<operationId>.json`.                                                 |

### Manual Takeover & Reconciliation Steps

When a run ends with `recovery_failed`, `recovery_unconfirmed`, `recovery_incomplete`, or an interrupted `in_progress` / `recovering` state:

1. **Inspect durable evidence (read-only):** Download `gs://<RELEASE_METADATA_BUCKET>/<prefix>/release-metadata.json` and the referenced `operations/<operationId>.json` to read the captured `baseline.hostingVersion`, `baseline.rulesetName`, and per-resource recovery findings.
2. **Inspect live cloud state:** Check the live Firebase Hosting release for `FIREBASE_HOSTING_SITE` and live Firestore Rules release `cloud.firestore/xmas-secret-mission` in `FIREBASE_PROJECT_ID`.
3. **Restore in compatibility-preserving order (if still mutated):**
   - **Hosting first:** Release the captured `baseline.hostingVersion` to `FIREBASE_HOSTING_SITE` (via Firebase Console or `POST /v1beta1/sites/<site>/releases?versionName=<baseline.hostingVersion>`), then verify `PRODUCTION_URL/release-identity.json`.
   - **Rules second:** Update `projects/<project>/releases/cloud.firestore/xmas-secret-mission` to point to `baseline.rulesetName` (via `PATCH /v1/projects/<project>/releases/cloud.firestore/xmas-secret-mission`).
   - **Never delete Game data or Mission Bank data**, and do not delete Hosting versions or Rulesets listed in `protectedVersions`.
4. **Reconcile durable metadata & lock:** Once live Hosting and Rules match `activeRelease` (or the intended post-bootstrap state), clear any stale active entry in `coordination.json` (if the runner was killed) and update `lastOperation.outcome` in `release-metadata.json` so subsequent releases can proceed.

## Manual Rollback (Previous Successful Release)

> [!WARNING]
> **Manual rollback does NOT reverse Firestore data writes.** Game state, Scores, Submissions, Accusations, Activity Log entries, and Mission Bank data are never modified, deleted, or restored by rollback.

### When to Use Manual Rollback

- Use [`.github/workflows/rollback-production.yml`](../.github/workflows/rollback-production.yml) (**Actions → Rollback Production Release → Run workflow** on `main`) when a verified production release passes deployment checks but exhibits a **functional bug** after publication and you need to return both the Web App and named-database Firestore Rules (`xmas-secret-mission`) to the immediately preceding verified release.
- **No arbitrary tag or branch picker:** The workflow accepts **no inputs** and enforces execution from the trusted default branch (`refs/heads/main`) against the configured `production` environment. It cannot be pointed at an arbitrary historical tag or untrusted code revision.
- **Activation control:** Production rollback remains disabled by default until `ENABLE_PRODUCTION_ROLLBACK` is set to `true` in the `production` GitHub environment after cloud setup and live acceptance (Issue #85).

### How Manual Rollback Executes

1. **Exclusive FIFO serialization:** Acquires the same GCS coordination lock (`coordination.json`) shared with forward deployment and automatic recovery. A queued rollback never overlaps or interrupts an active deployment or recovery, and always revalidates durable metadata and live cloud state after acquiring exclusive access.
2. **Target resolution & retention check (before mutation):** Reads `previousSuccessfulRelease` from `release-metadata.json` (failed deployment attempts never enter `previousSuccessfulRelease` or `releaseHistory`). Verifies live Hosting and Rules match `activeRelease` (stopping on drift) and verifies that both the target Hosting version (`status == FINALIZED`) and target Ruleset still exist in Firebase. If either retained version is missing or expired, rollback **stops before mutation** and never silently substitutes an older release.
3. **Baseline capture & compatibility-preserving restore:** Captures the current live Hosting and Rules versions as the pre-rollback baseline, then restores **Firebase Hosting FIRST** to the exact `previousSuccessfulRelease.hostingVersion` (without rebuilding or relabeling the bundle) and **Firestore Rules SECOND** to the exact `previousSuccessfulRelease.rulesetName`.
4. **Post-rollback verification:** Independently verifies the live Hosting version reference, live Firestore Rules ruleset reference, and public build identity (`PRODUCTION_URL/release-identity.json` matching the restored release's original `tag` and `commit`).
5. **Active-release & history semantics:**
   - Rollback is exempt from ordinary forward-version comparison and does not append a fake new forward release to `releaseHistory` or mutate `knownTags`.
   - Once verified, `activeRelease` is updated to the restored release (recording `restoredAt` and `restoredByOperationId`) and `previousSuccessfulRelease` moves to the verified release immediately preceding it in `releaseHistory` (or `null` if none, preventing bounce-back into the rolled-back release).
   - Subsequent ordinary forward deployments compare strictly against the **actual verified `activeRelease.tag`** (e.g., after rolling back `1.2.0 → 1.1.0`, a forward fix `1.1.1` or `1.2.1` is eligible and will record `1.1.0` as its `previousSuccessfulRelease`).

### Propagation Limits & Failed-Recovery Handling

- **Rules propagation is not instantaneous:** As with forward deployment, restoring Hosting and Rules is not an atomic transaction, and open browser tabs may take time to reload the restored Web App.
- **If rollback itself fails:** `rollback-release.mjs` automatically invokes `recover-release.mjs` in compatibility-preserving reverse order (**Firestore Rules FIRST**, then **Firebase Hosting SECOND**) to restore the captured pre-rollback baseline. Even if automatic recovery succeeds (`failed_recovered`), the rollback workflow exits non-zero and leaves `activeRelease`, `previousSuccessfulRelease`, and `releaseHistory` untouched.
- **If recovery during rollback fails or is unconfirmed (`recovery_failed` / `recovery_unconfirmed`):** Durable evidence is preserved in `operations/<operationId>.json` and `release-metadata.json`, and subsequent deploys and rollbacks stop until an operator follows the Manual Takeover & Reconciliation Steps above.

## Running Tests Locally

```bash
./scripts/release-candidate.test.sh
./scripts/release-deploy.test.sh
./scripts/release-recovery.test.sh
./scripts/release-rollback.test.sh
```
