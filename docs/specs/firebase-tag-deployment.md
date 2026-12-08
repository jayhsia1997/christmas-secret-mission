# [Spec] Simple tag-triggered Firebase deployment

## Problem Statement

The previous release implementation requires Workload Identity Federation, a GCS metadata bucket, custom release coordination, and rollback orchestration. The maintainer has rejected that complexity and explicitly requested that the deployment be rebuilt using the existing personal website project as the reference.

## Solution

Follow the `jayhsia1997` project: a GitHub Actions tag workflow builds the website and uses the official Firebase Hosting deploy Action with a Firebase service account JSON secret. Retain pnpm, existing production Firebase Web configuration, numeric tags without a `v`, and deployment of the named database's Firestore Rules before Hosting.

This revision supersedes the earlier WIF/GCS/recovery design and its operational prerequisites. The maintainer has confirmed that the Firebase project already has billing linked; this workflow does not add a billable metadata service or require a new billing setup.

## User Stories

1. As a maintainer, I want to push a numeric version tag, so that I can deliberately publish the Web App.
2. As a maintainer, I want deployment to follow the working personal website project, so that setup is familiar and small.
3. As a maintainer, I want tags without a v prefix, so that the agreed version naming remains consistent.
4. As a maintainer, I want only commits already merged into main to publish, so that unmerged work does not reach production.
5. As a maintainer, I want the tagged revision built with pnpm and its lockfile, so that the published code is reproducible.
6. As a maintainer, I want to reuse the configured production Web App values, so that I do not enter them again.
7. As a maintainer, I want one Firebase service account JSON secret, so that no WIF provider or GCS metadata bucket is required.
8. As a maintainer, I want Rules published before the website, so that the new website follows its authorization policy update.
9. As a maintainer, I want main merges to keep running CI without publishing, so that release timing stays explicit.
10. As a maintainer, I want deployment failures visible in Actions, so that I can fix and rerun them.
11. As a maintainer, I want the temporary credential file removed after a run, so that the key is not retained in build output.
12. As a Host or Player, I want existing Game data preserved, so that publication does not reset the Game or Mission Bank.

## Implementation Decisions

- Replace the custom candidate/deploy/rollback workflows with one tag-triggered workflow based on the reference project's official Firebase Hosting Action and service account secret.
- Accept canonical numeric MAJOR.MINOR.PATCH tags and require ancestry in remote main. Build the checked-out tag revision.
- Use the existing production environment and seven public Firebase Web App variables. Use one production secret named FIREBASE_SERVICE_ACCOUNT_CHRISTMAS_SECRET_MISSION for the complete deployment service account JSON.
- The deployment account belongs to christmas-secret-mission and needs Hosting and Firebase Rules deployment permissions. No WIF trust configuration or metadata bucket is required.
- Keep pnpm frozen-lockfile installation and Node 22. Existing PR/main CI continues separately; the tag workflow runs the production build and publication rather than the former release-candidate test suite.
- Publish Rules through the Firebase CLI to database xmas-secret-mission, followed by the official Hosting Action to site christmas-secret-mission on its live channel. The website origin is https://xmas.jayhsia.com.
- Store the Rules credential file only in temporary runner storage after the build and clean it on both success and failure. Do not supply cloud credentials to Vite.
- Use standard GitHub concurrency to avoid overlapping deployments without cancelling an active run. Multiple pending tags may replace an older pending run; durable FIFO preservation is no longer a requirement. Operators should publish one tag at a time.
- Remove the GCS store, custom coordination, packaged release manifests, runtime/build identity injection, recovery and rollback implementations, and their dedicated tests.
- Retain the existing fixture preview isolation and Game functionality. Add explicit Firebase project/site configuration for normal local CLI use.
- There are no activation flags, automatic recovery, version ordering against production, or post-publication identity probes. An eligible pushed tag deploys once the workflow and secret are configured.
- Rules and Hosting are separate publications. A Hosting failure can leave updated Rules online; compatible Rules and manual failure handling remain required. No Game or Mission Bank data is imported, changed, or restored by deployment.

## Testing Decisions

- Verify the workflow's externally observable tag validation and main ancestry, including invalid tags and unmerged revisions.
- Exercise missing/invalid/wrong-project credential handling, exact scoped Rules CLI invocation, file permissions, and cleanup at the workflow command boundary with a stub CLI. Do not use real credentials or cloud mutations in these tests.
- Run existing format, type, unit, script, production build, and fixture browser checks. Keep Firebase Emulator integration testing available separately.
- Confirm the seven production variables are present and the service account secret exists by name; never read or print its secret value.
- A successful live tag run remains the acceptance evidence for actual IAM permissions and deployment. DNS/HTTPS readiness and Host Email Link domain authorization are verified separately.

## Out of Scope

- WIF/OIDC setup, GCS metadata storage, custom queueing, guaranteed preservation of pending releases, and activation switches.
- Automated recovery, combined manual rollback, arbitrary historical version selection, and runtime release-identity verification.
- Database migrations, backups, Game data resets, Mission Bank imports, and changes to gameplay.
- Changing the reference repository or reusing its deployment key across Firebase projects.

## Further Notes

The source reference deploys Hosting only. This project additionally publishes Firestore Rules using the same secret because combined website/Rules publication was explicitly requested earlier. The remaining operator prerequisite is a correctly authorized Firebase deployment service account JSON saved as the production secret. No cloud resources are provisioned or live releases triggered merely by implementing this replacement.
