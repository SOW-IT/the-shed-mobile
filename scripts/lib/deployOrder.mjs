const PUBLIC_BUILDER = /^export const (\w+)\s*=\s*(query|mutation|action)\s*\(/;
const LITERAL = /v\.literal\(\s*"([^"]+)"\s*\)/g;
const TEST = /(^|\/)(__tests__|test|tests)\/|\.test\.[cm]?[jt]sx?$/;

const isConvexSource = (path) => /^convex\/.+\.ts$/.test(path) && !path.startsWith("convex/_generated/") && !TEST.test(path);
const isClientSource = (path) => /^src\/.+\.[cm]?[jt]sx?$/.test(path) && !TEST.test(path);

export const parseDiff = (patch) => {
  const files = new Map();
  let oldPath = null;
  let current = null;
  let created = false;
  const fileAt = (path) => {
    if (!files.has(path)) files.set(path, { path, created, added: [], removed: [] });
    return files.get(path);
  };
  for (const line of patch.split("\n")) {
    if (line.startsWith("diff --git ")) {
      oldPath = null;
      current = null;
    } else if (line.startsWith("--- ")) {
      created = line === "--- /dev/null";
      oldPath = created ? null : line.slice(4).replace(/^a\//, "");
    } else if (line.startsWith("+++ ")) {
      const newPath = line === "+++ /dev/null" ? oldPath : line.slice(4).replace(/^b\//, "");
      current = newPath ? fileAt(newPath) : null;
    } else if (current && line.startsWith("+")) {
      current.added.push(line.slice(1));
    } else if (current && line.startsWith("-")) {
      current.removed.push(line.slice(1));
    }
  }
  return [...files.values()];
};

const moduleOf = (path) => path.replace(/^convex\//, "").replace(/\.ts$/, "");

const exportedFunctions = (lines) => new Set(lines.map((line) => line.match(PUBLIC_BUILDER)?.[1]).filter(Boolean));

const literalsIn = (lines) => new Set(lines.flatMap((line) => [...line.matchAll(LITERAL)].map((m) => m[1])));

const occurrences = (lines) => {
  const counts = new Map();
  for (const line of lines) for (const match of line.matchAll(LITERAL)) counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
  return counts;
};

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const callsFunction = (line, module, name) =>
  new RegExp(`\\bapi\\.${escapeRegExp(module.replace(/\//g, "."))}\\.${escapeRegExp(name)}\\b`).test(line) ||
  line.includes(`"${module}:${name}"`) ||
  line.includes(`'${module}:${name}'`);

const mentionsValue = (line, value) => [`"${value}"`, `'${value}'`, `\`${value}\``].some((quoted) => line.includes(quoted));

export const backendFirstFindings = (files) => {
  const convex = files.filter((f) => isConvexSource(f.path));
  const client = files.filter((f) => isClientSource(f.path));
  const clientUsing = (matches) => client.filter((c) => c.added.some(matches)).map((c) => c.path);
  const removedFunctions = new Set(convex.flatMap((f) => [...exportedFunctions(f.removed)].map((name) => `${moduleOf(f.path)}:${name}`)));
  const findings = [];
  for (const file of convex) {
    const module = moduleOf(file.path);
    for (const name of exportedFunctions(file.added)) {
      if (removedFunctions.has(`${module}:${name}`)) continue;
      const usedIn = clientUsing((line) => callsFunction(line, module, name));
      if (usedIn.length > 0) findings.push({ kind: "function", name, module, file: file.path, usedIn });
    }
  }
  const removedCount = occurrences(convex.flatMap((f) => f.removed));
  const addedCount = occurrences(convex.filter((f) => !f.created).flatMap((f) => f.added));
  for (const [value, added] of addedCount) {
    if (added <= (removedCount.get(value) ?? 0)) continue;
    const surplus = (f) => (occurrences(f.added).get(value) ?? 0) - (occurrences(f.removed).get(value) ?? 0);
    const file = convex.filter((f) => !f.created && surplus(f) > 0).sort((x, y) => surplus(y) - surplus(x))[0];
    const usedIn = clientUsing((line) => mentionsValue(line, value));
    if (file && usedIn.length > 0) findings.push({ kind: "value", value, file: file.path, usedIn });
  }
  return findings;
};

export const describeFinding = (finding) =>
  finding.kind === "function"
    ? `new function api.${finding.module.replace(/\//g, ".")}.${finding.name} (${finding.file}) is already called by ${finding.usedIn.join(", ")}`
    : `new value "${finding.value}" (${finding.file}) is already used by ${finding.usedIn.join(", ")}`;
