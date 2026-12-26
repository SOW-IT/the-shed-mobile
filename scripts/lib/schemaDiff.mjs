// Which screens a change to convex/schema.ts can reach. The schema is core, so one new optional field used to open every
// screen and run every web check: it was in 10 of the 75 PRs merged before 25 Dec 2026. A change that only adds (a table,
// an optional field, a union member, an index) leaves every stored row and every query as they were, so only the code that
// uses the changed tables can behave differently. Those files stand in for the schema in the plan. Anything else about the
// change, or a table whose users can't be told, keeps the schema core and runs everything.
//
// It is judged by the two schemas as they load, not by the diff's lines: a validator imported from another file counts too.
// No packages: the plan jobs run before `npm ci`, so Convex's own builders are stand-ins that write down what they're given.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

export const SCHEMA_FILE = "convex/schema.ts";
const TEST = /\.test\.[cm]?[jt]sx?$/;

/** Stand-ins for the packages the schema imports. One it starts importing later fails to load, and everything runs. */
const PACKAGES = {
  // Reading something of a validator that these don't have throws, where undefined would compare the same on both sides.
  "convex/values": `
    const strict = (value) => new Proxy(value, {
      get(target, key) {
        if (typeof key === "string" && key !== "toJSON" && !Object.hasOwn(target, key)) throw new TypeError("no stand-in for a validator's " + key);
        return target[key];
      },
    });
    const kind = (name) => (...args) => strict({ kind: name, args });
    const object = (fields) => strict({ kind: "object", fields });
    const union = (...members) => strict({ kind: "union", members });
    const optional = (value) => strict({ kind: "optional", value });
    const array = (element) => strict({ kind: "array", element });
    const record = (key, value) => strict({ kind: "record", key, value });
    const simple = ["any", "boolean", "bytes", "float64", "id", "int64", "literal", "null", "number", "string"];
    export const v = { object, union, optional, array, record, ...Object.fromEntries(simple.map((name) => [name, kind(name)])) };`,
  "convex/server": `
    export const defineTable = (document) => {
      const table = { document: typeof document.kind === "string" ? document : { kind: "object", fields: document }, indexes: {} };
      const add = (type) => (name, config) => {
        table.indexes[name] = { type, config };
        return built;
      };
      const built = { table, index: add("index"), searchIndex: add("search"), vectorIndex: add("vector") };
      return built;
    };
    export const defineSchema = (tables, options = {}) => ({
      options,
      // The tables written before ...authTables, which its own would replace. Null without it.
      beforeAuth: "...authTables" in tables ? Object.keys(tables).slice(0, Object.keys(tables).indexOf("...authTables")) : null,
      tables: Object.fromEntries(Object.entries(tables).filter(([name]) => name !== "...authTables").map(([name, { table }]) => [name, table])),
    });`,
  // Its tables change with the package, and package-lock.json is core. One marker stands for them all, so that they are
  // there, and where, can be compared.
  "@convex-dev/auth/server": 'export const authTables = { "...authTables": {} };',
};

/** The only two lines that may name authTables, once each: anything else done with it, the marker can't show. */
const AUTH_LINES = ['import { authTables } from "@convex-dev/auth/server";', "...authTables,"];
const namesAuthOnce = (text) => {
  const lines = text.split("\n").filter((line) => line.includes("authTables")).map((line) => line.trim());
  return lines.every((line) => AUTH_LINES.includes(line)) && new Set(lines).size === lines.length;
};
const readsAuthPlainly = (sources) =>
  Object.entries(sources).every(([path, text]) => TEST.test(path) || !text.includes("authTables") ||
    (path === SCHEMA_FILE && namesAuthOnce(text)));

/** Throws on a value JSON would drop or alter (a function, a RegExp, undefined): two of those can't be compared. */
const assertPlain = (value, where) => {
  if (value === null || typeof value === "string" || typeof value === "boolean" || Number.isFinite(value)) return;
  const plain = Array.isArray(value) || (typeof value === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(value)));
  if (!plain) throw new TypeError(`Error: ${where} can't be compared`);
  for (const [key, inner] of Object.entries(value)) assertPlain(inner, `${where}.${key}`);
};

/**
 * Whether everything `was` accepts, `is` accepts too, with nothing new required: fields added are optional, and unions
 * only gain members.
 */
const widens = (was, is) => {
  if (isDeepStrictEqual(was, is)) return true;
  if (is.kind === "union") {
    const before = was.kind === "union" ? was.members : [was];
    return before.every((member) => is.members.some((other) => widens(member, other)));
  }
  if (was.kind !== is.kind) return false;
  if (was.kind === "optional") return widens(was.value, is.value);
  if (was.kind === "array") return widens(was.element, is.element);
  if (was.kind === "record") return widens(was.key, is.key) && widens(was.value, is.value);
  if (was.kind === "object") {
    return (
      Object.keys(was.fields).every((name) => Object.hasOwn(is.fields, name) && widens(was.fields[name], is.fields[name])) &&
      Object.keys(is.fields).every((name) => Object.hasOwn(was.fields, name) || is.fields[name].kind === "optional")
    );
  }
  return false;
};

/**
 * The tables a change from the schema `base` to `head` adds to, or why it does more than add. `indexed` are the ones
 * that only gained an index: Convex never picks an index by itself, so only code that names the new one can differ.
 * @param {{ tables: Record<string, { document: object, indexes: object }>, options: object, others: object, beforeAuth: string[] | null }} base
 * @returns {{ tables: string[], indexed: string[], why: null } | { tables: null, indexed: null, why: string }}
 */
export const schemaAdditions = (base, head) => {
  const no = (why) => ({ tables: null, indexed: null, why });
  if (!isDeepStrictEqual(base.options, head.options)) return no("the schema's options changed");
  if (!isDeepStrictEqual(base.others, head.others)) return no("something else convex/schema.ts exports changed");
  if (!isDeepStrictEqual(base.beforeAuth, head.beforeAuth)) return no("...authTables was added, removed or moved");
  const tables = [];
  const indexed = [];
  for (const [name, was] of Object.entries(base.tables)) {
    const is = head.tables[name];
    if (!Object.hasOwn(head.tables, name)) return no(`table ${name} is gone`);
    if (isDeepStrictEqual(was, is)) continue;
    if (!widens(was.document, is.document)) return no(`table ${name} changed by more than an addition`);
    const index = Object.keys(was.indexes).find((key) => !isDeepStrictEqual(was.indexes[key], is.indexes[key]));
    if (index) return no(`index ${name}.${index} changed or is gone`);
    (isDeepStrictEqual(was.document, is.document) ? indexed : tables).push(name);
  }
  return { tables: [...tables, ...Object.keys(head.tables).filter((name) => !Object.hasOwn(base.tables, name))], indexed, why: null };
};

/**
 * The Convex files that name a table: in quotes (`db.query("x")`, `Id<"x">`) or as `tables.x`. convex/schema.ts itself,
 * tests and the generated files are left out.
 * @param {string} table
 * @param {Record<string, string>} sources file path to its text
 */
export const tableUsers = (table, sources) => {
  const named = new RegExp(`["'\`]${table}["'\`]|\\btables\\.${table}\\b`);
  return Object.keys(sources).filter((file) => file !== SCHEMA_FILE && !file.startsWith("convex/_generated/") && !TEST.test(file) && named.test(sources[file])).sort();
};

/**
 * The files that stand in for the schema: every user of a table that gained a field or is new, and, of a table that only
 * gained an index, the users this diff changes. A table that leaves none can't be traced to a screen.
 * @param {{ tables: string[], indexed: string[] }} added
 * @param {{ sources: Record<string, string>, changed: string[], opensScreens: (file: string) => boolean }} input
 * @returns {{ files: string[], why: null } | { files: null, why: string }}
 */
export const standIns = ({ tables, indexed }, { sources, changed, opensScreens }) => {
  const files = new Set();
  for (const table of [...tables, ...indexed]) {
    const users = tableUsers(table, sources).filter((file) => opensScreens(file) && (tables.includes(table) || changed.includes(file)));
    if (users.length === 0) return { files: null, why: indexed.includes(table) ? `nothing in the diff uses table ${table}, which gained an index` : `no file that opens a screen names table ${table}` };
    for (const file of users) files.add(file);
  }
  return { files: [...files].sort(), why: null };
};

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });

/** The text of every .ts file under convex/ and shared/ at `ref`. */
const sourcesAt = (ref) => {
  const paths = git("ls-tree", "-r", "--name-only", ref, "--", "convex", "shared").split("\n").filter((path) => path.endsWith(".ts"));
  const blobs = execFileSync("git", ["cat-file", "--batch"], { input: paths.map((path) => `${ref}:${path}\n`).join(""), maxBuffer: 1 << 28, stdio: ["pipe", "pipe", "pipe"] });
  const sources = {};
  let at = 0;
  for (const path of paths) {
    const end = blobs.indexOf(10, at);
    const size = Number(blobs.toString("utf8", at, end).split(" ")[2]);
    if (!Number.isInteger(size)) throw new Error(`git could not read ${path} at ${ref}`);
    sources[path] = blobs.toString("utf8", end + 1, end + 1 + size);
    at = end + 1 + size + 1;
  }
  return sources;
};

/** What a schema module loads as: its tables and options, and whatever else it exports. */
const loadSchema = async (file) => {
  const { default: schema, ...others } = await import(file);
  const loaded = { ...schema, others: { ...others } };
  assertPlain(loaded, SCHEMA_FILE);
  return loaded;
};

/** The schema in `sources`, loaded in a process of its own: the import hooks it needs stay out of this one. */
const schemaIn = (sources, dir) => {
  for (const [path, text] of Object.entries(sources)) {
    if (TEST.test(path)) continue;
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const out = execFileSync(process.execPath, ["--no-warnings", fileURLToPath(import.meta.url), "--load", join(dir, SCHEMA_FILE)], { encoding: "utf8", timeout: 30_000, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
  return JSON.parse(out);
};

/**
 * What a change to the schema between two commits reaches.
 * @param {string} baseRef
 * @param {{ headRef?: string, changed: string[], opensScreens: (file: string) => boolean }} input changed: the diff's files; opensScreens: whether the feature map gives a file screens or checks
 * @returns {{ files: string[], tables: string[], why: null } | { files: null, tables: null, why: string }}
 *   files: what stands in for the schema (none, with no tables, when the schema loads the same); why: it stays core
 */
export const schemaReach = (baseRef, { headRef = "HEAD", changed, opensScreens }) => {
  const no = (why) => ({ files: null, tables: null, why });
  let dir = null;
  try {
    dir = mkdtempSync(join(tmpdir(), "schema-diff-"));
    const [base, head] = [sourcesAt(baseRef), sourcesAt(headRef)];
    if (![base, head].every(readsAuthPlainly)) return no("authTables is used in a way that can't be compared");
    const added = schemaAdditions(schemaIn(base, join(dir, "base")), schemaIn(head, join(dir, "head")));
    if (added.why) return no(added.why);
    const { files, why } = standIns(added, { sources: head, changed, opensScreens });
    return why ? no(why) : { files, tables: [...added.tables, ...added.indexed], why: null };
  } catch (error) {
    const said = String(error?.stderr || error?.message || error).split("\n").find((line) => /Error/.test(line)) ?? "no reason given";
    return no(`the two schemas could not be compared (${said.trim().slice(0, 200)})`);
  } finally {
    try {
      if (dir) rmSync(dir, { recursive: true, force: true });
    } catch {
      // A folder left behind on the runner changes no plan.
    }
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "--load") {
  // Here and not at the top, so on a Node without them (before 22.15) this process fails and everything runs.
  const { registerHooks, stripTypeScriptTypes } = await import("node:module");
  registerHooks({
    resolve: (specifier, context, next) =>
      PACKAGES[specifier] ? { url: `stand-in:${specifier}`, shortCircuit: true }
      : /^\.{1,2}\//.test(specifier) && !specifier.endsWith(".ts") ? next(`${specifier}.ts`, context)
      : next(specifier, context),
    load: (url, context, next) => {
      if (url.startsWith("stand-in:")) return { format: "module", source: PACKAGES[url.slice("stand-in:".length)], shortCircuit: true };
      if (!url.endsWith(".ts")) return next(url, context);
      return { format: "module", source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), "utf8")), shortCircuit: true };
    },
  });
  process.stdout.write(JSON.stringify(await loadSchema(process.argv[3])));
}
