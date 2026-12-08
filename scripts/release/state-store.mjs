/**
 * Durable cloud state store and exclusive FIFO coordination mechanism
 * backed by Google Cloud Storage JSON API with generation preconditions (CAS).
 *
 * Designed to be reused by forward deployment, automatic recovery, and manual rollback.
 * Never touches Firestore Game data or Mission Bank data.
 */
import { COORDINATION_OBJECT, RELEASE_METADATA_OBJECT } from "./constants.mjs";

const DEFAULT_GCS_API_BASE = "https://storage.googleapis.com";
const MAX_CAS_ATTEMPTS = 25;

export class StateStoreError extends Error {
  constructor(message, code, details = {}) {
    super(message);
    this.name = "StateStoreError";
    this.code = code;
    this.details = details;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function encodeObjectPath(prefix, objectName) {
  const cleanPrefix = (prefix ?? "").replace(/^\/+|\/+$/g, "");
  const cleanName = objectName.replace(/^\/+/, "");
  return cleanPrefix ? `${cleanPrefix}/${cleanName}` : cleanName;
}

export function createStateStore({
  bucket,
  prefix = "release-state",
  accessToken,
  apiBase = process.env.GCS_API_BASE || DEFAULT_GCS_API_BASE,
  requestTimeoutMs = 15000,
}) {
  if (!bucket) {
    throw new StateStoreError("Missing RELEASE_METADATA_BUCKET for durable state store.", "missing_bucket");
  }
  if (!accessToken) {
    throw new StateStoreError("Missing short-lived OAuth access token for durable state store.", "missing_token");
  }

  const normalizedBase = apiBase.replace(/\/+$/, "");

  function authHeaders(extra = {}) {
    return {
      Authorization: `Bearer ${accessToken}`,
      ...extra,
    };
  }

  async function readJsonObject(objectName) {
    const fullName = encodeObjectPath(prefix, objectName);
    const url = `${normalizedBase}/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(fullName)}?alt=media`;
    let res;
    try {
      res = await fetch(url, {
        method: "GET",
        headers: authHeaders({ "Cache-Control": "no-cache" }),
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
    } catch (err) {
      throw new StateStoreError(
        `Failed to read state object ${fullName}: ${err instanceof Error ? err.message : String(err)}`,
        "network_error"
      );
    }

    if (res.status === 404) {
      return { exists: false, data: null, generation: "0", objectPath: `gs://${bucket}/${fullName}` };
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new StateStoreError(
        `State store read failed for ${fullName} (HTTP ${res.status}): ${body.slice(0, 300)}`,
        "read_failed",
        { httpStatus: res.status }
      );
    }

    const generation = res.headers.get("x-goog-generation") ?? "1";
    let data;
    try {
      data = await res.json();
    } catch (err) {
      throw new StateStoreError(
        `State object ${fullName} contains invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
        "invalid_json"
      );
    }

    return { exists: true, data, generation, objectPath: `gs://${bucket}/${fullName}` };
  }

  async function writeJsonObjectCas(objectName, data, expectedGeneration) {
    const fullName = encodeObjectPath(prefix, objectName);
    const params = new URLSearchParams({
      uploadType: "media",
      name: fullName,
    });
    if (expectedGeneration !== undefined && expectedGeneration !== null) {
      params.set("ifGenerationMatch", String(expectedGeneration));
    }
    const url = `${normalizedBase}/upload/storage/v1/b/${encodeURIComponent(bucket)}/o?${params.toString()}`;
    const body = `${JSON.stringify(data, null, 2)}\n`;

    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json; charset=utf-8" }),
        body,
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
    } catch (err) {
      throw new StateStoreError(
        `Failed to write state object ${fullName}: ${err instanceof Error ? err.message : String(err)}`,
        "network_error"
      );
    }

    if (res.status === 412) {
      return { ok: false, conflict: true, generation: null, objectPath: `gs://${bucket}/${fullName}` };
    }
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new StateStoreError(
        `State store write failed for ${fullName} (HTTP ${res.status}): ${errBody.slice(0, 300)}`,
        "write_failed",
        { httpStatus: res.status }
      );
    }

    let meta = {};
    try {
      meta = await res.json();
    } catch {
      // Some proxies may return empty body on 200; fall back to header.
    }
    const generation = String(meta.generation ?? res.headers.get("x-goog-generation") ?? "1");
    return { ok: true, conflict: false, generation, objectPath: `gs://${bucket}/${fullName}` };
  }

  async function readReleaseMetadata() {
    const res = await readJsonObject(RELEASE_METADATA_OBJECT);
    return {
      exists: res.exists,
      metadata: res.data,
      generation: res.generation,
      objectPath: res.objectPath,
    };
  }

  async function writeReleaseMetadata(metadata, expectedGeneration) {
    const res = await writeJsonObjectCas(RELEASE_METADATA_OBJECT, metadata, expectedGeneration);
    if (res.conflict) {
      throw new StateStoreError(
        "Concurrent modification detected while writing release-metadata.json.",
        "cas_conflict"
      );
    }
    return res;
  }

  async function writeOperationRecord(operationId, record) {
    const objectName = `operations/${operationId}.json`;
    const res = await writeJsonObjectCas(objectName, record, undefined);
    return res;
  }

  function normalizeCoordination(raw) {
    if (!raw || typeof raw !== "object") {
      return { schemaVersion: 1, active: null, queue: [] };
    }
    return {
      schemaVersion: 1,
      active: raw.active ?? null,
      queue: Array.isArray(raw.queue) ? raw.queue : [],
    };
  }

  async function casCoordination(mutator) {
    for (let attempt = 1; attempt <= MAX_CAS_ATTEMPTS; attempt += 1) {
      const current = await readJsonObject(COORDINATION_OBJECT);
      const state = normalizeCoordination(current.data);
      const result = mutator(state);
      if (!result.write) {
        return result.returnValue;
      }
      const writeRes = await writeJsonObjectCas(COORDINATION_OBJECT, result.nextState, current.generation);
      if (writeRes.ok) {
        return result.returnValue;
      }
      await sleep(Math.min(25 * attempt, 250) + Math.floor(Math.random() * 25));
    }
    throw new StateStoreError(
      "Exceeded maximum CAS retries updating production coordination state.",
      "coordination_cas_exhausted"
    );
  }

  async function removeSelfFromQueue(operationId) {
    try {
      await casCoordination((state) => {
        const filtered = state.queue.filter((entry) => entry.operationId !== operationId);
        if (filtered.length === state.queue.length) {
          return { write: false, returnValue: false };
        }
        return {
          write: true,
          nextState: { ...state, queue: filtered },
          returnValue: true,
        };
      });
    } catch {
      // Best-effort cleanup on timeout/error; never mask the original error.
    }
  }

  async function acquireExclusiveAccess({
    operationId,
    type = "deploy",
    tag = null,
    commit = null,
    pollIntervalMs = 2000,
    waitTimeoutMs = 300000,
    leaseDurationMs = 900000,
  }) {
    const startedAt = Date.now();
    const waiterLeaseMs = Math.max(pollIntervalMs * 10, 60000);
    let enqueued = false;
    let queuePositionSeen = 0;

    while (true) {
      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      const leaseExpiresIso = new Date(now + leaseDurationMs).toISOString();
      const waiterExpiresIso = new Date(now + waiterLeaseMs).toISOString();

      const step = await casCoordination((state) => {
        const active = state.active;
        // Prune crashed/dead waiters whose heartbeat lease expired, without touching live queued entries.
        const liveQueue = state.queue.filter(
          (entry) =>
            entry.operationId === operationId || !entry.waiterExpiresAt || Date.parse(entry.waiterExpiresAt) > now
        );
        const prunedDeadWaiters = liveQueue.length !== state.queue.length;

        if (active && active.operationId === operationId) {
          return { write: false, returnValue: { status: "acquired", waitedMs: now - startedAt } };
        }

        const alreadyQueuedIndex = liveQueue.findIndex((entry) => entry.operationId === operationId);

        // If no active operation and either queue is empty or we are at the head of FIFO queue, acquire immediately.
        if (!active && (liveQueue.length === 0 || alreadyQueuedIndex === 0)) {
          const nextQueue = alreadyQueuedIndex === 0 ? liveQueue.slice(1) : liveQueue;
          const nextActive = {
            operationId,
            type,
            tag,
            commit,
            acquiredAt: nowIso,
            heartbeatAt: nowIso,
            leaseExpiresAt: leaseExpiresIso,
          };
          return {
            write: true,
            nextState: { schemaVersion: 1, active: nextActive, queue: nextQueue },
            returnValue: { status: "acquired", waitedMs: now - startedAt },
          };
        }

        // If active lock lease expired, do not silently overwrite/interrupt; stop for reconciliation.
        if (active && active.leaseExpiresAt && Date.parse(active.leaseExpiresAt) <= now) {
          return {
            write: false,
            returnValue: { status: "stale_lock", active },
          };
        }

        // Ensure we are preserved in the FIFO queue without replacing or dropping any existing entry.
        if (alreadyQueuedIndex === -1) {
          const nextQueue = [
            ...liveQueue,
            {
              operationId,
              type,
              tag,
              commit,
              enqueuedAt: nowIso,
              heartbeatAt: nowIso,
              waiterExpiresAt: waiterExpiresIso,
            },
          ];
          return {
            write: true,
            nextState: { schemaVersion: 1, active, queue: nextQueue },
            returnValue: {
              status: "queued",
              position: nextQueue.length,
              activeOperationId: active?.operationId ?? null,
            },
          };
        }

        // Refresh our waiter heartbeat while queued so we are not treated as a crashed runner.
        const refreshedQueue = liveQueue.map((entry, idx) =>
          idx === alreadyQueuedIndex ? { ...entry, heartbeatAt: nowIso, waiterExpiresAt: waiterExpiresIso } : entry
        );
        return {
          write:
            prunedDeadWaiters ||
            !liveQueue[alreadyQueuedIndex].heartbeatAt ||
            now - Date.parse(liveQueue[alreadyQueuedIndex].heartbeatAt) >= Math.floor(waiterLeaseMs / 3),
          nextState: { schemaVersion: 1, active, queue: refreshedQueue },
          returnValue: {
            status: "waiting",
            position: alreadyQueuedIndex + 1,
            activeOperationId: active?.operationId ?? null,
          },
        };
      });

      if (step.status === "acquired") {
        return {
          acquired: true,
          operationId,
          waitedMs: step.waitedMs,
          wasQueued: enqueued,
        };
      }

      if (step.status === "stale_lock") {
        await removeSelfFromQueue(operationId);
        throw new StateStoreError(
          `Active production lock held by operation ${step.active.operationId} (${step.active.type}, tag=${step.active.tag ?? "n/a"}) has an expired lease (${step.active.leaseExpiresAt}). Stopping for operator reconciliation instead of overwriting.`,
          "stale_lock",
          { active: step.active }
        );
      }

      if (step.status === "queued") {
        enqueued = true;
        queuePositionSeen = step.position;
        console.log(
          `Production lock busy (active=${step.activeOperationId}); operation ${operationId} queued at position ${queuePositionSeen}.`
        );
      }

      const elapsed = Date.now() - startedAt;
      if (elapsed >= waitTimeoutMs) {
        await removeSelfFromQueue(operationId);
        throw new StateStoreError(
          `Timed out waiting for exclusive production access after ${elapsed}ms (active=${step.activeOperationId}, queuePosition=${step.position}).`,
          "lock_timeout",
          { activeOperationId: step.activeOperationId, queuePosition: step.position }
        );
      }

      await sleep(Math.min(pollIntervalMs, Math.max(10, waitTimeoutMs - elapsed)));
    }
  }

  async function renewLease(operationId, leaseDurationMs = 900000) {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const leaseExpiresIso = new Date(now + leaseDurationMs).toISOString();
    return casCoordination((state) => {
      if (!state.active || state.active.operationId !== operationId) {
        return { write: false, returnValue: false };
      }
      return {
        write: true,
        nextState: {
          ...state,
          active: {
            ...state.active,
            heartbeatAt: nowIso,
            leaseExpiresAt: leaseExpiresIso,
          },
        },
        returnValue: true,
      };
    });
  }

  async function releaseExclusiveAccess(operationId) {
    return casCoordination((state) => {
      const ownsActive = state.active && state.active.operationId === operationId;
      const nextQueue = state.queue.filter((entry) => entry.operationId !== operationId);
      const changedQueue = nextQueue.length !== state.queue.length;
      if (!ownsActive && !changedQueue) {
        return { write: false, returnValue: false };
      }
      return {
        write: true,
        nextState: {
          schemaVersion: 1,
          active: ownsActive ? null : state.active,
          queue: nextQueue,
        },
        returnValue: ownsActive,
      };
    });
  }

  return {
    readJsonObject,
    writeJsonObjectCas,
    readReleaseMetadata,
    writeReleaseMetadata,
    writeOperationRecord,
    acquireExclusiveAccess,
    renewLease,
    releaseExclusiveAccess,
  };
}
