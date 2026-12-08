/**
 * Shared release contract constants and filesystem utilities for release scripts.
 */
import { readdirSync } from "node:fs";
import path from "node:path";

export const EXPECTED_DATABASE_ID = "xmas-secret-mission";
export const CANONICAL_TAG_RE = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
export const FULL_COMMIT_SHA_RE = /^[0-9a-f]{40}$/;
export const RELEASE_METADATA_OBJECT = "release-metadata.json";
export const COORDINATION_OBJECT = "coordination.json";

export const DISALLOWED_PLACEHOLDER_PATTERNS = [
  /^demo-christmas-secret-mission$/i,
  /^example$/i,
  /example\.com/i,
  /your[-_]/i,
  /changeme/i,
  /placeholder/i,
];

export function isPlaceholderValue(value) {
  return DISALLOWED_PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
}

export function compareCanonicalTags(tagA, tagB) {
  if (!CANONICAL_TAG_RE.test(tagA) || !CANONICAL_TAG_RE.test(tagB)) {
    throw new Error(`Invalid canonical release tag comparison: '${tagA}' vs '${tagB}'`);
  }
  const aParts = tagA.split(".").map((n) => Number.parseInt(n, 10));
  const bParts = tagB.split(".").map((n) => Number.parseInt(n, 10));
  for (let i = 0; i < 3; i += 1) {
    if (aParts[i] < bParts[i]) {
      return -1;
    }
    if (aParts[i] > bParts[i]) {
      return 1;
    }
  }
  return 0;
}

export const REQUIRED_VITE_VARS = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_STORAGE_BUCKET",
  "VITE_FIREBASE_MESSAGING_SENDER_ID",
  "VITE_FIREBASE_APP_ID",
  "VITE_FIREBASE_FIRESTORE_DATABASE_ID",
];

export const SENSITIVE_ENV_VARS = [
  "GCP_WORKLOAD_IDENTITY_PROVIDER",
  "GCP_SERVICE_ACCOUNT",
  "GOOGLE_APPLICATION_CREDENTIALS",
  "GOOGLE_OAUTH_ACCESS_TOKEN",
  "FIREBASE_TOKEN",
  "GITHUB_TOKEN",
  "ACTIONS_ID_TOKEN_REQUEST_TOKEN",
];

export function collectFiles(rootDir, currentDir = rootDir) {
  const entries = readdirSync(currentDir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(rootDir, fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results.sort();
}
