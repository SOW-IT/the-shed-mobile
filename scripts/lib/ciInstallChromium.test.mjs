import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const SCRIPT = new URL("../ci-install-chromium.sh", import.meta.url).pathname;

// The runner's commands, replaced by ones that write down what they were asked.
// `npx playwright install-deps --dry-run` hands its list to whatever apt-get
// comes first in PATH, as the real one does.
const STUBS = {
  npx: `echo "npx $*" >> "$CALLS"
case "$*" in
  *install-deps*) [ -z "$WANTED" ] || apt-get install -s --no-install-recommends $WANTED ;;
  *--with-deps*) exit "$APT_EXIT" ;;
  *) exit "$DOWNLOAD_EXIT" ;;
esac`,
  node: `echo "node $(basename "$1")" >> "$CALLS"; exit "$START_EXIT"`,
  "apt-get": `echo "REAL apt-get $*" >> "$CALLS"`,
  timeout: `shift; "$@"`,
  sudo: `case "$1" in
  mv) mv "$2" "$3" ;;
  tee) cat > "$2" ;;
  timeout) shift 2; echo "sudo $*" >> "$CALLS"; exit "$DPKG_EXIT" ;;
  *) echo "sudo $*" >> "$CALLS" ;;
esac`,
  "dpkg-query": `for p in $INSTALLED; do echo "installed $p"; done; echo "config-files removed-font"`,
  // A cached .deb here is a text file holding its Depends line.
  "dpkg-deb": `[ "$3" = Depends ] && cat "$2"; exit 0`,
  ldd: `exit 0`,
  sleep: `exit 0`,
};

function install({ wanted = "libnss3 fonts-a", installed = "libnss3 libc6", debs = { "fonts-a_1_all.deb": "" }, ...exits } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ci-chromium-"));
  const at = (...parts) => join(dir, ...parts);
  for (const folder of ["bin", "debs", "apt/sources.list.d", "apt/apt.conf.d"]) mkdirSync(at(folder), { recursive: true });
  for (const [name, body] of Object.entries(STUBS)) {
    writeFileSync(at("bin", name), `#!/bin/bash\n${body}\n`);
    chmodSync(at("bin", name), 0o755);
  }
  for (const [name, depends] of Object.entries(debs)) writeFileSync(at("debs", name), depends && `${depends}\n`);
  writeFileSync(at("apt/sources.list.d/microsoft-prod.list"), "deb [arch=amd64] https://packages.microsoft.com/ubuntu/26.04/prod resolute main\n");
  writeFileSync(at("apt/sources.list.d/ubuntu.sources"), "Types: deb\nURIs: http://archive.ubuntu.com/ubuntu/\n");
  writeFileSync(at("calls"), "");
  const { status, stdout } = spawnSync("bash", [SCRIPT], {
    encoding: "utf8",
    env: {
      HOME: dir,
      PATH: `${at("bin")}:/usr/bin:/bin`,
      CALLS: at("calls"),
      PLAYWRIGHT_DEBS: at("debs"),
      CI_APT_DIR: at("apt"),
      WANTED: wanted,
      INSTALLED: installed,
      APT_EXIT: "0",
      DOWNLOAD_EXIT: "0",
      START_EXIT: "0",
      DPKG_EXIT: "0",
      ...exits,
    },
  });
  const calls = readFileSync(at("calls"), "utf8");
  const dpkg = calls.match(/^sudo dpkg -i (.*)$/m)?.[1].split(" ").map((path) => path.slice(path.lastIndexOf("/") + 1));
  return { status, stdout, calls, dpkg, usedApt: calls.includes("--with-deps"), source: (name) => existsSync(at("apt/sources.list.d", name)) };
}

describe("ci-install-chromium.sh", () => {
  test("installs only what the runner lacks, from the cache, and never runs apt", () => {
    const run = install();
    expect(run.status).toBe(0);
    expect(run.dpkg).toEqual(["fonts-a_1_all.deb"]);
    expect(run.calls).toContain("node ci-chromium-starts.mjs");
    expect(run.usedApt).toBe(false);
    expect(run.calls).not.toContain("REAL apt-get");
  });

  test("takes what a package depends on too, the newest .deb of each, and leaves other cached packages alone", () => {
    const run = install({
      debs: {
        "fonts-a_1%3a9_all.deb": "libc6 (>= 2.38), gone | utils (>= 1)",
        "fonts-a_1%3a10_all.deb": "libc6 (>= 2.38), gone | utils (>= 1)",
        "utils_2_amd64.deb": "libnss3:any, encodings",
        "encodings_1_all.deb": "",
        "dbus-broker_37_amd64.deb": "",
        "libnss3_9_amd64.deb": "",
      },
    });
    expect(run.usedApt).toBe(false);
    expect(run.dpkg.toSorted()).toEqual(["encodings_1_all.deb", "fonts-a_1%3a10_all.deb", "utils_2_amd64.deb"]);
  });

  test("with nothing missing, dpkg isn't run either", () => {
    const run = install({ installed: "libnss3 fonts-a" });
    expect(run.status).toBe(0);
    expect(run.dpkg).toBeUndefined();
    expect(run.usedApt).toBe(false);
  });

  test.each([
    ["a package is in neither place", { debs: {} }],
    ["a dependency is in neither place", { debs: { "fonts-a_1_all.deb": "nowhere" } }],
    ["a package was removed and only its settings are left", { wanted: "removed-font" }],
    ["Playwright names no packages", { wanted: "" }],
  ])("goes back to apt, having installed nothing, when %s", (_, options) => {
    const run = install(options);
    expect(run.status).toBe(0);
    expect(run.dpkg).toBeUndefined();
    expect(run.usedApt).toBe(true);
  });

  test.each([
    ["the download fails", { DOWNLOAD_EXIT: "1" }],
    ["dpkg fails", { DPKG_EXIT: "1" }],
    ["Chromium doesn't start", { START_EXIT: "1" }],
  ])("goes back to apt when %s", (_, options) => {
    const run = install(options);
    expect(run.status).toBe(0);
    expect(run.usedApt).toBe(true);
  });

  test("a failed dpkg is undone, so apt doesn't start from a broken package", () => {
    expect(install({ DPKG_EXIT: "1" }).calls).toContain("sudo dpkg --purge --force-depends fonts-a");
  });

  test("apt runs without Microsoft's source, and keeps Ubuntu's", () => {
    const run = install({ debs: {} });
    expect(run.source("microsoft-prod.list")).toBe(false);
    expect(run.source("ubuntu.sources")).toBe(true);
  });

  test("fails when apt fails every time as well", () => {
    const run = install({ debs: {}, APT_EXIT: "1" });
    expect(run.status).toBe(1);
    expect(run.calls.match(/--with-deps/g)).toHaveLength(3);
  });

  // A step stopped by its own limit never reaches the last retry.
  test("both install steps outlast every time limit in the script, one after another", () => {
    const script = readFileSync(SCRIPT, "utf8").replace(/^\s*#.*$/gm, "");
    const number = (name) => Number(script.match(new RegExp(`^${name}=(\\d+)$`, "m"))[1]);
    const quick = [...script.matchAll(/\btimeout (\d+) /g)].map(([, seconds]) => Number(seconds));
    expect(quick).toHaveLength(4);
    const attempts = number("attempts");
    // Between attempts: 5 s, then 10 s, and 2 s for the locks' holder to stop.
    const pauses = Array.from({ length: attempts - 1 }, (_, index) => (index + 1) * 5 + 2);
    const worst = [...quick, attempts * number("attempt_seconds"), ...pauses].reduce((sum, seconds) => sum + seconds, 0);

    const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
    const limits = [...ci.matchAll(/run: bash scripts\/ci-install-chromium\.sh\n(?: +#.*\n)* +timeout-minutes: (\d+)/g)].map(([, minutes]) => Number(minutes) * 60);
    expect(limits).toHaveLength(2);
    // 30 s more for what has no limit of its own: copying and cleaning up.
    for (const limit of limits) expect(limit).toBeGreaterThanOrEqual(worst + 30);
  });
});
