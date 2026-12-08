# Firebase tag deployment

This pipeline follows the existing `jayhsia1997` project's approach: build the tagged revision and publish to Firebase Hosting using `FirebaseExtended/action-hosting-deploy@v0` with a Firebase service account stored in GitHub Secrets.

It replaces the earlier custom release orchestrator. There is no WIF provider, GCS metadata bucket, custom queue, release manifest, automatic recovery, or manual rollback workflow.

## Release flow

1. Push a numeric tag such as `1.2.3`, without a `v` prefix, for a commit already merged into `main`.
2. GitHub Actions checks the tag format and `main` ancestry, installs dependencies with the pnpm lockfile, and runs the production build on that revision.
3. The Firebase CLI deploys Firestore Rules to the configured `xmas-secret-mission` database.
4. The official Firebase Hosting Action deploys `dist/` to the `live` channel of site `christmas-secret-mission`.

PR and `main` CI continue running the existing checks and fixture browser tests. The tag workflow runs the build and deployment; it does not rerun the old release-candidate gate suite. A `main` push does not deploy.

GitHub Actions concurrency prevents overlapping deployment runs and does not cancel an active run. Standard GitHub concurrency can replace an older pending run when several tags are pushed quickly; this is not the previous durable FIFO queue. Push the next release after the current deployment completes.

## One-time GitHub setup

Use the existing `production` environment with these public Firebase Web App variables:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID=christmas-secret-mission`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_FIRESTORE_DATABASE_ID=xmas-secret-mission`

These variables have already been configured for this project. Keep `VITE_FIREBASE_AUTH_DOMAIN` as the value in the Firebase Web App SDK configuration; using a custom website domain does not require changing it.

Add one environment secret:

**`FIREBASE_SERVICE_ACCOUNT_CHRISTMAS_SECRET_MISSION`** — the complete JSON key for a deployment service account in project `christmas-secret-mission`.

The account needs Firebase Hosting deployment permissions and Firebase Rules deployment permissions. A Hosting-only account created by the Firebase GitHub setup wizard must also receive the Firebase Rules permissions before this combined workflow can succeed. Use a dedicated deployment account, with `roles/firebasehosting.admin` and `roles/firebaserules.admin` as the service roles, plus any project/service discovery permissions required by the Firebase CLI. Verify the actual account permissions during setup. Do not use the personal website project's key.

Firebase's `firebase init hosting:github` wizard can establish the Hosting service account and GitHub secret, as described in the official integration guide. It may generate workflow files: preserve this repository's tag-only workflow and its named-database configuration rather than accepting a replacement merge/PR workflow. Alternatively, configure a dedicated deployment account and upload its JSON key directly as the environment secret.

The Rules step writes the key only to a temporary runner file after the build, uses Application Default Credentials, and removes the file even on failure. The Hosting Action receives the same GitHub Secret. Never commit a JSON key, put it in a `VITE_` variable, or paste it into an issue.

The previous `ENABLE_PRODUCTION_TAG_DEPLOY`, `ENABLE_PRODUCTION_ROLLBACK`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `RELEASE_METADATA_BUCKET`, and `RELEASE_METADATA_PREFIX` settings are not used. There is no deployment activation switch: pushing an eligible tag after the workflow and secret are ready publishes it.

## Publish

After merging the workflow to `main` and adding the secret, choose a new unused version:

```bash
git switch main
git pull --ff-only
git tag 1.0.0
git push origin 1.0.0
```

Use `1.0.0` only if it is unused. Do not move an existing release tag. Check **Actions → Deploy to Firebase on Tag Push** for the result. Confirm the site at `https://xmas.jayhsia.com`; DNS and certificate readiness are separate from upload success.

## Local deployment

Local Firebase CLI login is sufficient for a manual deploy. The checked-in Firebase configuration already selects the project, Hosting site, SPA rewrite, and named Firestore database; do not rerun `firebase init hosting` to publish.

```bash
pnpm run build
firebase deploy --only firestore:rules,hosting --project christmas-secret-mission
```

## Failures and scope

Rules are published before Hosting. If Rules fail, Hosting is skipped. If Hosting fails after Rules succeed, the updated Rules remain online. Inspect the Actions logs, fix the cause, and rerun the failed run or publish a new tag. There is no automatic restoration, downgrade rejection, or public build-identity probe. Rules changes must remain compatible with the current website and already-open clients.

The workflow never imports the Mission Bank or modifies Game data. Mission Bank import and Authentication provider/domain setup remain separate operations. Firebase service account authentication does not require WIF or a metadata bucket, and this workflow provisions no GCS resources. Existing Firebase usage and quota/billing rules still apply.

A manual Hosting rollback is available in the Firebase Console, but it does not restore Rules or data. This pipeline provides no combined rollback action.

## Validation

Run formatting, type checks, unit tests, existing script tests, production build, and fixture browser tests for the change. Validate tag acceptance/rejection and `main` ancestry at the workflow boundary, and test the credential/deployment step with fake credentials and a stub CLI without contacting Firebase.

A real tag run with the configured service account is still required to establish live deployment evidence. Passing local checks does not prove cloud permissions or custom-domain readiness.

## References

- Reference workflow: `jayhsia1997/.github/workflows/firebase-hosting.yml`.
- [Firebase Hosting GitHub integration](https://firebase.google.com/docs/hosting/github-integration)
- [Official Hosting deploy Action](https://github.com/FirebaseExtended/action-hosting-deploy)
- [Firebase CLI](https://firebase.google.com/docs/cli)
