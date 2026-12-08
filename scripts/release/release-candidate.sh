#!/usr/bin/env bash
# Validate a tagged release candidate against remote main, run all required gates
# on the exact tagged commit, and produce a verified revision-bound production artifact.
# This script never mutates production cloud resources.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/release/toolchain.env
source "${SCRIPT_DIR}/toolchain.env"

REPO_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
REMOTE="origin"
MAIN_REF=""
GIT_REF=""
TAG=""
METADATA_FILE=""
OUTPUT_DIR=""
SUMMARY_FILE=""
SKIP_FETCH=0

usage() {
  cat >&2 <<'EOF'
Usage: release-candidate.sh (--ref <refs/tags/X.Y.Z> | --tag <X.Y.Z>) --output-dir <dir> [options]

Options:
  --ref <git-ref>          Full Git ref (must be refs/tags/<MAJOR.MINOR.PATCH>)
  --tag <tag>              Release tag (converted to refs/tags/<tag>)
  --repo-dir <dir>         Repository root (default: current repo)
  --remote <name>          Git remote name (default: origin)
  --main-ref <ref>         Remote main ref to check ancestry against (default: refs/remotes/<remote>/main)
  --metadata-file <path>   Optional durable release metadata JSON to check tag immutability
  --output-dir <dir>       Output directory for the verified revision-bound artifact
  --summary-file <path>    Optional path to write Markdown summary
  --skip-fetch             Skip git fetch (for offline tests with pre-populated remote refs)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --ref)
      GIT_REF="${2:-}"
      shift 2
      ;;
    --tag)
      TAG="${2:-}"
      GIT_REF="refs/tags/${TAG}"
      shift 2
      ;;
    --repo-dir)
      REPO_DIR="${2:-}"
      shift 2
      ;;
    --remote)
      REMOTE="${2:-}"
      shift 2
      ;;
    --main-ref)
      MAIN_REF="${2:-}"
      shift 2
      ;;
    --metadata-file)
      METADATA_FILE="${2:-}"
      shift 2
      ;;
    --output-dir)
      OUTPUT_DIR="${2:-}"
      shift 2
      ;;
    --summary-file)
      SUMMARY_FILE="${2:-}"
      shift 2
      ;;
    --skip-fetch)
      SKIP_FETCH=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "ERROR: Unknown argument: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if [[ -z "${MAIN_REF}" ]]; then
  MAIN_REF="refs/remotes/${REMOTE}/main"
fi

if [[ -z "${GIT_REF}" || -z "${OUTPUT_DIR}" ]]; then
  echo "ERROR: Both (--ref or --tag) and --output-dir are required." >&2
  usage
  exit 1
fi

TMP_WORKTREE=""
GATE_RESULTS=()
TAG_COMMIT=""
OUTCOME="failed"
FAILURE_REASON=""

write_summary() {
  if [[ -z "${SUMMARY_FILE}" ]]; then
    return 0
  fi
  mkdir -p "$(dirname "${SUMMARY_FILE}")"
  {
    echo "## Release Candidate Validation Summary"
    echo ""
    echo "- **Operation**: \`validate-and-build-candidate\`"
    echo "- **Outcome**: \`${OUTCOME}\`"
    echo "- **Ref**: \`${GIT_REF}\`"
    echo "- **Tag**: \`${TAG:-n/a}\`"
    echo "- **Commit**: \`${TAG_COMMIT:-unresolved}\`"
    echo "- **Target Project**: \`${FIREBASE_PROJECT_ID:-unset}\`"
    echo "- **Hosting Site**: \`${FIREBASE_HOSTING_SITE:-unset}\`"
    echo "- **Firestore Database**: \`${FIREBASE_FIRESTORE_DATABASE_ID:-unset}\`"
    echo "- **Cloud Mutation**: \`none\` (production deployment is not activated in this slice)"
    if [[ -n "${FAILURE_REASON}" ]]; then
      echo "- **Failure Reason**: ${FAILURE_REASON}"
    fi
    if [[ "${OUTCOME}" == "passed" ]]; then
      echo "- **Artifact Directory**: \`${OUTPUT_DIR}\`"
    fi
    if [[ ${#GATE_RESULTS[@]} -gt 0 ]]; then
      echo ""
      echo "### Gate Results"
      echo ""
      echo "| Gate | Result |"
      echo "| --- | --- |"
      for entry in "${GATE_RESULTS[@]}"; do
        local gate_name="${entry%%:*}"
        local gate_status="${entry#*:}"
        echo "| \`${gate_name}\` | ${gate_status} |"
      done
    fi
  } >"${SUMMARY_FILE}"
}

cleanup() {
  local exit_code=$?
  if [[ -n "${TMP_WORKTREE}" && -d "${TMP_WORKTREE}" ]]; then
    if [[ -L "${TMP_WORKTREE}/node_modules" ]]; then
      rm -f "${TMP_WORKTREE}/node_modules"
    fi
    git -C "${REPO_DIR}" worktree remove --force "${TMP_WORKTREE}" >/dev/null 2>&1 || rm -rf "${TMP_WORKTREE}"
  fi
  if [[ "${OUTCOME}" != "passed" && -n "${OUTPUT_DIR}" && -e "${OUTPUT_DIR}" ]]; then
    rm -rf "${OUTPUT_DIR}"
  fi
  write_summary
  exit "${exit_code}"
}
trap cleanup EXIT

fail() {
  FAILURE_REASON="$1"
  echo "ERROR: ${FAILURE_REASON}" >&2
  exit 1
}

# 1. Reject branch pushes or non-tag refs; validate canonical MAJOR.MINOR.PATCH tag.
if [[ "${GIT_REF}" != refs/tags/* ]]; then
  fail "Ref '${GIT_REF}' is not a tag ref. Branch pushes alone never publish; expected refs/tags/<MAJOR.MINOR.PATCH>."
fi
TAG="${GIT_REF#refs/tags/}"
if ! "${SCRIPT_DIR}/validate-tag.sh" validate "${TAG}"; then
  fail "Invalid release tag '${TAG}'. Expected canonical numeric MAJOR.MINOR.PATCH."
fi

# 2. Fetch remote main if requested, resolve tag to immutable commit, verify ancestry against remote main.
if [[ "${SKIP_FETCH}" -eq 0 ]]; then
  git -C "${REPO_DIR}" fetch --no-tags "${REMOTE}" "+refs/heads/main:refs/remotes/${REMOTE}/main" >/dev/null 2>&1 \
    || fail "Failed to fetch remote main from '${REMOTE}'."
fi

TAG_COMMIT="$(git -C "${REPO_DIR}" rev-parse --verify --quiet "refs/tags/${TAG}^{commit}" || true)"
if [[ -z "${TAG_COMMIT}" ]]; then
  fail "Tag 'refs/tags/${TAG}' does not exist or does not resolve to a commit."
fi

MAIN_COMMIT="$(git -C "${REPO_DIR}" rev-parse --verify --quiet "${MAIN_REF}^{commit}" || true)"
if [[ -z "${MAIN_COMMIT}" ]]; then
  fail "Remote main ref '${MAIN_REF}' does not exist."
fi

if ! git -C "${REPO_DIR}" merge-base --is-ancestor "${TAG_COMMIT}" "${MAIN_COMMIT}"; then
  fail "Tagged commit ${TAG_COMMIT} (${TAG}) is not an ancestor of ${MAIN_REF} (${MAIN_COMMIT})."
fi

# 3. Isolate the exact tagged revision for all checks and build.
HEAD_COMMIT="$(git -C "${REPO_DIR}" rev-parse --verify --quiet HEAD || true)"
WORKTREE_DIRTY="$(git -C "${REPO_DIR}" status --porcelain || true)"

if [[ "${HEAD_COMMIT}" == "${TAG_COMMIT}" && -z "${WORKTREE_DIRTY}" ]]; then
  WORK_DIR="${REPO_DIR}"
else
  TMP_WORKTREE="$(mktemp -d "${TMPDIR:-/tmp}/release-candidate-XXXXXX")"
  git -C "${REPO_DIR}" worktree add --detach "${TMP_WORKTREE}" "${TAG_COMMIT}" >/dev/null 2>&1 \
    || fail "Failed to check out exact commit ${TAG_COMMIT} in isolated worktree."
  if [[ -f "${TMP_WORKTREE}/pnpm-lock.yaml" ]]; then
    if [[ -f "${REPO_DIR}/pnpm-lock.yaml" ]] && cmp -s "${REPO_DIR}/pnpm-lock.yaml" "${TMP_WORKTREE}/pnpm-lock.yaml" && [[ -d "${REPO_DIR}/node_modules" ]]; then
      ln -s "${REPO_DIR}/node_modules" "${TMP_WORKTREE}/node_modules"
    else
      (cd "${TMP_WORKTREE}" && pnpm install --frozen-lockfile) \
        || fail "Failed to install frozen-lockfile dependencies for exact commit ${TAG_COMMIT}."
    fi
  fi
  WORK_DIR="${TMP_WORKTREE}"
fi

ACTUAL_WORK_COMMIT="$(git -C "${WORK_DIR}" rev-parse HEAD)"
if [[ "${ACTUAL_WORK_COMMIT}" != "${TAG_COMMIT}" ]]; then
  fail "Worktree HEAD (${ACTUAL_WORK_COMMIT}) does not match resolved tag commit (${TAG_COMMIT})."
fi

# 4. Validate explicit production input contract and recorded tag-to-commit immutability.
CONTRACT_ARGS=(--repo-dir "${WORK_DIR}" --tag "${TAG}" --commit "${TAG_COMMIT}")
if [[ -n "${METADATA_FILE}" ]]; then
  CONTRACT_ARGS+=(--metadata-file "${METADATA_FILE}")
fi
if ! node "${SCRIPT_DIR}/validate-production-contract.mjs" "${CONTRACT_ARGS[@]}"; then
  fail "Production input contract or recorded tag identity validation failed."
fi

# 5. Execute all required release gates on the exact tagged revision.
run_gate() {
  local gate_name="$1"
  local gate_cmd="$2"
  echo "==> Gate [${gate_name}] at ${TAG_COMMIT}"
  if (cd "${WORK_DIR}" && bash -c "${gate_cmd}"); then
    GATE_RESULTS+=("${gate_name}:passed")
  else
    GATE_RESULTS+=("${gate_name}:failed")
    fail "Required release gate '${gate_name}' failed on commit ${TAG_COMMIT}."
  fi
}

run_gate "format" "${RELEASE_GATE_FORMAT_CMD:-pnpm run format:check}"
run_gate "typecheck" "${RELEASE_GATE_TYPECHECK_CMD:-pnpm run typecheck}"
run_gate "unit" "${RELEASE_GATE_UNIT_CMD:-pnpm run test}"
run_gate "script" "${RELEASE_GATE_SCRIPT_CMD:-for test in scripts/*.test.sh; do \"\$test\"; done}"
run_gate "e2e" "${RELEASE_GATE_E2E_CMD:-pnpm run test:e2e}"
run_gate "firebase" "${RELEASE_GATE_FIREBASE_CMD:-pnpm run test:firebase}"

# 6. Run production build with sanitized env (no cloud credentials) and explicit release identity.
echo "==> Gate [build] at ${TAG_COMMIT}"
BUILD_CMD="${RELEASE_GATE_BUILD_CMD:-pnpm run build}"
if (
  cd "${WORK_DIR}" && \
  env \
    -u GOOGLE_APPLICATION_CREDENTIALS \
    -u GOOGLE_OAUTH_ACCESS_TOKEN \
    -u FIREBASE_TOKEN \
    -u GCP_WORKLOAD_IDENTITY_PROVIDER \
    -u GCP_SERVICE_ACCOUNT \
    -u GITHUB_TOKEN \
    -u ACTIONS_ID_TOKEN_REQUEST_TOKEN \
    RELEASE_BUILD=1 \
    RELEASE_TAG="${TAG}" \
    RELEASE_COMMIT="${TAG_COMMIT}" \
    bash -c "${BUILD_CMD}"
); then
  GATE_RESULTS+=("build:passed")
else
  GATE_RESULTS+=("build:failed")
  fail "Production build gate failed on commit ${TAG_COMMIT}."
fi

# 7. Package revision-bound artifact and verify build identity + zero credential leakage.
echo "==> Packaging and verifying release artifact"
node "${SCRIPT_DIR}/package-artifact.mjs" \
  --work-dir "${WORK_DIR}" \
  --output-dir "${OUTPUT_DIR}" \
  --tag "${TAG}" \
  --commit "${TAG_COMMIT}" \
  || fail "Failed to package release artifact."

node "${SCRIPT_DIR}/verify-artifact-identity.mjs" \
  --artifact-dir "${OUTPUT_DIR}" \
  --tag "${TAG}" \
  --commit "${TAG_COMMIT}" \
  || fail "Artifact identity or credential-leak verification failed."

OUTCOME="passed"
echo "Release candidate ${TAG} (${TAG_COMMIT}) validated and packaged at ${OUTPUT_DIR}. Production deployment is not activated."
