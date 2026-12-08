#!/usr/bin/env bash
# Black-box process tests for scripts/release/deploy-release.sh against a
# deterministic local fake cloud boundary (GCS CAS + Firebase Rules + Hosting + Public HTTP).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_SCRIPT="${ROOT_DIR}/scripts/release/deploy-release.sh"
PACKAGE_ARTIFACT="${ROOT_DIR}/scripts/release/package-artifact.mjs"
FAKE_CLOUD_SERVER="${ROOT_DIR}/scripts/release/fake-cloud-server.mjs"

TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/release-deploy-test-XXXXXX")"
SERVER_PID=""
cleanup() {
  if [[ -n "${SERVER_PID}" ]]; then
    kill "${SERVER_PID}" >/dev/null 2>&1 || true
    wait "${SERVER_PID}" >/dev/null 2>&1 || true
  fi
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

# Start deterministic fake cloud server on an ephemeral localhost port.
FAKE_TOKEN="fake-oidc-short-lived-token-987654321"
SERVER_LOG="${TMP_ROOT}/fake-cloud.log"
FAKE_CLOUD_EXPECTED_TOKEN="${FAKE_TOKEN}" node "${FAKE_CLOUD_SERVER}" >"${SERVER_LOG}" 2>&1 &
SERVER_PID=$!

PORT=""
for _ in $(seq 1 50); do
  if [[ -f "${SERVER_LOG}" ]] && grep -q '^READY ' "${SERVER_LOG}"; then
    PORT="$(awk '/^READY / {print $2; exit}' "${SERVER_LOG}")"
    break
  fi
  sleep 0.05
done
if [[ -z "${PORT}" ]]; then
  echo "ERROR: Fake cloud server failed to start:"
  cat "${SERVER_LOG}" >&2
  exit 1
fi

CLOUD_BASE="http://127.0.0.1:${PORT}"

reset_cloud() {
  curl -fsS -X POST "${CLOUD_BASE}/__control/reset" >/dev/null
}

set_faults() {
  local json="$1"
  curl -fsS -X POST -H "Content-Type: application/json" -d "${json}" "${CLOUD_BASE}/__control/faults" >/dev/null
}

seed_cloud() {
  local json="$1"
  curl -fsS -X POST -H "Content-Type: application/json" -d "${json}" "${CLOUD_BASE}/__control/seed" >/dev/null
}

get_cloud_state() {
  curl -fsS "${CLOUD_BASE}/__control/state"
}

export_valid_deploy_env() {
  export RELEASE_DEPLOY_ENABLED="true"
  export GOOGLE_OAUTH_ACCESS_TOKEN="${FAKE_TOKEN}"
  export RELEASE_METADATA_BUCKET="secret-mission-release-state-123"
  export RELEASE_METADATA_PREFIX="release-state"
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
  export GCS_API_BASE="${CLOUD_BASE}"
  export FIREBASE_RULES_API_BASE="${CLOUD_BASE}"
  export FIREBASE_HOSTING_API_BASE="${CLOUD_BASE}"
  export RELEASE_VERIFY_BASE_URL="${CLOUD_BASE}/public/secret-mission-prod-123"
  unset FIREBASE_TOKEN || true
}

build_verified_artifact() {
  local dest_dir="$1"
  local tag="$2"
  local commit="$3"
  local work_dir="${TMP_ROOT}/work-${tag}-${commit:0:8}"
  rm -rf "${work_dir}"
  mkdir -p "${work_dir}/dist/assets"
  cp "${ROOT_DIR}/firebase.json" "${work_dir}/firebase.json"
  cp "${ROOT_DIR}/firestore.rules" "${work_dir}/firestore.rules"

  node -e '
    const crypto = require("node:crypto");
    const fs = require("node:fs");
    const path = require("node:path");
    const [workDir, tag, commit] = process.argv.slice(1);
    const entryScript = `/assets/index-${tag.replace(/\./g, "_")}.js`;
    const html = `<!doctype html><html><head><meta name="app-release-tag" content="${tag}" /><meta name="app-release-commit" content="${commit}" /></head><body><script type="module" src="${entryScript}"></script></body></html>`;
    fs.writeFileSync(path.join(workDir, "dist/index.html"), html);
    fs.writeFileSync(
      path.join(workDir, "dist", entryScript.slice(1)),
      `window.__APP_RELEASE_IDENTITY__={tag:"${tag}",commit:"${commit}"};`
    );
    const indexHtmlSha256 = crypto.createHash("sha256").update(html, "utf8").digest("hex");
    fs.writeFileSync(
      path.join(workDir, "dist/release-identity.json"),
      JSON.stringify({ schemaVersion: 1, tag, commit, entryScript, indexHtmlSha256 }, null, 2)
    );
  ' "${work_dir}" "${tag}" "${commit}"

  (
    export_valid_deploy_env
    node "${PACKAGE_ARTIFACT}" \
      --work-dir "${work_dir}" \
      --output-dir "${dest_dir}" \
      --tag "${tag}" \
      --commit "${commit}" >/dev/null
  )
}

SHA_1="1111111111111111111111111111111111111111"
SHA_2="2222222222222222222222222222222222222222"
SHA_3="3333333333333333333333333333333333333333"
SHA_4="4444444444444444444444444444444444444444"

ART_1_2_0="${TMP_ROOT}/artifact-1.2.0"
ART_1_2_5="${TMP_ROOT}/artifact-1.2.5"
ART_1_3_0="${TMP_ROOT}/artifact-1.3.0"
ART_1_10_0="${TMP_ROOT}/artifact-1.10.0"

build_verified_artifact "${ART_1_2_0}" "1.2.0" "${SHA_1}"
build_verified_artifact "${ART_1_2_5}" "1.2.5" "${SHA_2}"
build_verified_artifact "${ART_1_3_0}" "1.3.0" "${SHA_3}"
build_verified_artifact "${ART_1_10_0}" "1.10.0" "${SHA_4}"

# ---------------------------------------------------------------------------
# 1. Explicit activation control & configuration/gate rejections
# ---------------------------------------------------------------------------
reset_cloud
SUMMARY_DISABLED="${TMP_ROOT}/summary-disabled.md"
set +e
OUT_DISABLED="$(
  export_valid_deploy_env
  unset RELEASE_DEPLOY_ENABLED
  "${DEPLOY_SCRIPT}" --artifact-dir "${ART_1_2_0}" --tag "1.2.0" --commit "${SHA_1}" --summary-file "${SUMMARY_DISABLED}" 2>&1
)"
STATUS_DISABLED=$?
set -e
assert_eq "disabled by default exits non-zero" "1" "${STATUS_DISABLED}"
assert_contains "disabled explains activation control" "${OUT_DISABLED}" "disabled by activation control"
assert_contains "disabled summary written" "$(cat "${SUMMARY_DISABLED}")" '`disabled`'
assert_eq "disabled performs zero cloud mutations" "0" "$(get_cloud_state | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.eventLog.length);')"

# Reject FIREBASE_TOKEN
set +e
OUT_TOKEN="$(
  export_valid_deploy_env
  export FIREBASE_TOKEN="legacy-ci-token"
  "${DEPLOY_SCRIPT}" --artifact-dir "${ART_1_2_0}" --tag "1.2.0" --commit "${SHA_1}" 2>&1
)"
STATUS_TOKEN=$?
set -e
assert_eq "rejects legacy FIREBASE_TOKEN" "1" "${STATUS_TOKEN}"
assert_contains "FIREBASE_TOKEN rejection message" "${OUT_TOKEN}" "FIREBASE_TOKEN is prohibited"

# Reject missing OIDC access token
set +e
OUT_NO_OAUTH="$(
  export_valid_deploy_env
  unset GOOGLE_OAUTH_ACCESS_TOKEN
  "${DEPLOY_SCRIPT}" --artifact-dir "${ART_1_2_0}" --tag "1.2.0" --commit "${SHA_1}" 2>&1
)"
STATUS_NO_OAUTH=$?
set -e
assert_eq "rejects missing OIDC access token" "1" "${STATUS_NO_OAUTH}"
assert_contains "missing OAuth message" "${OUT_NO_OAUTH}" "GOOGLE_OAUTH_ACCESS_TOKEN"

# Reject placeholder metadata bucket
set +e
OUT_BAD_BUCKET="$(
  export_valid_deploy_env
  export RELEASE_METADATA_BUCKET="your-release-bucket"
  "${DEPLOY_SCRIPT}" --artifact-dir "${ART_1_2_0}" --tag "1.2.0" --commit "${SHA_1}" 2>&1
)"
STATUS_BAD_BUCKET=$?
set -e
assert_eq "rejects placeholder metadata bucket" "1" "${STATUS_BAD_BUCKET}"
assert_contains "bad bucket message" "${OUT_BAD_BUCKET}" "RELEASE_METADATA_BUCKET"

# Reject tampered artifact file
TAMPERED_ART="${TMP_ROOT}/artifact-tampered"
cp -R "${ART_1_2_0}" "${TAMPERED_ART}"
echo "// tampered" >>"${TAMPERED_ART}/dist/index.html"
set +e
OUT_TAMPERED="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" --artifact-dir "${TAMPERED_ART}" --tag "1.2.0" --commit "${SHA_1}" 2>&1
)"
STATUS_TAMPERED=$?
set -e
assert_eq "rejects tampered artifact before cloud mutation" "1" "${STATUS_TAMPERED}"
assert_eq "tampered artifact performs zero cloud mutations" "0" "$(get_cloud_state | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.eventLog.length);')"

# ---------------------------------------------------------------------------
# 2. Clean bootstrap forward success + Rules-first order + durable records
# ---------------------------------------------------------------------------
reset_cloud
SUMMARY_BOOT="${TMP_ROOT}/summary-bootstrap.md"
OUT_BOOT="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_0}" \
    --tag "1.2.0" \
    --commit "${SHA_1}" \
    --summary-file "${SUMMARY_BOOT}" \
    --verify-max-attempts 3 \
    --verify-retry-delay-ms 50 2>&1
)"
assert_contains "bootstrap reports missing coverage before mutation" "${OUT_BOOT}" "BOOTSTRAP NOTICE: Missing recovery baseline components: activeReleaseIdentity, hostingVersion, rulesetName (coverage=none)"
assert_contains "bootstrap succeeds" "${OUT_BOOT}" "Release 1.2.0 (${SHA_1}) deployed and verified"
assert_not_contains "stdout never prints OAuth access token" "${OUT_BOOT}" "${FAKE_TOKEN}"

BOOT_SUMMARY_TEXT="$(cat "${SUMMARY_BOOT}")"
assert_contains "summary reports verified outcome" "${BOOT_SUMMARY_TEXT}" '`verified`'
assert_contains "summary reports bootstrap notice" "${BOOT_SUMMARY_TEXT}" "Bootstrap Notice"
assert_not_contains "summary never prints OAuth access token" "${BOOT_SUMMARY_TEXT}" "${FAKE_TOKEN}"

BOOT_STATE="$(get_cloud_state)"
assert_eq "Rules deployed strictly before Hosting" "rules_release,hosting_release" "$(printf '%s' "${BOOT_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.eventLog.map(e=>e.kind).join(","));')"
assert_eq "Rules targeted named database xmas-secret-mission" "cloud.firestore/xmas-secret-mission" "$(printf '%s' "${BOOT_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.eventLog[0].target);')"
assert_eq "zero disallowed service/data calls" "0" "$(printf '%s' "${BOOT_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.disallowedRequests.length);')"
assert_eq "activeRelease recorded as 1.2.0" "1.2.0" "$(printf '%s' "${BOOT_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag);')"
assert_eq "bootstrap does not invent previousSuccessfulRelease" "null" "$(printf '%s' "${BOOT_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(String(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.previousSuccessfulRelease));')"

# ---------------------------------------------------------------------------
# 3. Durable records across runs & numeric version ordering (1.10.0 > 1.2.0)
# ---------------------------------------------------------------------------
OUT_SECOND="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_10_0}" \
    --tag "1.10.0" \
    --commit "${SHA_4}" \
    --verify-max-attempts 3 \
    --verify-retry-delay-ms 50 2>&1
)"
assert_contains "numeric 1.10.0 > 1.2.0 succeeds" "${OUT_SECOND}" "Release 1.10.0 (${SHA_4}) deployed and verified"

SECOND_STATE="$(get_cloud_state)"
assert_eq "activeRelease advanced to 1.10.0" "1.10.0" "$(printf '%s' "${SECOND_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag);')"
assert_eq "previousSuccessfulRelease preserved as 1.2.0" "1.2.0" "$(printf '%s' "${SECOND_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.previousSuccessfulRelease.tag);')"
assert_eq "releaseHistory has 2 verified releases" "2" "$(printf '%s' "${SECOND_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.releaseHistory.length);')"
assert_eq "protectedVersions retains both hosting versions" "2" "$(printf '%s' "${SECOND_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.protectedVersions.hostingVersions.length);')"

# Reject equal release (1.10.0 <= 1.10.0) and downgrade (1.3.0 < 1.10.0)
set +e
OUT_EQ="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" --artifact-dir "${ART_1_10_0}" --tag "1.10.0" --commit "${SHA_4}" 2>&1
)"
STATUS_EQ=$?
OUT_DOWN="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_3}" 2>&1
)"
STATUS_DOWN=$?
set -e
assert_eq "rejects equal active release 1.10.0" "1" "${STATUS_EQ}"
assert_contains "equal release rejection explains numeric comparison" "${OUT_EQ}" "strictly greater than active identified release 1.10.0"
assert_eq "rejects ordinary downgrade 1.3.0 < 1.10.0" "1" "${STATUS_DOWN}"
assert_contains "downgrade rejection explains numeric comparison" "${OUT_DOWN}" "strictly greater than active identified release 1.10.0"

# ---------------------------------------------------------------------------
# 4. Partial bootstrap (live Hosting exists, no metadata, no Rules)
# ---------------------------------------------------------------------------
reset_cloud
seed_cloud '{"liveHosting":{"siteId":"secret-mission-prod-123","versionName":"sites/secret-mission-prod-123/versions/preexisting-99"}}'
OUT_PARTIAL="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_0}" \
    --tag "1.2.0" \
    --commit "${SHA_1}" \
    --verify-max-attempts 3 \
    --verify-retry-delay-ms 50 2>&1
)"
assert_contains "partial bootstrap reports partial coverage" "${OUT_PARTIAL}" "activeReleaseIdentity, rulesetName (coverage=partial)"
PARTIAL_STATE="$(get_cloud_state)"
assert_contains "partial bootstrap protects preexisting hosting version" "$(printf '%s' "${PARTIAL_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(JSON.stringify(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.protectedVersions.hostingVersions));')" "preexisting-99"

# ---------------------------------------------------------------------------
# 5. Unexplained cloud state drift stops mutation
# ---------------------------------------------------------------------------
seed_cloud '{"liveHosting":{"siteId":"secret-mission-prod-123","versionName":"sites/secret-mission-prod-123/versions/out-of-band-drift"}}'
set +e
OUT_DRIFT="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_3}" 2>&1
)"
STATUS_DRIFT=$?
set -e
assert_eq "unexplained cloud drift stops deployment" "1" "${STATUS_DRIFT}"
assert_contains "drift error explains reconciliation" "${OUT_DRIFT}" "Unexplained difference between recorded release metadata and actual cloud state"

# ---------------------------------------------------------------------------
# 6. Queue preservation, exclusive mutation, non-interruption, stale revalidation
# ---------------------------------------------------------------------------
reset_cloud
set_faults '{"rulesDelayMs":200,"hostingDelayMs":200}'

LOG_A="${TMP_ROOT}/conc-a.log"
LOG_B="${TMP_ROOT}/conc-b.log"
LOG_C="${TMP_ROOT}/conc-c.log"

(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_0}" \
    --tag "1.2.0" \
    --commit "${SHA_1}" \
    --operation-id "op-a-1-2-0" \
    --poll-interval-ms 40 \
    --verify-max-attempts 3 \
    --verify-retry-delay-ms 30 >"${LOG_A}" 2>&1
) &
PID_A=$!

# Give Run A a brief moment to acquire the exclusive lock first
sleep 0.12

# Queue Run B (1.3.0) and Run C (1.2.5) while Run A is actively mutating
(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_3_0}" \
    --tag "1.3.0" \
    --commit "${SHA_3}" \
    --operation-id "op-b-1-3-0" \
    --poll-interval-ms 40 \
    --verify-max-attempts 3 \
    --verify-retry-delay-ms 30 >"${LOG_B}" 2>&1
) &
PID_B=$!

sleep 0.08

(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_5}" \
    --tag "1.2.5" \
    --commit "${SHA_2}" \
    --operation-id "op-c-1-2-5" \
    --poll-interval-ms 40 \
    --verify-max-attempts 3 \
    --verify-retry-delay-ms 30 >"${LOG_C}" 2>&1
) &
PID_C=$!

set +e
wait "${PID_A}"; STATUS_A=$?
wait "${PID_B}"; STATUS_B=$?
wait "${PID_C}"; STATUS_C=$?
set -e

assert_eq "concurrent Run A (1.2.0) completes uninterrupted" "0" "${STATUS_A}"
assert_eq "concurrent Run B (1.3.0) preserved in queue and succeeds" "0" "${STATUS_B}"
assert_eq "concurrent Run C (1.2.5) revalidates after wait and rejects as stale" "1" "${STATUS_C}"
assert_contains "Run B waited in queue" "$(cat "${LOG_B}")" "queued at position"
assert_contains "Run C waited in queue" "$(cat "${LOG_C}")" "queued at position"
assert_contains "Run C rejected against updated active 1.3.0" "$(cat "${LOG_C}")" "strictly greater than active identified release 1.3.0"

CONC_STATE="$(get_cloud_state)"
assert_eq "mutations never overlapped (maxConcurrentMutations=1)" "1" "$(printf '%s' "${CONC_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.maxConcurrentMutations);')"
assert_eq "final activeRelease is 1.3.0 (not downgraded by Run C)" "1.3.0" "$(printf '%s' "${CONC_STATE}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag);')"

# ---------------------------------------------------------------------------
# 7. Public identity verification: eventual consistency + failure modes
# ---------------------------------------------------------------------------
# 7a. Eventual consistency (2 stale attempts then fresh -> succeeds!)
reset_cloud
set_faults '{"publicOverride":{"mode":"stale_then_fresh","staleAttempts":2,"staleTag":"0.9.0"}}'
OUT_EVENTUAL="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_0}" \
    --tag "1.2.0" \
    --commit "${SHA_1}" \
    --verify-max-attempts 5 \
    --verify-retry-delay-ms 30 2>&1
)"
assert_contains "eventual consistency succeeds on bounded retry" "${OUT_EVENTUAL}" "Release 1.2.0 (${SHA_1}) deployed and verified"

# 7b. SPA fallback returning HTML 200 for /release-identity.json -> fails, does NOT advance activeRelease
set_faults '{"publicOverride":{"mode":"spa_fallback","onlyForTag":"1.3.0"}}'
set +e
OUT_SPA="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_3_0}" \
    --tag "1.3.0" \
    --commit "${SHA_3}" \
    --verify-max-attempts 2 \
    --verify-retry-delay-ms 20 \
    --recovery-verify-max-attempts 2 \
    --recovery-verify-retry-delay-ms 20 2>&1
)"
STATUS_SPA=$?
set -e
assert_eq "SPA fallback fails public verification" "1" "${STATUS_SPA}"
assert_contains "SPA fallback diagnostic mentions non-JSON" "${OUT_SPA}" "possible SPA fallback"
assert_eq "SPA fallback does NOT advance activeRelease" "1.2.0" "$(get_cloud_state | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag);')"

# 7c. Retry exhaustion (always stale)
reset_cloud
set_faults '{"publicOverride":{"mode":"always_stale","staleTag":"0.1.0"}}'
set +e
OUT_STALE="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_0}" \
    --tag "1.2.0" \
    --commit "${SHA_1}" \
    --verify-max-attempts 2 \
    --verify-retry-delay-ms 20 2>&1
)"
STATUS_STALE=$?
set -e
assert_eq "retry exhaustion fails verification" "1" "${STATUS_STALE}"
assert_contains "retry exhaustion reports tag mismatch" "${OUT_STALE}" "release-identity.json tag mismatch"
assert_eq "retry exhaustion leaves activeRelease null" "null" "$(get_cloud_state | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(String(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease));')"

# 7d. Request timeout
reset_cloud
set_faults '{"publicOverride":{"mode":"timeout","delayMs":800}}'
set +e
OUT_TIMEOUT="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_0}" \
    --tag "1.2.0" \
    --commit "${SHA_1}" \
    --verify-max-attempts 2 \
    --verify-retry-delay-ms 20 \
    --verify-request-timeout-ms 120 \
    --verify-max-wait-ms 400 2>&1
)"
STATUS_TIMEOUT=$?
set -e
assert_eq "verification request timeout fails" "1" "${STATUS_TIMEOUT}"
assert_contains "verification timeout diagnostic" "${OUT_TIMEOUT}" "Public build-identity verification failed"

# 7e. Wrong commit served
reset_cloud
set_faults '{"publicOverride":{"mode":"wrong_commit","wrongCommit":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}'
set +e
OUT_WRONG_COMMIT="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_0}" \
    --tag "1.2.0" \
    --commit "${SHA_1}" \
    --verify-max-attempts 2 \
    --verify-retry-delay-ms 20 2>&1
)"
STATUS_WRONG_COMMIT=$?
set -e
assert_eq "wrong commit fails verification" "1" "${STATUS_WRONG_COMMIT}"
assert_contains "wrong commit diagnostic" "${OUT_WRONG_COMMIT}" "commit mismatch"

# ---------------------------------------------------------------------------
# 8. Ambiguous cloud response (server mutates before returning 502)
# ---------------------------------------------------------------------------
reset_cloud
set_faults '{"rulesReleaseFail":{"status":502,"mutateBeforeFail":true,"message":"Upstream gateway reset"}}'
SUMMARY_AMB="${TMP_ROOT}/summary-ambiguous.md"
set +e
OUT_AMB="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_0}" \
    --tag "1.2.0" \
    --commit "${SHA_1}" \
    --summary-file "${SUMMARY_AMB}" 2>&1
)"
STATUS_AMB=$?
set -e
assert_eq "ambiguous Rules response exits non-zero" "1" "${STATUS_AMB}"
assert_contains "ambiguous response modeled explicitly" "${OUT_AMB}" "failed (ambiguous)"
AMB_SUMMARY_TEXT="$(cat "${SUMMARY_AMB}")"
assert_contains "ambiguous summary warns mutation may have occurred" "${AMB_SUMMARY_TEXT}" "mutation_may_have_occurred"
assert_eq "ambiguous bootstrap outcome recorded as unresolved recovery_incomplete" "recovery_incomplete" "$(get_cloud_state | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome);')"

# Subsequent run must stop for reconciliation instead of blindly mutating over unresolved state
set_faults '{}'
set +e
OUT_RECONCILE="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_3}" 2>&1
)"
STATUS_RECONCILE=$?
set -e
assert_eq "subsequent run stops on unresolved lastOperation" "1" "${STATUS_RECONCILE}"
assert_contains "subsequent run explains reconciliation stop" "${OUT_RECONCILE}" "unresolved outcome 'recovery_incomplete'"

# ---------------------------------------------------------------------------
# 9. Hosting ambiguous failure after Rules publication + moved-tag rejection
# ---------------------------------------------------------------------------
reset_cloud
set_faults '{"hostingReleaseFail":{"status":502,"mutateBeforeFail":true,"message":"Hosting release timeout"}}'
SUMMARY_HOST_AMB="${TMP_ROOT}/summary-hosting-amb.md"
set +e
OUT_HOST_AMB="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_0}" \
    --tag "1.2.0" \
    --commit "${SHA_1}" \
    --summary-file "${SUMMARY_HOST_AMB}" 2>&1
)"
STATUS_HOST_AMB=$?
set -e
assert_eq "ambiguous Hosting release after Rules exits non-zero" "1" "${STATUS_HOST_AMB}"
assert_contains "ambiguous Hosting failure reports Rules recovery status" "$(cat "${SUMMARY_HOST_AMB}")" "### Automatic Recovery"
assert_eq "ambiguous Hosting failure does NOT advance activeRelease" "null" "$(get_cloud_state | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(String(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease));')"

# Moved tag detected against durable knownTags after acquiring lock
reset_cloud
seed_cloud '{"gcsObject":{"bucket":"secret-mission-release-state-123","name":"release-state/release-metadata.json","data":{"schemaVersion":1,"knownTags":{"1.2.0":"9999999999999999999999999999999999999999"},"activeRelease":null,"previousSuccessfulRelease":null,"lastOperation":null}}}'
set +e
OUT_MOVED_TAG="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" --artifact-dir "${ART_1_2_0}" --tag "1.2.0" --commit "${SHA_1}" 2>&1
)"
STATUS_MOVED_TAG=$?
set -e
assert_eq "moved tag rejected against durable knownTags" "1" "${STATUS_MOVED_TAG}"
assert_contains "moved tag diagnostic explains conflict" "${OUT_MOVED_TAG}" "Conflicting recorded tag identity for 1.2.0"

# ---------------------------------------------------------------------------
# 10. Post-lock Git tag/ancestry revalidation & crashed head-of-queue recovery
# ---------------------------------------------------------------------------
# 10a. Post-lock Git tag moved to a different commit
reset_cloud
GIT_TEST_REPO="${TMP_ROOT}/git-revalidate-repo"
git init -b main "${GIT_TEST_REPO}" >/dev/null 2>&1
git -C "${GIT_TEST_REPO}" config user.name "Release Tester"
git -C "${GIT_TEST_REPO}" config user.email "tester@secret-mission.invalid"
echo "v1" >"${GIT_TEST_REPO}/file.txt"
git -C "${GIT_TEST_REPO}" add file.txt
git -C "${GIT_TEST_REPO}" commit -m "chore: v1" >/dev/null 2>&1
GIT_SHA_V1="$(git -C "${GIT_TEST_REPO}" rev-parse HEAD)"
echo "v2" >"${GIT_TEST_REPO}/file.txt"
git -C "${GIT_TEST_REPO}" add file.txt
git -C "${GIT_TEST_REPO}" commit -m "chore: v2" >/dev/null 2>&1
GIT_SHA_V2="$(git -C "${GIT_TEST_REPO}" rev-parse HEAD)"
git -C "${GIT_TEST_REPO}" update-ref refs/remotes/origin/main "${GIT_SHA_V2}"
# Tag 1.2.0 points to V2, while artifact was built for V1
git -C "${GIT_TEST_REPO}" tag "1.2.0" "${GIT_SHA_V2}"
ART_GIT_V1="${TMP_ROOT}/artifact-git-v1"
build_verified_artifact "${ART_GIT_V1}" "1.2.0" "${GIT_SHA_V1}"

set +e
OUT_GIT_MOVED="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_GIT_V1}" \
    --repo-dir "${GIT_TEST_REPO}" \
    --skip-fetch \
    --tag "1.2.0" \
    --commit "${GIT_SHA_V1}" 2>&1
)"
STATUS_GIT_MOVED=$?
set -e
assert_eq "post-lock Git tag mismatch rejected" "1" "${STATUS_GIT_MOVED}"
assert_contains "post-lock Git tag mismatch diagnostic" "${OUT_GIT_MOVED}" "Post-lock revalidation failed: tag '1.2.0' now resolves to ${GIT_SHA_V2}"

# 10b. Crashed/expired head-of-queue waiter does not deadlock subsequent queued run
reset_cloud
seed_cloud '{"gcsObject":{"bucket":"secret-mission-release-state-123","name":"release-state/coordination.json","data":{"schemaVersion":1,"active":null,"queue":[{"operationId":"dead-waiter-1","type":"deploy","tag":"1.0.0","commit":"1111111111111111111111111111111111111111","enqueuedAt":"2020-01-01T00:00:00.000Z","heartbeatAt":"2020-01-01T00:00:00.000Z","waiterExpiresAt":"2020-01-01T00:01:00.000Z"}]}}}'
OUT_DEAD_WAITER="$(
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${ART_1_2_0}" \
    --tag "1.2.0" \
    --commit "${SHA_1}" \
    --poll-interval-ms 30 \
    --lock-wait-timeout-ms 2000 \
    --verify-max-attempts 3 \
    --verify-retry-delay-ms 30 2>&1
)"
assert_contains "expired head-of-queue waiter pruned without deadlock" "${OUT_DEAD_WAITER}" "Release 1.2.0 (${SHA_1}) deployed and verified"

echo "release-deploy.test.sh: ${pass_count} passed, ${fail_count} failed"
if [[ "${fail_count}" -ne 0 ]]; then
  exit 1
fi
