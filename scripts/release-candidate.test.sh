#!/usr/bin/env bash
# Black-box process tests for scripts/release/* (tag validation, ancestry,
# exact revision selection, contract checks, gates, credential isolation,
# artifact identity, and SPA fallback rejection).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VALIDATE_TAG="${ROOT_DIR}/scripts/release/validate-tag.sh"
RELEASE_CANDIDATE="${ROOT_DIR}/scripts/release/release-candidate.sh"
PACKAGE_ARTIFACT="${ROOT_DIR}/scripts/release/package-artifact.mjs"
VERIFY_IDENTITY="${ROOT_DIR}/scripts/release/verify-artifact-identity.mjs"

TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/release-candidate-test-XXXXXX")"
cleanup() {
  rm -rf "${TMP_ROOT}"
}
trap cleanup EXIT

pass_count=0
fail_count=0

assert_eq() {
  local label="$1"
  local expected="$2"
  local actual="$3"
  if [[ "${expected}" == "${actual}" ]]; then
    pass_count=$((pass_count + 1))
  else
    fail_count=$((fail_count + 1))
    echo "FAIL: ${label} (expected='${expected}' got='${actual}')"
  fi
}

assert_status() {
  local label="$1"
  local expected="$2"
  shift 2
  set +e
  "$@" >/dev/null 2>&1
  local status=$?
  set -e
  if [[ "${status}" -eq "${expected}" ]]; then
    pass_count=$((pass_count + 1))
  else
    fail_count=$((fail_count + 1))
    echo "FAIL: ${label} (expected exit ${expected}, got ${status})"
  fi
}

assert_contains() {
  local label="$1"
  local haystack="$2"
  local needle="$3"
  if [[ "${haystack}" == *"${needle}"* ]]; then
    pass_count=$((pass_count + 1))
  else
    fail_count=$((fail_count + 1))
    echo "FAIL: ${label} (expected output to contain '${needle}')"
  fi
}

assert_not_contains() {
  local label="$1"
  local haystack="$2"
  local needle="$3"
  if [[ "${haystack}" != *"${needle}"* ]]; then
    pass_count=$((pass_count + 1))
  else
    fail_count=$((fail_count + 1))
    echo "FAIL: ${label} (output must not contain '${needle}')"
  fi
}

# ---------------------------------------------------------------------------
# 1. Canonical tag forms & numeric comparison semantics
# ---------------------------------------------------------------------------
assert_status "accepts 0.0.0" 0 "${VALIDATE_TAG}" validate "0.0.0"
assert_status "accepts 1.2.3" 0 "${VALIDATE_TAG}" validate "1.2.3"
assert_status "accepts 10.20.30" 0 "${VALIDATE_TAG}" validate "10.20.30"
assert_status "accepts 0.10.0" 0 "${VALIDATE_TAG}" validate "0.10.0"

assert_status "rejects v prefix" 1 "${VALIDATE_TAG}" validate "v1.2.3"
assert_status "rejects uppercase V prefix" 1 "${VALIDATE_TAG}" validate "V1.2.3"
assert_status "rejects leading zero major" 1 "${VALIDATE_TAG}" validate "01.2.3"
assert_status "rejects leading zero minor" 1 "${VALIDATE_TAG}" validate "1.02.3"
assert_status "rejects leading zero patch" 1 "${VALIDATE_TAG}" validate "1.2.03"
assert_status "rejects prerelease suffix" 1 "${VALIDATE_TAG}" validate "1.2.3-rc.1"
assert_status "rejects build metadata suffix" 1 "${VALIDATE_TAG}" validate "1.2.3+20261208"
assert_status "rejects two components" 1 "${VALIDATE_TAG}" validate "1.2"
assert_status "rejects four components" 1 "${VALIDATE_TAG}" validate "1.2.3.4"
assert_status "rejects non-numeric component" 1 "${VALIDATE_TAG}" validate "1.2.a"
assert_status "rejects empty tag" 1 "${VALIDATE_TAG}" validate ""

assert_eq "numeric compare 1.10.0 > 1.2.0" "1" "$("${VALIDATE_TAG}" compare "1.10.0" "1.2.0")"
assert_eq "numeric compare 1.2.0 < 1.10.0" "-1" "$("${VALIDATE_TAG}" compare "1.2.0" "1.10.0")"
assert_eq "numeric compare 2.0.0 > 1.99.99" "1" "$("${VALIDATE_TAG}" compare "2.0.0" "1.99.99")"
assert_eq "numeric compare 1.2.3 == 1.2.3" "0" "$("${VALIDATE_TAG}" compare "1.2.3" "1.2.3")"
assert_eq "numeric compare 0.9.9 < 0.10.0" "-1" "$("${VALIDATE_TAG}" compare "0.9.9" "0.10.0")"

# ---------------------------------------------------------------------------
# Helper: create a deterministic test repo with bare origin remote
# ---------------------------------------------------------------------------
BARE_REMOTE="${TMP_ROOT}/origin.git"
TEST_REPO="${TMP_ROOT}/repo"
git init --bare "${BARE_REMOTE}" >/dev/null 2>&1
git init -b main "${TEST_REPO}" >/dev/null 2>&1
git -C "${TEST_REPO}" config user.name "Release Tester"
git -C "${TEST_REPO}" config user.email "tester@secret-mission.invalid"
git -C "${TEST_REPO}" remote add origin "${BARE_REMOTE}"

cp "${ROOT_DIR}/firebase.json" "${TEST_REPO}/firebase.json"
cp "${ROOT_DIR}/firestore.rules" "${TEST_REPO}/firestore.rules"
echo "commit-A" >"${TEST_REPO}/revision-marker.txt"
git -C "${TEST_REPO}" add firebase.json firestore.rules revision-marker.txt
git -C "${TEST_REPO}" commit -m "chore: commit A" >/dev/null 2>&1
COMMIT_A="$(git -C "${TEST_REPO}" rev-parse HEAD)"

# Annotated tag on Commit A
git -C "${TEST_REPO}" tag -a "1.0.0" -m "Release 1.0.0" "${COMMIT_A}"

# Advance main to Commit B
echo "commit-B" >"${TEST_REPO}/revision-marker.txt"
git -C "${TEST_REPO}" add revision-marker.txt
git -C "${TEST_REPO}" commit -m "chore: commit B" >/dev/null 2>&1
COMMIT_B="$(git -C "${TEST_REPO}" rev-parse HEAD)"

git -C "${TEST_REPO}" push origin main --tags >/dev/null 2>&1
git -C "${TEST_REPO}" fetch origin >/dev/null 2>&1

# Create an unmerged side branch commit C and tag it 1.0.1
git -C "${TEST_REPO}" checkout -b side-branch "${COMMIT_A}" >/dev/null 2>&1
echo "commit-C" >"${TEST_REPO}/revision-marker.txt"
git -C "${TEST_REPO}" add revision-marker.txt
git -C "${TEST_REPO}" commit -m "chore: unmerged commit C" >/dev/null 2>&1
COMMIT_C="$(git -C "${TEST_REPO}" rev-parse HEAD)"
git -C "${TEST_REPO}" tag "1.0.1" "${COMMIT_C}"
git -C "${TEST_REPO}" checkout main >/dev/null 2>&1

# Valid production contract environment (scoped helper for subshell runs)
export_valid_prod_env() {
  export FIREBASE_PROJECT_ID="secret-mission-prod-123"
  export FIREBASE_HOSTING_SITE="secret-mission-prod-123"
  export PRODUCTION_URL="https://secret-mission-prod-123.web.app"
  export FIREBASE_FIRESTORE_DATABASE_ID="xmas-secret-mission"
  export GCP_WORKLOAD_IDENTITY_PROVIDER="projects/123456789012/locations/global/workloadIdentityPools/github-pool/providers/github-provider"
  export GCP_SERVICE_ACCOUNT="release-deployer@secret-mission-prod-123.iam.gserviceaccount.com"
  export VITE_FIREBASE_API_KEY="AIzaSyFakeReleaseTestKey987654321"
  export VITE_FIREBASE_AUTH_DOMAIN="secret-mission-prod-123.firebaseapp.com"
  export VITE_FIREBASE_PROJECT_ID="secret-mission-prod-123"
  export VITE_FIREBASE_STORAGE_BUCKET="secret-mission-prod-123.firebasestorage.app"
  export VITE_FIREBASE_MESSAGING_SENDER_ID="123456789012"
  export VITE_FIREBASE_APP_ID="1:123456789012:web:abcdef123456"
  export VITE_FIREBASE_FIRESTORE_DATABASE_ID="xmas-secret-mission"
  unset FIREBASE_TOKEN || true
}

STUB_BUILD_CMD='node -e '\''
const crypto = require("node:crypto");
const fs = require("node:fs");
const forbidden = [
  "GCP_WORKLOAD_IDENTITY_PROVIDER",
  "GCP_SERVICE_ACCOUNT",
  "GOOGLE_APPLICATION_CREDENTIALS",
  "GOOGLE_OAUTH_ACCESS_TOKEN",
  "FIREBASE_TOKEN",
  "GITHUB_TOKEN",
  "ACTIONS_ID_TOKEN_REQUEST_TOKEN",
];
for (const k of forbidden) {
  if (process.env[k]) {
    console.error("FORBIDDEN ENV IN BUILD:", k);
    process.exit(1);
  }
}
const tag = process.env.RELEASE_TAG;
const commit = process.env.RELEASE_COMMIT;
const marker = fs.readFileSync("revision-marker.txt", "utf8").trim();
fs.mkdirSync("dist/assets", { recursive: true });
const entryRel = "/assets/index-stub123.js";
fs.writeFileSync(
  "dist/assets/index-stub123.js",
  `window.__APP_RELEASE_IDENTITY__={tag:${JSON.stringify(tag)},commit:${JSON.stringify(commit)},marker:${JSON.stringify(marker)}};\n`
);
const html = `<!doctype html><html><head><meta name="app-release-tag" content="${tag}" /><meta name="app-release-commit" content="${commit}" /></head><body><script type="module" src="${entryRel}"></script></body></html>\n`;
fs.writeFileSync("dist/index.html", html);
const sha = crypto.createHash("sha256").update(html, "utf8").digest("hex");
fs.writeFileSync(
  "dist/release-identity.json",
  JSON.stringify({ schemaVersion: 1, tag, commit, entryScript: entryRel, indexHtmlSha256: sha }, null, 2) + "\n"
);
'\'''

# ---------------------------------------------------------------------------
# 2. Branch push never publishes
# ---------------------------------------------------------------------------
out_dir="${TMP_ROOT}/out-branch"
set +e
out="$(
  export_valid_prod_env
  "${RELEASE_CANDIDATE}" --repo-dir "${TEST_REPO}" --ref "refs/heads/main" --output-dir "${out_dir}" --skip-fetch 2>&1
)"
status=$?
set -e
assert_eq "branch push rejected" "1" "$([[ "${status}" -ne 0 ]] && echo 1 || echo 0)"
assert_contains "branch push explains non-tag ref" "${out}" "Branch pushes alone never publish"
assert_eq "branch push creates no artifact" "0" "$([[ -e "${out_dir}" ]] && echo 1 || echo 0)"

# ---------------------------------------------------------------------------
# 3. Unmerged commit rejected before any gates run
# ---------------------------------------------------------------------------
gate_log="${TMP_ROOT}/unmerged-gates.log"
out_dir="${TMP_ROOT}/out-unmerged"
set +e
out="$(
  export_valid_prod_env
  RELEASE_GATE_FORMAT_CMD="echo ran >> '${gate_log}'" \
  "${RELEASE_CANDIDATE}" --repo-dir "${TEST_REPO}" --tag "1.0.1" --output-dir "${out_dir}" --skip-fetch 2>&1
)"
status=$?
set -e
assert_eq "unmerged tag rejected" "1" "$([[ "${status}" -ne 0 ]] && echo 1 || echo 0)"
assert_contains "unmerged tag mentions ancestor" "${out}" "not an ancestor"
assert_eq "unmerged tag ran zero gates" "0" "$([[ -e "${gate_log}" ]] && echo 1 || echo 0)"
assert_eq "unmerged tag creates no artifact" "0" "$([[ -e "${out_dir}" ]] && echo 1 || echo 0)"

# ---------------------------------------------------------------------------
# 4. Moved / overwritten tag detected via recorded release metadata
# ---------------------------------------------------------------------------
MOVED_META="${TMP_ROOT}/moved-metadata.json"
cat >"${MOVED_META}" <<JSON
{
  "schemaVersion": 1,
  "knownTags": {
    "1.0.0": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  }
}
JSON

gate_log="${TMP_ROOT}/moved-gates.log"
out_dir="${TMP_ROOT}/out-moved"
set +e
out="$(
  export_valid_prod_env
  RELEASE_GATE_FORMAT_CMD="echo ran >> '${gate_log}'" \
  "${RELEASE_CANDIDATE}" --repo-dir "${TEST_REPO}" --tag "1.0.0" --metadata-file "${MOVED_META}" --output-dir "${out_dir}" --skip-fetch 2>&1
)"
status=$?
set -e
assert_eq "moved tag rejected" "1" "$([[ "${status}" -ne 0 ]] && echo 1 || echo 0)"
assert_contains "moved tag explains conflict" "${out}" "Conflicting recorded tag identity"
assert_eq "moved tag ran zero gates" "0" "$([[ -e "${gate_log}" ]] && echo 1 || echo 0)"

# ---------------------------------------------------------------------------
# 5. Eligible annotated tag on older main commit: exact revision selection + artifact
# ---------------------------------------------------------------------------
VALID_META="${TMP_ROOT}/valid-metadata.json"
cat >"${VALID_META}" <<JSON
{
  "schemaVersion": 1,
  "knownTags": {
    "1.0.0": "${COMMIT_A}"
  }
}
JSON

rev_log="${TMP_ROOT}/exact-rev.log"
out_dir="${TMP_ROOT}/out-eligible"
summary_file="${TMP_ROOT}/summary-eligible.md"
WIF_TEST_VALUE="projects/123456789012/locations/global/workloadIdentityPools/github-pool/providers/github-provider"
SA_TEST_VALUE="release-deployer@secret-mission-prod-123.iam.gserviceaccount.com"
GH_TOKEN_TEST_VALUE="ghs_fakeSecretTokenValue1234567890"

set +e
out="$(
  export_valid_prod_env
  export GOOGLE_APPLICATION_CREDENTIALS="/tmp/fake-sa-key-should-not-leak.json"
  export GITHUB_TOKEN="${GH_TOKEN_TEST_VALUE}"
  RELEASE_GATE_FORMAT_CMD="echo format:\$(git rev-parse HEAD):\$(cat revision-marker.txt) >> '${rev_log}'" \
  RELEASE_GATE_TYPECHECK_CMD="echo typecheck:\$(git rev-parse HEAD) >> '${rev_log}'" \
  RELEASE_GATE_UNIT_CMD="echo unit:\$(git rev-parse HEAD) >> '${rev_log}'" \
  RELEASE_GATE_SCRIPT_CMD="echo script:\$(git rev-parse HEAD) >> '${rev_log}'" \
  RELEASE_GATE_E2E_CMD="echo e2e:\$(git rev-parse HEAD) >> '${rev_log}'" \
  RELEASE_GATE_FIREBASE_CMD="echo firebase:\$(git rev-parse HEAD) >> '${rev_log}'" \
  RELEASE_GATE_BUILD_CMD="${STUB_BUILD_CMD}" \
  "${RELEASE_CANDIDATE}" \
    --repo-dir "${TEST_REPO}" \
    --tag "1.0.0" \
    --metadata-file "${VALID_META}" \
    --output-dir "${out_dir}" \
    --summary-file "${summary_file}" \
    --skip-fetch 2>&1
)"
status=$?
set -e
assert_eq "eligible candidate succeeds" "0" "${status}"
assert_eq "artifact manifest exists" "1" "$([[ -f "${out_dir}/release-artifact-manifest.json" ]] && echo 1 || echo 0)"
assert_eq "artifact identity json exists" "1" "$([[ -f "${out_dir}/dist/release-identity.json" ]] && echo 1 || echo 0)"
assert_contains "gates ran on exact commit A" "$(cat "${rev_log}")" "format:${COMMIT_A}:commit-A"
assert_not_contains "gates never ran on newer commit B" "$(cat "${rev_log}")" "${COMMIT_B}"
assert_contains "built bundle carries commit-A marker" "$(cat "${out_dir}/dist/assets/index-stub123.js")" "commit-A"
assert_not_contains "logs never leak WIF provider" "${out}" "${WIF_TEST_VALUE}"
assert_not_contains "logs never leak service account" "${out}" "${SA_TEST_VALUE}"
assert_not_contains "logs never leak GITHUB_TOKEN" "${out}" "${GH_TOKEN_TEST_VALUE}"
assert_not_contains "summary never leaks WIF provider" "$(cat "${summary_file}")" "${WIF_TEST_VALUE}"
assert_contains "summary notes no cloud mutation" "$(cat "${summary_file}")" "production deployment is not activated"

# ---------------------------------------------------------------------------
# 6. Each required gate failing stops cleanly and leaves no artifact
# ---------------------------------------------------------------------------
for failing_gate in FORMAT TYPECHECK UNIT SCRIPT E2E FIREBASE BUILD; do
  out_dir="${TMP_ROOT}/out-fail-${failing_gate}"
  summary_file="${TMP_ROOT}/summary-fail-${failing_gate}.md"
  set +e
  (
    export_valid_prod_env
    export RELEASE_GATE_FORMAT_CMD="true"
    export RELEASE_GATE_TYPECHECK_CMD="true"
    export RELEASE_GATE_UNIT_CMD="true"
    export RELEASE_GATE_SCRIPT_CMD="true"
    export RELEASE_GATE_E2E_CMD="true"
    export RELEASE_GATE_FIREBASE_CMD="true"
    export RELEASE_GATE_BUILD_CMD="${STUB_BUILD_CMD}"
    export "RELEASE_GATE_${failing_gate}_CMD=exit 1"
    "${RELEASE_CANDIDATE}" \
      --repo-dir "${TEST_REPO}" \
      --tag "1.0.0" \
      --output-dir "${out_dir}" \
      --summary-file "${summary_file}" \
      --skip-fetch >/dev/null 2>&1
  )
  status=$?
  set -e
  assert_eq "gate failure (${failing_gate}) exits non-zero" "1" "$([[ "${status}" -ne 0 ]] && echo 1 || echo 0)"
  assert_eq "gate failure (${failing_gate}) produces no artifact" "0" "$([[ -e "${out_dir}" ]] && echo 1 || echo 0)"
  assert_contains "gate failure (${failing_gate}) recorded in summary" "$(cat "${summary_file}")" "failed"
done

# ---------------------------------------------------------------------------
# 7. Missing or conflicting production configuration fails before gates
# ---------------------------------------------------------------------------
assert_config_fails() {
  local label="$1"
  local mutation="$2"
  local out_dir="${TMP_ROOT}/out-cfg"
  set +e
  (
    export_valid_prod_env
    eval "${mutation}"
    RELEASE_GATE_FORMAT_CMD="true" \
    RELEASE_GATE_TYPECHECK_CMD="true" \
    RELEASE_GATE_UNIT_CMD="true" \
    RELEASE_GATE_SCRIPT_CMD="true" \
    RELEASE_GATE_E2E_CMD="true" \
    RELEASE_GATE_FIREBASE_CMD="true" \
    RELEASE_GATE_BUILD_CMD="${STUB_BUILD_CMD}" \
    "${RELEASE_CANDIDATE}" --repo-dir "${TEST_REPO}" --tag "1.0.0" --output-dir "${out_dir}" --skip-fetch >/dev/null 2>&1
  )
  local status=$?
  set -e
  assert_eq "config rejection: ${label}" "1" "$([[ "${status}" -ne 0 ]] && echo 1 || echo 0)"
  assert_eq "config rejection (${label}) produces no artifact" "0" "$([[ -e "${out_dir}" ]] && echo 1 || echo 0)"
}

assert_config_fails "missing FIREBASE_PROJECT_ID" 'unset FIREBASE_PROJECT_ID'
assert_config_fails "conflicting VITE_FIREBASE_PROJECT_ID" 'export VITE_FIREBASE_PROJECT_ID="other-project-999"'
assert_config_fails "wrong FIREBASE_FIRESTORE_DATABASE_ID" 'export FIREBASE_FIRESTORE_DATABASE_ID="(default)"'
assert_config_fails "wrong VITE_FIREBASE_FIRESTORE_DATABASE_ID" 'export VITE_FIREBASE_FIRESTORE_DATABASE_ID="(default)"'
assert_config_fails "disallowed demo project default" 'export FIREBASE_PROJECT_ID="demo-christmas-secret-mission" VITE_FIREBASE_PROJECT_ID="demo-christmas-secret-mission"'
assert_config_fails "non-https PRODUCTION_URL" 'export PRODUCTION_URL="http://secret-mission-prod-123.web.app"'
assert_config_fails "malformed GCP_WORKLOAD_IDENTITY_PROVIDER" 'export GCP_WORKLOAD_IDENTITY_PROVIDER="not-a-wif-provider"'
assert_config_fails "malformed GCP_SERVICE_ACCOUNT" 'export GCP_SERVICE_ACCOUNT="not-a-service-account@example.org"'
assert_config_fails "legacy FIREBASE_TOKEN prohibited" 'export FIREBASE_TOKEN="1//legacy-token"'

# ---------------------------------------------------------------------------
# 8. Real Vite build artifact verification + credential leak check + HTTP SPA fallback defeat
# ---------------------------------------------------------------------------
REAL_BUILD_DIR="${TMP_ROOT}/real-build-work"
REAL_ARTIFACT="${TMP_ROOT}/real-artifact"
REAL_COMMIT="1234567890abcdef1234567890abcdef12345678"
REAL_TAG="1.2.3"
mkdir -p "${REAL_BUILD_DIR}"

(
  export_valid_prod_env
  cd "${ROOT_DIR}"
  env \
    -u GOOGLE_APPLICATION_CREDENTIALS \
    -u GOOGLE_OAUTH_ACCESS_TOKEN \
    -u FIREBASE_TOKEN \
    -u GCP_WORKLOAD_IDENTITY_PROVIDER \
    -u GCP_SERVICE_ACCOUNT \
    -u GITHUB_TOKEN \
    -u ACTIONS_ID_TOKEN_REQUEST_TOKEN \
    RELEASE_BUILD=1 \
    RELEASE_TAG="${REAL_TAG}" \
    RELEASE_COMMIT="${REAL_COMMIT}" \
    pnpm exec vite build --outDir "${REAL_BUILD_DIR}/dist" >/dev/null 2>&1
)
cp "${ROOT_DIR}/firestore.rules" "${REAL_BUILD_DIR}/firestore.rules"
cp "${ROOT_DIR}/firebase.json" "${REAL_BUILD_DIR}/firebase.json"

(
  export_valid_prod_env
  node "${PACKAGE_ARTIFACT}" \
    --work-dir "${REAL_BUILD_DIR}" \
    --output-dir "${REAL_ARTIFACT}" \
    --tag "${REAL_TAG}" \
    --commit "${REAL_COMMIT}" >/dev/null
)

assert_status "real Vite build passes artifact verification" 0 \
  env GCP_SERVICE_ACCOUNT="${SA_TEST_VALUE}" GCP_WORKLOAD_IDENTITY_PROVIDER="${WIF_TEST_VALUE}" \
  node "${VERIFY_IDENTITY}" --artifact-dir "${REAL_ARTIFACT}" --tag "${REAL_TAG}" --commit "${REAL_COMMIT}"

LEAK_ARTIFACT="${TMP_ROOT}/leak-artifact"
cp -R "${REAL_ARTIFACT}" "${LEAK_ARTIFACT}"
printf '\n// %s\n' "${SA_TEST_VALUE}" >>"${LEAK_ARTIFACT}/dist/index.html"
assert_status "credential leak in dist is rejected" 1 \
  env GCP_SERVICE_ACCOUNT="${SA_TEST_VALUE}" \
  node "${VERIFY_IDENTITY}" --artifact-dir "${LEAK_ARTIFACT}" --tag "${REAL_TAG}" --commit "${REAL_COMMIT}"

set +e
node -e '
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const execFileAsync = promisify(execFile);

const artifactDist = process.argv[1];
const verifyScript = process.argv[2];
const tag = process.argv[3];
const commit = process.argv[4];
const indexHtml = fs.readFileSync(path.join(artifactDist, "index.html"), "utf8");
const identityJson = fs.readFileSync(path.join(artifactDist, "release-identity.json"), "utf8");
const parsedIdentity = JSON.parse(identityJson);
const entryScriptPath = parsedIdentity.entryScript;
const entryScriptBody = fs.readFileSync(
  path.join(artifactDist, entryScriptPath.replace(/^\//, "")),
  "utf8"
);

let mode = "valid";
const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  if (urlPath === "/release-identity.json") {
    if (mode === "spa-fallback") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(indexHtml);
      return;
    }
    if (mode === "wrong-commit") {
      const bad = JSON.parse(identityJson);
      bad.commit = "ffffffffffffffffffffffffffffffffffffffff";
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(bad));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(identityJson);
    return;
  }
  if (urlPath === entryScriptPath) {
    if (mode === "entry-spa-fallback") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(indexHtml);
      return;
    }
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(entryScriptBody);
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(indexHtml);
});

server.listen(0, "127.0.0.1", async () => {
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    mode = "valid";
    await execFileAsync("node", [verifyScript, "--http-base-url", baseUrl, "--tag", tag, "--commit", commit]);

    for (const badMode of ["spa-fallback", "wrong-commit", "entry-spa-fallback"]) {
      mode = badMode;
      let failed = false;
      try {
        await execFileAsync("node", [verifyScript, "--http-base-url", baseUrl, "--tag", tag, "--commit", commit]);
      } catch {
        failed = true;
      }
      if (!failed) {
        console.error(`Expected verification to fail in mode: ${badMode}`);
        process.exitCode = 1;
        return;
      }
    }
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
' "${REAL_ARTIFACT}/dist" "${VERIFY_IDENTITY}" "${REAL_TAG}" "${REAL_COMMIT}"
http_status=$?
set -e
assert_eq "HTTP identity verification & SPA fallback rejection" "0" "${http_status}"

if [[ "${fail_count}" -gt 0 ]]; then
  echo "${fail_count} failed, ${pass_count} passed"
  exit 1
fi

echo "All ${pass_count} checks passed"
