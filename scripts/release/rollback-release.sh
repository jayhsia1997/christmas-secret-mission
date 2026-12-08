#!/usr/bin/env bash
# Manually roll back production Firebase Hosting and named-database Firestore Rules
# to the previous successful release recorded in durable metadata.
#
# Accepts no arbitrary historical tag or untrusted code revision.
# Guarded by explicit activation control (RELEASE_ROLLBACK_ENABLED=true).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/release/toolchain.env
source "${SCRIPT_DIR}/toolchain.env"

if [[ -n "${FIREBASE_TOKEN:-}" ]]; then
  echo "ERROR: Legacy FIREBASE_TOKEN is prohibited; use GitHub OIDC and Workload Identity Federation." >&2
  exit 1
fi

exec node "${SCRIPT_DIR}/rollback-release.mjs" "$@"
