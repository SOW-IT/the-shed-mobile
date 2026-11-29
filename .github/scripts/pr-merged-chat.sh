#!/usr/bin/env bash
# Posts each release to Google Chat: one card naming the version and the pull
# requests merged into it, which starts the release's thread
# (scripts/chat-notify.mjs release). Run by release-version.yml after it
# numbered main:
#   RELEASED=true, RELEASE_VERSION, RELEASED_COMMITS: the merges it numbered.
#   TRIGGER_SHA: the push's commit. Posted with its own version when it raised
#     the version itself (a manual bump) or when main isn't being numbered
#     (RELEASE_CONFIGURED isn't true). A merge another run is numbering, a
#     manual bump a release run already posted, and the bot's own release
#     commit, are skipped.
set -euo pipefail

# --dry-run prints the release card instead of posting it, and needs no webhook.
dry_run=()
if [ "${1:-}" = "--dry-run" ]; then
  dry_run=(--dry-run)
fi

if [ ${#dry_run[@]} -eq 0 ] && [ -z "$(printf '%s' "${GOOGLE_CHAT_WEBHOOK_URL:-}" | tr -d '[:space:]')" ]; then
  echo "GOOGLE_CHAT_WEBHOOK_URL is not set, so no Google Chat message was sent."
  exit 0
fi

bot_email="41898282+github-actions[bot]@users.noreply.github.com"
server_url="${GITHUB_SERVER_URL:-https://github.com}"
export CHANGELOG_URL="${server_url}/${GITHUB_REPOSITORY}/blob/main/CHANGELOG.md"

# Adds the pull request a merge came from to the release's list ($1: sha,
# $2: the list file).
collect() {
  local sha=$1 list=$2 pr number
  pr=$(gh api "repos/${GITHUB_REPOSITORY}/commits/${sha}/pulls" \
    --jq '[.[] | select(.merged_at != null and .base.ref == "main")][0].number // empty' 2>/dev/null || true)
  if [ -z "$pr" ]; then
    echo "${sha:0:7} came from no merged pull request, so it isn't posted."
    return 0
  fi
  number=$pr
  if ! pr=$(gh api "repos/${GITHUB_REPOSITORY}/pulls/${number}"); then
    echo "::warning::Couldn't look up #${number}, so its merge wasn't posted to Google Chat."
    return 0
  fi
  jq --argjson pr "$pr" --arg sha "$sha" --arg commitUrl "${server_url}/${GITHUB_REPOSITORY}/commit/${sha}" \
    '. + [{ pr: $pr, sha: $sha, commitUrl: $commitUrl }]' "$list" > "$list.next"
  mv "$list.next" "$list"
}

# One card per release ($1: version), listing every pull request it took in
# ($2...: their merge commits). The deploys reply in its thread.
post() {
  local version=$1 list
  shift
  list="${RUNNER_TEMP:-/tmp}/release-${version}-prs.json"
  echo '[]' > "$list"
  for sha in "$@"; do
    collect "$sha" "$list"
  done
  node scripts/chat-notify.mjs release "$version" "$list" "${dry_run[@]}"
}

if [ "${RELEASED:-}" = "true" ]; then
  # shellcheck disable=SC2086 # RELEASED_COMMITS is a space-separated list.
  post "$RELEASE_VERSION" ${RELEASED_COMMITS:-}
fi

trigger=${TRIGGER_SHA:-}
if [ -z "$trigger" ] || [[ " ${RELEASED_COMMITS:-} " == *" ${trigger} "* ]] \
  || ! git cat-file -e "${trigger}^{commit}" 2>/dev/null \
  || [ "$(git log -1 --format=%ae "$trigger")" = "$bot_email" ]; then
  exit 0
fi
# A manual bump whose section a release commit completed was posted by that
# release's run, with the merges it took in.
if [ "${RELEASE_CONFIGURED:-}" != "true" ] \
  || { [ "$(node scripts/release-version.mjs pending "$trigger")" = "false" ] \
    && [ "$(node scripts/release-version.mjs folded "$trigger")" = "false" ]; }; then
  post "$(node scripts/release-version.mjs version "$trigger")" "$trigger"
fi
