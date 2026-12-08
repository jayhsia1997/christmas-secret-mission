import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

const PRODUCTION_ENTRY = "/src/main.tsx";
const FIXTURE_ENTRY = "/src/fixtures/main.tsx";
const CANONICAL_TAG_RE = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
const FULL_COMMIT_SHA_RE = /^[0-9a-f]{40}$/;
const EXPECTED_DATABASE_ID = "xmas-secret-mission";
const REQUIRED_RELEASE_VITE_VARS = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_STORAGE_BUCKET",
  "VITE_FIREBASE_MESSAGING_SENDER_ID",
  "VITE_FIREBASE_APP_ID",
  "VITE_FIREBASE_FIRESTORE_DATABASE_ID",
] as const;

/** `vite --mode fixture` boots the real app on in-memory fixture data instead of Firebase. */
function fixtureEntry(): Plugin {
  return {
    name: "fixture-entry",
    config(_, { command }) {
      if (command === "build") {
        throw new Error("Fixture mode is preview/test only; never build it for deployment.");
      }
    },
    transformIndexHtml(html) {
      if (!html.includes(PRODUCTION_ENTRY)) {
        throw new Error(`index.html no longer references ${PRODUCTION_ENTRY}`);
      }
      return html.replace(PRODUCTION_ENTRY, FIXTURE_ENTRY);
    },
  };
}

function readStrictReleaseIdentity(): { tag: string; commit: string } {
  const tag = process.env.RELEASE_TAG?.trim() ?? "";
  const commit = process.env.RELEASE_COMMIT?.trim() ?? "";
  if (!CANONICAL_TAG_RE.test(tag)) {
    throw new Error(`RELEASE_BUILD requires canonical MAJOR.MINOR.PATCH RELEASE_TAG (got "${tag}").`);
  }
  if (!FULL_COMMIT_SHA_RE.test(commit)) {
    throw new Error(`RELEASE_BUILD requires 40-char lowercase hex RELEASE_COMMIT (got "${commit}").`);
  }
  for (const key of REQUIRED_RELEASE_VITE_VARS) {
    if (!process.env[key]?.trim()) {
      throw new Error(`RELEASE_BUILD requires explicit environment variable: ${key}`);
    }
  }
  if (process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID?.trim() !== EXPECTED_DATABASE_ID) {
    throw new Error(`RELEASE_BUILD requires VITE_FIREBASE_FIRESTORE_DATABASE_ID=${EXPECTED_DATABASE_ID}`);
  }
  return { tag, commit };
}

/** Injects release tag/commit metadata into index.html and emits dist/release-identity.json. */
function releaseIdentityPlugin(identity: { tag: string; commit: string }): Plugin {
  let outDir = "dist";
  return {
    name: "release-identity",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    transformIndexHtml(html) {
      const metaTags = [
        `    <meta name="app-release-tag" content="${identity.tag}" />`,
        `    <meta name="app-release-commit" content="${identity.commit}" />`,
      ].join("\n");
      if (!html.includes("</head>")) {
        throw new Error("index.html is missing </head> for release identity injection.");
      }
      return html.replace("</head>", `${metaTags}\n  </head>`);
    },
    writeBundle(_, bundle) {
      const entryChunk = Object.values(bundle).find((item) => item.type === "chunk" && item.isEntry);
      if (!entryChunk || entryChunk.type !== "chunk") {
        throw new Error("Unable to locate entry JS chunk for release-identity.json.");
      }
      const resolvedOutDir = path.resolve(outDir);
      const indexHtmlPath = path.join(resolvedOutDir, "index.html");
      const indexHtml = readFileSync(indexHtmlPath, "utf8");
      const indexHtmlSha256 = createHash("sha256").update(indexHtml).digest("hex");
      const payload = {
        schemaVersion: 1,
        tag: identity.tag,
        commit: identity.commit,
        entryScript: `/${entryChunk.fileName}`,
        indexHtmlSha256,
      };
      writeFileSync(
        path.join(resolvedOutDir, "release-identity.json"),
        `${JSON.stringify(payload, null, 2)}\n`,
        "utf8"
      );
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const fixture = mode === "fixture";
  const releaseBuild = process.env.RELEASE_BUILD === "1";
  const releaseIdentity = releaseBuild ? readStrictReleaseIdentity() : null;

  return {
    plugins: [
      react(),
      tailwindcss(),
      fixture ? fixtureEntry() : null,
      releaseIdentity ? releaseIdentityPlugin(releaseIdentity) : null,
    ],
    define: {
      __APP_RELEASE_TAG__: JSON.stringify(releaseIdentity?.tag ?? "dev"),
      __APP_RELEASE_COMMIT__: JSON.stringify(releaseIdentity?.commit ?? "local"),
    },
    // Fixture and release builds must never silently fall back to local .env files.
    envDir: fixture || releaseBuild ? "src/fixtures" : undefined,
    test: {
      environment: "node",
      include: ["src/**/*.test.ts"],
    },
  };
});
