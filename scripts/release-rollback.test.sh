#!/usr/bin/env bash
# Black-box process tests for manual rollback of the previous successful release (Issue #83)
# against the deterministic local fake cloud boundary.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_SCRIPT="${ROOT_DIR}/scripts/release/deploy-release.sh"
ROLLBACK_SCRIPT="${ROOT_DIR}/scripts/release/rollback-release.sh"
PACKAGE_ARTIFACT="${ROOT_DIR}/scripts/release/package-artifact.mjs"
FAKE_CLOUD_SERVER="${ROOT_DIR}/scripts/release/fake-cloud-server.mjs"
ROLLBACK_WORKFLOW="${ROOT_DIR}/.github/workflows/rollback-production.yml"

TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/release-rollback-test-XXXXXX")"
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

FAKE_TOKEN="fake-oidc-rollback-token-987654321"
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

export_valid_env() {
  export RELEASE_DEPLOY_ENABLED="true"
  export RELEASE_ROLLBACK_ENABLED="true"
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
}

create_fake_artifact() {
  local out_dir="$1"
  local tag="$2"
  local commit="$3"
  local rules_comment="${4:-rules for ${tag}}"
  local src_dir="${TMP_ROOT}/src-${tag}-${RANDOM}"
  mkdir -p "${src_dir}/dist/assets"

  cat >"${src_dir}/firebase.json" <<'JSON'
{
  "firestore": [
    {
      "database": "xmas-secret-mission",
      "rules": "firestore.rules"
    }
  ],
  "hosting": {
    "public": "dist",
    "rewrites": [
      {
        "source": "**",
        "destination": "/index.html"
      }
    ]
  }
}
JSON

  cat >"${src_dir}/firestore.rules" <<EOF
rules_version = '2';
// ${rules_comment}
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
EOF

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
  ' "${src_dir}" "${tag}" "${commit}"

  node "${PACKAGE_ARTIFACT}" \
    --work-dir "${src_dir}" \
    --output-dir "${out_dir}" \
    --tag "${tag}" \
    --commit "${commit}" >/dev/null
}

query_state() {
  local state_json="$1"
  local js_expr="$2"
  STATE_JSON="${state_json}" node -e "const s = JSON.parse(process.env.STATE_JSON); const v = (${js_expr}); console.log(v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));"
}

deploy_release() {
  local art_dir="$1"
  local tag="$2"
  local commit="$3"
  local summary="$4"
  shift 4
  "${DEPLOY_SCRIPT}" \
    --artifact-dir "${art_dir}" \
    --tag "${tag}" \
    --commit "${commit}" \
    --summary-file "${summary}" \
    --poll-interval-ms 50 \
    --verify-max-attempts 3 \
    --verify-retry-delay-ms 30 \
    --verify-max-wait-ms 2000 \
    --recovery-max-attempts 2 \
    --recovery-retry-delay-ms 30 \
    --recovery-max-wait-ms 2000 \
    --recovery-verify-max-attempts 3 \
    --recovery-verify-retry-delay-ms 30 \
    --recovery-verify-max-wait-ms 2000 \
    "$@"
}

run_rollback() {
  local summary="$1"
  shift 1
  "${ROLLBACK_SCRIPT}" \
    --repo-dir "${ROOT_DIR}" \
    --summary-file "${summary}" \
    --poll-interval-ms 50 \
    --verify-max-attempts 3 \
    --verify-retry-delay-ms 30 \
    --verify-max-wait-ms 2000 \
    --recovery-max-attempts 2 \
    --recovery-retry-delay-ms 30 \
    --recovery-max-wait-ms 2000 \
    --recovery-verify-max-attempts 3 \
    --recovery-verify-retry-delay-ms 30 \
    --recovery-verify-max-wait-ms 2000 \
    "$@"
}

SHA_100="1111111111111111111111111111111111111111"
SHA_110="2222222222222222222222222222222222222222"
SHA_111="3333333333333333333333333333333333333333"
SHA_112="3434343434343434343434343434343434343434"
SHA_120="4444444444444444444444444444444444444444"
SHA_130="5555555555555555555555555555555555555555"

ART_100="${TMP_ROOT}/art-1.0.0"
ART_110="${TMP_ROOT}/art-1.1.0"
ART_111="${TMP_ROOT}/art-1.1.1"
ART_112="${TMP_ROOT}/art-1.1.2"
ART_120="${TMP_ROOT}/art-1.2.0"
ART_130="${TMP_ROOT}/art-1.3.0"

export_valid_env
create_fake_artifact "${ART_100}" "1.0.0" "${SHA_100}" "rules 1.0.0"
create_fake_artifact "${ART_110}" "1.1.0" "${SHA_110}" "rules 1.1.0"
create_fake_artifact "${ART_111}" "1.1.1" "${SHA_111}" "rules 1.1.1"
create_fake_artifact "${ART_112}" "1.1.2" "${SHA_112}" "rules 1.1.2"
create_fake_artifact "${ART_120}" "1.2.0" "${SHA_120}" "rules 1.2.0"
create_fake_artifact "${ART_130}" "1.3.0" "${SHA_130}" "rules 1.3.0"

# ---------------------------------------------------------------------------
# Test 1: Workflow contract + activation gate + rejects arbitrary tag/FIREBASE_TOKEN
# ---------------------------------------------------------------------------
workflow_text="$(cat "${ROLLBACK_WORKFLOW}")"
workflow_code="$(grep -v '^[[:space:]]*#' "${ROLLBACK_WORKFLOW}")"
assert_contains "workflow uses workflow_dispatch" "${workflow_code}" "workflow_dispatch: {}"
assert_contains "workflow restricts to default branch" "${workflow_code}" "github.event.repository.default_branch"
assert_contains "workflow uses production environment" "${workflow_code}" "environment: production"
assert_contains "workflow uses activation control" "${workflow_code}" "ENABLE_PRODUCTION_ROLLBACK"
assert_not_contains "workflow does not define inputs" "${workflow_code}" "inputs:"
assert_not_contains "workflow does not use GitHub concurrency" "${workflow_code}" "concurrency:"

reset_cloud
set +e
out_disabled="$(RELEASE_ROLLBACK_ENABLED="" run_rollback "${TMP_ROOT}/s-disabled.md" 2>&1)"
rc_disabled=$?
out_arb_tag="$(run_rollback "${TMP_ROOT}/s-arb.md" --tag 1.0.0 2>&1)"
rc_arb_tag=$?
out_legacy="$(FIREBASE_TOKEN="legacy-bad" run_rollback "${TMP_ROOT}/s-legacy.md" 2>&1)"
rc_legacy=$?
set -e
assert_eq "disabled rollback exits non-zero" "1" "${rc_disabled}"
assert_contains "disabled rollback reports activation control" "${out_disabled}" "disabled by activation control"
assert_eq "arbitrary --tag rejected" "1" "${rc_arb_tag}"
assert_contains "arbitrary --tag error explains no historical tag selection" "${out_arb_tag}" "Unknown or disallowed argument: --tag"
assert_eq "legacy FIREBASE_TOKEN rejected" "1" "${rc_legacy}"
assert_contains "legacy FIREBASE_TOKEN error message" "${out_legacy}" "Legacy FIREBASE_TOKEN is prohibited"
state_t1="$(get_cloud_state)"
assert_eq "no mutations on rejected calls" "0" "$(query_state "${state_t1}" 's.eventLog.length')"

# ---------------------------------------------------------------------------
# Test 2: Target selection across separate runs (failed attempts are NOT targets)
#         + successful rollback + verified references & original build identity
#         + activeRelease / history semantics + subsequent forward release eligibility
# ---------------------------------------------------------------------------
reset_cloud
deploy_release "${ART_100}" "1.0.0" "${SHA_100}" "${TMP_ROOT}/s-2-100.md" >/dev/null
deploy_release "${ART_110}" "1.1.0" "${SHA_110}" "${TMP_ROOT}/s-2-110.md" >/dev/null

# Attempt 1.2.0 fails Hosting deploy and recovers cleanly to 1.1.0; must NOT become rollback target!
set_faults '{"hostingReleaseFail":{"onCall":1,"status":502,"mutateBeforeFail":false}}'
set +e
deploy_release "${ART_120}" "1.2.0" "${SHA_120}" "${TMP_ROOT}/s-2-120-fail.md" >/dev/null 2>&1
rc_120_fail=$?
set -e
assert_eq "failed 1.2.0 deploy exits non-zero" "1" "${rc_120_fail}"
set_faults '{}'

# Deploy 1.3.0 succeeds -> history is [1.0.0, 1.1.0, 1.3.0], active=1.3.0, previousSuccessful=1.1.0
deploy_release "${ART_130}" "1.3.0" "${SHA_130}" "${TMP_ROOT}/s-2-130.md" >/dev/null

state_before_rb="$(get_cloud_state)"
v100_hosting="$(query_state "${state_before_rb}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.releaseHistory[0].hostingVersion')"
v110_hosting="$(query_state "${state_before_rb}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.releaseHistory[1].hostingVersion')"
v110_rules="$(query_state "${state_before_rb}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.releaseHistory[1].rulesetName')"
events_before_rb="$(query_state "${state_before_rb}" 's.eventLog.length')"

# Run manual rollback (separate process, no VITE_* build vars required)
out_rb="$(
  env -u VITE_FIREBASE_API_KEY -u VITE_FIREBASE_AUTH_DOMAIN -u VITE_FIREBASE_PROJECT_ID \
    -u VITE_FIREBASE_STORAGE_BUCKET -u VITE_FIREBASE_MESSAGING_SENDER_ID -u VITE_FIREBASE_APP_ID \
    -u VITE_FIREBASE_FIRESTORE_DATABASE_ID \
    "${ROLLBACK_SCRIPT}" \
    --repo-dir "${ROOT_DIR}" \
    --summary-file "${TMP_ROOT}/s-2-rb.md" \
    --poll-interval-ms 50 \
    --verify-max-attempts 3 \
    --verify-retry-delay-ms 30 \
    --verify-max-wait-ms 2000 2>&1
)"
assert_contains "rollback selects 1.1.0 (not failed 1.2.0)" "${out_rb}" "Rollback to 1.1.0 (${SHA_110}) verified"
assert_not_contains "rollback output does not leak OAuth token" "${out_rb}" "${FAKE_TOKEN}"

state_after_rb="$(get_cloud_state)"
assert_eq "rollback restored Hosting FIRST then Rules SECOND" "hosting_release,rules_release" "$(query_state "${state_after_rb}" "s.eventLog.slice(${events_before_rb}).map(e => e.kind).join(',')")"
assert_eq "live Hosting equals exact 1.1.0 version" "${v110_hosting}" "$(query_state "${state_after_rb}" 's.hostingReleases["secret-mission-prod-123"][0].version.name')"
assert_eq "live Rules equals exact 1.1.0 ruleset" "${v110_rules}" "$(query_state "${state_after_rb}" 's.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName')"
assert_eq "activeRelease updated to 1.1.0" "1.1.0" "$(query_state "${state_after_rb}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag')"
assert_eq "previousSuccessfulRelease updated to 1.0.0" "1.0.0" "$(query_state "${state_after_rb}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.previousSuccessfulRelease.tag')"
assert_eq "releaseHistory not appended with fake forward release" "3" "$(query_state "${state_after_rb}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.releaseHistory.length')"
assert_eq "lastOperation type is rollback" "rollback" "$(query_state "${state_after_rb}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.type')"
assert_eq "lastOperation outcome is verified" "verified" "$(query_state "${state_after_rb}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome')"
assert_eq "no disallowed Game/Mission Bank data calls" "0" "$(query_state "${state_after_rb}" 's.disallowedRequests.length')"

# Public endpoint serves original 1.1.0 build identity (not relabeled)
pub_id="$(curl -fsS "${CLOUD_BASE}/public/secret-mission-prod-123/release-identity.json")"
assert_contains "public identity serves original 1.1.0 tag" "${pub_id}" '"tag": "1.1.0"'
assert_contains "public identity serves original 1.1.0 commit" "${pub_id}" "\"commit\": \"${SHA_110}\""

# Subsequent ordinary release eligibility after rollback to 1.1.0:
#   - 1.1.0 (<= active 1.1.0) is rejected
#   - 1.1.1 (> active 1.1.0) succeeds and sets previousSuccessfulRelease = 1.1.0!
set +e
out_downgrade="$(deploy_release "${ART_110}" "1.1.0" "${SHA_110}" "${TMP_ROOT}/s-2-110-again.md" 2>&1)"
rc_downgrade=$?
set -e
assert_eq "re-deploying active 1.1.0 is rejected" "1" "${rc_downgrade}"
assert_contains "rejection cites active 1.1.0" "${out_downgrade}" "strictly greater than active identified release 1.1.0"

deploy_release "${ART_111}" "1.1.1" "${SHA_111}" "${TMP_ROOT}/s-2-111.md" >/dev/null
state_after_111="$(get_cloud_state)"
assert_eq "forward deploy 1.1.1 after rollback succeeds" "1.1.1" "$(query_state "${state_after_111}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag')"
assert_eq "previousSuccessfulRelease after 1.1.1 is actual verified 1.1.0" "1.1.0" "$(query_state "${state_after_111}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.previousSuccessfulRelease.tag')"

# ---------------------------------------------------------------------------
# Test 3: Missing / expired retained versions stop BEFORE mutation without substituting
# ---------------------------------------------------------------------------
reset_cloud
deploy_release "${ART_100}" "1.0.0" "${SHA_100}" "${TMP_ROOT}/s-3-100.md" >/dev/null
deploy_release "${ART_110}" "1.1.0" "${SHA_110}" "${TMP_ROOT}/s-3-110.md" >/dev/null
deploy_release "${ART_120}" "1.2.0" "${SHA_120}" "${TMP_ROOT}/s-3-120.md" >/dev/null

state_t3_pre="$(get_cloud_state)"
t3_v110_hosting="$(query_state "${state_t3_pre}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.previousSuccessfulRelease.hostingVersion')"
t3_v110_rules="$(query_state "${state_t3_pre}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.previousSuccessfulRelease.rulesetName')"
t3_v120_hosting="$(query_state "${state_t3_pre}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.hostingVersion')"
t3_v120_rules="$(query_state "${state_t3_pre}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.rulesetName')"
t3_events_pre="$(query_state "${state_t3_pre}" 's.eventLog.length')"

# Case 3a: Hosting version for 1.1.0 is marked EXPIRED -> must stop before mutation and NOT substitute 1.0.0
seed_cloud "{\"setHostingVersionStatus\":{\"versionName\":\"${t3_v110_hosting}\",\"status\":\"EXPIRED\"}}"
set +e
out_expired="$(run_rollback "${TMP_ROOT}/s-3a.md" 2>&1)"
rc_expired=$?
set -e
assert_eq "expired retained Hosting version stops rollback" "1" "${rc_expired}"
assert_contains "expired Hosting error reports non-servable status" "${out_expired}" "EXPIRED"
assert_contains "expired Hosting error says no silent substitution" "${out_expired}" "without silently substituting"
state_t3a="$(get_cloud_state)"
assert_eq "no cloud mutation occurred on expired Hosting version" "${t3_events_pre}" "$(query_state "${state_t3a}" 's.eventLog.length')"
assert_eq "live Hosting stayed on 1.2.0 (did not substitute 1.0.0)" "${t3_v120_hosting}" "$(query_state "${state_t3a}" 's.hostingReleases["secret-mission-prod-123"][0].version.name')"

# Case 3b: Restore Hosting status to FINALIZED, delete retained Ruleset for 1.1.0 -> must stop before mutation
seed_cloud "{\"setHostingVersionStatus\":{\"versionName\":\"${t3_v110_hosting}\",\"status\":\"FINALIZED\"},\"deleteRuleset\":\"${t3_v110_rules}\"}"
set +e
out_missing_rs="$(run_rollback "${TMP_ROOT}/s-3b.md" 2>&1)"
rc_missing_rs=$?
set -e
assert_eq "missing retained Ruleset stops rollback" "1" "${rc_missing_rs}"
assert_contains "missing Ruleset error identifies ruleset" "${out_missing_rs}" "${t3_v110_rules}"
state_t3b="$(get_cloud_state)"
assert_eq "no cloud mutation occurred on missing Ruleset" "${t3_events_pre}" "$(query_state "${state_t3b}" 's.eventLog.length')"
assert_eq "live Rules stayed on 1.2.0" "${t3_v120_rules}" "$(query_state "${state_t3b}" 's.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName')"

# Case 3c: Only one release deployed -> no previousSuccessfulRelease -> stops before mutation
reset_cloud
deploy_release "${ART_100}" "1.0.0" "${SHA_100}" "${TMP_ROOT}/s-3c-100.md" >/dev/null
t3c_events="$(query_state "$(get_cloud_state)" 's.eventLog.length')"
set +e
out_no_prev="$(run_rollback "${TMP_ROOT}/s-3c-rb.md" 2>&1)"
rc_no_prev=$?
set -e
assert_eq "no previousSuccessfulRelease exits non-zero" "1" "${rc_no_prev}"
assert_contains "no previousSuccessfulRelease message" "${out_no_prev}" "No previous successful release is recorded"
assert_eq "no mutation when previousSuccessfulRelease absent" "${t3c_events}" "$(query_state "$(get_cloud_state)" 's.eventLog.length')"

# ---------------------------------------------------------------------------
# Test 4: Concurrent forward release + queued manual rollback share exclusive lock
#         and revalidate actual state after obtaining exclusive access
# ---------------------------------------------------------------------------
reset_cloud
deploy_release "${ART_100}" "1.0.0" "${SHA_100}" "${TMP_ROOT}/s-4-100.md" >/dev/null
deploy_release "${ART_110}" "1.1.0" "${SHA_110}" "${TMP_ROOT}/s-4-110.md" >/dev/null

# Add delay to Rules/Hosting mutations so 1.2.0 holds the lock while rollback queues behind it
set_faults '{"rulesDelayMs":400,"hostingDelayMs":400}'

deploy_release "${ART_120}" "1.2.0" "${SHA_120}" "${TMP_ROOT}/s-4-120.md" >"${TMP_ROOT}/s-4-deploy.log" 2>&1 &
DEPLOY_PID=$!

# Give 1.2.0 a moment to acquire the exclusive lock, then queue manual rollback
sleep 0.15
run_rollback "${TMP_ROOT}/s-4-rb.md" >"${TMP_ROOT}/s-4-rb.log" 2>&1 &
RB_PID=$!

wait "${DEPLOY_PID}"
rc_conc_deploy=$?
wait "${RB_PID}"
rc_conc_rb=$?
set_faults '{}'

assert_eq "concurrent forward deploy 1.2.0 completes without interruption" "0" "${rc_conc_deploy}"
assert_eq "queued manual rollback succeeds after 1.2.0 finishes" "0" "${rc_conc_rb}"
rb_conc_log="$(cat "${TMP_ROOT}/s-4-rb.log")"
assert_contains "queued rollback waited on shared lock" "${rb_conc_log}" "Production lock busy"
assert_contains "queued rollback revalidated and rolled back 1.2.0 -> 1.1.0 (not stale 1.0.0)" "${rb_conc_log}" "Rollback to 1.1.0 (${SHA_110}) verified"

state_t4="$(get_cloud_state)"
assert_eq "zero overlapping cloud mutations during deploy + rollback" "1" "$(query_state "${state_t4}" 's.maxConcurrentMutations')"
assert_eq "final activeRelease after deploy 1.2.0 + queued rollback is 1.1.0" "1.1.0" "$(query_state "${state_t4}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag')"
assert_eq "no disallowed Game/Mission Bank calls during concurrency" "0" "$(query_state "${state_t4}" 's.disallowedRequests.length')"

# ---------------------------------------------------------------------------
# Test 5: Post-rollback verification failure triggers automatic recovery (rules_first back to 1.1.0)
#         and preserves activeRelease & releaseHistory uncorrupted
# ---------------------------------------------------------------------------
reset_cloud
deploy_release "${ART_100}" "1.0.0" "${SHA_100}" "${TMP_ROOT}/s-5-100.md" >/dev/null
deploy_release "${ART_110}" "1.1.0" "${SHA_110}" "${TMP_ROOT}/s-5-110.md" >/dev/null

state_t5_pre="$(get_cloud_state)"
t5_v110_hosting="$(query_state "${state_t5_pre}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.hostingVersion')"
t5_v110_rules="$(query_state "${state_t5_pre}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.rulesetName')"
t5_events_pre="$(query_state "${state_t5_pre}" 's.eventLog.length')"

# Public endpoint returns wrong commit when serving 1.0.0, but serves 1.1.0 cleanly during recovery!
set_faults '{"publicOverride":{"onlyForTag":"1.0.0","mode":"wrong_commit"}}'
set +e
out_t5="$(run_rollback "${TMP_ROOT}/s-5-rb.md" 2>&1)"
rc_t5=$?
set -e
set_faults '{}'

assert_eq "verification failure during rollback exits non-zero" "1" "${rc_t5}"
assert_contains "verification failure triggers automatic recovery verified" "${out_t5}" "Automatic recovery finished with status 'verified'"

state_t5_post="$(get_cloud_state)"
# Event sequence: rollback hosting_release(1.0.0), rollback rules_release(1.0.0), recovery rules_release(1.1.0), recovery hosting_release(1.1.0)
assert_eq "rollback recovery restores Rules FIRST then Hosting SECOND" "hosting_release,rules_release,rules_release,hosting_release" "$(query_state "${state_t5_post}" "s.eventLog.slice(${t5_events_pre}).map(e => e.kind).join(',')")"
assert_eq "live Hosting recovered back to 1.1.0" "${t5_v110_hosting}" "$(query_state "${state_t5_post}" 's.hostingReleases["secret-mission-prod-123"][0].version.name')"
assert_eq "live Rules recovered back to 1.1.0" "${t5_v110_rules}" "$(query_state "${state_t5_post}" 's.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName')"
assert_eq "activeRelease still 1.1.0 (not unverified 1.0.0)" "1.1.0" "$(query_state "${state_t5_post}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag')"
assert_eq "previousSuccessfulRelease still 1.0.0" "1.0.0" "$(query_state "${state_t5_post}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.previousSuccessfulRelease.tag')"
assert_eq "releaseHistory uncorrupted (length 2)" "2" "$(query_state "${state_t5_post}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.releaseHistory.length')"
assert_eq "lastOperation outcome is failed_recovered" "failed_recovered" "$(query_state "${state_t5_post}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome')"

# ---------------------------------------------------------------------------
# Test 6: Failure during rollback AND failure during automatic recovery
#         retains evidence, blocks next operation, never corrupts history
# ---------------------------------------------------------------------------
reset_cloud
deploy_release "${ART_100}" "1.0.0" "${SHA_100}" "${TMP_ROOT}/s-6-100.md" >/dev/null
deploy_release "${ART_110}" "1.1.0" "${SHA_110}" "${TMP_ROOT}/s-6-110.md" >/dev/null

state_t6_pre="$(get_cloud_state)"
t6_v110_hosting="$(query_state "${state_t6_pre}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.hostingVersion')"
t6_v110_rules="$(query_state "${state_t6_pre}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.rulesetName')"

# Fail Rules restore during rollback AND fail Hosting recovery back to 1.1.0
set_faults "{\"rulesReleaseFail\":{\"status\":500,\"mutateBeforeFail\":false},\"hostingReleaseFail\":{\"matchTarget\":\"${t6_v110_hosting}\",\"status\":500,\"mutateBeforeFail\":false}}"
set +e
out_t6="$(run_rollback "${TMP_ROOT}/s-6-rb.md" --operation-id "rb-fail-rec-6" 2>&1)"
rc_t6=$?
set -e
set_faults '{}'

assert_eq "failed rollback with failed recovery exits non-zero" "1" "${rc_t6}"
assert_contains "summary reports recovery_failed" "$(cat "${TMP_ROOT}/s-6-rb.md")" '`recovery_failed`'
assert_contains "summary provides manual takeover steps" "$(cat "${TMP_ROOT}/s-6-rb.md")" "Manual takeover required"

state_t6_post="$(get_cloud_state)"
assert_eq "activeRelease still 1.1.0 (not unverified 1.0.0)" "1.1.0" "$(query_state "${state_t6_post}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag')"
assert_eq "releaseHistory still 2 entries" "2" "$(query_state "${state_t6_post}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.releaseHistory.length')"
assert_eq "lastOperation outcome is recovery_failed" "recovery_failed" "$(query_state "${state_t6_post}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.lastOperation.outcome')"
assert_eq "operation record persisted with recovery_failed" "recovery_failed" "$(query_state "${state_t6_post}" 's.gcs["secret-mission-release-state-123/release-state/operations/rb-fail-rec-6.json"].data.status')"
assert_eq "Rules remained unchanged at 1.1.0" "${t6_v110_rules}" "$(query_state "${state_t6_post}" 's.rulesReleases["secret-mission-prod-123/cloud.firestore/xmas-secret-mission"].rulesetName')"
assert_eq "no disallowed Game/Mission Bank data mutations" "0" "$(query_state "${state_t6_post}" 's.disallowedRequests.length')"

# Next forward deploy AND next rollback must both stop for reconciliation
set +e
out_t6_next_deploy="$(deploy_release "${ART_120}" "1.2.0" "${SHA_120}" "${TMP_ROOT}/s-6-next-deploy.md" 2>&1)"
rc_t6_next_deploy=$?
out_t6_next_rb="$(run_rollback "${TMP_ROOT}/s-6-next-rb.md" 2>&1)"
rc_t6_next_rb=$?
set -e
assert_eq "next deploy blocked after recovery_failed" "1" "${rc_t6_next_deploy}"
assert_contains "next deploy cites unresolved outcome" "${out_t6_next_deploy}" "unresolved outcome 'recovery_failed'"
assert_eq "next rollback blocked after recovery_failed" "1" "${rc_t6_next_rb}"
assert_contains "next rollback cites unresolved outcome" "${out_t6_next_rb}" "unresolved outcome 'recovery_failed'"

# ---------------------------------------------------------------------------
# Test 7: Rolling back to earliest release clears previousSuccessfulRelease (no bounce-back)
#         + unexplained live cloud drift stops rollback before mutation
# ---------------------------------------------------------------------------
reset_cloud
deploy_release "${ART_100}" "1.0.0" "${SHA_100}" "${TMP_ROOT}/s-7-100.md" >/dev/null
deploy_release "${ART_110}" "1.1.0" "${SHA_110}" "${TMP_ROOT}/s-7-110.md" >/dev/null

run_rollback "${TMP_ROOT}/s-7-rb1.md" >/dev/null
state_t7_rb1="$(get_cloud_state)"
assert_eq "rolling back [1.0.0, 1.1.0] sets activeRelease to 1.0.0" "1.0.0" "$(query_state "${state_t7_rb1}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag')"
assert_eq "rolling back to earliest release clears previousSuccessfulRelease" "null" "$(query_state "${state_t7_rb1}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.previousSuccessfulRelease')"

# Second rollback must stop instead of bouncing back into buggy 1.1.0
set +e
out_t7_rb2="$(run_rollback "${TMP_ROOT}/s-7-rb2.md" 2>&1)"
rc_t7_rb2=$?
set -e
assert_eq "second rollback stops when no earlier release exists" "1" "${rc_t7_rb2}"
assert_contains "second rollback explains no previous successful release" "${out_t7_rb2}" "No previous successful release is recorded"

# Drift detection: out-of-band Rules mutation stops rollback before mutating cloud
deploy_release "${ART_120}" "1.2.0" "${SHA_120}" "${TMP_ROOT}/s-7-120.md" >/dev/null
seed_cloud '{"liveRules":{"projectId":"secret-mission-prod-123","releaseId":"cloud.firestore/xmas-secret-mission","rulesetName":"projects/secret-mission-prod-123/rulesets/rs-out-of-band"}}'
t7_events_pre="$(query_state "$(get_cloud_state)" 's.eventLog.length')"
set +e
out_t7_drift="$(run_rollback "${TMP_ROOT}/s-7-drift.md" 2>&1)"
rc_t7_drift=$?
set -e
assert_eq "drift stops rollback before mutation" "1" "${rc_t7_drift}"
assert_contains "drift error reports Firestore Rules drift" "${out_t7_drift}" "Firestore Rules drift"
assert_eq "no cloud mutation occurred on drift" "${t7_events_pre}" "$(query_state "$(get_cloud_state)" 's.eventLog.length')"

# ---------------------------------------------------------------------------
# Test 8: Chained rollback after post-rollback forward deploys follows verified
#         active lineage (never re-selects a previously rolled-back buggy release)
# ---------------------------------------------------------------------------
reset_cloud
deploy_release "${ART_100}" "1.0.0" "${SHA_100}" "${TMP_ROOT}/s-8-100.md" >/dev/null
deploy_release "${ART_110}" "1.1.0" "${SHA_110}" "${TMP_ROOT}/s-8-110.md" >/dev/null
deploy_release "${ART_120}" "1.2.0" "${SHA_120}" "${TMP_ROOT}/s-8-120.md" >/dev/null
# Roll back buggy 1.2.0 -> 1.1.0
run_rollback "${TMP_ROOT}/s-8-rb1.md" >/dev/null
# Deploy forward fixes 1.1.1 then 1.1.2 on top of verified 1.1.0
deploy_release "${ART_111}" "1.1.1" "${SHA_111}" "${TMP_ROOT}/s-8-111.md" >/dev/null
deploy_release "${ART_112}" "1.1.2" "${SHA_112}" "${TMP_ROOT}/s-8-112.md" >/dev/null
# Roll back 1.1.2 -> 1.1.1; previousSuccessfulRelease MUST be 1.1.0, NOT buggy 1.2.0!
run_rollback "${TMP_ROOT}/s-8-rb2.md" >/dev/null
state_t8_rb2="$(get_cloud_state)"
assert_eq "chained rollback sets activeRelease to 1.1.1" "1.1.1" "$(query_state "${state_t8_rb2}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag')"
assert_eq "chained rollback sets previousSuccessfulRelease to 1.1.0 (not buggy 1.2.0)" "1.1.0" "$(query_state "${state_t8_rb2}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.previousSuccessfulRelease.tag')"
# Rolling back again goes 1.1.1 -> 1.1.0 (and previousSuccessfulRelease becomes 1.0.0)
run_rollback "${TMP_ROOT}/s-8-rb3.md" >/dev/null
state_t8_rb3="$(get_cloud_state)"
assert_eq "second chained rollback restores 1.1.0" "1.1.0" "$(query_state "${state_t8_rb3}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.activeRelease.tag')"
assert_eq "second chained rollback sets previousSuccessfulRelease to 1.0.0" "1.0.0" "$(query_state "${state_t8_rb3}" 's.gcs["secret-mission-release-state-123/release-state/release-metadata.json"].data.previousSuccessfulRelease.tag')"

echo "release-rollback.test.sh: ${pass_count} passed, ${fail_count} failed"
if [[ "${fail_count}" -ne 0 ]]; then
  exit 1
fi
