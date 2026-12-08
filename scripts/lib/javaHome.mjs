import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const MIN_MAJOR = 17;
const PREFERRED_MAJOR = 21;
const HOMEBREW = ["/opt/homebrew/opt/openjdk@21", "/opt/homebrew/opt/openjdk", "/opt/homebrew/opt/openjdk@17"];

const majorOf = (name) => Number(/^(\d+)/.exec(name)?.[1] ?? 0);

export const majorFromVersion = (version) => {
  const parts = version.split(".").map(Number);
  return parts[0] === 1 ? parts[1] : parts[0];
};

const versionIn = (text, pattern) => {
  const match = pattern.exec(text);
  return match ? majorFromVersion(match[1]) : 0;
};

const readText = (path) => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
};

const installedMajor = (dir) => {
  const fromRelease = versionIn(readText(join(dir, "release")), /^JAVA_VERSION="([^"]+)"/m);
  if (fromRelease > 0) return fromRelease;
  const result = spawnSync(join(dir, "bin/java"), ["-version"], { encoding: "utf8", timeout: 20_000 });
  return versionIn(`${result.stderr ?? ""}${result.stdout ?? ""}`, /version "([^"]+)"/);
};

const byPreference = (a, b) => {
  const rank = (name) => (majorOf(name) === PREFERRED_MAJOR ? Infinity : majorOf(name));
  return rank(b) - rank(a) || b.localeCompare(a, undefined, { numeric: true });
};

const macJavaHome = (version) => {
  const result = spawnSync("/usr/libexec/java_home", ["-F", "-v", version], { encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : "";
};

const listDir = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

export const findJavaHome = ({
  env = process.env,
  home = homedir(),
  hasJava = (dir) => existsSync(join(dir, "bin/java")),
  javaHomeTool = macJavaHome,
  list = listDir,
  javaMajor = installedMajor,
} = {}) => {
  const tried = [];
  const accept = (dir, from) => {
    if (!dir) return null;
    if (!hasJava(dir)) {
      tried.push(`${from}: ${dir} (no bin/java)`);
      return null;
    }
    const major = javaMajor(dir);
    if (major < MIN_MAJOR) {
      tried.push(`${from}: ${dir} (Java ${major || "of unknown version"})`);
      return null;
    }
    return { home: dir, from };
  };
  const fromEnv = accept(env.JAVA_HOME, "JAVA_HOME");
  if (fromEnv) return fromEnv;
  for (const version of [String(PREFERRED_MAJOR), `${MIN_MAJOR}+`]) {
    const found = accept(javaHomeTool(version), `/usr/libexec/java_home -v ${version}`);
    if (found) return found;
  }
  const sdkman = join(env.SDKMAN_DIR || join(home, ".sdkman"), "candidates/java");
  const versions = list(sdkman).filter((name) => majorOf(name) >= MIN_MAJOR).sort(byPreference);
  for (const version of versions) {
    const found = accept(join(sdkman, version), "sdkman");
    if (found) return found;
  }
  for (const dir of HOMEBREW) {
    const found = accept(dir, "Homebrew");
    if (found) return found;
  }
  throw new Error([
    `Maestro needs Java ${MIN_MAJOR} or later and none was found.`,
    tried.length > 0 ? `Tried ${tried.join("; ")}.` : "Nothing to try: no JAVA_HOME, no /usr/libexec/java_home runtime, no sdkman or Homebrew Java.",
    `Install one (\`sdk install java ${PREFERRED_MAJOR}-tem\` or \`brew install openjdk@${PREFERRED_MAJOR}\`) or set JAVA_HOME to a JDK ${MIN_MAJOR}+.`,
  ].join(" "));
};
