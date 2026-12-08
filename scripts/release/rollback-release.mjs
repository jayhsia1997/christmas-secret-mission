#!/usr/bin/env node
/**
 * Serialized manual rollback orchestrator for Firebase Hosting and named-database
 * Firestore Rules.
 *
 * Restores ONLY the previous successful release recorded in durable metadata,
 * preserving exact Hosting version and Rules ruleset references without rebuilding
 * or relabeling old bundles.
 *
 * Shares the same exclusive FIFO coordination lock, pre-mutation baseline capture,
 * verification, and automatic-recovery discipline as forward deployment.
 *
 * Production mutation is gated by explicit activation control (RELEASE_ROLLBACK_ENABLED=true).
 * Never prints or persists cloud credentials or OAuth tokens.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CANONICAL_TAG_RE, EXPECTED_DATABASE_ID, FULL_COMMIT_SHA_RE, isPlaceholderValue } from "./constants.mjs";
import { createFirebaseCloudClient } from "./firebase-cloud.mjs";
import { runAutomaticRecovery } from "./recover-release.mjs";
import { createStateStore } from "./state-store.mjs";
import { verifyHttpEndpointWithRetries } from "./verify-artifact-identity.mjs";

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
    if (token === "--repo-dir") {
      args.repoDir = argv[++i];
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
      throw new Error(
        `Unknown or disallowed argument: ${token}. Manual rollback accepts no arbitrary historical tag, commit, or version selection.`
      );
    }
  }
  return args;
}

function uniqueNonNull(values) {
  return [...new Set(values.filter((v) => typeof v === "string" && v.length > 0))];
}

function computeProtectedVersions(metadata, baseline, extraTarget = null) {
  return {
    hostingVersions: uniqueNonNull([
      metadata?.activeRelease?.hostingVersion,
      metadata?.previousSuccessfulRelease?.hostingVersion,
      baseline?.hostingVersion,
      extraTarget?.hostingVersion,
      ...(metadata?.protectedVersions?.hostingVersions ?? []),
    ]),
    rulesets: uniqueNonNull([
      metadata?.activeRelease?.rulesetName,
      metadata?.previousSuccessfulRelease?.rulesetName,
      baseline?.rulesetName,
      extraTarget?.rulesetName,
      ...(metadata?.protectedVersions?.rulesets ?? []),
    ]),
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

function matchesReleaseRef(entry, ref) {
  return Boolean(
    entry &&
    ref &&
    entry.tag === ref.tag &&
    entry.commit === ref.commit &&
    entry.hostingVersion === ref.hostingVersion &&
    entry.rulesetName === ref.rulesetName
  );
}

function resolvePriorReleaseBeforeTarget(releaseHistory, target) {
  const history = Array.isArray(releaseHistory) ? releaseHistory : [];

  // Prefer explicit verified predecessor lineage when recorded (avoids selecting a
  // previously rolled-back release after post-rollback forward deploys).
  if (Object.prototype.hasOwnProperty.call(target, "previousReleaseRef")) {
    if (!target.previousReleaseRef) {
      return null;
    }
    for (let i = history.length - 1; i >= 0; i -= 1) {
      if (matchesReleaseRef(history[i], target.previousReleaseRef)) {
        return history[i];
      }
    }
    return target.previousReleaseRef;
  }

  // Fallback for legacy metadata entries recorded without previousReleaseRef.
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (matchesReleaseRef(history[i], target)) {
      for (let j = i - 1; j >= 0; j -= 1) {
        const prev = history[j];
        if (
          prev &&
          prev.tag &&
          prev.commit &&
          prev.hostingVersion &&
          prev.rulesetName &&
          (prev.hostingVersion !== target.hostingVersion || prev.rulesetName !== target.rulesetName)
        ) {
          return prev;
        }
      }
      return null;
    }
  }
  return null;
}

function runRollbackContractValidator(repoDir) {
  const validatorPath = path.join(__dirname, "validate-production-contract.mjs");
  const validatorArgs = [validatorPath, "--rollback"];
  if (repoDir) {
    validatorArgs.push("--repo-dir", repoDir);
  }
  try {
    execFileSync(process.execPath, validatorArgs, {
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

function renderSummaryMarkdown(ctx) {
  const lines = [
    "## Firebase Production Manual Rollback Summary",
    "",
    `- **Operation Type**: \`rollback\``,
    `- **Operation ID**: \`${ctx.operationId}\``,
    `- **Outcome**: \`${ctx.outcome}\``,
    `- **From Active Release**: \`${ctx.baseline?.activeRelease?.tag ?? "unknown"}\` (\`${ctx.baseline?.activeRelease?.commit ?? "n/a"}\`)`,
    `- **Rollback Target Release**: \`${ctx.tag ?? "unresolved"}\` (\`${ctx.commit ?? "n/a"}\`)`,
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
    lines.push("", "### Pre-Rollback Baseline");
    lines.push(`- **Recorded Active Release**: \`${ctx.baseline.activeRelease?.tag ?? "unknown (none)"}\``);
    lines.push(`- **Live Hosting Version**: \`${ctx.baseline.hostingVersion ?? "none"}\``);
    lines.push(`- **Live Rules Ruleset**: \`${ctx.baseline.rulesetName ?? "none"}\``);
  }

  if (ctx.targetRelease) {
    lines.push("", "### Resolved Rollback Target (Previous Successful Release)");
    lines.push(`- **Target Tag**: \`${ctx.targetRelease.tag}\``);
    lines.push(`- **Target Commit**: \`${ctx.targetRelease.commit}\``);
    lines.push(`- **Target Hosting Version**: \`${ctx.targetRelease.hostingVersion}\``);
    lines.push(`- **Target Rules Ruleset**: \`${ctx.targetRelease.rulesetName}\``);
  }

  lines.push("", "### Execution Progress", "", "| Stage | Status | Resource / Details |", "| --- | --- | --- |");
  for (const [stage, info] of Object.entries(ctx.steps)) {
    const detail = info.resource || info.detail || "-";
    lines.push(`| \`${stage}\` | \`${info.status}\` | ${detail} |`);
  }

  if (ctx.recovery) {
    const h = ctx.recovery.hostingRecovery;
    const r = ctx.recovery.rulesRecovery;
    lines.push("", "### Automatic Recovery (Restore Pre-Rollback Baseline)");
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

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const env = process.env;
  const nowIso = new Date().toISOString();

  const ctx = {
    operationId: args.operationId || `rollback-${nowIso.replace(/[:.]/g, "-")}-${randomBytes(3).toString("hex")}`,
    outcome: "failed",
    tag: null,
    commit: null,
    targetRelease: null,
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
      production_contract: { status: "pending", detail: "" },
      exclusive_lock: { status: "pending", detail: "" },
      revalidation_and_target: { status: "pending", detail: "" },
      hosting_restore: { status: "pending", resource: null, detail: "" },
      rules_restore: { status: "pending", resource: null, detail: "" },
      post_rollback_verification: { status: "pending", detail: "" },
      automatic_recovery: { status: "not_triggered", detail: "" },
      record_rollback: { status: "pending", detail: "" },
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
    // 1. Explicit activation control (disabled by default pending live acceptance #85).
    if (env.RELEASE_ROLLBACK_ENABLED !== "true") {
      ctx.steps.activation = {
        status: "blocked",
        detail: "RELEASE_ROLLBACK_ENABLED is not 'true'",
      };
      fail(
        "Production manual rollback is disabled by activation control (set RELEASE_ROLLBACK_ENABLED=true only after live acceptance is complete).",
        {
          outcome: "disabled",
          nextSteps: [
            "Keep ENABLE_PRODUCTION_ROLLBACK disabled until cloud setup and live acceptance (#85) are complete.",
          ],
        }
      );
    }
    ctx.steps.activation = { status: "passed", detail: "explicitly enabled" };

    // 2. Validate production target contract, durable bucket, and OIDC token.
    const contractRes = runRollbackContractValidator(args.repoDir);
    if (!contractRes.ok) {
      ctx.steps.production_contract = { status: "failed", detail: "Production contract rejected" };
      fail(`Production contract validation failed:\n${contractRes.error}`);
    }

    const metadataBucket = env.RELEASE_METADATA_BUCKET?.trim() || "";
    if (!metadataBucket || !GCS_BUCKET_RE.test(metadataBucket) || isPlaceholderValue(metadataBucket)) {
      ctx.steps.production_contract = { status: "failed", detail: "Invalid RELEASE_METADATA_BUCKET" };
      fail("Missing or invalid RELEASE_METADATA_BUCKET (must be a non-placeholder GCS bucket name).");
    }

    const accessToken = env.GOOGLE_OAUTH_ACCESS_TOKEN?.trim() || env.GCP_OAUTH_ACCESS_TOKEN?.trim() || "";
    if (!accessToken) {
      ctx.steps.production_contract = { status: "failed", detail: "Missing short-lived OIDC access token" };
      fail(
        "Missing short-lived OAuth access token (GOOGLE_OAUTH_ACCESS_TOKEN). Authenticate via GitHub OIDC / Workload Identity Federation before running rollback."
      );
    }
    ctx.steps.production_contract = { status: "passed", detail: "production targets + OIDC token validated" };

    // 3. Acquire shared exclusive production access (FIFO queue shared with deploy & recovery).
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
      type: "rollback",
      tag: null,
      commit: null,
      pollIntervalMs: args.pollIntervalMs,
      waitTimeoutMs: args.lockWaitTimeoutMs,
      leaseDurationMs: args.leaseDurationMs,
    });
    holdsLock = true;
    ctx.steps.exclusive_lock = {
      status: "passed",
      detail: lockResult.wasQueued ? `acquired after queue wait (${lockResult.waitedMs}ms)` : "acquired immediately",
    };

    // 4. Post-lock revalidation: durable metadata, unresolved operation check, live drift check,
    //    previous-successful target resolution, and retained version availability verification.
    const metaRead = await stateStore.readReleaseMetadata();
    ctx.metadataObjectPath = metaRead.objectPath;
    let metadataGeneration = metaRead.generation;

    if (!metaRead.exists) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "No durable release metadata" };
      fail("Durable release-metadata.json does not exist; there is no previous successful release to restore.");
    }

    const metadata = metaRead.metadata;
    const shapeErrors = validateMetadataShape(metadata);
    if (shapeErrors.length > 0) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Corrupt durable metadata" };
      fail(`Durable release metadata schema validation failed: ${shapeErrors.join("; ")}`);
    }

    if (metadata.lastOperation && UNRESOLVED_OUTCOMES.has(metadata.lastOperation.outcome)) {
      const priorOpId = metadata.lastOperation.operationId ?? "unknown";
      const priorRecordPath = metadata.lastOperation.operationRecordPath ?? "operations/<operationId>.json";
      ctx.steps.revalidation_and_target = {
        status: "failed",
        detail: `Previous operation ${priorOpId} is ${metadata.lastOperation.outcome}`,
      };
      fail(
        `Previous production operation (${priorOpId}) ended with unresolved outcome '${metadata.lastOperation.outcome}'. Stopping for reconciliation before running rollback.`,
        {
          nextSteps: [
            `Inspect durable operation record (${priorRecordPath}) and live Firebase Hosting/Rules state for project ${ctx.target.firebaseProjectId}.`,
            "Reconcile or manually restore production state and update release-metadata.json before running rollback.",
          ],
        }
      );
    }

    if (!metadata.activeRelease || !metadata.activeRelease.hostingVersion || !metadata.activeRelease.rulesetName) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Missing activeRelease baseline" };
      fail(
        "Durable release metadata does not record a complete activeRelease (hostingVersion and rulesetName). Stopping before mutation."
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
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Hosting inspection failed" };
      fail(liveHosting.error);
    }
    if (!liveRules.ok) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Rules inspection failed" };
      fail(liveRules.error);
    }

    // Drift detection against recorded activeRelease.
    const driftMismatches = [];
    if (liveHosting.versionName !== metadata.activeRelease.hostingVersion) {
      driftMismatches.push(
        `Hosting version drift: recorded '${metadata.activeRelease.hostingVersion}', actual live '${liveHosting.versionName ?? "none"}'`
      );
    }
    if (liveRules.rulesetName !== metadata.activeRelease.rulesetName) {
      driftMismatches.push(
        `Firestore Rules drift: recorded '${metadata.activeRelease.rulesetName}', actual live '${liveRules.rulesetName ?? "none"}'`
      );
    }
    if (driftMismatches.length > 0) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Unexplained cloud state drift" };
      fail(
        `Unexplained difference between recorded activeRelease and actual cloud state: ${driftMismatches.join("; ")}. Stopping for reconciliation.`,
        {
          nextSteps: [
            "Compare live Firebase Hosting and Firestore Rules versions against release-metadata.json.",
            "Reconcile the out-of-band cloud change before attempting manual rollback.",
          ],
        }
      );
    }

    // Resolve rollback target strictly from previousSuccessfulRelease (never silently substitute).
    const targetRelease = metadata.previousSuccessfulRelease;
    if (!targetRelease) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "No previousSuccessfulRelease recorded" };
      fail(
        `No previous successful release is recorded before active release ${metadata.activeRelease.tag}. Stopping before mutation without substituting another version.`,
        {
          nextSteps: [
            "At least two verified successful releases are required for automated rollback, or the active release is already the earliest recorded release.",
            "If production has a functional bug, cut and deploy a forward fix tag.",
          ],
        }
      );
    }

    if (
      typeof targetRelease.tag !== "string" ||
      !CANONICAL_TAG_RE.test(targetRelease.tag) ||
      typeof targetRelease.commit !== "string" ||
      !FULL_COMMIT_SHA_RE.test(targetRelease.commit) ||
      typeof targetRelease.hostingVersion !== "string" ||
      !targetRelease.hostingVersion.trim() ||
      typeof targetRelease.rulesetName !== "string" ||
      !targetRelease.rulesetName.trim()
    ) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Incomplete previousSuccessfulRelease" };
      fail(
        "Recorded previousSuccessfulRelease is missing required tag, commit, hostingVersion, or rulesetName. Stopping before mutation without substituting another release."
      );
    }

    if (
      Object.prototype.hasOwnProperty.call(metadata.knownTags, targetRelease.tag) &&
      metadata.knownTags[targetRelease.tag] !== targetRelease.commit
    ) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Target tag/commit mismatch" };
      fail(
        `Recorded previousSuccessfulRelease ${targetRelease.tag}@${targetRelease.commit} conflicts with knownTags[${targetRelease.tag}]=${metadata.knownTags[targetRelease.tag]}.`
      );
    }

    if (
      targetRelease.hostingVersion === metadata.activeRelease.hostingVersion &&
      targetRelease.rulesetName === metadata.activeRelease.rulesetName
    ) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Target equals activeRelease" };
      fail(
        `Recorded previousSuccessfulRelease (${targetRelease.tag}) references the exact same Hosting version and Rules ruleset as activeRelease (${metadata.activeRelease.tag}). Stopping before mutation.`
      );
    }

    ctx.targetRelease = targetRelease;
    ctx.tag = targetRelease.tag;
    ctx.commit = targetRelease.commit;

    // Verify retained Hosting version and Rules ruleset actually exist and are servable BEFORE mutation.
    const [retainedHosting, retainedRules] = await Promise.all([
      cloudClient.getHostingVersion({ versionName: targetRelease.hostingVersion }),
      cloudClient.getRuleset({ rulesetName: targetRelease.rulesetName }),
    ]);

    if (!retainedHosting.ok) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Retained Hosting check failed" };
      fail(retainedHosting.error);
    }
    if (!retainedRules.ok) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Retained Ruleset check failed" };
      fail(retainedRules.error);
    }

    const retentionErrors = [];
    if (!retainedHosting.exists) {
      retentionErrors.push(`retained Hosting version '${targetRelease.hostingVersion}' is missing`);
    } else if (retainedHosting.status !== "FINALIZED") {
      retentionErrors.push(
        `retained Hosting version '${targetRelease.hostingVersion}' has non-servable status '${retainedHosting.status ?? "unknown"}' (expected FINALIZED)`
      );
    }
    if (!retainedRules.exists) {
      retentionErrors.push(`retained Firestore ruleset '${targetRelease.rulesetName}' is missing`);
    }

    if (retentionErrors.length > 0) {
      ctx.steps.revalidation_and_target = { status: "failed", detail: "Retained target version unavailable" };
      fail(
        `Previous successful release ${targetRelease.tag} cannot be restored because ${retentionErrors.join(" and ")}. Stopping before mutation without silently substituting another release.`,
        {
          nextSteps: [
            `Verify Hosting version retention and Ruleset retention in Firebase project '${ctx.target.firebaseProjectId}'.`,
            "Do not delete versions listed in protectedVersions. Cut and deploy a forward fix release if the previous version is no longer retained.",
          ],
        }
      );
    }

    // 5. Capture current pre-rollback baseline and durably persist operation record BEFORE mutation.
    ctx.baseline = {
      capturedAt: new Date().toISOString(),
      activeRelease: metadata.activeRelease,
      hostingVersion: liveHosting.versionName,
      hostingReleaseName: liveHosting.releaseName ?? null,
      rulesetName: liveRules.rulesetName,
      rulesReleaseName: liveRules.releaseName ?? null,
    };

    const protectedVersions = computeProtectedVersions(metadata, ctx.baseline, targetRelease);
    const operationRecord = {
      schemaVersion: 1,
      operationId: ctx.operationId,
      type: "rollback",
      startedAt: nowIso,
      completedAt: null,
      status: "in_progress",
      fromRelease: {
        tag: metadata.activeRelease.tag,
        commit: metadata.activeRelease.commit,
        hostingVersion: liveHosting.versionName,
        rulesetName: liveRules.rulesetName,
      },
      requested: {
        tag: targetRelease.tag,
        commit: targetRelease.commit,
        hostingVersion: targetRelease.hostingVersion,
        rulesetName: targetRelease.rulesetName,
      },
      target: {
        ...ctx.target,
        databaseId: EXPECTED_DATABASE_ID,
      },
      baseline: ctx.baseline,
      protectedVersions,
      steps: {
        hosting_restore: { status: "pending" },
        rules_restore: { status: "pending" },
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
        type: "rollback",
        tag: targetRelease.tag,
        commit: targetRelease.commit,
        fromTag: metadata.activeRelease.tag,
        outcome: "in_progress",
        startedAt: nowIso,
        operationRecordPath: ctx.operationRecordPath,
      },
    };
    const metaPreWrite = await stateStore.writeReleaseMetadata(preMutationMetadata, metadataGeneration);
    metadataGeneration = metaPreWrite.generation;

    ctx.steps.revalidation_and_target = {
      status: "passed",
      detail: `validated target=${targetRelease.tag} (from=${metadata.activeRelease.tag}), retained versions verified`,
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

      // Compatibility-preserving recovery from a failed rollback restores Rules FIRST (to N), then Hosting (to N).
      const recoveryResult = await runAutomaticRecovery({
        cloudClient,
        stateStore,
        operationRecord,
        preMutationMetadata,
        metadataGeneration,
        ctx,
        operationType: "rollback",
        restoreOrder: "rules_first",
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

    // 6. Restore Firebase Hosting FIRST (compatibility-preserving rollback order: Hosting before Rules).
    await stateStore.renewLease(ctx.operationId, args.leaseDurationMs);
    console.log(
      `==> Restoring Firebase Hosting site ${ctx.target.firebaseHostingSite} to ${targetRelease.hostingVersion} (${targetRelease.tag})`
    );
    const hostingResult = await cloudClient.restoreHostingVersion({
      siteId: ctx.target.firebaseHostingSite,
      versionName: targetRelease.hostingVersion,
      message: `Manual rollback to ${targetRelease.tag} (${targetRelease.commit}) from ${metadata.activeRelease.tag} (${ctx.operationId})`,
    });

    operationRecord.steps.hosting_restore = {
      ...hostingResult,
      completedAt: new Date().toISOString(),
    };

    if (hostingResult.outcome !== "succeeded") {
      const stepStatus = hostingResult.outcome === "ambiguous" ? "ambiguous" : "failed";
      await recoverAndFail({
        triggerStage: "hosting_restore",
        triggerError: hostingResult.error,
        stepKey: "hosting_restore",
        stepStatus,
        stepResource: targetRelease.hostingVersion,
        stepDetail: hostingResult.error,
        message: `Firebase Hosting rollback restore failed (${stepStatus}): ${hostingResult.error}`,
      });
    }

    await stateStore.writeOperationRecord(ctx.operationId, operationRecord);
    ctx.steps.hosting_restore = {
      status: "passed",
      resource: hostingResult.versionName,
      detail: hostingResult.releaseName,
    };

    // 7. Restore named-database Firestore Rules SECOND.
    await stateStore.renewLease(ctx.operationId, args.leaseDurationMs);
    console.log(
      `==> Restoring Firestore Rules for database ${ctx.target.databaseId} to ${targetRelease.rulesetName} (${targetRelease.tag})`
    );
    const rulesResult = await cloudClient.restoreNamedDatabaseRules({
      projectId: ctx.target.firebaseProjectId,
      databaseId: ctx.target.databaseId,
      rulesetName: targetRelease.rulesetName,
    });

    operationRecord.steps.rules_restore = {
      ...rulesResult,
      completedAt: new Date().toISOString(),
    };

    if (rulesResult.outcome !== "succeeded") {
      const stepStatus = rulesResult.outcome === "ambiguous" ? "ambiguous" : "failed";
      await recoverAndFail({
        triggerStage: "rules_restore",
        triggerError: rulesResult.error,
        stepKey: "rules_restore",
        stepStatus,
        stepResource: targetRelease.rulesetName,
        stepDetail: rulesResult.error,
        message: `Firestore Rules rollback restore failed after Hosting restore (${stepStatus}): ${rulesResult.error}`,
      });
    }

    await stateStore.writeOperationRecord(ctx.operationId, operationRecord);
    ctx.steps.rules_restore = {
      status: "passed",
      resource: rulesResult.rulesetName,
      detail: rulesResult.releaseName,
    };

    // 8. Verify restored live references AND original public build identity.
    console.log(`==> Verifying restored live references and public build identity at ${verifyBaseUrl}`);
    const [afterHosting, afterRules] = await Promise.all([
      cloudClient.getLiveHostingRelease({ siteId: ctx.target.firebaseHostingSite }),
      cloudClient.getLiveRulesRelease({
        projectId: ctx.target.firebaseProjectId,
        databaseId: ctx.target.databaseId,
      }),
    ]);

    const refErrors = [];
    if (!afterHosting.ok) {
      refErrors.push(`post-rollback Hosting inspection failed: ${afterHosting.error}`);
    } else if (afterHosting.versionName !== targetRelease.hostingVersion) {
      refErrors.push(
        `live Hosting version is '${afterHosting.versionName ?? "none"}', expected '${targetRelease.hostingVersion}'`
      );
    }
    if (!afterRules.ok) {
      refErrors.push(`post-rollback Rules inspection failed: ${afterRules.error}`);
    } else if (afterRules.rulesetName !== targetRelease.rulesetName) {
      refErrors.push(
        `live Firestore Rules ruleset is '${afterRules.rulesetName ?? "none"}', expected '${targetRelease.rulesetName}'`
      );
    }

    if (refErrors.length > 0) {
      const errorSummary = refErrors.join("; ");
      operationRecord.steps.verify = {
        ok: false,
        referenceErrors: refErrors,
        completedAt: new Date().toISOString(),
      };
      await recoverAndFail({
        triggerStage: "post_rollback_verification",
        triggerError: errorSummary,
        stepKey: "post_rollback_verification",
        stepStatus: "failed",
        stepDetail: errorSummary,
        message: `Post-rollback remote reference verification failed: ${errorSummary}`,
      });
    }

    const verifyResult = await verifyHttpEndpointWithRetries(
      verifyBaseUrl,
      { tag: targetRelease.tag, commit: targetRelease.commit },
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
      verifiedHostingVersion: afterHosting.versionName,
      verifiedRulesetName: afterRules.rulesetName,
      completedAt: new Date().toISOString(),
    };

    if (!verifyResult.ok) {
      const errorSummary = verifyResult.errors.join("; ");
      await recoverAndFail({
        triggerStage: "post_rollback_verification",
        triggerError: errorSummary,
        stepKey: "post_rollback_verification",
        stepStatus: "failed",
        stepDetail: `${verifyResult.attempts} attempt(s): ${errorSummary}`,
        message: `Post-rollback public build-identity verification failed after ${verifyResult.attempts} attempt(s): ${errorSummary}`,
      });
    }

    ctx.steps.post_rollback_verification = {
      status: "passed",
      detail: `references + original identity ${targetRelease.tag} verified in ${verifyResult.attempts} attempt(s) (${verifyResult.elapsedMs}ms)`,
    };

    // 9. Update activeRelease and previousSuccessfulRelease ONLY after verification passes.
    //    Never append a fake new forward release to releaseHistory or mutate knownTags.
    const verifiedAt = new Date().toISOString();
    const restoredActiveRelease = {
      tag: targetRelease.tag,
      commit: targetRelease.commit,
      hostingVersion: targetRelease.hostingVersion,
      hostingReleaseName: hostingResult.releaseName ?? targetRelease.hostingReleaseName ?? null,
      rulesetName: targetRelease.rulesetName,
      rulesReleaseName: rulesResult.releaseName ?? targetRelease.rulesReleaseName ?? null,
      operationId: targetRelease.operationId ?? null,
      verifiedAt: targetRelease.verifiedAt ?? null,
      ...(Object.prototype.hasOwnProperty.call(targetRelease, "previousReleaseRef")
        ? { previousReleaseRef: targetRelease.previousReleaseRef }
        : {}),
      restoredAt: verifiedAt,
      restoredByOperationId: ctx.operationId,
    };

    const nextPrevious = resolvePriorReleaseBeforeTarget(metadata.releaseHistory, targetRelease);
    const nextMetadata = {
      schemaVersion: 1,
      knownTags: { ...metadata.knownTags },
      activeRelease: restoredActiveRelease,
      previousSuccessfulRelease: nextPrevious,
      protectedVersions: computeProtectedVersions(
        {
          activeRelease: restoredActiveRelease,
          previousSuccessfulRelease: nextPrevious,
          protectedVersions: metadata.protectedVersions,
        },
        ctx.baseline
      ),
      releaseHistory: Array.isArray(metadata.releaseHistory) ? metadata.releaseHistory : [],
      lastOperation: {
        operationId: ctx.operationId,
        type: "rollback",
        tag: targetRelease.tag,
        commit: targetRelease.commit,
        fromTag: metadata.activeRelease.tag,
        outcome: "verified",
        startedAt: nowIso,
        completedAt: verifiedAt,
        operationRecordPath: ctx.operationRecordPath,
      },
    };

    operationRecord.status = "verified";
    operationRecord.completedAt = verifiedAt;
    operationRecord.restored = restoredActiveRelease;
    await stateStore.writeOperationRecord(ctx.operationId, operationRecord);
    await stateStore.writeReleaseMetadata(nextMetadata, metadataGeneration);

    ctx.steps.record_rollback = {
      status: "passed",
      resource: ctx.metadataObjectPath,
      detail: `activeRelease=${targetRelease.tag}, previousSuccessfulRelease=${nextPrevious?.tag ?? "none"}`,
    };
    ctx.outcome = "verified";
    ctx.nextSteps.push(
      `Production verified back on ${targetRelease.tag} (${targetRelease.commit}). Note: rollback does not reverse Firestore Game data writes and Rules propagation is not instantaneous.`
    );
    ctx.nextSteps.push(
      `Subsequent ordinary releases must be strictly greater than ${targetRelease.tag} (numeric comparison).`
    );
    console.log(
      `Rollback to ${targetRelease.tag} (${targetRelease.commit}) verified (Hosting=${targetRelease.hostingVersion}, Rules=${targetRelease.rulesetName}).`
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
