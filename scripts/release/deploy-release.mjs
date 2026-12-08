#!/usr/bin/env node
/**
 * Serialized forward deployment orchestrator for Firebase Rules (named database)
 * and Firebase Hosting, with durable pre-mutation state capture, post-lock
 * revalidation, bootstrap reporting, ambiguous cloud response modeling, and
 * bounded public build-identity verification.
 *
 * Production mutation is gated by explicit activation control (RELEASE_DEPLOY_ENABLED=true).
 * Never prints or persists cloud credentials or OAuth tokens.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CANONICAL_TAG_RE,
  compareCanonicalTags,
  EXPECTED_DATABASE_ID,
  FULL_COMMIT_SHA_RE,
  isPlaceholderValue,
} from "./constants.mjs";
import { createFirebaseCloudClient } from "./firebase-cloud.mjs";
import { runAutomaticRecovery } from "./recover-release.mjs";
import { createStateStore } from "./state-store.mjs";
import { verifyArtifactDir, verifyHttpEndpointWithRetries } from "./verify-artifact-identity.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GCS_BUCKET_RE = /^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/;
const UNRESOLVED_OUTCOMES = new Set([
  "in_progress",
  "recovering",
  "ambiguous",
  "failed_partial",
  "failed_verification",
  "recovery_failed",
  "recovery_unconfirmed",
  "recovery_incomplete",
]);

function parseArgs(argv) {
  const args = {
    remote: "origin",
    skipFetch: false,
    pollIntervalMs: 2000,
    lockWaitTimeoutMs: 300000,
    leaseDurationMs: 900000,
    verifyMaxAttempts: 12,
    verifyRetryDelayMs: 5000,
    verifyRequestTimeoutMs: 10000,
    verifyMaxWaitMs: 90000,
    cloudRequestTimeoutMs: 30000,
    recoveryMaxAttempts: 3,
    recoveryRetryDelayMs: 2000,
    recoveryMaxWaitMs: 60000,
    recoveryVerifyMaxAttempts: 6,
    recoveryVerifyRetryDelayMs: 2000,
    recoveryVerifyMaxWaitMs: 30000,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--artifact-dir") {
      args.artifactDir = argv[++i];
    } else if (token === "--repo-dir") {
      args.repoDir = argv[++i];
    } else if (token === "--remote") {
      args.remote = argv[++i];
    } else if (token === "--main-ref") {
      args.mainRef = argv[++i];
    } else if (token === "--skip-fetch") {
      args.skipFetch = true;
    } else if (token === "--tag") {
      args.tag = argv[++i];
    } else if (token === "--commit") {
      args.commit = argv[++i];
    } else if (token === "--summary-file") {
      args.summaryFile = argv[++i];
    } else if (token === "--operation-id") {
      args.operationId = argv[++i];
    } else if (token === "--verify-base-url") {
      args.verifyBaseUrl = argv[++i];
    } else if (token === "--poll-interval-ms") {
      args.pollIntervalMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--lock-wait-timeout-ms") {
      args.lockWaitTimeoutMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--lease-duration-ms") {
      args.leaseDurationMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--verify-max-attempts") {
      args.verifyMaxAttempts = Number.parseInt(argv[++i], 10);
    } else if (token === "--verify-retry-delay-ms") {
      args.verifyRetryDelayMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--verify-request-timeout-ms") {
      args.verifyRequestTimeoutMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--verify-max-wait-ms") {
      args.verifyMaxWaitMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--cloud-request-timeout-ms") {
      args.cloudRequestTimeoutMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--recovery-max-attempts") {
      args.recoveryMaxAttempts = Number.parseInt(argv[++i], 10);
    } else if (token === "--recovery-retry-delay-ms") {
      args.recoveryRetryDelayMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--recovery-max-wait-ms") {
      args.recoveryMaxWaitMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--recovery-verify-max-attempts") {
      args.recoveryVerifyMaxAttempts = Number.parseInt(argv[++i], 10);
    } else if (token === "--recovery-verify-retry-delay-ms") {
      args.recoveryVerifyRetryDelayMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--recovery-verify-max-wait-ms") {
      args.recoveryVerifyMaxWaitMs = Number.parseInt(argv[++i], 10);
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }
  return args;
}

function revalidateGitTagAndMainAncestry({ repoDir, remote, mainRef, skipFetch, tag, commit }) {
  const effectiveMainRef = mainRef || `refs/remotes/${remote}/main`;
  const runGit = (gitArgs) =>
    execFileSync("git", ["-C", repoDir, ...gitArgs], { stdio: "pipe", encoding: "utf8" }).trim();

  if (!skipFetch) {
    try {
      runGit(["fetch", "--force", remote, `+refs/heads/main:refs/remotes/${remote}/main`]);
      runGit(["fetch", "--force", remote, `+refs/tags/${tag}:refs/tags/${tag}`]);
    } catch (err) {
      return `Failed to fetch remote main or tag '${tag}' during post-lock revalidation: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  let resolvedCommit;
  try {
    resolvedCommit = runGit(["rev-parse", "--verify", "--quiet", `refs/tags/${tag}^{commit}`]);
  } catch {
    return `Post-lock revalidation failed: tag 'refs/tags/${tag}' no longer exists or does not resolve to a commit.`;
  }
  if (resolvedCommit !== commit) {
    return `Post-lock revalidation failed: tag '${tag}' now resolves to ${resolvedCommit}, expected ${commit}. Release tags are immutable.`;
  }

  let mainCommit;
  try {
    mainCommit = runGit(["rev-parse", "--verify", "--quiet", `${effectiveMainRef}^{commit}`]);
  } catch {
    return `Post-lock revalidation failed: remote main ref '${effectiveMainRef}' does not exist.`;
  }

  try {
    execFileSync("git", ["-C", repoDir, "merge-base", "--is-ancestor", commit, mainCommit], { stdio: "pipe" });
  } catch {
    return `Post-lock revalidation failed: tagged commit ${commit} (${tag}) is not an ancestor of ${effectiveMainRef} (${mainCommit}).`;
  }

  return null;
}

function uniqueNonNull(values) {
  return [...new Set(values.filter((v) => typeof v === "string" && v.length > 0))];
}

function computeProtectedVersions(metadata, baseline) {
  return {
    hostingVersions: uniqueNonNull([
      metadata?.activeRelease?.hostingVersion,
      metadata?.previousSuccessfulRelease?.hostingVersion,
      baseline?.hostingVersion,
      ...(metadata?.protectedVersions?.hostingVersions ?? []),
    ]),
    rulesets: uniqueNonNull([
      metadata?.activeRelease?.rulesetName,
      metadata?.previousSuccessfulRelease?.rulesetName,
      baseline?.rulesetName,
      ...(metadata?.protectedVersions?.rulesets ?? []),
    ]),
  };
}

function defaultMetadata() {
  return {
    schemaVersion: 1,
    knownTags: {},
    activeRelease: null,
    previousSuccessfulRelease: null,
    protectedVersions: {
      hostingVersions: [],
      rulesets: [],
    },
    releaseHistory: [],
    lastOperation: null,
  };
}

function validateMetadataShape(metadata) {
  const errors = [];
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return ["Durable release metadata root must be a JSON object."];
  }
  if (metadata.schemaVersion !== 1) {
    errors.push(`Unsupported durable release metadata schemaVersion: ${metadata.schemaVersion}`);
  }
  if (!metadata.knownTags || typeof metadata.knownTags !== "object" || Array.isArray(metadata.knownTags)) {
    errors.push("Durable release metadata must contain a knownTags object.");
  }
  return errors;
}

function renderSummaryMarkdown(ctx) {
  const lines = [
    "## Firebase Production Release Deployment Summary",
    "",
    `- **Operation Type**: \`deploy\``,
    `- **Operation ID**: \`${ctx.operationId}\``,
    `- **Outcome**: \`${ctx.outcome}\``,
    `- **Requested Tag**: \`${ctx.tag ?? "n/a"}\``,
    `- **Requested Commit**: \`${ctx.commit ?? "n/a"}\``,
    `- **Target Project**: \`${ctx.target.firebaseProjectId ?? "unset"}\``,
    `- **Hosting Site**: \`${ctx.target.firebaseHostingSite ?? "unset"}\``,
    `- **Firestore Database**: \`${ctx.target.databaseId ?? "unset"}\``,
    `- **Production URL**: \`${ctx.target.productionUrl ?? "unset"}\``,
    `- **Metadata Store**: \`${ctx.metadataObjectPath ?? "uninitialized"}\``,
    `- **Operation Record**: \`${ctx.operationRecordPath ?? "not written"}\``,
  ];

  if (ctx.failureReason) {
    lines.push(`- **Failure Reason**: ${ctx.failureReason}`);
  }
  if (ctx.mutationMayHaveOccurred) {
    lines.push("- **Remote Mutation Status**: `mutation_may_have_occurred` (do not assume cloud state is unchanged)");
  }

  if (ctx.baseline) {
    lines.push("", "### Pre-Mutation Baseline");
    lines.push(`- **Recorded Active Release**: \`${ctx.baseline.activeRelease?.tag ?? "unknown (none)"}\``);
    lines.push(`- **Live Hosting Version**: \`${ctx.baseline.hostingVersion ?? "none"}\``);
    lines.push(`- **Live Rules Ruleset**: \`${ctx.baseline.rulesetName ?? "none"}\``);
    lines.push(`- **Recovery Baseline Coverage**: \`${ctx.baseline.bootstrap.coverageStatus}\``);
    if (ctx.baseline.bootstrap.isBootstrap) {
      lines.push(
        `- **Bootstrap Notice**: Missing baseline components: ${ctx.baseline.bootstrap.missingComponents.map((c) => `\`${c}\``).join(", ")}. Prior versions were not invented.`
      );
    }
  }

  lines.push("", "### Execution Progress", "", "| Stage | Status | Resource / Details |", "| --- | --- | --- |");
  for (const [stage, info] of Object.entries(ctx.steps)) {
    const detail = info.resource || info.detail || "-";
    lines.push(`| \`${stage}\` | \`${info.status}\` | ${detail} |`);
  }

  if (ctx.recovery) {
    const h = ctx.recovery.hostingRecovery;
    const r = ctx.recovery.rulesRecovery;
    lines.push("", "### Automatic Recovery");
    lines.push(`- **Overall Recovery Status**: \`${ctx.recovery.overallStatus}\``);
    lines.push(`- **Trigger Stage**: \`${ctx.recovery.triggerStage}\``);
    lines.push(
      "",
      "| Resource | Changed | Baseline Target | Observed After | Recovery Status | Details |",
      "| --- | --- | --- | --- | --- | --- |"
    );
    const hostingDetail =
      h.error ||
      (h.publicIdentityStatus && h.publicIdentityStatus !== "not_applicable"
        ? `publicIdentity=${h.publicIdentityStatus}`
        : "-");
    const rulesDetail = r.error || "-";
    lines.push(
      `| \`hosting\` | \`${String(h.changed)}\` | \`${h.baselineTarget ?? "none"}\` | \`${h.observedAfterRecovery ?? "unknown"}\` | \`${h.status}\` | ${hostingDetail} |`
    );
    lines.push(
      `| \`rules\` | \`${String(r.changed)}\` | \`${r.baselineTarget ?? "none"}\` | \`${r.observedAfterRecovery ?? "unknown"}\` | \`${r.status}\` | ${rulesDetail} |`
    );
  }

  if (ctx.nextSteps.length > 0) {
    lines.push("", "### Actionable Next Steps");
    for (const step of ctx.nextSteps) {
      lines.push(`- ${step}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

function writeSummaryFile(summaryFile, ctx) {
  if (!summaryFile) {
    return;
  }
  mkdirSync(path.dirname(summaryFile), { recursive: true });
  writeFileSync(summaryFile, renderSummaryMarkdown(ctx), "utf8");
}

function runContractValidator(artifactDir, tag, commit) {
  const validatorPath = path.join(__dirname, "validate-production-contract.mjs");
  try {
    execFileSync(process.execPath, [validatorPath, "--repo-dir", artifactDir, "--tag", tag, "--commit", commit], {
      stdio: "pipe",
      encoding: "utf8",
      env: process.env,
    });
    return { ok: true, error: null };
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr).trim() : err instanceof Error ? err.message : String(err);
    return { ok: false, error: stderr };
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const env = process.env;
  const nowIso = new Date().toISOString();

  const ctx = {
    operationId:
      args.operationId ||
      `deploy-${args.tag || "unknown"}-${nowIso.replace(/[:.]/g, "-")}-${randomBytes(3).toString("hex")}`,
    outcome: "failed",
    tag: args.tag ?? null,
    commit: args.commit ?? null,
    target: {
      firebaseProjectId: env.FIREBASE_PROJECT_ID?.trim() || null,
      firebaseHostingSite: env.FIREBASE_HOSTING_SITE?.trim() || null,
      databaseId: env.FIREBASE_FIRESTORE_DATABASE_ID?.trim() || null,
      productionUrl: env.PRODUCTION_URL?.trim() || null,
    },
    metadataObjectPath: null,
    operationRecordPath: null,
    baseline: null,
    recovery: null,
    mutationMayHaveOccurred: false,
    failureReason: null,
    nextSteps: [],
    steps: {
      activation: { status: "pending", detail: "" },
      contract_and_artifact: { status: "pending", detail: "" },
      exclusive_lock: { status: "pending", detail: "" },
      revalidation_and_baseline: { status: "pending", detail: "" },
      rules_deploy: { status: "pending", resource: null, detail: "" },
      hosting_deploy: { status: "pending", resource: null, detail: "" },
      public_verification: { status: "pending", detail: "" },
      automatic_recovery: { status: "not_triggered", detail: "" },
      record_release: { status: "pending", detail: "" },
    },
  };

  let stateStore = null;
  let holdsLock = false;

  const fail = (reason, { outcome = "failed", mutationMayHaveOccurred = false, nextSteps = [] } = {}) => {
    ctx.outcome = outcome;
    ctx.failureReason = reason;
    if (mutationMayHaveOccurred) {
      ctx.mutationMayHaveOccurred = true;
    }
    if (nextSteps.length > 0) {
      ctx.nextSteps.push(...nextSteps);
    }
    console.error(`ERROR: ${reason}`);
    const err = new Error(reason);
    err.handled = true;
    throw err;
  };

  try {
    // 1. Explicit activation control (disabled by default until #82 and #85 complete).
    if (env.RELEASE_DEPLOY_ENABLED !== "true") {
      ctx.steps.activation = {
        status: "blocked",
        detail: "RELEASE_DEPLOY_ENABLED is not 'true'",
      };
      fail(
        "Production deployment is disabled by activation control (set RELEASE_DEPLOY_ENABLED=true only after automatic recovery and live acceptance are complete).",
        {
          outcome: "disabled",
          nextSteps: [
            "Candidate validation may run without publishing.",
            "Keep ENABLE_PRODUCTION_TAG_DEPLOY disabled until automatic recovery (#82) and live acceptance (#85) are complete.",
          ],
        }
      );
    }
    ctx.steps.activation = { status: "passed", detail: "explicitly enabled" };

    // 2. Validate CLI inputs, artifact manifest, artifact integrity, and production contract.
    if (!args.artifactDir) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Missing --artifact-dir" };
      fail("Missing required --artifact-dir argument.");
    }
    const manifestPath = path.join(args.artifactDir, "release-artifact-manifest.json");
    if (!existsSync(manifestPath)) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Missing release-artifact-manifest.json" };
      fail(`Verified artifact directory is missing release-artifact-manifest.json: ${args.artifactDir}`);
    }

    let manifest;
    try {
      manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    } catch (err) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Invalid manifest JSON" };
      fail(`Failed to parse release-artifact-manifest.json: ${err instanceof Error ? err.message : String(err)}`);
    }

    ctx.tag = args.tag || manifest.tag;
    ctx.commit = args.commit || manifest.commit;
    if (!args.operationId) {
      ctx.operationId = `deploy-${ctx.tag}-${nowIso.replace(/[:.]/g, "-")}-${randomBytes(3).toString("hex")}`;
    }

    if (!ctx.tag || !CANONICAL_TAG_RE.test(ctx.tag)) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Invalid tag" };
      fail(`Invalid or missing canonical release tag: '${ctx.tag ?? ""}'.`);
    }
    if (!ctx.commit || !FULL_COMMIT_SHA_RE.test(ctx.commit)) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Invalid commit SHA" };
      fail(`Invalid or missing full 40-char commit SHA: '${ctx.commit ?? ""}'.`);
    }
    if (manifest.tag !== ctx.tag || manifest.commit !== ctx.commit) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Tag/commit mismatch with manifest" };
      fail(
        `Requested tag/commit (${ctx.tag}@${ctx.commit}) does not match artifact manifest (${manifest.tag}@${manifest.commit}).`
      );
    }

    const contractRes = runContractValidator(args.artifactDir, ctx.tag, ctx.commit);
    if (!contractRes.ok) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Production contract rejected" };
      fail(`Production contract validation failed:\n${contractRes.error}`);
    }

    const metadataBucket = env.RELEASE_METADATA_BUCKET?.trim() || "";
    if (!metadataBucket || !GCS_BUCKET_RE.test(metadataBucket) || isPlaceholderValue(metadataBucket)) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Invalid RELEASE_METADATA_BUCKET" };
      fail("Missing or invalid RELEASE_METADATA_BUCKET (must be a non-placeholder GCS bucket name).");
    }

    const accessToken = env.GOOGLE_OAUTH_ACCESS_TOKEN?.trim() || env.GCP_OAUTH_ACCESS_TOKEN?.trim() || "";
    if (!accessToken) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Missing short-lived OIDC access token" };
      fail(
        "Missing short-lived OAuth access token (GOOGLE_OAUTH_ACCESS_TOKEN). Authenticate via GitHub OIDC / Workload Identity Federation before deploying."
      );
    }

    if (
      manifest.firebaseProjectId !== ctx.target.firebaseProjectId ||
      manifest.firebaseHostingSite !== ctx.target.firebaseHostingSite ||
      manifest.databaseId !== ctx.target.databaseId ||
      manifest.productionUrl !== ctx.target.productionUrl
    ) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Artifact target mismatch" };
      fail("Artifact manifest targets do not match configured production environment targets.");
    }

    const artifactErrors = verifyArtifactDir(args.artifactDir, { tag: ctx.tag, commit: ctx.commit });
    if (artifactErrors.length > 0) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Artifact verification failed" };
      fail(`Verified artifact integrity check failed:\n${artifactErrors.join("\n")}`);
    }

    const rulesPath = path.join(args.artifactDir, "firestore.rules");
    const firebaseJsonPath = path.join(args.artifactDir, "firebase.json");
    const distDir = path.join(args.artifactDir, "dist");
    if (!existsSync(rulesPath) || !existsSync(firebaseJsonPath) || !existsSync(distDir)) {
      ctx.steps.contract_and_artifact = { status: "failed", detail: "Incomplete artifact files" };
      fail("Verified artifact is missing dist/, firestore.rules, or firebase.json.");
    }
    const rulesContent = readFileSync(rulesPath, "utf8");
    const firebaseJson = JSON.parse(readFileSync(firebaseJsonPath, "utf8"));

    ctx.steps.contract_and_artifact = { status: "passed", detail: "contract + artifact checksums verified" };

    // 3. Initialize cloud clients and acquire exclusive production access (FIFO queue).
    stateStore = createStateStore({
      bucket: metadataBucket,
      prefix: env.RELEASE_METADATA_PREFIX?.trim() || "release-state",
      accessToken,
      requestTimeoutMs: args.cloudRequestTimeoutMs,
    });
    const cloudClient = createFirebaseCloudClient({
      accessToken,
      requestTimeoutMs: args.cloudRequestTimeoutMs,
    });

    const lockResult = await stateStore.acquireExclusiveAccess({
      operationId: ctx.operationId,
      type: "deploy",
      tag: ctx.tag,
      commit: ctx.commit,
      pollIntervalMs: args.pollIntervalMs,
      waitTimeoutMs: args.lockWaitTimeoutMs,
      leaseDurationMs: args.leaseDurationMs,
    });
    holdsLock = true;
    ctx.steps.exclusive_lock = {
      status: "passed",
      detail: lockResult.wasQueued ? `acquired after queue wait (${lockResult.waitedMs}ms)` : "acquired immediately",
    };

    // 4. Post-lock revalidation: Git tag/ancestry, durable metadata, immutability, live cloud state, drift, version order.
    if (args.repoDir) {
      const gitErr = revalidateGitTagAndMainAncestry({
        repoDir: args.repoDir,
        remote: args.remote,
        mainRef: args.mainRef,
        skipFetch: args.skipFetch,
        tag: ctx.tag,
        commit: ctx.commit,
      });
      if (gitErr) {
        ctx.steps.revalidation_and_baseline = { status: "failed", detail: "Post-lock Git tag/ancestry mismatch" };
        fail(gitErr);
      }
    }

    const metaRead = await stateStore.readReleaseMetadata();
    ctx.metadataObjectPath = metaRead.objectPath;
    let metadataGeneration = metaRead.generation;
    const metadata = metaRead.exists ? metaRead.metadata : defaultMetadata();

    if (metaRead.exists) {
      const shapeErrors = validateMetadataShape(metadata);
      if (shapeErrors.length > 0) {
        ctx.steps.revalidation_and_baseline = { status: "failed", detail: "Corrupt durable metadata" };
        fail(`Durable release metadata schema validation failed: ${shapeErrors.join("; ")}`);
      }
    }

    if (Object.prototype.hasOwnProperty.call(metadata.knownTags, ctx.tag)) {
      const recordedCommit = metadata.knownTags[ctx.tag];
      if (recordedCommit !== ctx.commit) {
        ctx.steps.revalidation_and_baseline = { status: "failed", detail: "Moved/conflicting tag identity" };
        fail(
          `Conflicting recorded tag identity for ${ctx.tag}: metadata records ${recordedCommit}, candidate is ${ctx.commit}.`
        );
      }
    }

    if (metadata.lastOperation && UNRESOLVED_OUTCOMES.has(metadata.lastOperation.outcome)) {
      const priorOpId = metadata.lastOperation.operationId ?? "unknown";
      const priorRecordPath = metadata.lastOperation.operationRecordPath ?? "operations/<operationId>.json";
      ctx.steps.revalidation_and_baseline = {
        status: "failed",
        detail: `Previous operation ${priorOpId} is ${metadata.lastOperation.outcome}`,
      };
      fail(
        `Previous production operation (${priorOpId}) ended with unresolved outcome '${metadata.lastOperation.outcome}'. Stopping for reconciliation before mutating production.`,
        {
          nextSteps: [
            `Inspect durable operation record (${priorRecordPath}) and live Firebase Hosting/Rules state for project ${ctx.target.firebaseProjectId}.`,
            "Reconcile or manually restore production state and update release-metadata.json before starting a new release.",
          ],
        }
      );
    }

    const [liveHosting, liveRules] = await Promise.all([
      cloudClient.getLiveHostingRelease({ siteId: ctx.target.firebaseHostingSite }),
      cloudClient.getLiveRulesRelease({
        projectId: ctx.target.firebaseProjectId,
        databaseId: ctx.target.databaseId,
      }),
    ]);

    if (!liveHosting.ok) {
      ctx.steps.revalidation_and_baseline = { status: "failed", detail: "Hosting inspection failed" };
      fail(liveHosting.error);
    }
    if (!liveRules.ok) {
      ctx.steps.revalidation_and_baseline = { status: "failed", detail: "Rules inspection failed" };
      fail(liveRules.error);
    }

    // Drift detection against recorded activeRelease.
    if (metadata.activeRelease) {
      const driftMismatches = [];
      if (metadata.activeRelease.hostingVersion && liveHosting.versionName !== metadata.activeRelease.hostingVersion) {
        driftMismatches.push(
          `Hosting version drift: recorded '${metadata.activeRelease.hostingVersion}', actual live '${liveHosting.versionName ?? "none"}'`
        );
      }
      if (metadata.activeRelease.rulesetName && liveRules.rulesetName !== metadata.activeRelease.rulesetName) {
        driftMismatches.push(
          `Firestore Rules drift: recorded '${metadata.activeRelease.rulesetName}', actual live '${liveRules.rulesetName ?? "none"}'`
        );
      }
      if (driftMismatches.length > 0) {
        ctx.steps.revalidation_and_baseline = { status: "failed", detail: "Unexplained cloud state drift" };
        fail(
          `Unexplained difference between recorded release metadata and actual cloud state: ${driftMismatches.join("; ")}. Stopping for reconciliation.`,
          {
            nextSteps: [
              "Compare live Firebase Hosting and Firestore Rules versions against release-metadata.json.",
              "Reconcile the out-of-band cloud change before attempting another automated release.",
            ],
          }
        );
      }
    }

    // Numeric version ordering for ordinary releases.
    if (metadata.activeRelease?.tag) {
      const cmp = compareCanonicalTags(ctx.tag, metadata.activeRelease.tag);
      if (cmp <= 0) {
        ctx.steps.revalidation_and_baseline = {
          status: "failed",
          detail: `Rejected ${ctx.tag} <= active ${metadata.activeRelease.tag}`,
        };
        fail(
          `Ordinary release ${ctx.tag} must be strictly greater than active identified release ${metadata.activeRelease.tag} (numeric comparison=${cmp}).`
        );
      }
    }

    // Bootstrap & missing recovery coverage reporting (never invent prior versions).
    const missingComponents = [];
    if (!metadata.activeRelease) {
      missingComponents.push("activeReleaseIdentity");
    }
    if (!liveHosting.exists) {
      missingComponents.push("hostingVersion");
    }
    if (!liveRules.exists) {
      missingComponents.push("rulesetName");
    }
    const isBootstrap = missingComponents.length > 0;
    const coverageStatus = !isBootstrap ? "complete" : !liveHosting.exists && !liveRules.exists ? "none" : "partial";

    ctx.baseline = {
      capturedAt: new Date().toISOString(),
      activeRelease: metadata.activeRelease ?? null,
      hostingVersion: liveHosting.versionName ?? null,
      hostingReleaseName: liveHosting.releaseName ?? null,
      rulesetName: liveRules.rulesetName ?? null,
      rulesReleaseName: liveRules.releaseName ?? null,
      bootstrap: {
        isBootstrap,
        missingComponents,
        coverageStatus,
      },
    };

    if (isBootstrap) {
      console.log(
        `BOOTSTRAP NOTICE: Missing recovery baseline components: ${missingComponents.join(", ")} (coverage=${coverageStatus}). Prior versions will not be invented.`
      );
    }

    // 5. Durably persist pre-mutation operation record and protected versions BEFORE any mutation.
    const protectedVersions = computeProtectedVersions(metadata, ctx.baseline);
    const operationRecord = {
      schemaVersion: 1,
      operationId: ctx.operationId,
      type: "deploy",
      startedAt: nowIso,
      completedAt: null,
      status: "in_progress",
      requested: {
        tag: ctx.tag,
        commit: ctx.commit,
      },
      target: {
        ...ctx.target,
        databaseId: EXPECTED_DATABASE_ID,
      },
      baseline: ctx.baseline,
      protectedVersions,
      steps: {
        rules: { status: "pending" },
        hosting: { status: "pending" },
        verify: { status: "pending" },
      },
      failureReason: null,
      mutationMayHaveOccurred: false,
    };

    const opWrite = await stateStore.writeOperationRecord(ctx.operationId, operationRecord);
    ctx.operationRecordPath = opWrite.objectPath;

    const preMutationMetadata = {
      ...metadata,
      schemaVersion: 1,
      protectedVersions,
      releaseHistory: Array.isArray(metadata.releaseHistory) ? metadata.releaseHistory : [],
      lastOperation: {
        operationId: ctx.operationId,
        type: "deploy",
        tag: ctx.tag,
        commit: ctx.commit,
        outcome: "in_progress",
        startedAt: nowIso,
        operationRecordPath: ctx.operationRecordPath,
      },
    };
    const metaPreWrite = await stateStore.writeReleaseMetadata(preMutationMetadata, metadataGeneration);
    metadataGeneration = metaPreWrite.generation;

    ctx.steps.revalidation_and_baseline = {
      status: "passed",
      detail: isBootstrap
        ? `baseline captured (bootstrap coverage=${coverageStatus})`
        : `baseline captured (active=${metadata.activeRelease.tag})`,
    };

    const verifyBaseUrl = args.verifyBaseUrl || env.RELEASE_VERIFY_BASE_URL?.trim() || ctx.target.productionUrl;

    const recoverAndFail = async ({
      triggerStage,
      triggerError,
      stepKey,
      stepStatus,
      stepResource,
      stepDetail,
      message,
    }) => {
      ctx.steps[stepKey] = {
        status: stepStatus,
        ...(stepResource !== undefined ? { resource: stepResource } : {}),
        detail: stepDetail,
      };

      const recoveryResult = await runAutomaticRecovery({
        cloudClient,
        stateStore,
        operationRecord,
        preMutationMetadata,
        metadataGeneration,
        ctx,
        triggerStage,
        triggerError,
        verifyBaseUrl,
        leaseDurationMs: args.leaseDurationMs,
        recoveryMaxAttempts: args.recoveryMaxAttempts,
        recoveryRetryDelayMs: args.recoveryRetryDelayMs,
        recoveryMaxWaitMs: args.recoveryMaxWaitMs,
        recoveryVerifyMaxAttempts: args.recoveryVerifyMaxAttempts,
        recoveryVerifyRetryDelayMs: args.recoveryVerifyRetryDelayMs,
        recoveryVerifyMaxWaitMs: args.recoveryVerifyMaxWaitMs,
        verifyRequestTimeoutMs: args.verifyRequestTimeoutMs,
      });

      ctx.recovery = {
        triggerStage,
        ...recoveryResult,
      };
      ctx.steps.automatic_recovery = {
        status: recoveryResult.overallStatus,
        detail: `hosting=${recoveryResult.hostingRecovery.status}, rules=${recoveryResult.rulesRecovery.status}`,
      };

      fail(
        `${message} Automatic recovery finished with status '${recoveryResult.overallStatus}' (hosting=${recoveryResult.hostingRecovery.status}, rules=${recoveryResult.rulesRecovery.status}).`,
        {
          outcome: recoveryResult.opOutcome,
          mutationMayHaveOccurred: true,
          nextSteps: recoveryResult.nextSteps,
        }
      );
    };

    // 6. Deploy Firestore Rules FIRST (scoped strictly to the configured named database).
    await stateStore.renewLease(ctx.operationId, args.leaseDurationMs);
    console.log(`==> Deploying Firestore Rules for database ${ctx.target.databaseId}`);
    const rulesResult = await cloudClient.deployNamedDatabaseRules({
      projectId: ctx.target.firebaseProjectId,
      databaseId: ctx.target.databaseId,
      rulesContent,
      releaseExists: liveRules.exists,
    });

    operationRecord.steps.rules = {
      ...rulesResult,
      completedAt: new Date().toISOString(),
    };

    if (rulesResult.outcome !== "succeeded") {
      const isAmbiguous = rulesResult.outcome === "ambiguous" || rulesResult.mutationMayHaveOccurred;
      const stepStatus = isAmbiguous ? "ambiguous" : "failed";
      await recoverAndFail({
        triggerStage: "rules_deploy",
        triggerError: rulesResult.error,
        stepKey: "rules_deploy",
        stepStatus,
        stepResource: rulesResult.rulesetName ?? "none",
        stepDetail: rulesResult.error,
        message: `Firestore Rules deployment failed (${stepStatus}): ${rulesResult.error}`,
      });
    }

    await stateStore.writeOperationRecord(ctx.operationId, operationRecord);
    ctx.steps.rules_deploy = {
      status: "passed",
      resource: rulesResult.rulesetName,
      detail: rulesResult.releaseName,
    };

    // 7. Deploy Hosting SECOND (scoped strictly to the configured Hosting site).
    await stateStore.renewLease(ctx.operationId, args.leaseDurationMs);
    console.log(`==> Deploying Firebase Hosting artifact to site ${ctx.target.firebaseHostingSite}`);
    const hostingResult = await cloudClient.deployHostingArtifact({
      siteId: ctx.target.firebaseHostingSite,
      distDir,
      firebaseJson,
      tag: ctx.tag,
      commit: ctx.commit,
    });

    operationRecord.steps.hosting = {
      ...hostingResult,
      completedAt: new Date().toISOString(),
    };

    if (hostingResult.outcome !== "succeeded") {
      const stepStatus = hostingResult.outcome === "ambiguous" ? "ambiguous" : "failed";
      await recoverAndFail({
        triggerStage: "hosting_deploy",
        triggerError: hostingResult.error,
        stepKey: "hosting_deploy",
        stepStatus,
        stepResource: hostingResult.versionName ?? "none",
        stepDetail: hostingResult.error,
        message: `Firebase Hosting deployment failed after Rules publication (${stepStatus}): ${hostingResult.error}`,
      });
    }

    await stateStore.writeOperationRecord(ctx.operationId, operationRecord);
    ctx.steps.hosting_deploy = {
      status: "passed",
      resource: hostingResult.versionName,
      detail: hostingResult.releaseName,
    };

    // 8. Verify public site build identity with bounded retries and timeouts.
    console.log(`==> Verifying public build identity at ${verifyBaseUrl}`);
    const verifyResult = await verifyHttpEndpointWithRetries(
      verifyBaseUrl,
      { tag: ctx.tag, commit: ctx.commit },
      {
        maxAttempts: args.verifyMaxAttempts,
        retryDelayMs: args.verifyRetryDelayMs,
        requestTimeoutMs: args.verifyRequestTimeoutMs,
        maxWaitMs: args.verifyMaxWaitMs,
      }
    );

    operationRecord.steps.verify = {
      ...verifyResult,
      url: verifyBaseUrl,
      completedAt: new Date().toISOString(),
    };

    if (!verifyResult.ok) {
      const errorSummary = verifyResult.errors.join("; ");
      await recoverAndFail({
        triggerStage: "public_verification",
        triggerError: errorSummary,
        stepKey: "public_verification",
        stepStatus: "failed",
        stepDetail: `${verifyResult.attempts} attempt(s): ${errorSummary}`,
        message: `Public build-identity verification failed after ${verifyResult.attempts} attempt(s): ${errorSummary}`,
      });
    }

    ctx.steps.public_verification = {
      status: "passed",
      detail: `verified in ${verifyResult.attempts} attempt(s) (${verifyResult.elapsedMs}ms)`,
    };

    // 9. Record successful release ONLY after verification passes.
    const verifiedAt = new Date().toISOString();
    const newActiveRelease = {
      tag: ctx.tag,
      commit: ctx.commit,
      hostingVersion: hostingResult.versionName,
      hostingReleaseName: hostingResult.releaseName,
      rulesetName: rulesResult.rulesetName,
      rulesReleaseName: rulesResult.releaseName,
      operationId: ctx.operationId,
      verifiedAt,
      previousReleaseRef: metadata.activeRelease
        ? {
            tag: metadata.activeRelease.tag,
            commit: metadata.activeRelease.commit,
            hostingVersion: metadata.activeRelease.hostingVersion,
            rulesetName: metadata.activeRelease.rulesetName,
          }
        : null,
    };

    const nextPrevious = metadata.activeRelease ?? null;
    const nextMetadata = {
      schemaVersion: 1,
      knownTags: {
        ...metadata.knownTags,
        [ctx.tag]: ctx.commit,
      },
      activeRelease: newActiveRelease,
      previousSuccessfulRelease: nextPrevious,
      protectedVersions: computeProtectedVersions(
        {
          activeRelease: newActiveRelease,
          previousSuccessfulRelease: nextPrevious,
          protectedVersions: metadata.protectedVersions,
        },
        ctx.baseline
      ),
      releaseHistory: [...(Array.isArray(metadata.releaseHistory) ? metadata.releaseHistory : []), newActiveRelease],
      lastOperation: {
        operationId: ctx.operationId,
        type: "deploy",
        tag: ctx.tag,
        commit: ctx.commit,
        outcome: "verified",
        startedAt: nowIso,
        completedAt: verifiedAt,
        operationRecordPath: ctx.operationRecordPath,
      },
    };

    operationRecord.status = "verified";
    operationRecord.completedAt = verifiedAt;
    operationRecord.published = newActiveRelease;
    await stateStore.writeOperationRecord(ctx.operationId, operationRecord);
    await stateStore.writeReleaseMetadata(nextMetadata, metadataGeneration);

    ctx.steps.record_release = {
      status: "passed",
      resource: ctx.metadataObjectPath,
      detail: `activeRelease=${ctx.tag}`,
    };
    ctx.outcome = "verified";
    console.log(
      `Release ${ctx.tag} (${ctx.commit}) deployed and verified (Hosting=${hostingResult.versionName}, Rules=${rulesResult.rulesetName}).`
    );
  } catch (err) {
    if (!err?.handled) {
      ctx.outcome = "failed";
      ctx.failureReason = err instanceof Error ? err.message : String(err);
      console.error(`ERROR: ${ctx.failureReason}`);
    }
    process.exitCode = 1;
  } finally {
    if (holdsLock && stateStore) {
      try {
        await stateStore.releaseExclusiveAccess(ctx.operationId);
      } catch (releaseErr) {
        console.error(
          `ERROR: Failed to release exclusive production lock for ${ctx.operationId}: ${releaseErr instanceof Error ? releaseErr.message : String(releaseErr)}`
        );
        ctx.nextSteps.push(
          `Exclusive lock release failed for ${ctx.operationId}; inspect coordination.json in ${ctx.metadataObjectPath ?? "state bucket"}.`
        );
        process.exitCode = 1;
      }
    }
    writeSummaryFile(args.summaryFile, ctx);
  }
}

main();
