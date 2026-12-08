/**
 * Automatic deployment recovery orchestrator.
 *
 * Triggered whenever a forward production mutation (Rules deploy, Hosting deploy)
 * or post-publication verification fails. Runs under the same exclusive production
 * coordination lock as the forward attempt.
 *
 * Design guarantees:
 *   - Inspects actual live cloud state after failures/timeouts before deciding what changed.
 *   - Restores affected resources in compatibility-preserving order: Hosting FIRST, then Rules.
 *   - Reuses exact captured baseline versions without rebuilding an old commit or guessing.
 *   - Independently attempts recovery of each affected resource even if the other fails.
 *   - Verifies restored resource references and previous served identity when available.
 *   - Never deletes resources or invents a baseline during bootstrap / partial baseline.
 *   - Never advances activeRelease, previousSuccessfulRelease, releaseHistory, or knownTags.
 *   - Preserves durable operation evidence and emits concrete manual takeover instructions.
 */
import { verifyHttpEndpointWithRetries } from "./verify-artifact-identity.mjs";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithBoundedRetries(fn, { maxAttempts = 3, retryDelayMs = 2000, maxWaitMs = 60000, shouldRetry }) {
  const startedAt = Date.now();
  let attempts = 0;
  let lastResult = null;

  while (attempts < maxAttempts) {
    attempts += 1;
    lastResult = await fn(attempts);
    if (!shouldRetry(lastResult)) {
      break;
    }
    const elapsed = Date.now() - startedAt;
    if (attempts >= maxAttempts || elapsed >= maxWaitMs) {
      break;
    }
    await sleep(Math.min(retryDelayMs, Math.max(10, maxWaitMs - elapsed)));
  }

  return {
    result: lastResult,
    attempts,
    elapsedMs: Date.now() - startedAt,
  };
}

function buildManualNextSteps({
  ctx,
  operationType = "deploy",
  triggerStage,
  triggerError,
  hostingRecovery,
  rulesRecovery,
  persistErrors,
}) {
  const steps = [];
  const { firebaseProjectId, firebaseHostingSite, databaseId, productionUrl } = ctx.target;
  const baseline = ctx.baseline;

  if (operationType === "rollback") {
    steps.push(
      `Manual rollback to ${ctx.tag ?? "unknown"} (${ctx.commit ?? "unknown"}) failed at stage '${triggerStage}' (${triggerError}) and remains FAILED. activeRelease, previousSuccessfulRelease, and releaseHistory were NOT modified.`
    );
  } else {
    steps.push(
      `Original deployment of ${ctx.tag} (${ctx.commit}) failed at stage '${triggerStage}' (${triggerError}) and remains FAILED. activeRelease and previousSuccessfulRelease were NOT advanced.`
    );
  }

  if (hostingRecovery.status === "verified") {
    const idNote =
      hostingRecovery.publicIdentityStatus === "verified"
        ? `and public build identity (${baseline.activeRelease.tag}@${baseline.activeRelease.commit}) was verified`
        : "and live Hosting version reference was verified (no prior activeRelease identity was recorded for HTTP verification)";
    steps.push(
      `Hosting recovery VERIFIED: site '${firebaseHostingSite}' restored to '${hostingRecovery.baselineTarget}' ${idNote}.`
    );
  } else if (hostingRecovery.status === "unchanged") {
    steps.push(
      `Hosting UNCHANGED: live Hosting version for site '${firebaseHostingSite}' remained at baseline '${hostingRecovery.baselineTarget ?? "none"}'.`
    );
  } else if (hostingRecovery.status === "missing_baseline") {
    steps.push(
      `Manual action required (Hosting — no baseline): site '${firebaseHostingSite}' was mutated to '${hostingRecovery.observedBeforeRecovery ?? "unknown"}' during bootstrap/partial-baseline deployment and has no prior baseline Hosting version to restore. Do not delete Game data; inspect '${productionUrl}' and deploy a fixed release or manually release a known-good Hosting version.`
    );
  } else {
    const targetText = hostingRecovery.baselineTarget
      ? `restore site '${firebaseHostingSite}' to captured baseline version '${hostingRecovery.baselineTarget}' via Firebase Hosting API (POST /v1beta1/sites/${firebaseHostingSite}/releases?versionName=${hostingRecovery.baselineTarget})`
      : `inspect site '${firebaseHostingSite}' in project '${firebaseProjectId}' (no baseline Hosting version was captured)`;
    steps.push(
      `Manual takeover required (Hosting — ${hostingRecovery.status}): observed='${hostingRecovery.observedAfterRecovery ?? hostingRecovery.observedBeforeRecovery ?? "unknown"}', error='${hostingRecovery.error ?? "see operation record"}'. Action: ${targetText}, then verify '${productionUrl}'.`
    );
  }

  if (rulesRecovery.status === "verified") {
    steps.push(
      `Firestore Rules recovery VERIFIED: release 'cloud.firestore/${databaseId}' in project '${firebaseProjectId}' restored to '${rulesRecovery.baselineTarget}'.`
    );
  } else if (rulesRecovery.status === "unchanged") {
    steps.push(
      `Firestore Rules UNCHANGED: release 'cloud.firestore/${databaseId}' in project '${firebaseProjectId}' remained at baseline '${rulesRecovery.baselineTarget ?? "none"}'.`
    );
  } else if (rulesRecovery.status === "missing_baseline") {
    steps.push(
      `Manual action required (Firestore Rules — no baseline): release 'cloud.firestore/${databaseId}' in project '${firebaseProjectId}' was mutated to '${rulesRecovery.observedBeforeRecovery ?? "unknown"}' during bootstrap/partial-baseline deployment and has no prior baseline ruleset to restore. Inspect the live ruleset and reconcile before running another release.`
    );
  } else {
    const targetText = rulesRecovery.baselineTarget
      ? `restore release 'cloud.firestore/${databaseId}' in project '${firebaseProjectId}' to captured baseline ruleset '${rulesRecovery.baselineTarget}' via Firebase Rules API (PATCH /v1/projects/${firebaseProjectId}/releases/cloud.firestore/${databaseId})`
      : `inspect release 'cloud.firestore/${databaseId}' in project '${firebaseProjectId}' (no baseline ruleset was captured)`;
    steps.push(
      `Manual takeover required (Firestore Rules — ${rulesRecovery.status}): observed='${rulesRecovery.observedAfterRecovery ?? rulesRecovery.observedBeforeRecovery ?? "unknown"}', error='${rulesRecovery.error ?? "see operation record"}'. Action: ${targetText}.`
    );
  }

  if (persistErrors.length > 0) {
    steps.push(
      `Durable metadata persistence encountered error(s) during recovery: ${persistErrors.join("; ")}. Inspect '${ctx.operationRecordPath ?? "operations/<operationId>.json"}' and '${ctx.metadataObjectPath ?? "release-metadata.json"}' in GCS before retrying.`
    );
  }

  const fullyRecovered =
    (hostingRecovery.status === "verified" || hostingRecovery.status === "unchanged") &&
    (rulesRecovery.status === "verified" || rulesRecovery.status === "unchanged") &&
    persistErrors.length === 0;

  if (!fullyRecovered) {
    steps.push(
      `Reconciliation required before next release: inspect durable operation evidence at '${ctx.operationRecordPath ?? "n/a"}' and metadata at '${ctx.metadataObjectPath ?? "n/a"}'. Automatic recovery is best-effort and cannot be guaranteed during cloud API outages, expired credentials, or runner interruption.`
    );
  } else if (operationType === "rollback") {
    steps.push(
      `Production was verified back to its pre-rollback baseline (${baseline.activeRelease?.tag ?? "unknown"}). Investigate the '${triggerStage}' failure before retrying rollback or cutting a forward fix release.`
    );
  } else {
    steps.push(
      `Production was verified back to its pre-attempt baseline. Fix the root cause of the '${triggerStage}' failure and cut a new release tag.`
    );
  }

  return steps;
}

export async function runAutomaticRecovery({
  cloudClient,
  stateStore,
  operationRecord,
  preMutationMetadata,
  metadataGeneration,
  ctx,
  operationType = "deploy",
  restoreOrder = "hosting_first",
  triggerStage,
  triggerError,
  verifyBaseUrl,
  leaseDurationMs,
  recoveryMaxAttempts = 3,
  recoveryRetryDelayMs = 2000,
  recoveryMaxWaitMs = 60000,
  recoveryVerifyMaxAttempts = 6,
  recoveryVerifyRetryDelayMs = 2000,
  recoveryVerifyMaxWaitMs = 30000,
  verifyRequestTimeoutMs = 10000,
}) {
  const startedAt = new Date().toISOString();
  const persistErrors = [];
  let currentMetadataGen = metadataGeneration;

  const safeRenewLease = async () => {
    try {
      await stateStore.renewLease(ctx.operationId, leaseDurationMs);
    } catch (err) {
      persistErrors.push(`lease renew failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const safePersistOperation = async () => {
    try {
      await stateStore.writeOperationRecord(ctx.operationId, operationRecord);
    } catch (err) {
      persistErrors.push(`operation record write failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const safePersistMetadata = async (lastOpPatch) => {
    try {
      const res = await stateStore.writeReleaseMetadata(
        {
          ...preMutationMetadata,
          lastOperation: {
            ...preMutationMetadata.lastOperation,
            ...lastOpPatch,
          },
        },
        currentMetadataGen
      );
      currentMetadataGen = res.generation;
    } catch (err) {
      persistErrors.push(`release-metadata write failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  console.log(`==> Triggering automatic recovery after '${triggerStage}' failure`);
  await safeRenewLease();

  operationRecord.status = "recovering";
  operationRecord.failureReason = triggerError;
  operationRecord.mutationMayHaveOccurred = true;
  operationRecord.recovery = {
    triggered: true,
    triggerStage,
    startedAt,
    completedAt: null,
    overallStatus: "in_progress",
    inspection: {
      hosting: null,
      rules: null,
    },
    resources: {
      hosting: null,
      rules: null,
    },
  };

  await safePersistOperation();
  await safePersistMetadata({
    outcome: "recovering",
    mutationMayHaveOccurred: true,
    recoveryStatus: "in_progress",
  });

  // 1. Inspect actual remote cloud state before deciding what changed.
  const retryOpts = {
    maxAttempts: recoveryMaxAttempts,
    retryDelayMs: recoveryRetryDelayMs,
    maxWaitMs: recoveryMaxWaitMs,
  };

  const [hostingInspectRun, rulesInspectRun] = await Promise.all([
    runWithBoundedRetries(() => cloudClient.getLiveHostingRelease({ siteId: ctx.target.firebaseHostingSite }), {
      ...retryOpts,
      shouldRetry: (res) => !res.ok && res.outcome === "ambiguous",
    }),
    runWithBoundedRetries(
      () =>
        cloudClient.getLiveRulesRelease({
          projectId: ctx.target.firebaseProjectId,
          databaseId: ctx.target.databaseId,
        }),
      {
        ...retryOpts,
        shouldRetry: (res) => !res.ok && res.outcome === "ambiguous",
      }
    ),
  ]);

  const hostingInspect = hostingInspectRun.result;
  const rulesInspect = rulesInspectRun.result;
  operationRecord.recovery.inspection = {
    hosting: { ...hostingInspect, attempts: hostingInspectRun.attempts },
    rules: { ...rulesInspect, attempts: rulesInspectRun.attempts },
  };

  const baseline = ctx.baseline;

  // 2 & 3. Recover Hosting and Firestore Rules independently in compatibility-preserving order:
  //   - Forward deploy recovery ("hosting_first"): Hosting FIRST, then Rules.
  //   - Manual rollback recovery ("rules_first"): Rules FIRST, then Hosting.
  const hostingRecovery = {
    baselineTarget: baseline.hostingVersion ?? null,
    observedBeforeRecovery: hostingInspect.ok ? (hostingInspect.versionName ?? null) : null,
    observedAfterRecovery: null,
    changed: hostingInspect.ok ? (hostingInspect.versionName ?? null) !== (baseline.hostingVersion ?? null) : "unknown",
    status: "unconfirmed",
    attempts: 0,
    restoreResult: null,
    publicIdentityStatus: "not_applicable",
    publicIdentityVerification: null,
    error: null,
  };

  const rulesRecovery = {
    baselineTarget: baseline.rulesetName ?? null,
    observedBeforeRecovery: rulesInspect.ok ? (rulesInspect.rulesetName ?? null) : null,
    observedAfterRecovery: null,
    changed: rulesInspect.ok ? (rulesInspect.rulesetName ?? null) !== (baseline.rulesetName ?? null) : "unknown",
    status: "unconfirmed",
    attempts: 0,
    restoreResult: null,
    error: null,
  };

  const recoverHosting = async () => {
    try {
      if (hostingInspect.ok && !hostingRecovery.changed) {
        hostingRecovery.status = "unchanged";
        hostingRecovery.observedAfterRecovery = hostingInspect.versionName ?? null;
      } else if (hostingInspect.ok && hostingRecovery.changed && !baseline.hostingVersion) {
        hostingRecovery.status = "missing_baseline";
        hostingRecovery.observedAfterRecovery = hostingInspect.versionName ?? null;
        hostingRecovery.error =
          "Hosting was mutated during bootstrap/partial-baseline deployment and has no captured baseline version to restore.";
      } else if (!hostingInspect.ok && triggerStage === "rules_deploy") {
        // Hosting deployment was never started, but inspection failed so state could not be independently confirmed.
        hostingRecovery.status = "unconfirmed";
        hostingRecovery.error = `Hosting was not deployed by this attempt, but live inspection failed: ${hostingInspect.error}`;
      } else if (!hostingInspect.ok && !baseline.hostingVersion) {
        hostingRecovery.status = "unconfirmed";
        hostingRecovery.error = `Live Hosting inspection failed and no baseline Hosting version exists: ${hostingInspect.error}`;
      } else {
        // Either Hosting changed from a known baseline, or inspection failed after Hosting may have been mutated (idempotent restore).
        await safeRenewLease();
        console.log(
          `==> Restoring Firebase Hosting site ${ctx.target.firebaseHostingSite} to baseline ${baseline.hostingVersion}`
        );
        const restoreRun = await runWithBoundedRetries(
          () =>
            cloudClient.restoreHostingVersion({
              siteId: ctx.target.firebaseHostingSite,
              versionName: baseline.hostingVersion,
              message: `Automatic recovery for failed ${operationType} ${ctx.tag ?? "unknown"} (${ctx.operationId}) restoring ${baseline.hostingVersion}`,
            }),
          {
            ...retryOpts,
            shouldRetry: (res) => res.outcome === "ambiguous",
          }
        );

        hostingRecovery.attempts = restoreRun.attempts;
        hostingRecovery.restoreResult = restoreRun.result;

        // Independently re-inspect live Hosting reference after restore attempt.
        const afterHostingRun = await runWithBoundedRetries(
          () => cloudClient.getLiveHostingRelease({ siteId: ctx.target.firebaseHostingSite }),
          {
            ...retryOpts,
            shouldRetry: (res) => !res.ok && res.outcome === "ambiguous",
          }
        );
        const afterHosting = afterHostingRun.result;

        if (!afterHosting.ok) {
          hostingRecovery.status = "unconfirmed";
          hostingRecovery.error = restoreRun.result.error
            ? `${restoreRun.result.error}; post-recovery inspection failed: ${afterHosting.error}`
            : `Post-recovery Hosting inspection failed: ${afterHosting.error}`;
        } else {
          hostingRecovery.observedAfterRecovery = afterHosting.versionName ?? null;
          if (afterHosting.versionName !== baseline.hostingVersion) {
            hostingRecovery.status = "failed";
            hostingRecovery.error =
              restoreRun.result.error ||
              `Live Hosting version after recovery is '${afterHosting.versionName ?? "none"}', expected baseline '${baseline.hostingVersion}'.`;
          } else if (baseline.activeRelease?.tag && baseline.activeRelease?.commit) {
            const publicVerify = await verifyHttpEndpointWithRetries(
              verifyBaseUrl,
              { tag: baseline.activeRelease.tag, commit: baseline.activeRelease.commit },
              {
                maxAttempts: recoveryVerifyMaxAttempts,
                retryDelayMs: recoveryVerifyRetryDelayMs,
                requestTimeoutMs: verifyRequestTimeoutMs,
                maxWaitMs: recoveryVerifyMaxWaitMs,
              }
            );
            hostingRecovery.publicIdentityVerification = publicVerify;
            if (publicVerify.ok) {
              hostingRecovery.publicIdentityStatus = "verified";
              hostingRecovery.status = "verified";
            } else {
              hostingRecovery.publicIdentityStatus = "unconfirmed";
              hostingRecovery.status = "unconfirmed";
              hostingRecovery.error = `Hosting reference matches baseline '${baseline.hostingVersion}', but public build identity verification for ${baseline.activeRelease.tag} failed: ${publicVerify.errors.join("; ")}`;
            }
          } else {
            hostingRecovery.publicIdentityStatus = "skipped_no_prior_identity";
            hostingRecovery.status = "verified";
          }
        }
      }
    } catch (err) {
      hostingRecovery.status = "failed";
      hostingRecovery.error = `Unexpected error during Hosting recovery: ${err instanceof Error ? err.message : String(err)}`;
    }

    operationRecord.recovery.resources.hosting = hostingRecovery;
    await safePersistOperation();
  };

  const recoverRules = async () => {
    try {
      if (rulesInspect.ok && !rulesRecovery.changed) {
        rulesRecovery.status = "unchanged";
        rulesRecovery.observedAfterRecovery = rulesInspect.rulesetName ?? null;
      } else if (rulesInspect.ok && rulesRecovery.changed && !baseline.rulesetName) {
        rulesRecovery.status = "missing_baseline";
        rulesRecovery.observedAfterRecovery = rulesInspect.rulesetName ?? null;
        rulesRecovery.error =
          "Firestore Rules were mutated during bootstrap/partial-baseline deployment and have no captured baseline ruleset to restore.";
      } else if (!rulesInspect.ok && triggerStage === "hosting_restore") {
        // Rules restoration was never started, but inspection failed so state could not be independently confirmed.
        rulesRecovery.status = "unconfirmed";
        rulesRecovery.error = `Firestore Rules were not mutated by this attempt, but live inspection failed: ${rulesInspect.error}`;
      } else if (!rulesInspect.ok && !baseline.rulesetName) {
        rulesRecovery.status = "unconfirmed";
        rulesRecovery.error = `Live Firestore Rules inspection failed and no baseline ruleset exists: ${rulesInspect.error}`;
      } else {
        await safeRenewLease();
        console.log(
          `==> Restoring Firestore Rules for database ${ctx.target.databaseId} to baseline ${baseline.rulesetName}`
        );
        const restoreRun = await runWithBoundedRetries(
          () =>
            cloudClient.restoreNamedDatabaseRules({
              projectId: ctx.target.firebaseProjectId,
              databaseId: ctx.target.databaseId,
              rulesetName: baseline.rulesetName,
            }),
          {
            ...retryOpts,
            shouldRetry: (res) => res.outcome === "ambiguous",
          }
        );

        rulesRecovery.attempts = restoreRun.attempts;
        rulesRecovery.restoreResult = restoreRun.result;

        // Independently re-inspect live Rules release after restore attempt.
        const afterRulesRun = await runWithBoundedRetries(
          () =>
            cloudClient.getLiveRulesRelease({
              projectId: ctx.target.firebaseProjectId,
              databaseId: ctx.target.databaseId,
            }),
          {
            ...retryOpts,
            shouldRetry: (res) => !res.ok && res.outcome === "ambiguous",
          }
        );
        const afterRules = afterRulesRun.result;

        if (!afterRules.ok) {
          rulesRecovery.status = "unconfirmed";
          rulesRecovery.error = restoreRun.result.error
            ? `${restoreRun.result.error}; post-recovery inspection failed: ${afterRules.error}`
            : `Post-recovery Firestore Rules inspection failed: ${afterRules.error}`;
        } else {
          rulesRecovery.observedAfterRecovery = afterRules.rulesetName ?? null;
          if (afterRules.rulesetName !== baseline.rulesetName) {
            rulesRecovery.status = "failed";
            rulesRecovery.error =
              restoreRun.result.error ||
              `Live Firestore Rules ruleset after recovery is '${afterRules.rulesetName ?? "none"}', expected baseline '${baseline.rulesetName}'.`;
          } else {
            rulesRecovery.status = "verified";
          }
        }
      }
    } catch (err) {
      rulesRecovery.status = "failed";
      rulesRecovery.error = `Unexpected error during Firestore Rules recovery: ${err instanceof Error ? err.message : String(err)}`;
    }

    operationRecord.recovery.resources.rules = rulesRecovery;
    await safePersistOperation();
  };

  if (restoreOrder === "rules_first") {
    await recoverRules();
    await recoverHosting();
  } else {
    await recoverHosting();
    await recoverRules();
  }

  // 4. Determine overall recovery status and durable operation outcome.
  const statuses = [hostingRecovery.status, rulesRecovery.status];
  const isClean = (s) => s === "verified" || s === "unchanged";
  const anyRestored = statuses.some((s) => s === "verified");

  let overallStatus;
  let opOutcome;
  if (statuses.every(isClean)) {
    overallStatus = "verified";
    opOutcome = "failed_recovered";
  } else if (statuses.includes("failed")) {
    overallStatus = anyRestored ? "partial" : "failed";
    opOutcome = "recovery_failed";
  } else if (statuses.includes("unconfirmed")) {
    overallStatus = anyRestored ? "partial" : "unconfirmed";
    opOutcome = "recovery_unconfirmed";
  } else {
    // missing_baseline (with or without another resource verified/unchanged)
    overallStatus = anyRestored ? "partial" : "missing_baseline";
    opOutcome = "recovery_incomplete";
  }

  const completedAt = new Date().toISOString();
  operationRecord.recovery.resources.rules = rulesRecovery;
  operationRecord.recovery.overallStatus = overallStatus;
  operationRecord.recovery.completedAt = completedAt;
  operationRecord.recovery.persistErrors = persistErrors;
  operationRecord.status = opOutcome;
  operationRecord.completedAt = completedAt;

  await safePersistOperation();

  // If any earlier durable persistence step (lease renew / operation record) failed
  // during an otherwise verified recovery, downgrade BEFORE writing release-metadata.json
  // so subsequent runs stop for reconciliation instead of seeing failed_recovered.
  if (persistErrors.length > 0 && opOutcome === "failed_recovered") {
    overallStatus = "unconfirmed";
    opOutcome = "recovery_unconfirmed";
    operationRecord.recovery.overallStatus = overallStatus;
    operationRecord.status = opOutcome;
  }

  await safePersistMetadata({
    outcome: opOutcome,
    completedAt,
    mutationMayHaveOccurred: true,
    recoveryStatus: overallStatus,
    recoveryResources: {
      hosting: hostingRecovery.status,
      rules: rulesRecovery.status,
    },
  });

  // Also downgrade if the final release-metadata.json write itself failed.
  if (persistErrors.length > 0 && opOutcome === "failed_recovered") {
    overallStatus = "unconfirmed";
    opOutcome = "recovery_unconfirmed";
  }

  const nextSteps = buildManualNextSteps({
    ctx,
    operationType,
    triggerStage,
    triggerError,
    hostingRecovery,
    rulesRecovery,
    persistErrors,
  });

  return {
    overallStatus,
    opOutcome,
    hostingRecovery,
    rulesRecovery,
    persistErrors,
    nextSteps,
  };
}
