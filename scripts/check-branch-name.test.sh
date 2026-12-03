#!/usr/bin/env bash
# Black-box tests for scripts/check-branch-name.sh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CHECKER="${ROOT_DIR}/scripts/check-branch-name.sh"
pass_count=0
fail_count=0

assert_status() {
  local label="$1"
  local expected="$2"
  local branch="$3"
  set +e
  "${CHECKER}" "${branch}" >/dev/null 2>&1
  local status=$?
  set -e
  if [[ "${status}" -eq "${expected}" ]]; then
    pass_count=$((pass_count + 1))
  else
    fail_count=$((fail_count + 1))
    echo "FAIL: ${label} (branch=${branch} expected=${expected} got=${status})"
  fi
}

assert_status "allows main" 0 "main"
assert_status "allows develop" 0 "develop"
assert_status "allows release" 0 "release/1.2.3"
assert_status "allows spike" 0 "spike/explore-qr"
assert_status "allows feat with issue" 0 "feat/21-accusation-rewards-limit-setup"
assert_status "allows chore without issue" 0 "chore/prettier-eslint-format-hooks"
assert_status "rejects uppercase" 1 "feat/21-Bad-Name"
assert_status "rejects unknown type" 1 "feature/21-foo"

if [[ "${fail_count}" -gt 0 ]]; then
  echo "${fail_count} failed, ${pass_count} passed"
  exit 1
fi

echo "All ${pass_count} checks passed"
