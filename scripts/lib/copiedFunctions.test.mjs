import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { copiedFunctions, sourcesOf } from "./copiedFunctions.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

const trackedCode = (folders) =>
  execFileSync("git", ["ls-files", ...folders], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter((file) => /\.(tsx?|mjs)$/.test(file) && !/\.test\.|_generated/.test(file))
    .map((file) => join(ROOT, file));

const describeCopies = (groups) => groups.map(({ name, lines, at }) => `${name} (${lines} lines): ${at.join(", ")}`).join("\n");

describe("copiedFunctions", () => {
  const read = "const read = (name) => {\n  const at = find(name);\n  return at;\n};";

  test("finds the same function in two files, however it is spaced or commented", () => {
    const spaced = "const read = (name) => {\n  // why\n  const at = find(\n    name,\n  );\n  return at;\n};";
    expect(copiedFunctions([{ name: "a.mjs", text: read }, { name: "b.mjs", text: `\n${spaced}` }], 4)).toMatchObject([{ name: "read", at: ["a.mjs:1", "b.mjs:2"] }]);
  });

  const groupsOf = (...bodies) => copiedFunctions(bodies.map((body, index) => ({ name: `${index}.tsx`, text: `const make = (name) => {\n  ${body}\n};` })), 3);

  test("sees past a comment, spacing and a spare comma after a template or in JSX", () => {
    expect(groupsOf("const at = `--${name}`;\n  return at;", "const at = `--${name}`;\n  // why\n    return at;")).toHaveLength(1);
    expect(groupsOf("return (\n<A>\n<B b={[1, 2]} />\n</A>);", "return (\n    <A>\n      <B b={[1, 2,]} />\n    </A>\n  );")).toHaveLength(1);
  });

  test.each([
    ["a gap in an array", "return [,];", "return [];"],
    ["a comma in a string", 'return " , )";', 'return " )";'],
    ["the words of a template", "return `${name} a`;", "return `${name}  a`;"],
    ["the words between tags", "return <A>one {name}</A>;", "return <A>one{name}</A>;"],
  ])("tells apart %s", (_, one, other) => {
    expect(groupsOf(one, other)).toEqual([]);
    expect(groupsOf(one, one)).toHaveLength(1);
  });

  test("leaves out functions that differ, and ones under the least length", () => {
    expect(copiedFunctions([{ name: "a.mjs", text: read }, { name: "b.mjs", text: read.replace("at;", "null;") }], 4)).toEqual([]);
    expect(copiedFunctions([{ name: "a.mjs", text: read }, { name: "b.mjs", text: read }], 5)).toEqual([]);
  });
});

describe("a function is written once", () => {
  test.each([
    ["the app and the backend", ["src", "shared", "convex", "plains-server"], 21],
    ["the web checks", ["scripts/verify/checks"], 447],
  ])("%s", (_, folders, most) => {
    const groups = copiedFunctions(sourcesOf(trackedCode(folders), ROOT));
    const copies = groups.reduce((sum, { at }) => sum + at.length - 1, 0);
    expect(copies, `Copied functions: import one instead.\n${describeCopies(groups)}`).toBeLessThanOrEqual(most);
  });
});
