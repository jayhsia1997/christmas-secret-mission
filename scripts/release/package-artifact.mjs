#!/usr/bin/env node
/**
 * Packages a revision-bound production artifact (dist/, firestore.rules, firebase.json)
 * and writes release-artifact-manifest.json with SHA-256 checksums.
 */
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { collectFiles, EXPECTED_DATABASE_ID } from "./constants.mjs";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--work-dir") {
      args.workDir = argv[++i];
    } else if (token === "--output-dir") {
      args.outputDir = argv[++i];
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

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function requireTargetEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`ERROR: Missing required target environment variable for packaging: ${name}`);
    process.exit(1);
  }
  return value;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.workDir || !args.outputDir || !args.tag || !args.commit) {
    console.error("Usage: package-artifact.mjs --work-dir <dir> --output-dir <dir> --tag <tag> --commit <sha>");
    process.exit(1);
  }

  const databaseId = requireTargetEnv("FIREBASE_FIRESTORE_DATABASE_ID");
  if (databaseId !== EXPECTED_DATABASE_ID) {
    console.error(`ERROR: FIREBASE_FIRESTORE_DATABASE_ID must be "${EXPECTED_DATABASE_ID}" (got "${databaseId}").`);
    process.exit(1);
  }
  const firebaseProjectId = requireTargetEnv("FIREBASE_PROJECT_ID");
  const firebaseHostingSite = requireTargetEnv("FIREBASE_HOSTING_SITE");
  const productionUrl = requireTargetEnv("PRODUCTION_URL");

  const distSrc = path.join(args.workDir, "dist");
  const rulesSrc = path.join(args.workDir, "firestore.rules");
  const firebaseJsonSrc = path.join(args.workDir, "firebase.json");

  for (const requiredPath of [distSrc, rulesSrc, firebaseJsonSrc]) {
    if (!existsSync(requiredPath)) {
      console.error(`ERROR: Missing required build output or config: ${requiredPath}`);
      process.exit(1);
    }
  }

  rmSync(args.outputDir, { recursive: true, force: true });
  mkdirSync(args.outputDir, { recursive: true });

  cpSync(distSrc, path.join(args.outputDir, "dist"), { recursive: true });
  cpSync(rulesSrc, path.join(args.outputDir, "firestore.rules"));
  cpSync(firebaseJsonSrc, path.join(args.outputDir, "firebase.json"));

  const absoluteFiles = collectFiles(args.outputDir);
  const files = absoluteFiles.map((absPath) => ({
    path: path.relative(args.outputDir, absPath).split(path.sep).join("/"),
    sha256: sha256File(absPath),
    bytes: statSync(absPath).size,
  }));

  const manifest = {
    schemaVersion: 1,
    tag: args.tag,
    commit: args.commit,
    databaseId,
    firebaseProjectId,
    firebaseHostingSite,
    productionUrl,
    files,
  };

  writeFileSync(
    path.join(args.outputDir, "release-artifact-manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8"
  );

  console.log(`Packaged release artifact at ${args.outputDir} (${files.length} files).`);
}

main();
