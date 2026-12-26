import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { schemaAdditions, schemaReach, standIns, tableUsers } from "./schemaDiff.mjs";
import { classify, deletedUnmapped, planVerification, readFeatureMap, SWEEP_TOOLING } from "./verifyPlan.mjs";
import { VERIFY_TOOLING } from "./verifyCi.mjs";

const string = { kind: "string", args: [] };
const number = { kind: "number", args: [] };
const literal = (value) => ({ kind: "literal", args: [value] });
const optional = (value) => ({ kind: "optional", value });
const union = (...members) => ({ kind: "union", members });
const object = (fields) => ({ kind: "object", fields });
const index = (...fields) => ({ type: "index", config: fields });
const table = (fields, indexes = {}) => ({ document: object(fields), indexes });
const schema = (tables, rest = {}) => ({ tables, options: {}, others: {}, beforeAuth: [], ...rest });

const cats = { name: string, mood: union(literal("calm"), literal("cross")) };
const base = schema({ cats: table(cats, { by_name: index("name") }), dogs: table({ name: string }) });
const withCats = (fields, indexes = { by_name: index("name") }) => schema({ ...base.tables, cats: table(fields, indexes) });

describe("schemaAdditions", () => {
  test.each([
    ["nothing", base, [], []],
    ["a table", schema({ ...base.tables, birds: table({ name: string }) }), ["birds"], []],
    ["an optional field", withCats({ ...cats, age: optional(number) }), ["cats"], []],
    ["a union member", withCats({ ...cats, mood: union(literal("asleep"), literal("cross"), literal("calm")) }), ["cats"], []],
    ["an index", withCats(cats, { by_name: index("name"), by_mood: index("mood") }), [], ["cats"]],
  ])("adds %s", (_, head, tables, indexed) => {
    expect(schemaAdditions(base, head)).toEqual({ tables, indexed, why: null });
  });

  test.each([
    ["a table that is gone", schema({ dogs: base.tables.dogs }), "table cats is gone"],
    ["a required field", withCats({ ...cats, age: number }), "table cats changed by more than an addition"],
    ["a field that is gone", withCats({ name: string }), "table cats changed by more than an addition"],
    ["a field of another type", withCats({ ...cats, name: number }), "table cats changed by more than an addition"],
    ["a field that became optional", withCats({ ...cats, name: optional(string) }), "table cats changed by more than an addition"],
    ["a union member that is gone", withCats({ ...cats, mood: union(literal("calm")) }), "table cats changed by more than an addition"],
    ["an index that is gone", withCats(cats, {}), "index cats.by_name changed or is gone"],
    ["an index over other fields", withCats(cats, { by_name: index("name", "mood") }), "index cats.by_name changed or is gone"],
    ["a required field named like one every object has", withCats({ ...cats, toString: number }), "table cats changed by more than an addition"],
    ["auth tables that are gone", schema(base.tables, { beforeAuth: null }), "...authTables was added, removed or moved"],
    ["auth tables that moved", schema(base.tables, { beforeAuth: ["cats"] }), "...authTables was added, removed or moved"],
    ["an option", schema(base.tables, { options: { schemaValidation: false } }), "the schema's options changed"],
    ["another export", schema(base.tables, { others: { approvalStatus: string } }), "something else convex/schema.ts exports changed"],
  ])("refuses %s", (_, head, why) => {
    expect(schemaAdditions(base, head)).toEqual({ tables: null, indexed: null, why });
  });

  test("a new table named like something every object has is new", () => {
    expect(schemaAdditions(base, schema({ ...base.tables, valueOf: table({ name: string }) })).tables).toEqual(["valueOf"]);
  });

  test("looks inside nested objects and arrays", () => {
    const toys = (fields) => withCats({ ...cats, toys: { kind: "array", element: object(fields) } });
    expect(schemaAdditions(toys({ name: string }), toys({ name: string, squeaks: optional(number) })).tables).toEqual(["cats"]);
    expect(schemaAdditions(toys({ name: string }), toys({ name: string, squeaks: number })).why).toMatch(/more than an addition/);
  });
});

describe("what stands in for the schema", () => {
  const sources = {
    "convex/schema.ts": 'cats: defineTable({}), owner: v.id("cats")',
    "convex/_generated/dataModel.d.ts": '"cats"',
    "convex/cats.test.ts": 'ctx.db.query("cats")',
    "convex/cats.ts": 'ctx.db.query("cats")',
    "convex/catsData.ts": 'type Cat = Doc<"cats">;',
    "convex/vets.ts": "schema.tables.cats.validator",
    "convex/cleanup.ts": 'ctx.db.query("cats"); ctx.db.query("crumbs")',
    "convex/dogs.ts": 'ctx.db.query("dogs"); "catsAndDogs"',
  };
  const opensScreens = (file) => file !== "convex/cleanup.ts";
  const files = (added, changed = []) => standIns({ tables: [], indexed: [], ...added }, { sources, changed, opensScreens });

  test("every file that names the table, but not the schema, tests or generated files", () => {
    expect(tableUsers("cats", sources)).toEqual(["convex/cats.ts", "convex/catsData.ts", "convex/cleanup.ts", "convex/vets.ts"]);
    expect(files({ tables: ["cats"] }).files).toEqual(["convex/cats.ts", "convex/catsData.ts", "convex/vets.ts"]);
  });

  test("a table no screen's file names keeps the schema core, whatever the other tables have", () => {
    expect(files({ tables: ["cats", "birds"] })).toEqual({ files: null, why: "no file that opens a screen names table birds" });
    expect(files({ tables: ["crumbs"] }).files).toBeNull();
  });

  test("an index reaches only the users that changed with it, and none is not traced", () => {
    expect(files({ indexed: ["cats"] }, ["convex/cats.ts", "convex/dogs.ts"]).files).toEqual(["convex/cats.ts"]);
    expect(files({ indexed: ["cats"] }, ["convex/dogs.ts"])).toEqual({ files: null, why: "nothing in the diff uses table cats, which gained an index" });
  });
});

describe("this repository's schema", () => {
  test("loads with the stand-ins, and finds every table it defines", () => {
    const file = new URL("../../convex/schema.ts", import.meta.url).pathname;
    const loaded = JSON.parse(execFileSync(process.execPath, ["--no-warnings", new URL("./schemaDiff.mjs", import.meta.url).pathname, "--load", file], { encoding: "utf8" }));
    const written = [...readFileSync(file, "utf8").matchAll(/^ {2}(\w+): defineTable\(/gm)].map((match) => match[1]);
    expect(written.length).toBeGreaterThan(50);
    expect(Object.keys(loaded.tables).sort()).toEqual(written.sort());
    // A table with a field called `kind` is still an object of fields.
    expect(Object.values(loaded.tables).filter(({ document }) => !document.fields && !document.members)).toEqual([]);
  });

  test("against itself it reaches nothing, and against a commit that isn't there it stays core", () => {
    const map = readFeatureMap();
    const input = { changed: [], opensScreens: (file) => classify(file, map).kind !== "static" };
    expect(schemaReach("HEAD", input)).toEqual({ files: [], tables: [], why: null });
    expect(schemaReach("no-such-commit", input).why).toMatch(/could not be compared/);
  });

  test("a change to how this is judged runs everything", () => {
    expect(SWEEP_TOOLING).toContain("scripts/lib/schemaDiff.mjs");
    expect(VERIFY_TOOLING).toContain("scripts/lib/schemaDiff.mjs");
  });
});

describe("changedAgainst, between two commits", () => {
  test("a deleted file no rule matches is left out, but a Convex one runs everything", () => {
    const repo = mkdtempSync(join(tmpdir(), "changed-against-"));
    try {
      const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: repo, encoding: "utf8" }).trim();
      git("init", "-q");
      for (const folder of ["convex", "src"]) mkdirSync(join(repo, folder));
      for (const file of ["convex/gone.ts", "src/gone.ts", "src/cats.ts"]) writeFileSync(join(repo, file), "1");
      git("add", ".");
      git("commit", "-q", "-m", "x");
      const base = git("rev-parse", "HEAD");
      git("rm", "-q", "convex/gone.ts", "src/gone.ts");
      git("commit", "-q", "-m", "y");
      const code = `import { changedAgainst } from ${JSON.stringify(new URL("./diffFiles.mjs", import.meta.url).href)};
        const [base, map] = JSON.parse(process.argv[1]);
        console.log(JSON.stringify(changedAgainst(base, map)));`;
      const map = { static: [], core: ["src/theme.ts"], smoke: ["/"], fullOnlyRoutes: [], areas: { cats: { files: ["src/cats.ts"], routes: ["/cats"] } } };
      const result = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", code, JSON.stringify([base, map])], { cwd: repo, encoding: "utf8" }));
      expect(result.files).toEqual(["convex/gone.ts"]);
      expect(planVerification({ changed: result.files, map: result.map })).toMatchObject({ tier: "full", reasons: ["core: convex/gone.ts"] });
      // One that still has a rule is planned by it.
      expect(deletedUnmapped(["src/cats.ts", "src/gone.ts", "convex/gone.ts", "convex/gone.json"], map)).toEqual({ left: ["src/gone.ts", "convex/gone.json"], convex: ["convex/gone.ts"] });
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe("planFiles, between two commits", () => {
  const SCHEMA = `import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  ...authTables,
  users: defineTable({ email: v.string() }),
  cats: defineTable({ name: v.string() }).index("by_name", ["name"]),
});
`;
  const map = { static: [], core: ["convex/schema.ts", "convex/auth.ts"], areas: { cats: { files: ["convex/cats.ts"], routes: ["/cats"] } } };
  const everything = ["convex/schema.ts", "README.md"];
  let repo;
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: repo, encoding: "utf8" }).trim();
  const commit = (schemaText) => {
    writeFileSync(join(repo, "convex/schema.ts"), schemaText);
    git("add", ".");
    git("commit", "-q", "--allow-empty", "-m", "x");
    return git("rev-parse", "HEAD");
  };
  let baseCommit;
  beforeAll(() => {
    repo = mkdtempSync(join(tmpdir(), "plan-files-"));
    git("init", "-q");
    mkdirSync(join(repo, "convex"));
    writeFileSync(join(repo, "convex/cats.ts"), 'export const all = (ctx) => ctx.db.query("cats");');
    writeFileSync(join(repo, "convex/tables.ts"), 'import { defineTable } from "convex/server";\nexport const moreTables = { birds: defineTable({}) };');
    baseCommit = commit(SCHEMA);
  });
  afterAll(() => rmSync(repo, { recursive: true, force: true }));

  // In a process of its own, as planFiles asks git about the folder it runs in.
  const code = `import { planFiles } from ${JSON.stringify(new URL("./diffFiles.mjs", import.meta.url).href)};
    const [base, head, files, map] = JSON.parse(process.argv[1]);
    console.log(JSON.stringify(planFiles(base, files, map, head)));`;
  const planned = async (text) => {
    const input = JSON.stringify([baseCommit, commit(text), everything, map]);
    return JSON.parse((await promisify(execFile)(process.execPath, ["--input-type=module", "-e", code, input], { cwd: repo })).stdout);
  };
  const edited = (...edits) => edits.reduce((text, [from, to]) => {
    expect(text).toContain(from);
    return text.replace(from, () => to);
  }, SCHEMA);
  const addsAge = ["name: v.string()", "name: v.string(), age: v.optional(v.number())"];
  const withoutAuth = ["  ...authTables,\n", ""];
  const withAuthLast = [/* the end of the last table */ '["name"]),\n', '["name"]),\n  ...authTables,\n'];

  test("an addition is planned by the files that use its table", async () => {
    expect(await planned(edited(addsAge))).toEqual({ files: ["README.md", "convex/cats.ts"], note: expect.stringContaining("only adds to cats") });
  });

  test.each([
    ["the auth tables removed", [withoutAuth], /authTables was added, removed or moved/],
    ["the auth tables moved", [withoutAuth, withAuthLast], /authTables was added, removed or moved/],
    ["the auth tables removed beside an addition", [withoutAuth, addsAge], /authTables was added, removed or moved/],
    ["the auth tables moved beside an addition", [withoutAuth, withAuthLast, addsAge], /authTables was added, removed or moved/],
    ["the auth tables spread twice beside an addition", [withAuthLast, addsAge], /authTables is used in a way that can't be compared/],
    ["another spread in their place", [["...authTables", "...moreTables"], ['import { v }', 'import { moreTables } from "./tables";\nimport { v }']], /authTables was added, removed or moved/],
    ["a spread from the package that has no stand-in", [["...authTables", "...otherTables"], ["{ authTables }", "{ otherTables }"]], /could not be compared/],
    ["only some of the auth tables", [["...authTables", '...Object.fromEntries(Object.entries(authTables).filter(([name]) => name !== "users"))'], addsAge], /can't be compared/],
    ["a comment", [["  users:", "  // Everyone.\n  users:"]], /its text changed and its tables did not/],
    ["a function it exports", [["export default", "export const label = () => 1;\nexport default"], addsAge], /can't be compared/],
    ["a validator read in a way the stand-ins don't know", [["v.string()", 'v[v.string().isOptional ? "number" : "string"]()'], addsAge], /could not be compared/],
    ["a table that is gone", [['  cats: defineTable({ name: v.string() }).index("by_name", ["name"]),\n', ""]], /table cats is gone/],
  ])("%s: everything runs", async (_, edits, why) => {
    const plan = await planned(edited(...edits));
    expect(plan.files).toEqual(everything);
    expect(plan.note).toMatch(why);
  });
});
