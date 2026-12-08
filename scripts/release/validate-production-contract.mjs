#!/usr/bin/env node
/**
 * Validates the explicit production input contract, firebase.json consistency,
 * and durable release metadata schema and tag-to-commit immutability.
 *
 * Never prints secret or credential values.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { CANONICAL_TAG_RE, EXPECTED_DATABASE_ID, FULL_COMMIT_SHA_RE, REQUIRED_VITE_VARS } from "./constants.mjs";

const GCP_PROJECT_ID_RE = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const HOSTING_SITE_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const WIF_PROVIDER_RE = /^projects\/[0-9]+\/locations\/global\/workloadIdentityPools\/[^/\s]+\/providers\/[^/\s]+$/;
const SERVICE_ACCOUNT_RE = /^[^@\s]+@[^@\s]+\.iam\.gserviceaccount\.com$/;

const DISALLOWED_PLACEHOLDER_PATTERNS = [
  /^demo-christmas-secret-mission$/i,
  /^example$/i,
  /example\.com/i,
  /your[-_]/i,
  /changeme/i,
  /placeholder/i,
];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--repo-dir") {
      args.repoDir = argv[++i];
    } else if (token === "--metadata-file") {
      args.metadataFile = argv[++i];
    } else if (token === "--tag") {
      args.tag = argv[++i];
    } else if (token === "--commit") {
      args.commit = argv[++i];
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }
  return args;
}

function isPlaceholder(value) {
  return DISALLOWED_PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
}

function requireEnv(env, name, errors) {
  const raw = env[name];
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) {
    errors.push(`Missing required production input: ${name}`);
    return "";
  }
  if (isPlaceholder(value)) {
    errors.push(`Production input ${name} uses a disallowed placeholder or local default value.`);
  }
  return value;
}

function validateProductionUrl(rawUrl, errors) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    errors.push("PRODUCTION_URL must be a valid https:// URL.");
    return;
  }
  if (parsed.protocol !== "https:") {
    errors.push("PRODUCTION_URL must use https://.");
  }
  if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
    errors.push("PRODUCTION_URL must not target localhost.");
  }
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    errors.push("PRODUCTION_URL must be an origin URL without path, query, or fragment.");
  }
}

function validateFirebaseJson(repoDir, errors) {
  const firebaseJsonPath = path.join(repoDir, "firebase.json");
  if (!existsSync(firebaseJsonPath)) {
    errors.push("Checked-out revision is missing firebase.json.");
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(firebaseJsonPath, "utf8"));
  } catch (err) {
    errors.push(`Failed to parse firebase.json: ${err instanceof Error ? err.message : String(err)}`);
    return;
  }

  const firestoreEntries = Array.isArray(parsed.firestore)
    ? parsed.firestore
    : parsed.firestore
      ? [parsed.firestore]
      : [];

  const matchingDb = firestoreEntries.find((entry) => entry && entry.database === EXPECTED_DATABASE_ID);
  if (!matchingDb) {
    errors.push(`firebase.json must configure Firestore database "${EXPECTED_DATABASE_ID}".`);
  } else if (matchingDb.rules !== "firestore.rules") {
    errors.push(`firebase.json Firestore database "${EXPECTED_DATABASE_ID}" must reference "firestore.rules".`);
  }

  if (!parsed.hosting || parsed.hosting.public !== "dist") {
    errors.push('firebase.json must configure hosting.public as "dist".');
  }
}

function validateReleaseRecord(record, fieldName, errors) {
  if (record === undefined || record === null) {
    return;
  }
  if (typeof record !== "object" || Array.isArray(record)) {
    errors.push(`Release metadata ${fieldName} must be an object or null.`);
    return;
  }
  if (typeof record.tag !== "string" || !CANONICAL_TAG_RE.test(record.tag)) {
    errors.push(`Release metadata ${fieldName}.tag must be a canonical MAJOR.MINOR.PATCH tag.`);
  }
  if (typeof record.commit !== "string" || !FULL_COMMIT_SHA_RE.test(record.commit)) {
    errors.push(`Release metadata ${fieldName}.commit must be a 40-char lowercase hex commit SHA.`);
  }
  if (record.hostingVersion !== undefined && typeof record.hostingVersion !== "string") {
    errors.push(`Release metadata ${fieldName}.hostingVersion must be a string when present.`);
  }
  if (record.rulesetName !== undefined && typeof record.rulesetName !== "string") {
    errors.push(`Release metadata ${fieldName}.rulesetName must be a string when present.`);
  }
}

function validateReleaseMetadata(metadataFile, tag, commit, errors) {
  if (!metadataFile) {
    return;
  }
  if (!existsSync(metadataFile)) {
    errors.push(`Specified release metadata file does not exist: ${metadataFile}`);
    return;
  }

  let metadata;
  try {
    metadata = JSON.parse(readFileSync(metadataFile, "utf8"));
  } catch (err) {
    errors.push(`Invalid release metadata JSON: ${err instanceof Error ? err.message : String(err)}`);
    return;
  }

  if (metadata === null || typeof metadata !== "object" || Array.isArray(metadata)) {
    errors.push("Release metadata root must be a JSON object.");
    return;
  }
  if (metadata.schemaVersion !== 1) {
    errors.push("Release metadata schemaVersion must be 1.");
  }

  if (
    metadata.knownTags === undefined ||
    metadata.knownTags === null ||
    typeof metadata.knownTags !== "object" ||
    Array.isArray(metadata.knownTags)
  ) {
    errors.push("Release metadata must contain a knownTags object.");
    return;
  }

  for (const [recordedTag, recordedCommit] of Object.entries(metadata.knownTags)) {
    if (!CANONICAL_TAG_RE.test(recordedTag)) {
      errors.push(`Release metadata knownTags contains invalid tag key: ${recordedTag}`);
    }
    if (typeof recordedCommit !== "string" || !FULL_COMMIT_SHA_RE.test(recordedCommit)) {
      errors.push(`Release metadata knownTags[${recordedTag}] must be a 40-char lowercase hex commit SHA.`);
    }
  }

  validateReleaseRecord(metadata.activeRelease, "activeRelease", errors);
  validateReleaseRecord(metadata.previousSuccessfulRelease, "previousSuccessfulRelease", errors);

  if (metadata.lastOperation !== undefined && metadata.lastOperation !== null) {
    if (typeof metadata.lastOperation !== "object" || Array.isArray(metadata.lastOperation)) {
      errors.push("Release metadata lastOperation must be an object or null.");
    } else {
      if (typeof metadata.lastOperation.type !== "string" || !metadata.lastOperation.type.trim()) {
        errors.push("Release metadata lastOperation.type must be a non-empty string.");
      }
      if (typeof metadata.lastOperation.outcome !== "string" || !metadata.lastOperation.outcome.trim()) {
        errors.push("Release metadata lastOperation.outcome must be a non-empty string.");
      }
    }
  }

  if (tag && commit && Object.prototype.hasOwnProperty.call(metadata.knownTags, tag)) {
    const recordedCommit = metadata.knownTags[tag];
    if (recordedCommit !== commit) {
      errors.push(
        `Conflicting recorded tag identity for ${tag}: metadata records ${recordedCommit}, candidate resolves to ${commit}. Release tags are immutable.`
      );
    }
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const env = process.env;
  const errors = [];

  const projectId = requireEnv(env, "FIREBASE_PROJECT_ID", errors);
  const hostingSite = requireEnv(env, "FIREBASE_HOSTING_SITE", errors);
  const productionUrl = requireEnv(env, "PRODUCTION_URL", errors);
  const databaseId = requireEnv(env, "FIREBASE_FIRESTORE_DATABASE_ID", errors);
  const wifProvider = requireEnv(env, "GCP_WORKLOAD_IDENTITY_PROVIDER", errors);
  const serviceAccount = requireEnv(env, "GCP_SERVICE_ACCOUNT", errors);

  if (projectId && !GCP_PROJECT_ID_RE.test(projectId)) {
    errors.push("FIREBASE_PROJECT_ID does not match a valid GCP project ID format.");
  }
  if (hostingSite && !HOSTING_SITE_RE.test(hostingSite)) {
    errors.push("FIREBASE_HOSTING_SITE does not match a valid Firebase Hosting site ID format.");
  }
  if (productionUrl) {
    validateProductionUrl(productionUrl, errors);
  }
  if (databaseId && databaseId !== EXPECTED_DATABASE_ID) {
    errors.push(`FIREBASE_FIRESTORE_DATABASE_ID must be "${EXPECTED_DATABASE_ID}" (got "${databaseId}").`);
  }
  if (wifProvider && !WIF_PROVIDER_RE.test(wifProvider)) {
    errors.push(
      "GCP_WORKLOAD_IDENTITY_PROVIDER must match projects/<number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>."
    );
  }
  if (serviceAccount && !SERVICE_ACCOUNT_RE.test(serviceAccount)) {
    errors.push("GCP_SERVICE_ACCOUNT must be a valid *.iam.gserviceaccount.com email address.");
  }

  const viteValues = {};
  for (const key of REQUIRED_VITE_VARS) {
    viteValues[key] = requireEnv(env, key, errors);
  }

  if (projectId && viteValues.VITE_FIREBASE_PROJECT_ID && viteValues.VITE_FIREBASE_PROJECT_ID !== projectId) {
    errors.push("Conflicting project configuration: VITE_FIREBASE_PROJECT_ID must equal FIREBASE_PROJECT_ID.");
  }

  if (
    viteValues.VITE_FIREBASE_FIRESTORE_DATABASE_ID &&
    viteValues.VITE_FIREBASE_FIRESTORE_DATABASE_ID !== EXPECTED_DATABASE_ID
  ) {
    errors.push(`VITE_FIREBASE_FIRESTORE_DATABASE_ID must be "${EXPECTED_DATABASE_ID}".`);
  }

  if (
    databaseId &&
    viteValues.VITE_FIREBASE_FIRESTORE_DATABASE_ID &&
    viteValues.VITE_FIREBASE_FIRESTORE_DATABASE_ID !== databaseId
  ) {
    errors.push(
      "Conflicting database configuration: VITE_FIREBASE_FIRESTORE_DATABASE_ID must equal FIREBASE_FIRESTORE_DATABASE_ID."
    );
  }

  if (env.FIREBASE_TOKEN?.trim()) {
    errors.push("Legacy FIREBASE_TOKEN is prohibited; use GitHub OIDC and Google Cloud Workload Identity Federation.");
  }

  if (args.repoDir) {
    validateFirebaseJson(args.repoDir, errors);
  }

  validateReleaseMetadata(args.metadataFile, args.tag, args.commit, errors);

  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`ERROR: ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Production contract validated (project=${projectId}, site=${hostingSite}, database=${databaseId}, oidc=configured).`
  );
}

main();
