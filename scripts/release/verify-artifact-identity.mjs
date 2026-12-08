#!/usr/bin/env node
/**
 * Verifies build identity either on a packaged artifact directory (--artifact-dir)
 * or against a live/local HTTP server (--http-base-url).
 *
 * Defeats SPA fallback by requiring valid application/json at /release-identity.json,
 * cross-checking index.html meta tags, entryScript, and indexHtmlSha256, and verifying
 * that the served entry JS bundle itself embeds the expected release tag and commit.
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { collectFiles, SENSITIVE_ENV_VARS } from "./constants.mjs";

const SENSITIVE_LITERAL_MARKERS = ["-----BEGIN PRIVATE KEY-----", "-----BEGIN RSA PRIVATE KEY-----"];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--artifact-dir") {
      args.artifactDir = argv[++i];
    } else if (token === "--http-base-url") {
      args.httpBaseUrl = argv[++i];
    } else if (token === "--tag") {
      args.tag = argv[++i];
    } else if (token === "--commit") {
      args.commit = argv[++i];
    } else if (token === "--max-attempts") {
      args.maxAttempts = Number.parseInt(argv[++i], 10);
    } else if (token === "--retry-delay-ms") {
      args.retryDelayMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--request-timeout-ms") {
      args.requestTimeoutMs = Number.parseInt(argv[++i], 10);
    } else if (token === "--max-wait-ms") {
      args.maxWaitMs = Number.parseInt(argv[++i], 10);
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }
  return args;
}

function extractMetaContent(html, metaName) {
  const regex = new RegExp(`<meta\\s+name="${metaName}"\\s+content="([^"]+)"\\s*/?>`, "i");
  const match = html.match(regex);
  return match ? match[1] : null;
}

function sha256Text(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function verifyIdentityPair(identityJson, indexHtml, expected) {
  const errors = [];
  if (!identityJson || typeof identityJson !== "object" || Array.isArray(identityJson)) {
    errors.push("release-identity.json must be a JSON object.");
    return errors;
  }
  if (identityJson.schemaVersion !== 1) {
    errors.push(`Unexpected release-identity.json schemaVersion: ${identityJson.schemaVersion}`);
  }
  if (identityJson.tag !== expected.tag) {
    errors.push(`release-identity.json tag mismatch: expected ${expected.tag}, got ${identityJson.tag}`);
  }
  if (identityJson.commit !== expected.commit) {
    errors.push(`release-identity.json commit mismatch: expected ${expected.commit}, got ${identityJson.commit}`);
  }
  if (typeof identityJson.entryScript !== "string" || !identityJson.entryScript.startsWith("/assets/")) {
    errors.push(`release-identity.json entryScript is invalid: ${identityJson.entryScript}`);
  }

  const htmlTag = extractMetaContent(indexHtml, "app-release-tag");
  const htmlCommit = extractMetaContent(indexHtml, "app-release-commit");
  if (htmlTag !== expected.tag) {
    errors.push(`index.html meta app-release-tag mismatch: expected ${expected.tag}, got ${htmlTag}`);
  }
  if (htmlCommit !== expected.commit) {
    errors.push(`index.html meta app-release-commit mismatch: expected ${expected.commit}, got ${htmlCommit}`);
  }
  if (typeof identityJson.entryScript === "string" && !indexHtml.includes(identityJson.entryScript)) {
    errors.push(`index.html does not reference entryScript ${identityJson.entryScript}`);
  }
  const actualIndexSha = sha256Text(indexHtml);
  if (identityJson.indexHtmlSha256 !== actualIndexSha) {
    errors.push(
      `index.html SHA-256 mismatch: release-identity.json has ${identityJson.indexHtmlSha256}, actual is ${actualIndexSha}`
    );
  }

  return errors;
}

export function verifyArtifactDir(artifactDir, expected) {
  const errors = [];
  const distDir = path.join(artifactDir, "dist");
  const identityPath = path.join(distDir, "release-identity.json");
  const indexPath = path.join(distDir, "index.html");
  const manifestPath = path.join(artifactDir, "release-artifact-manifest.json");

  if (!existsSync(identityPath)) {
    errors.push("Missing dist/release-identity.json.");
  }
  if (!existsSync(indexPath)) {
    errors.push("Missing dist/index.html.");
  }
  if (!existsSync(manifestPath)) {
    errors.push("Missing release-artifact-manifest.json.");
  }
  if (errors.length > 0) {
    return errors;
  }

  let identityJson;
  try {
    identityJson = JSON.parse(readFileSync(identityPath, "utf8"));
  } catch (err) {
    return [`dist/release-identity.json is not valid JSON: ${err instanceof Error ? err.message : String(err)}`];
  }
  const indexHtml = readFileSync(indexPath, "utf8");
  errors.push(...verifyIdentityPair(identityJson, indexHtml, expected));

  if (typeof identityJson.entryScript === "string") {
    const entryFilePath = path.join(distDir, identityJson.entryScript.replace(/^\//, ""));
    if (!existsSync(entryFilePath)) {
      errors.push(`Entry script missing from dist: ${identityJson.entryScript}`);
    } else {
      const entryContent = readFileSync(entryFilePath, "utf8");
      if (!entryContent.includes(expected.tag) || !entryContent.includes(expected.commit)) {
        errors.push("Entry JS bundle does not contain embedded release tag and commit identity.");
      }
    }
  }

  // Scan dist/ for leaked cloud credentials or private keys.
  const sensitiveValues = [];
  for (const envName of SENSITIVE_ENV_VARS) {
    const val = process.env[envName]?.trim();
    if (val && val.length >= 6) {
      sensitiveValues.push({ name: envName, value: val });
    }
  }
  for (const filePath of collectFiles(distDir)) {
    const content = readFileSync(filePath, "utf8");
    const rel = path.relative(distDir, filePath);
    for (const secret of sensitiveValues) {
      if (content.includes(secret.value)) {
        errors.push(`Credential leakage detected in dist/${rel}: value of ${secret.name} found in client artifact.`);
      }
    }
    for (const marker of SENSITIVE_LITERAL_MARKERS) {
      if (content.includes(marker)) {
        errors.push(`Private key marker detected in dist/${rel}.`);
      }
    }
  }

  // Verify manifest integrity.
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (err) {
    errors.push(`Invalid release-artifact-manifest.json: ${err instanceof Error ? err.message : String(err)}`);
    return errors;
  }
  if (manifest.tag !== expected.tag || manifest.commit !== expected.commit) {
    errors.push("release-artifact-manifest.json tag/commit does not match expected candidate.");
  }
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    errors.push("release-artifact-manifest.json has no files.");
  } else {
    for (const entry of manifest.files) {
      const target = path.join(artifactDir, entry.path);
      if (!existsSync(target)) {
        errors.push(`Manifest file missing: ${entry.path}`);
        continue;
      }
      const actualSha = createHash("sha256").update(readFileSync(target)).digest("hex");
      if (actualSha !== entry.sha256) {
        errors.push(`Manifest checksum mismatch for ${entry.path}`);
      }
    }
  }

  return errors;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const signal = AbortSignal.timeout(timeoutMs);
  return fetch(url, { ...options, signal });
}

export async function verifyHttpEndpoint(baseUrl, expected, options = {}) {
  const requestTimeoutMs = options.requestTimeoutMs ?? 10000;
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const cacheBust = `cb=${Date.now()}-${randomBytes(4).toString("hex")}`;
  const headers = { "Cache-Control": "no-cache, no-store", Pragma: "no-cache" };

  let identityRes;
  try {
    identityRes = await fetchWithTimeout(
      `${normalizedBase}/release-identity.json?${cacheBust}`,
      { headers },
      requestTimeoutMs
    );
  } catch (err) {
    return [`/release-identity.json request failed: ${err instanceof Error ? err.message : String(err)}`];
  }
  if (!identityRes.ok) {
    return [`/release-identity.json returned HTTP ${identityRes.status}`];
  }
  const contentType = identityRes.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return [`/release-identity.json returned non-JSON content-type "${contentType}" (possible SPA fallback).`];
  }
  let identityJson;
  try {
    identityJson = await identityRes.json();
  } catch {
    return ["/release-identity.json body is not valid JSON (possible SPA fallback)."];
  }

  let indexRes;
  try {
    indexRes = await fetchWithTimeout(`${normalizedBase}/?${cacheBust}`, { headers }, requestTimeoutMs);
  } catch (err) {
    return [`/ request failed: ${err instanceof Error ? err.message : String(err)}`];
  }
  if (!indexRes.ok) {
    return [`/ returned HTTP ${indexRes.status}`];
  }
  const indexHtml = await indexRes.text();
  const errors = verifyIdentityPair(identityJson, indexHtml, expected);
  if (errors.length > 0) {
    return errors;
  }

  let entryRes;
  try {
    entryRes = await fetchWithTimeout(
      `${normalizedBase}${identityJson.entryScript}?${cacheBust}`,
      { headers },
      requestTimeoutMs
    );
  } catch (err) {
    return [`${identityJson.entryScript} request failed: ${err instanceof Error ? err.message : String(err)}`];
  }
  if (!entryRes.ok) {
    return [`${identityJson.entryScript} returned HTTP ${entryRes.status}`];
  }
  const entryContentType = entryRes.headers.get("content-type") ?? "";
  if (!entryContentType.toLowerCase().includes("javascript")) {
    return [
      `${identityJson.entryScript} returned non-JavaScript content-type "${entryContentType}" (possible SPA fallback).`,
    ];
  }
  const entryBody = await entryRes.text();
  if (!entryBody.includes(expected.tag) || !entryBody.includes(expected.commit)) {
    return [
      `Served entry script ${identityJson.entryScript} does not contain embedded release tag and commit identity.`,
    ];
  }

  return [];
}

export async function verifyHttpEndpointWithRetries(baseUrl, expected, options = {}) {
  const maxAttempts = options.maxAttempts ?? 12;
  const retryDelayMs = options.retryDelayMs ?? 5000;
  const requestTimeoutMs = options.requestTimeoutMs ?? 10000;
  const maxWaitMs = options.maxWaitMs ?? 90000;

  const startedAt = Date.now();
  let lastErrors = [];
  let attempts = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    attempts = attempt;
    const elapsed = Date.now() - startedAt;
    if (attempt > 1 && elapsed >= maxWaitMs) {
      lastErrors = [`Verification exceeded overall timeout (${maxWaitMs}ms). Last error: ${lastErrors.join("; ")}`];
      break;
    }

    const remainingMs = Math.max(100, maxWaitMs - (Date.now() - startedAt));
    const effectiveTimeoutMs = Math.min(requestTimeoutMs, remainingMs);
    lastErrors = await verifyHttpEndpoint(baseUrl, expected, { requestTimeoutMs: effectiveTimeoutMs });
    if (lastErrors.length === 0) {
      return { ok: true, attempts, elapsedMs: Date.now() - startedAt, errors: [] };
    }

    if (attempt < maxAttempts) {
      const remainingAfterAttempt = maxWaitMs - (Date.now() - startedAt);
      if (remainingAfterAttempt <= 0) {
        lastErrors = [`Verification exceeded overall timeout (${maxWaitMs}ms). Last error: ${lastErrors.join("; ")}`];
        break;
      }
      const sleepMs = Math.min(retryDelayMs, remainingAfterAttempt);
      await new Promise((resolve) => setTimeout(resolve, sleepMs));
    }
  }

  return { ok: false, attempts, elapsedMs: Date.now() - startedAt, errors: lastErrors };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.tag || !args.commit || (!args.artifactDir && !args.httpBaseUrl)) {
    console.error(
      "Usage: verify-artifact-identity.mjs (--artifact-dir <dir> | --http-base-url <url>) --tag <tag> --commit <sha>"
    );
    process.exit(1);
  }

  const expected = { tag: args.tag, commit: args.commit };
  let errors;
  if (args.artifactDir) {
    errors = verifyArtifactDir(args.artifactDir, expected);
  } else if (args.maxAttempts || args.retryDelayMs || args.requestTimeoutMs || args.maxWaitMs) {
    const result = await verifyHttpEndpointWithRetries(args.httpBaseUrl, expected, {
      maxAttempts: args.maxAttempts ?? 1,
      retryDelayMs: args.retryDelayMs ?? 1000,
      requestTimeoutMs: args.requestTimeoutMs ?? 10000,
      maxWaitMs: args.maxWaitMs ?? 30000,
    });
    errors = result.errors;
  } else {
    errors = await verifyHttpEndpoint(args.httpBaseUrl, expected);
  }

  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`ERROR: ${err}`);
    }
    process.exit(1);
  }

  console.log(`Verified build identity (tag=${expected.tag}, commit=${expected.commit}).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
