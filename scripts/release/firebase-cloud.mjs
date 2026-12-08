/**
 * Scoped Firebase Rules and Firebase Hosting REST API client.
 *
 * Strictly scoped to:
 *   - Firestore Security Rules for the configured named database (`cloud.firestore/<databaseId>`)
 *   - Firebase Hosting versions and releases for the configured site (`sites/<siteId>`)
 *
 * Never deploys indexes, Functions, Storage, or other services, and never mutates
 * Firestore Game data or Mission Bank data.
 *
 * Models ambiguous cloud responses explicitly (`outcome: "ambiguous"`, `mutationMayHaveOccurred: true`)
 * so callers never assume an error or timeout means no remote mutation occurred.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { collectFiles } from "./constants.mjs";

const DEFAULT_RULES_API_BASE = "https://firebaserules.googleapis.com";
const DEFAULT_HOSTING_API_BASE = "https://firebasehosting.googleapis.com";

function classifyHttpError(httpStatus) {
  if (httpStatus >= 400 && httpStatus < 500 && httpStatus !== 408 && httpStatus !== 429) {
    return "failed_before_mutation";
  }
  return "ambiguous";
}

function buildHostingConfigFromFirebaseJson(firebaseJson) {
  const hosting = firebaseJson?.hosting ?? {};
  const config = {};
  if (Array.isArray(hosting.rewrites) && hosting.rewrites.length > 0) {
    config.rewrites = hosting.rewrites.map((rw) => ({
      glob: rw.source ?? rw.glob ?? "**",
      path: rw.destination ?? rw.path ?? "/index.html",
    }));
  } else {
    config.rewrites = [{ glob: "**", path: "/index.html" }];
  }
  if (Array.isArray(hosting.headers) && hosting.headers.length > 0) {
    config.headers = hosting.headers;
  }
  if (Array.isArray(hosting.redirects) && hosting.redirects.length > 0) {
    config.redirects = hosting.redirects;
  }
  return config;
}

export function createFirebaseCloudClient({
  accessToken,
  rulesApiBase = process.env.FIREBASE_RULES_API_BASE || DEFAULT_RULES_API_BASE,
  hostingApiBase = process.env.FIREBASE_HOSTING_API_BASE || DEFAULT_HOSTING_API_BASE,
  requestTimeoutMs = 30000,
}) {
  if (!accessToken) {
    throw new Error("Missing short-lived OAuth access token for Firebase Cloud API client.");
  }

  const normalizedRulesBase = rulesApiBase.replace(/\/+$/, "");
  const normalizedHostingBase = hostingApiBase.replace(/\/+$/, "");

  function authHeaders(extra = {}) {
    return {
      Authorization: `Bearer ${accessToken}`,
      ...extra,
    };
  }

  async function requestJson(url, { method = "GET", body, headers = {} } = {}) {
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: authHeaders(
          body !== undefined ? { "Content-Type": "application/json; charset=utf-8", ...headers } : headers
        ),
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
    } catch (err) {
      return {
        ok: false,
        outcome: "ambiguous",
        httpStatus: null,
        error: err instanceof Error ? err.message : String(err),
        data: null,
      };
    }

    const rawText = await res.text().catch(() => "");
    let parsed = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const outcome = classifyHttpError(res.status);
      const apiMessage = parsed?.error?.message || rawText.slice(0, 300) || `HTTP ${res.status}`;
      return {
        ok: false,
        outcome,
        httpStatus: res.status,
        error: `HTTP ${res.status}: ${apiMessage}`,
        data: parsed,
      };
    }

    if (rawText && parsed === null) {
      return {
        ok: false,
        outcome: "ambiguous",
        httpStatus: res.status,
        error: "Cloud API returned HTTP 2xx with unparseable JSON body.",
        data: null,
      };
    }

    return {
      ok: true,
      outcome: "succeeded",
      httpStatus: res.status,
      error: null,
      data: parsed ?? {},
    };
  }

  async function getLiveRulesRelease({ projectId, databaseId }) {
    const releaseId = `cloud.firestore/${databaseId}`;
    const url = `${normalizedRulesBase}/v1/projects/${encodeURIComponent(projectId)}/releases/cloud.firestore/${encodeURIComponent(databaseId)}`;
    const res = await requestJson(url, { method: "GET" });
    if (!res.ok) {
      if (res.httpStatus === 404) {
        return {
          ok: true,
          exists: false,
          releaseName: null,
          rulesetName: null,
        };
      }
      return {
        ok: false,
        outcome: res.outcome,
        httpStatus: res.httpStatus,
        error: `Failed to inspect live Firestore Rules release for ${databaseId}: ${res.error}`,
      };
    }
    return {
      ok: true,
      exists: Boolean(res.data?.rulesetName),
      releaseName: res.data?.name ?? `projects/${projectId}/releases/${releaseId}`,
      rulesetName: res.data?.rulesetName ?? null,
    };
  }

  async function getLiveHostingRelease({ siteId }) {
    const url = `${normalizedHostingBase}/v1beta1/sites/${encodeURIComponent(siteId)}/releases?pageSize=1`;
    const res = await requestJson(url, { method: "GET" });
    if (!res.ok) {
      if (res.httpStatus === 404) {
        return {
          ok: true,
          exists: false,
          releaseName: null,
          versionName: null,
        };
      }
      return {
        ok: false,
        outcome: res.outcome,
        httpStatus: res.httpStatus,
        error: `Failed to inspect live Hosting release for site ${siteId}: ${res.error}`,
      };
    }
    const latest = Array.isArray(res.data?.releases) ? res.data.releases[0] : null;
    if (!latest || !latest.version?.name) {
      return {
        ok: true,
        exists: false,
        releaseName: null,
        versionName: null,
      };
    }
    return {
      ok: true,
      exists: true,
      releaseName: latest.name ?? null,
      versionName: latest.version.name,
    };
  }

  async function deployNamedDatabaseRules({ projectId, databaseId, rulesContent, releaseExists }) {
    const createRulesetUrl = `${normalizedRulesBase}/v1/projects/${encodeURIComponent(projectId)}/rulesets`;
    const rulesetRes = await requestJson(createRulesetUrl, {
      method: "POST",
      body: {
        source: {
          files: [{ name: "firestore.rules", content: rulesContent }],
        },
      },
    });
    if (!rulesetRes.ok) {
      return {
        outcome: rulesetRes.outcome,
        mutationMayHaveOccurred: rulesetRes.outcome === "ambiguous",
        rulesetName: null,
        releaseName: null,
        httpStatus: rulesetRes.httpStatus,
        error: `Failed to create Firestore ruleset: ${rulesetRes.error}`,
      };
    }

    const rulesetName = rulesetRes.data?.name ?? null;
    if (!rulesetName) {
      return {
        outcome: "ambiguous",
        mutationMayHaveOccurred: true,
        rulesetName: null,
        releaseName: null,
        httpStatus: rulesetRes.httpStatus,
        error: "Firestore ruleset creation succeeded without returning a ruleset name.",
      };
    }

    const releaseId = `cloud.firestore/${databaseId}`;
    const fullReleaseName = `projects/${projectId}/releases/${releaseId}`;
    const releaseRes = releaseExists
      ? await requestJson(
          `${normalizedRulesBase}/v1/projects/${encodeURIComponent(projectId)}/releases/cloud.firestore/${encodeURIComponent(databaseId)}`,
          {
            method: "PATCH",
            body: {
              release: {
                name: fullReleaseName,
                rulesetName,
              },
            },
          }
        )
      : await requestJson(`${normalizedRulesBase}/v1/projects/${encodeURIComponent(projectId)}/releases`, {
          method: "POST",
          body: {
            name: fullReleaseName,
            rulesetName,
          },
        });

    if (!releaseRes.ok) {
      return {
        outcome: releaseRes.outcome,
        mutationMayHaveOccurred: releaseRes.outcome === "ambiguous",
        rulesetName,
        releaseName: fullReleaseName,
        httpStatus: releaseRes.httpStatus,
        error: `Failed to update Firestore Rules release ${releaseId}: ${releaseRes.error}`,
      };
    }

    return {
      outcome: "succeeded",
      mutationMayHaveOccurred: true,
      rulesetName: releaseRes.data?.rulesetName ?? rulesetName,
      releaseName: releaseRes.data?.name ?? fullReleaseName,
      httpStatus: releaseRes.httpStatus,
      error: null,
    };
  }

  async function deployHostingArtifact({ siteId, distDir, firebaseJson, tag, commit }) {
    const config = buildHostingConfigFromFirebaseJson(firebaseJson);

    // 1. Create Hosting version
    const createVersionRes = await requestJson(
      `${normalizedHostingBase}/v1beta1/sites/${encodeURIComponent(siteId)}/versions`,
      {
        method: "POST",
        body: { config },
      }
    );
    if (!createVersionRes.ok || !createVersionRes.data?.name) {
      return {
        outcome: createVersionRes.ok ? "ambiguous" : createVersionRes.outcome,
        mutationMayHaveOccurred: false,
        versionName: null,
        releaseName: null,
        httpStatus: createVersionRes.httpStatus,
        error: `Failed to create Hosting version for site ${siteId}: ${createVersionRes.error ?? "missing version name"}`,
      };
    }
    const versionName = createVersionRes.data.name;

    // 2. Gzip files and compute SHA-256 hashes
    const filesMap = {};
    const gzippedByHash = new Map();
    for (const absPath of collectFiles(distDir)) {
      const relPath = `/${path.relative(distDir, absPath).split(path.sep).join("/")}`;
      const gz = gzipSync(readFileSync(absPath));
      const hash = createHash("sha256").update(gz).digest("hex");
      filesMap[relPath] = hash;
      gzippedByHash.set(hash, gz);
    }

    // 3. Populate files
    const populateRes = await requestJson(`${normalizedHostingBase}/v1beta1/${versionName}:populateFiles`, {
      method: "POST",
      body: { files: filesMap },
    });
    if (!populateRes.ok) {
      return {
        outcome: populateRes.outcome,
        mutationMayHaveOccurred: false,
        versionName,
        releaseName: null,
        httpStatus: populateRes.httpStatus,
        error: `Failed to populate Hosting files for ${versionName}: ${populateRes.error}`,
      };
    }

    const uploadRequiredHashes = Array.isArray(populateRes.data?.uploadRequiredHashes)
      ? populateRes.data.uploadRequiredHashes
      : [];
    const uploadUrl = populateRes.data?.uploadUrl;

    // 4. Upload required gzipped files
    if (uploadRequiredHashes.length > 0) {
      if (!uploadUrl) {
        return {
          outcome: "ambiguous",
          mutationMayHaveOccurred: false,
          versionName,
          releaseName: null,
          httpStatus: populateRes.httpStatus,
          error: "Hosting populateFiles returned uploadRequiredHashes without uploadUrl.",
        };
      }
      const normalizedUploadUrl = uploadUrl.replace(/\/+$/, "");
      for (const hash of uploadRequiredHashes) {
        const payload = gzippedByHash.get(hash);
        if (!payload) {
          return {
            outcome: "failed_before_mutation",
            mutationMayHaveOccurred: false,
            versionName,
            releaseName: null,
            httpStatus: null,
            error: `Upload requested unknown file hash: ${hash}`,
          };
        }
        let uploadRes;
        try {
          uploadRes = await fetch(`${normalizedUploadUrl}/${encodeURIComponent(hash)}`, {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/octet-stream" }),
            body: payload,
            signal: AbortSignal.timeout(requestTimeoutMs),
          });
        } catch (err) {
          return {
            outcome: "ambiguous",
            mutationMayHaveOccurred: false,
            versionName,
            releaseName: null,
            httpStatus: null,
            error: `Failed uploading Hosting file ${hash}: ${err instanceof Error ? err.message : String(err)}`,
          };
        }
        if (!uploadRes.ok) {
          const outcome = classifyHttpError(uploadRes.status);
          return {
            outcome,
            mutationMayHaveOccurred: false,
            versionName,
            releaseName: null,
            httpStatus: uploadRes.status,
            error: `Failed uploading Hosting file ${hash}: HTTP ${uploadRes.status}`,
          };
        }
      }
    }

    // 5. Finalize version
    const finalizeRes = await requestJson(`${normalizedHostingBase}/v1beta1/${versionName}?updateMask=status`, {
      method: "PATCH",
      body: { status: "FINALIZED" },
    });
    if (!finalizeRes.ok) {
      return {
        outcome: finalizeRes.outcome,
        mutationMayHaveOccurred: false,
        versionName,
        releaseName: null,
        httpStatus: finalizeRes.httpStatus,
        error: `Failed to finalize Hosting version ${versionName}: ${finalizeRes.error}`,
      };
    }

    // 6. Create live Hosting release pointing to finalized version
    const releaseUrl = `${normalizedHostingBase}/v1beta1/sites/${encodeURIComponent(siteId)}/releases?versionName=${encodeURIComponent(versionName)}`;
    const releaseRes = await requestJson(releaseUrl, {
      method: "POST",
      body: {
        message: `Release ${tag} (${commit})`,
      },
    });
    if (!releaseRes.ok) {
      return {
        outcome: releaseRes.outcome,
        mutationMayHaveOccurred: releaseRes.outcome === "ambiguous",
        versionName,
        releaseName: null,
        httpStatus: releaseRes.httpStatus,
        error: `Failed to release Hosting version ${versionName} to site ${siteId}: ${releaseRes.error}`,
      };
    }

    return {
      outcome: "succeeded",
      mutationMayHaveOccurred: true,
      versionName: releaseRes.data?.version?.name ?? versionName,
      releaseName: releaseRes.data?.name ?? null,
      httpStatus: releaseRes.httpStatus,
      error: null,
    };
  }

  async function restoreNamedDatabaseRules({ projectId, databaseId, rulesetName }) {
    if (!rulesetName) {
      return {
        outcome: "failed_before_mutation",
        mutationMayHaveOccurred: false,
        rulesetName: null,
        releaseName: null,
        httpStatus: null,
        error: "Cannot restore Firestore Rules without a captured baseline rulesetName.",
      };
    }

    const releaseId = `cloud.firestore/${databaseId}`;
    const fullReleaseName = `projects/${projectId}/releases/${releaseId}`;
    const url = `${normalizedRulesBase}/v1/projects/${encodeURIComponent(projectId)}/releases/cloud.firestore/${encodeURIComponent(databaseId)}`;
    const releaseRes = await requestJson(url, {
      method: "PATCH",
      body: {
        release: {
          name: fullReleaseName,
          rulesetName,
        },
      },
    });

    if (!releaseRes.ok) {
      return {
        outcome: releaseRes.outcome,
        mutationMayHaveOccurred: releaseRes.outcome === "ambiguous",
        rulesetName,
        releaseName: fullReleaseName,
        httpStatus: releaseRes.httpStatus,
        error: `Failed to restore Firestore Rules release ${releaseId} to ${rulesetName}: ${releaseRes.error}`,
      };
    }

    return {
      outcome: "succeeded",
      mutationMayHaveOccurred: true,
      rulesetName: releaseRes.data?.rulesetName ?? rulesetName,
      releaseName: releaseRes.data?.name ?? fullReleaseName,
      httpStatus: releaseRes.httpStatus,
      error: null,
    };
  }

  async function restoreHostingVersion({ siteId, versionName, message }) {
    if (!versionName) {
      return {
        outcome: "failed_before_mutation",
        mutationMayHaveOccurred: false,
        versionName: null,
        releaseName: null,
        httpStatus: null,
        error: "Cannot restore Firebase Hosting without a captured baseline versionName.",
      };
    }

    const releaseUrl = `${normalizedHostingBase}/v1beta1/sites/${encodeURIComponent(siteId)}/releases?versionName=${encodeURIComponent(versionName)}`;
    const releaseRes = await requestJson(releaseUrl, {
      method: "POST",
      body: {
        message: message || `Restore Hosting version ${versionName}`,
      },
    });

    if (!releaseRes.ok) {
      return {
        outcome: releaseRes.outcome,
        mutationMayHaveOccurred: releaseRes.outcome === "ambiguous",
        versionName,
        releaseName: null,
        httpStatus: releaseRes.httpStatus,
        error: `Failed to restore Hosting version ${versionName} on site ${siteId}: ${releaseRes.error}`,
      };
    }

    return {
      outcome: "succeeded",
      mutationMayHaveOccurred: true,
      versionName: releaseRes.data?.version?.name ?? versionName,
      releaseName: releaseRes.data?.name ?? null,
      httpStatus: releaseRes.httpStatus,
      error: null,
    };
  }

  async function getRuleset({ rulesetName }) {
    if (!rulesetName) {
      return {
        ok: true,
        exists: false,
        rulesetName: null,
      };
    }
    const normalizedName = rulesetName.replace(/^\/+/, "");
    const url = `${normalizedRulesBase}/v1/${normalizedName}`;
    const res = await requestJson(url, { method: "GET" });
    if (!res.ok) {
      if (res.httpStatus === 404) {
        return {
          ok: true,
          exists: false,
          rulesetName,
        };
      }
      return {
        ok: false,
        outcome: res.outcome,
        httpStatus: res.httpStatus,
        rulesetName,
        error: `Failed to inspect retained Firestore ruleset ${rulesetName}: ${res.error}`,
      };
    }
    return {
      ok: true,
      exists: Boolean(res.data?.name),
      rulesetName: res.data?.name ?? rulesetName,
    };
  }

  async function getHostingVersion({ versionName }) {
    if (!versionName) {
      return {
        ok: true,
        exists: false,
        status: null,
        versionName: null,
      };
    }
    const normalizedName = versionName.replace(/^\/+/, "");
    const url = `${normalizedHostingBase}/v1beta1/${normalizedName}`;
    const res = await requestJson(url, { method: "GET" });
    if (!res.ok) {
      if (res.httpStatus === 404) {
        return {
          ok: true,
          exists: false,
          status: null,
          versionName,
        };
      }
      return {
        ok: false,
        outcome: res.outcome,
        httpStatus: res.httpStatus,
        versionName,
        error: `Failed to inspect retained Hosting version ${versionName}: ${res.error}`,
      };
    }
    return {
      ok: true,
      exists: Boolean(res.data?.name),
      status: res.data?.status ?? null,
      versionName: res.data?.name ?? versionName,
    };
  }

  return {
    getLiveRulesRelease,
    getLiveHostingRelease,
    getRuleset,
    getHostingVersion,
    deployNamedDatabaseRules,
    deployHostingArtifact,
    restoreNamedDatabaseRules,
    restoreHostingVersion,
  };
}
