#!/usr/bin/env bash
# Validate canonical MAJOR.MINOR.PATCH release tags and compare them numerically.
# Usage:
#   validate-tag.sh validate <tag>
#   validate-tag.sh compare <tagA> <tagB>
set -euo pipefail

CANONICAL_TAG_RE='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'

is_valid_tag() {
  local tag="$1"
  [[ "${tag}" =~ ${CANONICAL_TAG_RE} ]]
}

compare_tags() {
  local tag_a="$1"
  local tag_b="$2"
  if ! is_valid_tag "${tag_a}"; then
    echo "Invalid release tag: '${tag_a}' (expected canonical MAJOR.MINOR.PATCH)" >&2
    return 1
  fi
  if ! is_valid_tag "${tag_b}"; then
    echo "Invalid release tag: '${tag_b}' (expected canonical MAJOR.MINOR.PATCH)" >&2
    return 1
  fi

  local a_major a_minor a_patch b_major b_minor b_patch
  IFS='.' read -r a_major a_minor a_patch <<<"${tag_a}"
  IFS='.' read -r b_major b_minor b_patch <<<"${tag_b}"

  if ((10#${a_major} < 10#${b_major})); then
    echo "-1"
    return 0
  elif ((10#${a_major} > 10#${b_major})); then
    echo "1"
    return 0
  fi

  if ((10#${a_minor} < 10#${b_minor})); then
    echo "-1"
    return 0
  elif ((10#${a_minor} > 10#${b_minor})); then
    echo "1"
    return 0
  fi

  if ((10#${a_patch} < 10#${b_patch})); then
    echo "-1"
    return 0
  elif ((10#${a_patch} > 10#${b_patch})); then
    echo "1"
    return 0
  fi

  echo "0"
}

cmd="${1:-}"
case "${cmd}" in
  validate)
    tag="${2:-}"
    if [[ -z "${tag}" ]] || ! is_valid_tag "${tag}"; then
      echo "Invalid release tag: '${tag}' (expected canonical MAJOR.MINOR.PATCH without v prefix, leading zeroes, or suffixes)" >&2
      exit 1
    fi
    exit 0
    ;;
  compare)
    if [[ $# -ne 3 ]]; then
      echo "Usage: $0 compare <tagA> <tagB>" >&2
      exit 1
    fi
    compare_tags "$2" "$3"
    ;;
  *)
    echo "Usage: $0 {validate <tag>|compare <tagA> <tagB>}" >&2
    exit 1
    ;;
esac
