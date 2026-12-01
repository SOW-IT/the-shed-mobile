#!/usr/bin/env bash
# Installs Playwright's Chromium and the system packages it needs, for the
# sweep and verify jobs of .github/workflows/ci.yml. The packages come from
# apt, and a runner whose package index is stale or half-fetched fails with
# "Unable to locate package fonts-…" (exit 100). That is the runner, not the
# pull request, and it failed a whole Verify web run once in 371 installs on
# 29 Nov 2026. So: up to three attempts, a longer pause before each.
set -u
attempts=3
for attempt in $(seq 1 "$attempts"); do
  if npx playwright install --with-deps chromium; then
    exit 0
  fi
  if [ "$attempt" -lt "$attempts" ]; then
    pause=$((attempt * 20))
    echo "::warning title=Chromium install failed::Attempt ${attempt} of ${attempts} failed; trying again in ${pause}s."
    sleep "$pause"
  fi
done
echo "::error title=Chromium install failed::Playwright's Chromium could not be installed after ${attempts} attempts."
exit 1
