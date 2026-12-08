#!/usr/bin/env bash
# Black-box process tests for automatic deployment recovery (Issue #82)
# against the deterministic local fake cloud boundary.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_SCRIPT="${ROOT_DIR}/scripts/release/deploy-release.sh"
PACKAGE_ARTIFACT="${ROOT_DIR}/scripts/release/package-artifact.mjs"
FAKE_CLOUD_SERVER="${ROOT_DIR}/scripts/release/fake-cloud-server.mjs"

TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/release-recovery-test-XXXXXX")"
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

FAKE_TOKEN="fake-oidc-recovery-token-123456789"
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

run_deploy() {
  export_valid_deploy_env
  "${DEPLOY_SCRIPT}" \
    --verify-max-attempts 2 \
    --verify-retry-delay-ms 20 \
    --verify-request-timeout-ms 150 \
    --verify-max-wait-ms 500 \
    --recovery-max-attempts 2 \
    --recovery-retry-delay-ms 20 \
    --recovery-max-wait-ms 500 \
    --recovery-verify-max-attempts 2 \
    --recovery-verify-retry-delay-ms 20 \
    --recovery-verify-max-wait-ms 400 \
    "$@"
}

SHA_1="1111111111111111111111111111111111111111"
SHA_2="2222222222222222222222222222222222222222"
SHA_3="3333333333333333333333333333333333333333"

ART_1_2_0="${TMP_ROOT}/artifact-1.2.0"
ART_1_3_0="${TMP_ROOT}/artifact-1.3.0"
ART_1_3_1="${TMP_ROOT}/artifact-1.3.1"

build_verified_artifact "${ART_1_2_0}" "1.2.0" "${SHA_1}"
build_verified_artifact "${ART_1_3_0}" "1.3.0" "${SHA_2}"
build_verified_artifact "${ART_1_3_1}" "1.3.1" "${SHA_3}"

establish_baseline_1_2_0() {
  reset_cloud
  run_deploy --artifact-dir "${ART_1_2_0}" --tag "1.2.0" --commit "${SHA_1}" >/dev/null
  local state
  state="$(get_cloud_state)"
  BASELINE_HOSTING="$(printf '%s' "${state}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.hostingReleases["secret-mission-prod-123"][0].version.name);')"
  BASELINE_RULESET="$(printf '%s' "${state}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName);')"
}

# ---------------------------------------------------------------------------
# 1. Deterministic Rules failure (400) -> confirms unchanged, no mutation, exits 1
# ---------------------------------------------------------------------------
establish_baseline_1_2_0
set_faults '{"rulesReleaseFail":{"status":400,"onCall":1,"message":"Invalid ruleset syntax"}}'
SUMMARY_1="${TMP_ROOT}/summary-1.md"
set +e
OUT_1="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --summary-file "${SUMMARY_1}" 2>&1)"
STATUS_1=$?
set -e
STATE_1="$(get_cloud_state)"
assert_eq "S1: deterministic Rules failure exits non-zero" "1" "${STATUS_1}"
assert_contains "S1: summary reports unchanged resources" "$(cat "${SUMMARY_1}")" '`unchanged`'
assert_eq "S1: live Rules stays at baseline" "${BASELINE_RULESET}" "$(printf '%s' "${STATE_1}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName);')"
assert_eq "S1: live Hosting stays at baseline" "${BASELINE_HOSTING}" "$(printf '%s' "${STATE_1}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.hostingReleases["secret-mission-prod-123"][0].version.name);')"
assert_eq "S1: activeRelease stays 1.2.0" "1.2.0" "$(printf '%s' "${STATE_1}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag);')"
assert_eq "S1: lastOperation outcome is failed_recovered" "failed_recovered" "$(printf '%s' "${STATE_1}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome);')"
assert_eq "S1: zero disallowed Game/Mission Bank data requests" "0" "$(printf '%s' "${STATE_1}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.disallowedRequests.length);')"

# ---------------------------------------------------------------------------
# 2. Ambiguous Rules failure (502 + mutateBeforeFail) -> detects remote mutation & restores Rules
# ---------------------------------------------------------------------------
establish_baseline_1_2_0
set_faults '{"rulesReleaseFail":{"status":502,"onCall":1,"mutateBeforeFail":true,"message":"Upstream gateway reset"}}'
SUMMARY_2="${TMP_ROOT}/summary-2.md"
set +e
OUT_2="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --summary-file "${SUMMARY_2}" 2>&1)"
STATUS_2=$?
set -e
STATE_2="$(get_cloud_state)"
assert_eq "S2: ambiguous Rules failure still exits non-zero after verified recovery" "1" "${STATUS_2}"
assert_contains "S2: output reports verified recovery" "${OUT_2}" "status 'verified' (hosting=unchanged, rules=verified)"
assert_eq "S2: live Rules restored to exact baseline" "${BASELINE_RULESET}" "$(printf '%s' "${STATE_2}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName);')"
assert_eq "S2: activeRelease NOT advanced" "1.2.0" "$(printf '%s' "${STATE_2}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag);')"
assert_eq "S2: releaseHistory length stays 1" "1" "$(printf '%s' "${STATE_2}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.releaseHistory.length);')"
# Subsequent fixed release succeeds after verified recovery!
set_faults '{}'
OUT_2_NEXT="$(run_deploy --artifact-dir "${ART_1_3_1}" --tag "1.3.1" --commit "${SHA_3}" 2>&1)"
assert_contains "S2: subsequent release succeeds after verified recovery" "${OUT_2_NEXT}" "Release 1.3.1 (${SHA_3}) deployed and verified"

# ---------------------------------------------------------------------------
# 3. Hosting deterministic failure (400) after Rules publication -> restores Rules, leaves Hosting unchanged
# ---------------------------------------------------------------------------
establish_baseline_1_2_0
set_faults '{"hostingReleaseFail":{"status":400,"onCall":1,"message":"Invalid hosting release request"}}'
SUMMARY_3="${TMP_ROOT}/summary-3.md"
set +e
OUT_3="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --summary-file "${SUMMARY_3}" 2>&1)"
STATUS_3=$?
set -e
STATE_3="$(get_cloud_state)"
assert_eq "S3: Hosting 400 failure exits non-zero" "1" "${STATUS_3}"
assert_contains "S3: recovery verifies Rules restored and Hosting unchanged" "${OUT_3}" "status 'verified' (hosting=unchanged, rules=verified)"
assert_eq "S3: live Rules restored to baseline" "${BASELINE_RULESET}" "$(printf '%s' "${STATE_3}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName);')"
assert_eq "S3: live Hosting stays at baseline" "${BASELINE_HOSTING}" "$(printf '%s' "${STATE_3}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.hostingReleases["secret-mission-prod-123"][0].version.name);')"

# ---------------------------------------------------------------------------
# 4. Ambiguous Hosting failure (502 + mutateBeforeFail) -> restores Hosting FIRST, then Rules SECOND
# ---------------------------------------------------------------------------
establish_baseline_1_2_0
set_faults '{"hostingReleaseFail":{"status":502,"onCall":1,"mutateBeforeFail":true,"message":"Hosting release gateway timeout"}}'
SUMMARY_4="${TMP_ROOT}/summary-4.md"
set +e
OUT_4="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --summary-file "${SUMMARY_4}" 2>&1)"
STATUS_4=$?
set -e
STATE_4="$(get_cloud_state)"
assert_eq "S4: ambiguous Hosting failure exits non-zero" "1" "${STATUS_4}"
assert_contains "S4: both Hosting and Rules verified recovered" "${OUT_4}" "status 'verified' (hosting=verified, rules=verified)"
assert_eq "S4: live Hosting restored to baseline" "${BASELINE_HOSTING}" "$(printf '%s' "${STATE_4}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.hostingReleases["secret-mission-prod-123"][0].version.name);')"
assert_eq "S4: live Rules restored to baseline" "${BASELINE_RULESET}" "$(printf '%s' "${STATE_4}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName);')"
# Check mutation ordering after the initial 1.2.0 deploy (events 0,1 = 1.2.0; events 2,3 = 1.3.0 forward; events 4,5 = recovery Hosting FIRST then Rules SECOND)
ORDER_4="$(printf '%s' "${STATE_4}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.eventLog.slice(2).map(e=>e.kind).join(","));')"
assert_eq "S4: forward Rules->Hosting, recovery Hosting->Rules" "rules_release,hosting_release,hosting_release,rules_release" "${ORDER_4}"
assert_contains "S4: summary reports publicIdentity=verified" "$(cat "${SUMMARY_4}")" "publicIdentity=verified"
assert_eq "S4: zero disallowed data requests" "0" "$(printf '%s' "${STATE_4}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.disallowedRequests.length);')"

# ---------------------------------------------------------------------------
# 5. Post-publication verification mismatch & timeout -> full recovery + identity verified
# ---------------------------------------------------------------------------
establish_baseline_1_2_0
set_faults '{"publicOverride":{"onlyForTag":"1.3.0","mode":"wrong_commit","wrongCommit":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}'
SUMMARY_5A="${TMP_ROOT}/summary-5a.md"
set +e
OUT_5A="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --summary-file "${SUMMARY_5A}" 2>&1)"
STATUS_5A=$?
set -e
STATE_5A="$(get_cloud_state)"
assert_eq "S5a: verification mismatch exits non-zero after recovery" "1" "${STATUS_5A}"
assert_contains "S5a: recovery verified both resources" "${OUT_5A}" "status 'verified' (hosting=verified, rules=verified)"
assert_eq "S5a: live Hosting restored to baseline" "${BASELINE_HOSTING}" "$(printf '%s' "${STATE_5A}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.hostingReleases["secret-mission-prod-123"][0].version.name);')"
assert_eq "S5a: live Rules restored to baseline" "${BASELINE_RULESET}" "$(printf '%s' "${STATE_5A}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName);')"
assert_eq "S5a: activeRelease remains 1.2.0" "1.2.0" "$(printf '%s' "${STATE_5A}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag);')"

# 5b. Verification timeout on 1.3.0 -> recovers to 1.2.0
establish_baseline_1_2_0
set_faults '{"publicOverride":{"onlyForTag":"1.3.0","mode":"timeout","delayMs":400}}'
set +e
OUT_5B="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" 2>&1)"
STATUS_5B=$?
set -e
assert_eq "S5b: verification timeout exits non-zero after recovery" "1" "${STATUS_5B}"
assert_contains "S5b: verification timeout recovers both resources" "${OUT_5B}" "status 'verified' (hosting=verified, rules=verified)"

# ---------------------------------------------------------------------------
# 6. Partial recovery: Hosting restore fails (403), Rules restore STILL attempted & verified
# ---------------------------------------------------------------------------
establish_baseline_1_2_0
set_faults "{\"publicOverride\":{\"onlyForTag\":\"1.3.0\",\"mode\":\"wrong_commit\"},\"hostingReleaseFail\":{\"matchTarget\":\"${BASELINE_HOSTING}\",\"status\":403,\"message\":\"Forbidden restoring hosting version\"}}"
SUMMARY_6="${TMP_ROOT}/summary-6.md"
set +e
OUT_6="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --summary-file "${SUMMARY_6}" 2>&1)"
STATUS_6=$?
set -e
STATE_6="$(get_cloud_state)"
SUMMARY_6_TEXT="$(cat "${SUMMARY_6}")"
assert_eq "S6: partial recovery exits non-zero" "1" "${STATUS_6}"
assert_contains "S6: reports partial recovery with hosting=failed, rules=verified" "${OUT_6}" "status 'partial' (hosting=failed, rules=verified)"
assert_eq "S6: Rules STILL restored to exact baseline despite Hosting recovery failure" "${BASELINE_RULESET}" "$(printf '%s' "${STATE_6}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName);')"
assert_eq "S6: durable lastOperation outcome is recovery_failed" "recovery_failed" "$(printf '%s' "${STATE_6}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome);')"
assert_contains "S6: summary provides concrete manual takeover for Hosting" "${SUMMARY_6_TEXT}" "Manual takeover required (Hosting — failed)"
assert_contains "S6: summary names exact baseline Hosting version" "${SUMMARY_6_TEXT}" "${BASELINE_HOSTING}"

# Subsequent deploy must stop for reconciliation
set_faults '{}'
set +e
OUT_6_NEXT="$(run_deploy --artifact-dir "${ART_1_3_1}" --tag "1.3.1" --commit "${SHA_3}" 2>&1)"
STATUS_6_NEXT=$?
set -e
assert_eq "S6: subsequent deploy blocked by unresolved recovery_failed" "1" "${STATUS_6_NEXT}"
assert_contains "S6: subsequent deploy cites recovery_failed" "${OUT_6_NEXT}" "unresolved outcome 'recovery_failed'"

# ---------------------------------------------------------------------------
# 6b. Total recovery failure: BOTH Hosting and Rules restore fail (403) -> overallStatus=failed
# ---------------------------------------------------------------------------
establish_baseline_1_2_0
set_faults "{\"publicOverride\":{\"onlyForTag\":\"1.3.0\",\"mode\":\"wrong_commit\"},\"hostingReleaseFail\":{\"matchTarget\":\"${BASELINE_HOSTING}\",\"status\":403,\"message\":\"Forbidden restoring hosting\"},\"rulesReleaseFail\":{\"matchTarget\":\"${BASELINE_RULESET}\",\"status\":403,\"message\":\"Forbidden restoring rules\"}}"
SUMMARY_6B="${TMP_ROOT}/summary-6b.md"
set +e
OUT_6B="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --summary-file "${SUMMARY_6B}" 2>&1)"
STATUS_6B=$?
set -e
STATE_6B="$(get_cloud_state)"
SUMMARY_6B_TEXT="$(cat "${SUMMARY_6B}")"
assert_eq "S6b: total recovery failure exits non-zero" "1" "${STATUS_6B}"
assert_contains "S6b: reports overall status failed (hosting=failed, rules=failed)" "${OUT_6B}" "status 'failed' (hosting=failed, rules=failed)"
assert_eq "S6b: durable outcome is recovery_failed" "recovery_failed" "$(printf '%s' "${STATE_6B}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome);')"
assert_contains "S6b: summary provides manual takeover for both Hosting and Rules" "${SUMMARY_6B_TEXT}" "Manual takeover required (Hosting — failed)"
assert_contains "S6b: summary provides manual takeover for Rules" "${SUMMARY_6B_TEXT}" "Manual takeover required (Firestore Rules — failed)"

# ---------------------------------------------------------------------------
# 7. Unconfirmed recovery & expired credentials / unavailable cloud APIs
# ---------------------------------------------------------------------------
# 7a. Hosting reference matches baseline, but post-recovery public verification times out -> unconfirmed
establish_baseline_1_2_0
set_faults '{"publicOverride":{"byTag":{"1.3.0":{"mode":"wrong_commit"},"1.2.0":{"mode":"timeout","delayMs":400}}}}'
SUMMARY_7A="${TMP_ROOT}/summary-7a.md"
set +e
OUT_7A="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --summary-file "${SUMMARY_7A}" 2>&1)"
STATUS_7A=$?
set -e
STATE_7A="$(get_cloud_state)"
assert_eq "S7a: unconfirmed Hosting public verification exits non-zero" "1" "${STATUS_7A}"
assert_contains "S7a: distinguishes hosting=unconfirmed from rules=verified" "${OUT_7A}" "status 'partial' (hosting=unconfirmed, rules=verified)"
assert_eq "S7a: durable outcome is recovery_unconfirmed" "recovery_unconfirmed" "$(printf '%s' "${STATE_7A}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome);')"
assert_contains "S7a: summary shows unconfirmed status for hosting" "$(cat "${SUMMARY_7A}")" "Manual takeover required (Hosting — unconfirmed)"

# 7b. Expired credentials (401) during recovery (all recovery cloud + GCS calls return 401 after forward mutation)
establish_baseline_1_2_0
set_faults "{\"publicOverride\":{\"onlyForTag\":\"1.3.0\",\"mode\":\"wrong_commit\"},\"hostingGetFail\":{\"afterCall\":1,\"status\":401,\"message\":\"OAuth token expired\"},\"rulesGetFail\":{\"afterCall\":1,\"status\":401,\"message\":\"OAuth token expired\"},\"hostingReleaseFail\":{\"matchTarget\":\"${BASELINE_HOSTING}\",\"status\":401,\"message\":\"OAuth token expired\"},\"rulesReleaseFail\":{\"matchTarget\":\"${BASELINE_RULESET}\",\"status\":401,\"message\":\"OAuth token expired\"}}"
SUMMARY_7B="${TMP_ROOT}/summary-7b.md"
set +e
OUT_7B="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --summary-file "${SUMMARY_7B}" 2>&1)"
STATUS_7B=$?
set -e
SUMMARY_7B_TEXT="$(cat "${SUMMARY_7B}")"
assert_eq "S7b: expired credentials during recovery exits non-zero" "1" "${STATUS_7B}"
assert_contains "S7b: summary reports unconfirmed recovery for both resources" "${OUT_7B}" "hosting=unconfirmed, rules=unconfirmed"
assert_contains "S7b: summary states recovery is best-effort and not guaranteed" "${SUMMARY_7B_TEXT}" "Automatic recovery is best-effort and cannot be guaranteed"
assert_contains "S7b: summary retains exact baseline Hosting and Rules targets for takeover" "${SUMMARY_7B_TEXT}" "${BASELINE_HOSTING}"
assert_contains "S7b: summary retains exact baseline Rules target for takeover" "${SUMMARY_7B_TEXT}" "${BASELINE_RULESET}"

# 7c. GCS operation-record persistence fails during recovery while cloud restores succeed -> recorded as recovery_unconfirmed
establish_baseline_1_2_0
set_faults '{"publicOverride":{"onlyForTag":"1.3.0","mode":"wrong_commit"},"gcsWriteFail":{"afterCall":7,"matchObject":"operations/","status":503,"message":"GCS temporarily unavailable"}}'
set +e
OUT_7C="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" 2>&1)"
STATUS_7C=$?
set -e
STATE_7C="$(get_cloud_state)"
assert_eq "S7c: GCS operation write error during recovery exits non-zero" "1" "${STATUS_7C}"
assert_eq "S7c: durable metadata downgraded to recovery_unconfirmed when operation evidence failed to persist" "recovery_unconfirmed" "$(printf '%s' "${STATE_7C}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome);')"

# ---------------------------------------------------------------------------
# 8. First deployment (no baseline) & partial baseline failure
# ---------------------------------------------------------------------------
# 8a. First deployment (no baseline) fails at verification -> never guesses or deletes
reset_cloud
set_faults '{"publicOverride":{"mode":"always_stale","staleTag":"0.0.1"}}'
SUMMARY_8A="${TMP_ROOT}/summary-8a.md"
set +e
OUT_8A="$(run_deploy --artifact-dir "${ART_1_2_0}" --tag "1.2.0" --commit "${SHA_1}" --summary-file "${SUMMARY_8A}" 2>&1)"
STATUS_8A=$?
set -e
STATE_8A="$(get_cloud_state)"
SUMMARY_8A_TEXT="$(cat "${SUMMARY_8A}")"
assert_eq "S8a: no-baseline failure exits non-zero" "1" "${STATUS_8A}"
assert_contains "S8a: reports missing_baseline for both resources" "${OUT_8A}" "hosting=missing_baseline, rules=missing_baseline"
assert_eq "S8a: durable outcome is recovery_incomplete" "recovery_incomplete" "$(printf '%s' "${STATE_8A}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome);')"
assert_eq "S8a: activeRelease remains null" "null" "$(printf '%s' "${STATE_8A}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(String(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease));')"
assert_contains "S8a: summary reports missing Hosting baseline explicitly" "${SUMMARY_8A_TEXT}" "Manual action required (Hosting — no baseline)"
assert_contains "S8a: summary reports missing Rules baseline explicitly" "${SUMMARY_8A_TEXT}" "Manual action required (Firestore Rules — no baseline)"
assert_eq "S8a: does not delete bootstrap Hosting release" "true" "$(printf '%s' "${STATE_8A}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(Boolean(s.hostingReleases["secret-mission-prod-123"]?.[0]?.version?.name));')"
assert_eq "S8a: does not delete bootstrap Rules release" "true" "$(printf '%s' "${STATE_8A}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(Boolean(s.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"]?.rulesetName));')"
assert_eq "S8a: zero disallowed Game/Mission Bank data requests" "0" "$(printf '%s' "${STATE_8A}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.disallowedRequests.length);')"

# 8b. Partial baseline (preexisting Hosting, no Rules, no activeRelease) fails at verification -> recovers Hosting, reports missing Rules baseline
reset_cloud
seed_cloud '{"liveHosting":{"siteId":"secret-mission-prod-123","versionName":"sites/secret-mission-prod-123/versions/preexisting-99"}}'
set_faults '{"publicOverride":{"onlyForTag":"1.2.0","mode":"wrong_commit"}}'
SUMMARY_8B="${TMP_ROOT}/summary-8b.md"
set +e
OUT_8B="$(run_deploy --artifact-dir "${ART_1_2_0}" --tag "1.2.0" --commit "${SHA_1}" --summary-file "${SUMMARY_8B}" 2>&1)"
STATUS_8B=$?
set -e
STATE_8B="$(get_cloud_state)"
assert_eq "S8b: partial-baseline failure exits non-zero" "1" "${STATUS_8B}"
assert_contains "S8b: restores known Hosting and reports missing Rules baseline" "${OUT_8B}" "status 'partial' (hosting=verified, rules=missing_baseline)"
assert_eq "S8b: Hosting restored to preexisting-99" "sites/secret-mission-prod-123/versions/preexisting-99" "$(printf '%s' "${STATE_8B}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.hostingReleases["secret-mission-prod-123"][0].version.name);')"
assert_eq "S8b: does not delete bootstrap Rules release" "true" "$(printf '%s' "${STATE_8B}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(Boolean(s.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"]?.rulesetName));')"
assert_eq "S8b: zero disallowed Game/Mission Bank data requests" "0" "$(printf '%s' "${STATE_8B}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.disallowedRequests.length);')"
assert_contains "S8b: summary notes skipped_no_prior_identity for Hosting" "$(cat "${SUMMARY_8B}")" "publicIdentity=skipped_no_prior_identity"
assert_eq "S8b: durable outcome is recovery_incomplete" "recovery_incomplete" "$(printf '%s' "${STATE_8B}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome);')"

# ---------------------------------------------------------------------------
# 9. Interrupted-operation reconciliation & exclusive coordination during recovery
# ---------------------------------------------------------------------------
# 9a. Runner interrupted mid-recovery (lastOperation.outcome = "recovering") -> next run stops for reconciliation
reset_cloud
seed_cloud '{"gcsObject":{"bucket":"secret-mission-release-state-123","name":"release-state/release-metadata.json","data":{"schemaVersion":1,"knownTags":{},"activeRelease":null,"previousSuccessfulRelease":null,"lastOperation":{"operationId":"op-crashed-1","type":"deploy","tag":"1.2.0","commit":"1111111111111111111111111111111111111111","outcome":"recovering","operationRecordPath":"gs://secret-mission-release-state-123/release-state/operations/op-crashed-1.json"}}}}'
SUMMARY_9A="${TMP_ROOT}/summary-9a.md"
set +e
OUT_9A="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --summary-file "${SUMMARY_9A}" 2>&1)"
STATUS_9A=$?
set -e
assert_eq "S9a: interrupted recovering operation blocks next deploy" "1" "${STATUS_9A}"
assert_contains "S9a: cites unresolved outcome recovering" "${OUT_9A}" "unresolved outcome 'recovering'"
assert_contains "S9a: summary points to durable interrupted operation record" "$(cat "${SUMMARY_9A}")" "operations/op-crashed-1.json"

# 9b. Expired active lock from interrupted runner (stale_lock) -> refuses to overwrite, stops for reconciliation
reset_cloud
seed_cloud '{"gcsObject":{"bucket":"secret-mission-release-state-123","name":"release-state/coordination.json","data":{"schemaVersion":1,"active":{"operationId":"op-killed-runner","type":"deploy","tag":"1.2.0","commit":"1111111111111111111111111111111111111111","acquiredAt":"2020-01-01T00:00:00.000Z","heartbeatAt":"2020-01-01T00:00:00.000Z","leaseExpiresAt":"2020-01-01T00:15:00.000Z"},"queue":[]}}}'
set +e
OUT_9B="$(run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --poll-interval-ms 20 --lock-wait-timeout-ms 500 2>&1)"
STATUS_9B=$?
set -e
assert_eq "S9b: stale active lock stops for reconciliation" "1" "${STATUS_9B}"
assert_contains "S9b: cites expired lease and operator reconciliation" "${OUT_9B}" "expired lease"

# 9c. Competing deploy waits in queue while active deploy executes automatic recovery (no overlap, no interruption)
establish_baseline_1_2_0
set_faults '{"rulesDelayMs":120,"hostingDelayMs":120,"publicOverride":{"onlyForTag":"1.3.0","mode":"wrong_commit"}}'
LOG_9C_A="${TMP_ROOT}/s9c-a.log"
LOG_9C_B="${TMP_ROOT}/s9c-b.log"

(
  run_deploy --artifact-dir "${ART_1_3_0}" --tag "1.3.0" --commit "${SHA_2}" --operation-id "op-9c-fail-recover" --poll-interval-ms 30 >"${LOG_9C_A}" 2>&1
) &
PID_9C_A=$!

sleep 0.15

(
  run_deploy --artifact-dir "${ART_1_3_1}" --tag "1.3.1" --commit "${SHA_3}" --operation-id "op-9c-queued-ok" --poll-interval-ms 30 >"${LOG_9C_B}" 2>&1
) &
PID_9C_B=$!

set +e
wait "${PID_9C_A}"; STATUS_9C_A=$?
wait "${PID_9C_B}"; STATUS_9C_B=$?
set -e
STATE_9C="$(get_cloud_state)"
assert_eq "S9c: failing run finishes recovery and exits 1" "1" "${STATUS_9C_A}"
assert_contains "S9c: failing run completed verified recovery" "$(cat "${LOG_9C_A}")" "status 'verified' (hosting=verified, rules=verified)"
assert_eq "S9c: queued run waits until recovery finishes and then succeeds" "0" "${STATUS_9C_B}"
assert_contains "S9c: queued run waited in FIFO queue" "$(cat "${LOG_9C_B}")" "queued at position"
assert_eq "S9c: mutations never overlapped during recovery (maxConcurrentMutations=1)" "1" "$(printf '%s' "${STATE_9C}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.maxConcurrentMutations);')"
assert_eq "S9c: final activeRelease is 1.3.1" "1.3.1" "$(printf '%s' "${STATE_9C}" | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag);')"

echo "release-recovery.test.sh: ${pass_count} passed, ${fail_count} failed"
if [[ "${fail_count}" -ne 0 ]]; then
  exit 1
fi
