#!/usr/bin/env bash
# Installs Playwright's Chromium and the system packages it needs, for the
# sweep and verify jobs of .github/workflows/ci.yml. The packages come from
# apt, and a runner whose package index is stale or half-fetched fails with
# "Unable to locate package fonts-…" (exit 100). That is the runner, not the
# pull request, and it failed a whole Verify web run once in 371 installs on
# 29 Nov 2026. So: up to three attempts, a longer pause before each.
#
# A mirror can also stall mid-download (azure.archive.ubuntu.com on the font
# packages) without failing: the first attempt then hung until the step's
# own time limit, so no retry ever ran (three Verify and sweep shards on
# 1 Dec 2026). Each attempt gets its own limit. timeout signals its whole
# process group, so apt's downloads stop with it. An install takes about
# 20 s, 2 min 13 s at the slowest seen. ci.yml's step limit (8 min) fits
# all three attempts and both pauses.
set -u
attempts=3
per_attempt=120
for attempt in $(seq 1 "$attempts"); do
  if timeout --kill-after=10 "$per_attempt" npx playwright install --with-deps chromium; then
    exit 0
  fi
  if [ "$attempt" -lt "$attempts" ]; then
    pause=$((attempt * 20))
    echo "::warning title=Chromium install failed::Attempt ${attempt} of ${attempts} failed or took over ${per_attempt}s; trying again in ${pause}s."
    sleep "$pause"
  fi
done
echo "::error title=Chromium install failed::Playwright's Chromium could not be installed after ${attempts} attempts."
exit 1
