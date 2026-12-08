import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const MIN_MAJOR = 17;
const PREFERRED_MAJOR = 21;
const HOMEBREW = ["/opt/homebrew/opt/openjdk@21", "/opt/homebrew/opt/openjdk", "/opt/homebrew/opt/openjdk@17"];

const majorOf = (name) => Number(/^(\d+)/.exec(name)?.[1] ?? 0);

const byPreference = (a, b) => {
  const rank = (name) => (majorOf(name) === PREFERRED_MAJOR ? Infinity : majorOf(name));
  return rank(b) - rank(a) || b.localeCompare(a, undefined, { numeric: true });
};

const macJavaHome = (version) => {
  const result = spawnSync("/usr/libexec/java_home", ["-v", version], { encoding: "utf8" });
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
} = {}) => {
  const tried = [];
  const accept = (dir, from) => {
    if (!dir) return null;
    tried.push(`${from}: ${dir}`);
    return hasJava(dir) ? { home: dir, from } : null;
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
    tried.length > 0 ? `Tried (no bin/java): ${tried.join("; ")}.` : "Nothing to try: no JAVA_HOME, no /usr/libexec/java_home runtime, no sdkman or Homebrew Java.",
    `Install one (\`sdk install java ${PREFERRED_MAJOR}-tem\` or \`brew install openjdk@${PREFERRED_MAJOR}\`) or set JAVA_HOME to a JDK ${MIN_MAJOR}+.`,
  ].join(" "));
};
