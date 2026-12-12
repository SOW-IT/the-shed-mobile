#!/usr/bin/env bash
# Installs Playwright's Chromium and the system packages it needs, for the
# sweep and verify jobs of .github/workflows/ci.yml.
#
# The quick way, which needs no apt and no Ubuntu mirror: GitHub's runner
# image already has every library Chromium links against, and lacks only some
# of the fonts Playwright asks for (7 packages, and 2 those need, on image
# 20261129.15.1). So the browser is downloaded on its own, the
# missing packages are installed with dpkg from the .deb files ci.yml caches
# in $PLAYWRIGHT_DEBS, and Chromium is started once to prove it runs. The
# list comes from Playwright itself, so a version that asks for more gets it.
# Until 12 Dec 2026 every job ran `playwright install --with-deps`, whose
# `apt-get update` fails when any source does: packages.microsoft.com, which
# has nothing Chromium needs, answered 403 and failed a shard three times
# over (run 48919125720) with every Ubuntu source fine.
#
# When a package isn't in the cache, or Chromium doesn't start, the apt
# install below runs as before:
#   - the .deb files are put where apt looks before it downloads, so apt
#     fetches only what the cache doesn't have;
#   - apt gives up on a stalled connection after 20 s and tries again, rather
#     than waiting on one font for minutes;
#   - each attempt has its own time limit, so a stalled one is retried inside
#     the step's limit instead of using all of it. At 70 s a crawling mirror
#     (12 MB still downloading after 70 s, three times over, on #741) was
#     stopped mid-download every time; 150 s lets it finish, and three
#     attempts still fit the step's 12 minutes after the quick way's 190 s at
#     most (ciInstallChromium.test.mjs adds the limits up);
#   - Microsoft's source is taken out of apt's list first.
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
apt_dir="${CI_APT_DIR:-/etc/apt}"
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$debs"
cached=$(find "$debs" -maxdepth 1 -name '*.deb' | wc -l)
echo "Playwright's system packages: $cached .deb file(s) from the cache"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# The packages Playwright wants for Chromium, one per line. Its dry run asks
# apt-get to simulate the install; a stand-in apt-get writes down what it was
# asked for, so the runner's own package index (stale or missing on some
# runners) isn't needed.
wanted_packages() {
  mkdir -p "$work/bin"
  printf '#!/bin/sh\nprintf "%%s\\n" "$@" > "%s"\n' "$work/apt-args" > "$work/bin/apt-get"
  chmod +x "$work/bin/apt-get"
  PATH="$work/bin:$PATH" timeout 20 npx playwright install-deps --dry-run chromium >/dev/null 2>&1
  [ -f "$work/apt-args" ] && grep -vE '^(install|-.*)$' "$work/apt-args"
}
is_installed() { grep -qxF -- "$1" "$work/installed"; }
# The newest cached .deb of a package, if there is one.
cached_deb() { find "$debs" -maxdepth 1 -name "$1_*.deb" | sort -V | tail -n 1; }

# Installs what Playwright wants and the runner lacks, from the cache alone.
# Nothing is touched unless all of it, with what it depends on, is there.
install_cached_packages() {
  local queue package deb files names group option found
  wanted_packages > "$work/wanted"
  if [ ! -s "$work/wanted" ]; then
    echo "Playwright didn't say which packages it wants."
    return 1
  fi
  # shellcheck disable=SC2016 # dpkg-query's own fields
  dpkg-query -W -f='${db:Status-Status} ${Package}\n' | sed -n 's/^installed //p' > "$work/installed"
  files=()
  names=()
  queue=$(cat "$work/wanted")
  while [ -n "$queue" ]; do
    package=${queue%%$'\n'*}
    if [ "$package" = "$queue" ]; then queue=""; else queue=${queue#*$'\n'}; fi
    if is_installed "$package"; then continue; fi
    deb=$(cached_deb "$package")
    if [ -z "$deb" ]; then
      echo "$package is neither on the runner nor in the cache."
      return 1
    fi
    files+=("$deb")
    names+=("$package")
    # Counts as installed from here on, so it is taken once.
    echo "$package" >> "$work/installed"
    # "a (>= 1), b | c:any" -> one line per dependency, "a" and "b c".
    while read -r group; do
      [ -n "$group" ] || continue
      found=""
      for option in $group; do
        if is_installed "$option" || [ -n "$(cached_deb "$option")" ]; then
          found=$option
          break
        fi
      done
      if [ -z "$found" ]; then
        echo "$package needs $group, neither on the runner nor in the cache."
        return 1
      fi
      queue="$found${queue:+$'\n'$queue}"
    done < <({ dpkg-deb -f "$deb" Pre-Depends; dpkg-deb -f "$deb" Depends; } | tr ',' '\n' | sed -E 's/\([^)]*\)//g; s/:[a-z0-9]+//g; s/\|/ /g')
  done
  if [ "${#files[@]}" -eq 0 ]; then
    echo "The runner has every package Playwright wants."
    return 0
  fi
  echo "Missing on the runner, installed from the cache: ${names[*]}"
  # shellcheck disable=SC2024 # the log is ours to write, not root's
  if ! sudo timeout 60 dpkg -i "${files[@]}" > "$work/dpkg.log" 2>&1; then
    cat "$work/dpkg.log"
    # A half-installed package would stop apt below as well.
    sudo dpkg --purge --force-depends "${names[@]}" || true
    return 1
  fi
}

# Libraries the downloaded browsers link against that the runner lacks.
print_missing_libraries() {
  local binaries missing
  binaries=$(find "${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}" -type f \( -name chrome -o -name chrome-headless-shell \) 2>/dev/null)
  [ -n "$binaries" ] || return 0
  # shellcheck disable=SC2086 # one path per line, none with spaces
  missing=$(ldd $binaries 2>/dev/null | sed -n 's/^[[:space:]]*\(.*\) => not found.*/\1/p' | sort -u | tr '\n' ' ')
  echo "Libraries Chromium links against that the runner lacks: ${missing:-none}"
}

quick_install() {
  timeout 90 npx playwright install chromium || return 1
  print_missing_libraries
  install_cached_packages || return 1
  timeout 20 node "$here/ci-chromium-starts.mjs"
}
if quick_install; then
  echo "Chromium is ready without apt."
  exit 0
fi
echo "::warning title=Chromium install::The quick way (no apt) didn't work; installing with apt."

if [ "$cached" -gt 0 ]; then
  sudo cp "$debs"/*.deb /var/cache/apt/archives/
fi
# `apt-get update` fails when any source fails, and nothing here comes from
# Microsoft's (a 403 from it failed every attempt on 12 Dec 2026).
find "$apt_dir/sources.list.d" -maxdepth 1 -type f \( -name '*.list' -o -name '*.sources' \) 2>/dev/null | while read -r source; do
  if grep -qs 'packages\.microsoft\.com' "$source" && ! grep -qsE 'ubuntu\.com|apt-mirrors\.txt' "$source"; then
    echo "Leaving out apt source $(basename "$source")"
    sudo mv "$source" "$source.disabled"
  fi
done
sudo tee "$apt_dir/apt.conf.d/99-ci-playwright" >/dev/null <<'APT'
Acquire::http::Timeout "20";
Acquire::https::Timeout "20";
Acquire::Retries "3";
Binary::apt::APT::Keep-Downloaded-Packages "true";
APT
fallback_sources=$apt_dir/sources.list.d/ci-ubuntu-archive.sources
# True when a source names the Ubuntu archive, directly or through a mirror
# list that isn't empty (a healthy runner's ubuntu.sources uses
# mirror+file:/etc/apt/apt-mirrors.txt).
has_ubuntu_archive() {
  local files
  files=$(find "$apt_dir/sources.list" "$apt_dir/sources.list.d" -maxdepth 1 -type f \( -name '*.list' -o -name '*.sources' \) 2>/dev/null)
  [ -n "$files" ] || return 1
  # shellcheck disable=SC2086 # one path per line, none with spaces
  if grep -qsE '^[^#]*(archive|security|ports)\.ubuntu\.com' $files; then
    return 0
  fi
  # shellcheck disable=SC2086
  grep -qsE '^[^#]*mirror\+file:/etc/apt/apt-mirrors\.txt' $files &&
    grep -qsE '^[^#]*https?://' "$apt_dir/apt-mirrors.txt"
}
add_ubuntu_archive() {
  [ -f "$fallback_sources" ] && return 0
  local codename
  codename=$(sed -n 's/^VERSION_CODENAME=//p' /etc/os-release 2>/dev/null)
  if [ -z "$codename" ]; then
    echo "::warning title=Chromium install::No VERSION_CODENAME in /etc/os-release, so the Ubuntu archive can't be added."
    return 0
  fi
  echo "::warning title=Chromium install::Adding the Ubuntu archive to apt's sources (${codename}). Sources were: $(find "$apt_dir/sources.list.d" -maxdepth 1 -type f -printf '%f ' 2>/dev/null)"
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
