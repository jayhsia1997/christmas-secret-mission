#!/usr/bin/env node
/**
 * Deterministic local fake cloud boundary for black-box release deployment tests.
 *
 * Implements:
 *   - Google Cloud Storage JSON API with real ifGenerationMatch CAS semantics
 *   - Firebase Rules REST API (scoped to named database releases)
 *   - Firebase Hosting REST API (versions, populateFiles, gzip upload, finalize, releases)
 *   - Public Hosting HTTP server serving the currently released version (or injected faults)
 *   - Control endpoint (`/__control/*`) for test setup, fault injection, and state inspection
 */
import http from "node:http";
import { gunzipSync } from "node:zlib";

const EXPECTED_TOKEN = process.env.FAKE_CLOUD_EXPECTED_TOKEN || "fake-oidc-short-lived-token";

const state = {
  gcs: new Map(), // key: `${bucket}/${object}` -> { body: string, generation: number }
  rulesets: new Map(), // name -> { name, content }
  rulesReleases: new Map(), // `${projectId}/${releaseId}` -> { name, rulesetName }
  hostingVersions: new Map(), // versionName -> { name, status, files: Map<path, Buffer>, hashes: Map<hash, path[]> }
  hostingReleases: new Map(), // siteId -> [{ name, version: { name }, message }]
  eventLog: [],
  disallowedRequests: [],
  activeMutations: 0,
  maxConcurrentMutations: 0,
  seq: { ruleset: 0, version: 0, release: 0 },
  faults: {},
  calls: { rulesGet: 0, rulesMutate: 0, hostingGet: 0, hostingMutate: 0, gcsRead: 0, gcsWrite: 0 },
  publicHits: 0,
};

function resetState() {
  state.gcs.clear();
  state.rulesets.clear();
  state.rulesReleases.clear();
  state.hostingVersions.clear();
  state.hostingReleases.clear();
  state.eventLog = [];
  state.disallowedRequests = [];
  state.activeMutations = 0;
  state.maxConcurrentMutations = 0;
  state.seq = { ruleset: 0, version: 0, release: 0 };
  state.faults = {};
  state.calls = { rulesGet: 0, rulesMutate: 0, hostingGet: 0, hostingMutate: 0, gcsRead: 0, gcsWrite: 0 };
  state.publicHits = 0;
}

function shouldTriggerFault(spec, { callNumber, targetValue, objectName } = {}) {
  if (!spec) {
    return false;
  }
  if (spec.onCall !== undefined && callNumber !== spec.onCall) {
    return false;
  }
  if (spec.afterCall !== undefined && callNumber <= spec.afterCall) {
    return false;
  }
  if (spec.untilCall !== undefined && callNumber > spec.untilCall) {
    return false;
  }
  if (spec.matchTarget !== undefined && targetValue !== spec.matchTarget) {
    return false;
  }
  if (spec.excludeTarget !== undefined && targetValue === spec.excludeTarget) {
    return false;
  }
  if (spec.matchObject !== undefined && (!objectName || !objectName.includes(spec.matchObject))) {
    return false;
  }
  if (spec.remaining !== undefined) {
    if (spec.remaining <= 0) {
      return false;
    }
    spec.remaining -= 1;
  }
  return true;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
  res.end(body);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function checkAuth(req, res) {
  const auth = req.headers.authorization || "";
  if (auth !== `Bearer ${EXPECTED_TOKEN}`) {
    sendJson(res, 401, { error: { message: "Invalid or missing short-lived OAuth Bearer token" } });
    return false;
  }
  return true;
}

function enterMutation(kind, target, details = {}) {
  state.activeMutations += 1;
  if (state.activeMutations > state.maxConcurrentMutations) {
    state.maxConcurrentMutations = state.activeMutations;
  }
  state.eventLog.push({
    ts: Date.now(),
    kind,
    target,
    ...details,
    concurrent: state.activeMutations,
  });
}

function leaveMutation() {
  state.activeMutations = Math.max(0, state.activeMutations - 1);
}

function getLatestHostingVersion(siteId) {
  const releases = state.hostingReleases.get(siteId) || [];
  if (releases.length === 0) {
    return null;
  }
  const latest = releases[0];
  return state.hostingVersions.get(latest.version.name) || null;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    const pathname = url.pathname;
    const method = req.method || "GET";

    // --- Test Control Endpoints ---
    if (pathname === "/__control/reset" && method === "POST") {
      resetState();
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/__control/faults" && method === "POST") {
      const raw = (await readBody(req)).toString("utf8");
      state.faults = raw ? JSON.parse(raw) : {};
      state.calls = { rulesGet: 0, rulesMutate: 0, hostingGet: 0, hostingMutate: 0, gcsRead: 0, gcsWrite: 0 };
      state.publicHits = 0;
      return sendJson(res, 200, { ok: true, faults: state.faults });
    }

    if (pathname === "/__control/seed" && method === "POST") {
      const payload = JSON.parse((await readBody(req)).toString("utf8"));
      if (payload.liveRules) {
        const key = `${payload.liveRules.projectId}/${payload.liveRules.releaseId}`;
        state.rulesReleases.set(key, {
          name: `projects/${payload.liveRules.projectId}/releases/${payload.liveRules.releaseId}`,
          rulesetName: payload.liveRules.rulesetName,
        });
        if (payload.liveRules.rulesetName && !payload.liveRules.omitRuleset) {
          state.rulesets.set(payload.liveRules.rulesetName, {
            name: payload.liveRules.rulesetName,
            source: { files: [{ name: "firestore.rules", content: "// seeded" }] },
          });
        }
      }
      if (payload.deleteRuleset) {
        state.rulesets.delete(payload.deleteRuleset);
      }
      if (payload.deleteHostingVersion) {
        state.hostingVersions.delete(payload.deleteHostingVersion);
      }
      if (payload.setHostingVersionStatus) {
        const { versionName, status } = payload.setHostingVersionStatus;
        const ver = state.hostingVersions.get(versionName);
        if (ver) {
          ver.status = status;
        }
      }
      if (payload.liveHosting) {
        const { siteId, versionName, releaseName, files } = payload.liveHosting;
        const filesMap = new Map();
        if (files && typeof files === "object") {
          for (const [k, v] of Object.entries(files)) {
            filesMap.set(k, Buffer.from(String(v), "utf8"));
          }
        }
        state.hostingVersions.set(versionName, {
          name: versionName,
          status: "FINALIZED",
          files: filesMap,
          hashes: new Map(),
        });
        state.hostingReleases.set(siteId, [
          {
            name: releaseName || `sites/${siteId}/releases/seed-1`,
            version: { name: versionName },
          },
        ]);
      }
      if (payload.gcsObject) {
        const { bucket, name, data } = payload.gcsObject;
        state.gcs.set(`${bucket}/${name}`, {
          body: JSON.stringify(data, null, 2),
          generation: 1,
        });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/__control/state" && method === "GET") {
      const gcsSnapshot = {};
      for (const [k, v] of state.gcs.entries()) {
        try {
          gcsSnapshot[k] = { generation: v.generation, data: JSON.parse(v.body) };
        } catch {
          gcsSnapshot[k] = { generation: v.generation, raw: v.body };
        }
      }
      return sendJson(res, 200, {
        eventLog: state.eventLog,
        maxConcurrentMutations: state.maxConcurrentMutations,
        disallowedRequests: state.disallowedRequests,
        gcs: gcsSnapshot,
        rulesReleases: Object.fromEntries(state.rulesReleases.entries()),
        hostingReleases: Object.fromEntries(state.hostingReleases.entries()),
      });
    }

    // --- GCS JSON API ---
    const gcsReadMatch = pathname.match(/^\/storage\/v1\/b\/([^/]+)\/o\/(.+)$/);
    if (gcsReadMatch && method === "GET") {
      if (!checkAuth(req, res)) {
        return;
      }
      const bucket = decodeURIComponent(gcsReadMatch[1]);
      const objName = decodeURIComponent(gcsReadMatch[2]);
      state.calls.gcsRead += 1;
      if (shouldTriggerFault(state.faults.gcsReadFail, { callNumber: state.calls.gcsRead, objectName: objName })) {
        return sendJson(res, state.faults.gcsReadFail.status || 503, {
          error: { message: state.faults.gcsReadFail.message || "Injected GCS read error" },
        });
      }
      const entry = state.gcs.get(`${bucket}/${objName}`);
      if (!entry) {
        return sendJson(res, 404, { error: { message: "No such object" } });
      }
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "x-goog-generation": String(entry.generation),
      });
      res.end(entry.body);
      return;
    }

    const gcsWriteMatch = pathname.match(/^\/upload\/storage\/v1\/b\/([^/]+)\/o$/);
    if (gcsWriteMatch && method === "POST") {
      if (!checkAuth(req, res)) {
        return;
      }
      const bucket = decodeURIComponent(gcsWriteMatch[1]);
      const objName = url.searchParams.get("name");
      state.calls.gcsWrite += 1;
      if (shouldTriggerFault(state.faults.gcsWriteFail, { callNumber: state.calls.gcsWrite, objectName: objName })) {
        await readBody(req);
        return sendJson(res, state.faults.gcsWriteFail.status || 503, {
          error: { message: state.faults.gcsWriteFail.message || "Injected GCS write error" },
        });
      }
      const ifGen = url.searchParams.get("ifGenerationMatch");
      const key = `${bucket}/${objName}`;
      const existing = state.gcs.get(key);
      const currentGen = existing ? existing.generation : 0;

      if (ifGen !== null && Number.parseInt(ifGen, 10) !== currentGen) {
        return sendJson(res, 412, {
          error: { message: `Precondition failed: expected generation ${ifGen}, actual ${currentGen}` },
        });
      }

      const bodyText = (await readBody(req)).toString("utf8");
      const nextGen = currentGen + 1;
      state.gcs.set(key, { body: bodyText, generation: nextGen });
      return sendJson(
        res,
        200,
        { name: objName, bucket, generation: String(nextGen) },
        { "x-goog-generation": String(nextGen) }
      );
    }

    // --- Firebase Rules REST API ---
    const rulesetGetMatch = pathname.match(/^\/v1\/(projects\/[^/]+\/rulesets\/[^/]+)$/);
    if (rulesetGetMatch && method === "GET") {
      if (!checkAuth(req, res)) {
        return;
      }
      const rulesetName = decodeURIComponent(rulesetGetMatch[1]);
      if (shouldTriggerFault(state.faults.rulesetGetFail, { targetValue: rulesetName })) {
        return sendJson(res, state.faults.rulesetGetFail.status || 503, {
          error: { message: state.faults.rulesetGetFail.message || "Injected ruleset GET error" },
        });
      }
      const rec = state.rulesets.get(rulesetName);
      if (!rec) {
        return sendJson(res, 404, { error: { message: `Ruleset not found: ${rulesetName}` } });
      }
      return sendJson(res, 200, rec);
    }

    const rulesetCreateMatch = pathname.match(/^\/v1\/projects\/([^/]+)\/rulesets$/);
    if (rulesetCreateMatch && method === "POST") {
      if (!checkAuth(req, res)) {
        return;
      }
      const projectId = decodeURIComponent(rulesetCreateMatch[1]);
      const payload = JSON.parse((await readBody(req)).toString("utf8"));
      if (state.faults.rulesetCreateFail) {
        return sendJson(res, state.faults.rulesetCreateFail.status || 400, {
          error: { message: state.faults.rulesetCreateFail.message || "Injected ruleset create error" },
        });
      }
      state.seq.ruleset += 1;
      const name = `projects/${projectId}/rulesets/rs-${state.seq.ruleset}`;
      state.rulesets.set(name, { name, source: payload.source });
      return sendJson(res, 200, { name });
    }

    const rulesReleaseCreateMatch = pathname.match(/^\/v1\/projects\/([^/]+)\/releases$/);
    if (rulesReleaseCreateMatch && method === "POST") {
      if (!checkAuth(req, res)) {
        return;
      }
      const projectId = decodeURIComponent(rulesReleaseCreateMatch[1]);
      const payload = JSON.parse((await readBody(req)).toString("utf8"));
      const releaseId = payload.name.replace(`projects/${projectId}/releases/`, "");
      state.calls.rulesMutate += 1;
      enterMutation("rules_release", releaseId, { rulesetName: payload.rulesetName });
      try {
        if (state.faults.rulesDelayMs) {
          await sleep(state.faults.rulesDelayMs);
        }
        const failSpec = state.faults.rulesReleaseFail;
        if (shouldTriggerFault(failSpec, { callNumber: state.calls.rulesMutate, targetValue: payload.rulesetName })) {
          if (failSpec.delayMs) {
            await sleep(failSpec.delayMs);
          }
          if (failSpec.mutateBeforeFail) {
            state.rulesReleases.set(`${projectId}/${releaseId}`, {
              name: payload.name,
              rulesetName: payload.rulesetName,
            });
          }
          return sendJson(res, failSpec.status || 502, {
            error: { message: failSpec.message || "Injected rules release failure" },
          });
        }
        const record = { name: payload.name, rulesetName: payload.rulesetName };
        state.rulesReleases.set(`${projectId}/${releaseId}`, record);
        return sendJson(res, 200, record);
      } finally {
        leaveMutation();
      }
    }

    const rulesReleaseMatch = pathname.match(/^\/v1\/projects\/([^/]+)\/releases\/(cloud\.firestore\/[^/]+)$/);
    if (rulesReleaseMatch) {
      if (!checkAuth(req, res)) {
        return;
      }
      const projectId = decodeURIComponent(rulesReleaseMatch[1]);
      const releaseId = rulesReleaseMatch[2];
      const key = `${projectId}/${releaseId}`;

      if (method === "GET") {
        state.calls.rulesGet += 1;
        if (
          shouldTriggerFault(state.faults.rulesGetFail, { callNumber: state.calls.rulesGet, targetValue: releaseId })
        ) {
          return sendJson(res, state.faults.rulesGetFail.status || 503, {
            error: { message: state.faults.rulesGetFail.message || "Injected rules GET error" },
          });
        }
        const rec = state.rulesReleases.get(key);
        if (!rec) {
          return sendJson(res, 404, { error: { message: "Release not found" } });
        }
        return sendJson(res, 200, rec);
      }

      if (method === "PATCH") {
        const payload = JSON.parse((await readBody(req)).toString("utf8"));
        const rel = payload.release || payload;
        state.calls.rulesMutate += 1;
        enterMutation("rules_release", releaseId, { rulesetName: rel.rulesetName });
        try {
          if (state.faults.rulesDelayMs) {
            await sleep(state.faults.rulesDelayMs);
          }
          const failSpec = state.faults.rulesReleaseFail;
          if (shouldTriggerFault(failSpec, { callNumber: state.calls.rulesMutate, targetValue: rel.rulesetName })) {
            if (failSpec.delayMs) {
              await sleep(failSpec.delayMs);
            }
            if (failSpec.mutateBeforeFail) {
              state.rulesReleases.set(key, {
                name: rel.name,
                rulesetName: rel.rulesetName,
              });
            }
            return sendJson(res, failSpec.status || 502, {
              error: { message: failSpec.message || "Injected rules release failure" },
            });
          }
          const record = { name: rel.name, rulesetName: rel.rulesetName };
          state.rulesReleases.set(key, record);
          return sendJson(res, 200, record);
        } finally {
          leaveMutation();
        }
      }
    }

    // --- Firebase Hosting REST API ---
    const hostingVersionCreateMatch = pathname.match(/^\/v1beta1\/sites\/([^/]+)\/versions$/);
    if (hostingVersionCreateMatch && method === "POST") {
      if (!checkAuth(req, res)) {
        return;
      }
      const siteId = decodeURIComponent(hostingVersionCreateMatch[1]);
      await readBody(req);
      state.seq.version += 1;
      const versionName = `sites/${siteId}/versions/v-${state.seq.version}`;
      state.hostingVersions.set(versionName, {
        name: versionName,
        status: "CREATED",
        files: new Map(),
        hashes: new Map(),
      });
      return sendJson(res, 200, { name: versionName, status: "CREATED" });
    }

    const populateMatch = pathname.match(/^\/v1beta1\/(sites\/[^/]+\/versions\/[^:]+):populateFiles$/);
    if (populateMatch && method === "POST") {
      if (!checkAuth(req, res)) {
        return;
      }
      const versionName = decodeURIComponent(populateMatch[1]);
      const version = state.hostingVersions.get(versionName);
      if (!version) {
        return sendJson(res, 404, { error: { message: "Version not found" } });
      }
      const payload = JSON.parse((await readBody(req)).toString("utf8"));
      const requiredHashes = [];
      for (const [filePath, hash] of Object.entries(payload.files || {})) {
        const list = version.hashes.get(hash) || [];
        list.push(filePath);
        version.hashes.set(hash, list);
        if (!requiredHashes.includes(hash)) {
          requiredHashes.push(hash);
        }
      }
      const port = server.address().port;
      return sendJson(res, 200, {
        uploadRequiredHashes: requiredHashes,
        uploadUrl: `http://127.0.0.1:${port}/upload/${encodeURIComponent(versionName)}`,
      });
    }

    const uploadFileMatch = pathname.match(/^\/upload\/([^/]+)\/([^/]+)$/);
    if (uploadFileMatch && method === "POST") {
      if (!checkAuth(req, res)) {
        return;
      }
      const versionName = decodeURIComponent(uploadFileMatch[1]);
      const hash = decodeURIComponent(uploadFileMatch[2]);
      const version = state.hostingVersions.get(versionName);
      if (!version) {
        return sendJson(res, 404, { error: { message: "Version not found" } });
      }
      const gzBody = await readBody(req);
      const rawContent = gunzipSync(gzBody);
      for (const filePath of version.hashes.get(hash) || []) {
        version.files.set(filePath, rawContent);
      }
      return sendJson(res, 200, { ok: true });
    }

    const hostingVersionMatch = pathname.match(/^\/v1beta1\/(sites\/[^/]+\/versions\/[^/]+)$/);
    if (hostingVersionMatch && method === "GET") {
      if (!checkAuth(req, res)) {
        return;
      }
      const versionName = decodeURIComponent(hostingVersionMatch[1]);
      if (shouldTriggerFault(state.faults.hostingVersionGetFail, { targetValue: versionName })) {
        return sendJson(res, state.faults.hostingVersionGetFail.status || 503, {
          error: { message: state.faults.hostingVersionGetFail.message || "Injected hosting version GET error" },
        });
      }
      const version = state.hostingVersions.get(versionName);
      if (!version) {
        return sendJson(res, 404, { error: { message: `Version not found: ${versionName}` } });
      }
      return sendJson(res, 200, { name: version.name, status: version.status });
    }
    if (hostingVersionMatch && method === "PATCH") {
      if (!checkAuth(req, res)) {
        return;
      }
      const versionName = decodeURIComponent(hostingVersionMatch[1]);
      const version = state.hostingVersions.get(versionName);
      if (!version) {
        return sendJson(res, 404, { error: { message: "Version not found" } });
      }
      await readBody(req);
      version.status = "FINALIZED";
      return sendJson(res, 200, { name: versionName, status: "FINALIZED" });
    }

    const hostingReleasesMatch = pathname.match(/^\/v1beta1\/sites\/([^/]+)\/releases$/);
    if (hostingReleasesMatch) {
      if (!checkAuth(req, res)) {
        return;
      }
      const siteId = decodeURIComponent(hostingReleasesMatch[1]);
      if (method === "GET") {
        state.calls.hostingGet += 1;
        if (
          shouldTriggerFault(state.faults.hostingGetFail, { callNumber: state.calls.hostingGet, targetValue: siteId })
        ) {
          return sendJson(res, state.faults.hostingGetFail.status || 503, {
            error: { message: state.faults.hostingGetFail.message || "Injected hosting GET error" },
          });
        }
        const releases = state.hostingReleases.get(siteId) || [];
        return sendJson(res, 200, { releases: releases.slice(0, 1) });
      }
      if (method === "POST") {
        const versionName = url.searchParams.get("versionName");
        const payload = JSON.parse((await readBody(req)).toString("utf8") || "{}");
        state.calls.hostingMutate += 1;
        enterMutation("hosting_release", siteId, { versionName, message: payload.message || "" });
        try {
          if (state.faults.hostingDelayMs) {
            await sleep(state.faults.hostingDelayMs);
          }
          const failSpec = state.faults.hostingReleaseFail;
          if (shouldTriggerFault(failSpec, { callNumber: state.calls.hostingMutate, targetValue: versionName })) {
            if (failSpec.delayMs) {
              await sleep(failSpec.delayMs);
            }
            if (failSpec.mutateBeforeFail && versionName) {
              state.seq.release += 1;
              const rec = {
                name: `sites/${siteId}/releases/rel-${state.seq.release}`,
                version: { name: versionName },
                message: payload.message || "",
              };
              const list = state.hostingReleases.get(siteId) || [];
              list.unshift(rec);
              state.hostingReleases.set(siteId, list);
            }
            return sendJson(res, failSpec.status || 502, {
              error: { message: failSpec.message || "Injected hosting release failure" },
            });
          }
          state.seq.release += 1;
          const rec = {
            name: `sites/${siteId}/releases/rel-${state.seq.release}`,
            version: { name: versionName },
            message: payload.message || "",
          };
          const list = state.hostingReleases.get(siteId) || [];
          list.unshift(rec);
          state.hostingReleases.set(siteId, list);
          return sendJson(res, 200, rec);
        } finally {
          leaveMutation();
        }
      }
    }

    // --- Disallowed Firestore data / indexes / other services guard ---
    if (
      pathname.includes("/databases/") ||
      pathname.includes("/documents/") ||
      pathname.includes("/indexes") ||
      pathname.includes("/functions/")
    ) {
      state.disallowedRequests.push({ method, pathname });
      return sendJson(res, 403, { error: { message: "Disallowed service/data mutation endpoint" } });
    }

    // --- Public Hosting Site Verification Endpoints (/public/:siteId/*) ---
    const publicMatch = pathname.match(/^\/public\/([^/]+)(\/.*)?$/);
    if (publicMatch && method === "GET") {
      const siteId = decodeURIComponent(publicMatch[1]);
      const subPath = publicMatch[2] || "/";
      const version = getLatestHostingVersion(siteId);
      let versionTag = null;
      if (version) {
        const idBuf = version.files.get("/release-identity.json");
        if (idBuf) {
          try {
            versionTag = JSON.parse(idBuf.toString("utf8")).tag ?? null;
          } catch {
            versionTag = null;
          }
        }
      }

      let override = state.faults.publicOverride;
      if (override?.byTag && versionTag && override.byTag[versionTag]) {
        override = override.byTag[versionTag];
      } else if (override?.byTag) {
        override = null;
      } else if (override?.onlyForTag && versionTag !== override.onlyForTag) {
        override = null;
      } else if (override?.onlyForVersion && version?.name !== override.onlyForVersion) {
        override = null;
      }

      if (override?.mode === "timeout") {
        await sleep(override.delayMs || 3000);
        res.writeHead(504, { "Content-Type": "text/plain" });
        res.end("Gateway Timeout");
        return;
      }

      if (override?.mode === "spa_fallback" && subPath === "/release-identity.json") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end("<!doctype html><html><body>SPA Fallback</body></html>");
        return;
      }

      if (subPath === "/release-identity.json") {
        state.publicHits += 1;
      }

      if (
        override?.mode === "always_stale" ||
        (override?.mode === "stale_then_fresh" && state.publicHits <= (override.staleAttempts || 2))
      ) {
        if (subPath === "/release-identity.json") {
          return sendJson(res, 200, {
            schemaVersion: 1,
            tag: override.staleTag || "0.0.1",
            commit: override.staleCommit || "0000000000000000000000000000000000000000",
            entryScript: "/assets/index-stale.js",
            indexHtmlSha256: "stale",
          });
        }
      }

      if (!version) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Site has no live release");
        return;
      }

      const fileKey = subPath === "/" ? "/index.html" : subPath;
      const content = version.files.get(fileKey);
      if (!content) {
        // Real Firebase Hosting SPA rewrite fallback
        const fallback = version.files.get("/index.html");
        if (fallback) {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(fallback);
          return;
        }
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not found");
        return;
      }

      if (override?.mode === "wrong_commit" && fileKey === "/release-identity.json") {
        const parsed = JSON.parse(content.toString("utf8"));
        parsed.commit = override.wrongCommit || "ffffffffffffffffffffffffffffffffffffffff";
        return sendJson(res, 200, parsed);
      }

      let contentType = "application/octet-stream";
      if (fileKey.endsWith(".json")) {
        contentType = "application/json; charset=utf-8";
      } else if (fileKey.endsWith(".html")) {
        contentType = "text/html; charset=utf-8";
      } else if (fileKey.endsWith(".js")) {
        contentType = "application/javascript; charset=utf-8";
      }
      res.writeHead(200, { "Content-Type": contentType });
      res.end(content);
      return;
    }

    sendJson(res, 404, { error: { message: `Unhandled fake cloud path: ${method} ${pathname}` } });
  } catch (err) {
    sendJson(res, 500, { error: { message: err instanceof Error ? err.message : String(err) } });
  }
});

server.listen(0, "127.0.0.1", () => {
  const addr = server.address();
  console.log(`READY ${addr.port}`);
});
