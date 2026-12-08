#!/usr/bin/env bash
# Deploy a verified revision-bound release artifact to Firebase Rules (named database)
# and Firebase Hosting with serialized exclusive access, durable pre-mutation state
# capture, and bounded public build-identity verification.
#
# Guarded by explicit activation control (RELEASE_DEPLOY_ENABLED=true).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/release/toolchain.env
source "${SCRIPT_DIR}/toolchain.env"

if [[ -n "${FIREBASE_TOKEN:-}" ]]; then
  echo "ERROR: Legacy FIREBASE_TOKEN is prohibited; use GitHub OIDC and Workload Identity Federation." >&2
  exit 1
fi

exec node "${SCRIPT_DIR}/deploy-release.mjs" "$@"
