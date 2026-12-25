import { describe, expect, test } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { schemaAdditions, schemaReach, standIns, tableUsers } from "./schemaDiff.mjs";
import { classify, readFeatureMap, SWEEP_TOOLING } from "./verifyPlan.mjs";
import { VERIFY_TOOLING } from "./verifyCi.mjs";

const string = { kind: "string", args: [] };
const number = { kind: "number", args: [] };
const literal = (value) => ({ kind: "literal", args: [value] });
const optional = (value) => ({ kind: "optional", value });
const union = (...members) => ({ kind: "union", members });
const object = (fields) => ({ kind: "object", fields });
const index = (...fields) => ({ type: "index", config: fields });
const table = (fields, indexes = {}) => ({ document: object(fields), indexes });
const schema = (tables, rest = {}) => ({ tables, options: {}, others: {}, ...rest });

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
    ["an option", schema(base.tables, { options: { schemaValidation: false } }), "the schema's options changed"],
    ["another export", schema(base.tables, { others: { approvalStatus: string } }), "something else convex/schema.ts exports changed"],
  ])("refuses %s", (_, head, why) => {
    expect(schemaAdditions(base, head)).toEqual({ tables: null, indexed: null, why });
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
