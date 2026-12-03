#!/usr/bin/env bash
# Validate a git branch name against this repo's naming convention.
# Usage: check-branch-name.sh <branch-name>
set -euo pipefail

branch="${1:-}"

if [[ -z "${branch}" ]]; then
  echo "Usage: $0 <branch-name>" >&2
  exit 1
fi

slug='[a-z0-9]+(-[a-z0-9]+)*'
topic_types='feat|fix|hotfix|refactor|perf|test|docs|chore|build|ci'

if [[ "${branch}" =~ ^(main|develop)$ ]]; then
  exit 0
fi

if [[ "${branch}" =~ ^release/[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  exit 0
fi

if [[ "${branch}" =~ ^spike/${slug}$ ]]; then
  exit 0
fi

# Topic branches: type/issue-number-short-description (GitHub issue number)
# or type/short-description when no issue is filed yet.
if [[ "${branch}" =~ ^(${topic_types})/[0-9]+-${slug}$ ]]; then
  exit 0
fi

if [[ "${branch}" =~ ^(${topic_types})/${slug}$ ]]; then
  exit 0
fi

cat >&2 <<EOF
Invalid branch name: ${branch}

Expected one of:
  main
  develop
  release/<major>.<minor>.<patch>            e.g. release/1.4.0
  spike/<short-description>                  e.g. spike/explore-qr
  <type>/<issue-number>-<short-description>  e.g. feat/21-accusation-rewards
  <type>/<short-description>                 e.g. chore/prettier-eslint-format-hooks

Types: feat fix hotfix refactor perf test docs chore build ci
Short description: lowercase a-z, 0-9, single hyphens only
EOF
exit 1
