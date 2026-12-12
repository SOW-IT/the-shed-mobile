#!/usr/bin/env bash
# Installs Playwright's Chromium and the system packages it needs, for the
# sweep and verify jobs of .github/workflows/ci.yml.
#
# The system packages are about 22 MB of fonts from the runner's Ubuntu
# mirror, which sometimes crawls: from 30 Nov to 1 Dec 2026, 11 of 760
# installs ran into the step's 4-minute limit while apt fetched them (one on
# main), and 16 more took over a minute. So:
#   - the .deb files are kept between runs in $PLAYWRIGHT_DEBS (ci.yml caches
#     it, per Playwright version) and put where apt looks before it downloads,
#     so apt fetches only what the cache doesn't have;
#   - apt gives up on a stalled connection after 20 s and tries again, rather
#     than waiting on one font for minutes;
#   - each attempt has its own time limit, so a stalled one is retried inside
#     the step's limit instead of using all of it. At 70 s a crawling mirror
#     (12 MB still downloading after 70 s, three times over, on #741) was
#     stopped mid-download every time; 150 s lets it finish, and three
#     attempts still fit the step's 10 minutes.
# A runner whose package index is stale fails with "Unable to locate package
# fonts-…" (exit 100); the retry covers that too (once in 371 installs on
# 29 Nov 2026).
#
# Some ubuntu-26.04 runners (image 20261207.23.1) come with no Ubuntu
# archive in apt's sources at all: apt-get update reads only
# packages.microsoft.com, so every font is "Unable to locate", on every
# attempt (#753 on 10 Dec 18:17Z, #892 at 21:45Z). Playwright runs apt-get
# update itself each time, so retrying alone can't help. When no source
# names the Ubuntu archive, or an attempt fails, the archive is added back
# from its own address before the next try.
set -u
debs="${PLAYWRIGHT_DEBS:-$HOME/.cache/playwright-debs}"
attempts=3
attempt_seconds=150
mkdir -p "$debs"
cached=$(find "$debs" -maxdepth 1 -name '*.deb' | wc -l)
if [ "$cached" -gt 0 ]; then
  sudo cp "$debs"/*.deb /var/cache/apt/archives/
fi
echo "Playwright's system packages: $cached .deb file(s) from the cache"
sudo tee /etc/apt/apt.conf.d/99-ci-playwright >/dev/null <<'APT'
Acquire::http::Timeout "20";
Acquire::https::Timeout "20";
Acquire::Retries "3";
Binary::apt::APT::Keep-Downloaded-Packages "true";
APT
fallback_sources=/etc/apt/sources.list.d/ci-ubuntu-archive.sources
# True when a source names the Ubuntu archive, directly or through a mirror
# list that isn't empty (a healthy runner's ubuntu.sources uses
# mirror+file:/etc/apt/apt-mirrors.txt).
has_ubuntu_archive() {
  local files
  files=$(find /etc/apt/sources.list /etc/apt/sources.list.d -maxdepth 1 -type f \( -name '*.list' -o -name '*.sources' \) 2>/dev/null)
  [ -n "$files" ] || return 1
  # shellcheck disable=SC2086 # one path per line, none with spaces
  if grep -qsE '^[^#]*(archive|security|ports)\.ubuntu\.com' $files; then
    return 0
  fi
  # shellcheck disable=SC2086
  grep -qsE '^[^#]*mirror\+file:/etc/apt/apt-mirrors\.txt' $files &&
    grep -qsE '^[^#]*https?://' /etc/apt/apt-mirrors.txt
}
add_ubuntu_archive() {
  [ -f "$fallback_sources" ] && return 0
  local codename
  codename=$(sed -n 's/^VERSION_CODENAME=//p' /etc/os-release 2>/dev/null)
  if [ -z "$codename" ]; then
    echo "::warning title=Chromium install::No VERSION_CODENAME in /etc/os-release, so the Ubuntu archive can't be added."
    return 0
  fi
  echo "::warning title=Chromium install::Adding the Ubuntu archive to apt's sources (${codename}). Sources were: $(find /etc/apt/sources.list.d -maxdepth 1 -type f -printf '%f ' 2>/dev/null)"
  sudo tee "$fallback_sources" >/dev/null <<SOURCES
Types: deb
URIs: http://archive.ubuntu.com/ubuntu/
Suites: ${codename} ${codename}-updates ${codename}-security
Components: main restricted universe multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
SOURCES
}
if ! has_ubuntu_archive; then
  add_ubuntu_archive
fi
for attempt in $(seq 1 "$attempts"); do
  if timeout "$attempt_seconds" npx playwright install --with-deps chromium; then
    cp /var/cache/apt/archives/*.deb "$debs"/ 2>/dev/null || true
    echo "Playwright's system packages: $(find "$debs" -maxdepth 1 -name '*.deb' | wc -l) .deb file(s) kept for the cache"
    exit 0
  fi
  if [ "$attempt" -lt "$attempts" ]; then
    pause=$((attempt * 5))
    echo "::warning title=Chromium install failed::Attempt ${attempt} of ${attempts} failed or took over ${attempt_seconds}s; trying again in ${pause}s."
    sleep "$pause"
    # `timeout` stops npx, not the apt-get it started under sudo, which
    # goes on holding dpkg's lock: every later attempt then failed at once
    # ("dpkg frontend lock was locked by /usr/bin/apt-get", #741's first
    # run). Stop whatever holds apt's and dpkg's locks first.
    sudo fuser -k -TERM /var/lib/dpkg/lock-frontend /var/lib/dpkg/lock /var/cache/apt/archives/lock /var/lib/apt/lists/lock 2>/dev/null || true
    sleep 2
    sudo fuser -k -KILL /var/lib/dpkg/lock-frontend /var/lib/dpkg/lock /var/cache/apt/archives/lock /var/lib/apt/lists/lock 2>/dev/null || true
    # A stopped attempt may have stopped dpkg mid-install. Packages it had
    # already fetched stay in apt's archive, so the next attempt goes on
    # from there.
    sudo dpkg --configure -a || true
    # A mirror list that names a broken or stale mirror passes the check
    # above, so after a failure the archive itself goes in as well.
    add_ubuntu_archive
  fi
done
echo "::error title=Chromium install failed::Playwright's Chromium could not be installed after ${attempts} attempts."
exit 1
