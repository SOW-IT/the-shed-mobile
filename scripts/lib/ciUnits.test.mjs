// A pull request runs only the tests it can change: one left out by mistake would be missed until main.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { BACKEND_TEST_HELPERS, lintCommands, planUnits, READS_FILES, unitCommands } from "./ciUnits.mjs";

const files = (...paths) => execFileSync("git", ["ls-files", ...paths], { encoding: "utf8" }).split("\n").filter(Boolean);
const read = (file) => readFileSync(file, "utf8");
const isTest = (file) => /\.test\.[a-z]+$/.test(file);

describe("what a change can reach", () => {
  test("a screen, a script, a picture or a note leaves convex/ and shared/ alone", () => {
    expect(planUnits(["src/app/index.tsx", "scripts/verify.mjs", "assets/a.png", "changelog.d/a.md", "README.md"])).toEqual({ all: false, backend: false });
  });

  test("convex/ and shared/ don't", () => {
    expect(planUnits(["src/app/index.tsx", "convex/world.ts"])).toEqual({ all: false, backend: true });
    expect(planUnits(["shared/games.ts"])).toEqual({ all: false, backend: true });
    expect(planUnits([BACKEND_TEST_HELPERS[0]])).toEqual({ all: false, backend: true });
  });

  test("a config, the lockfile, or a folder nobody has thought about runs everything, and so does main", () => {
    for (const file of ["package-lock.json", "vitest.config.ts", "tsconfig.json", "eslint.config.js", "public/.well-known/assetlinks.json", "new-folder/a.ts"]) {
      expect(planUnits(["src/app/index.tsx", file]), file).toEqual({ all: true, backend: true });
    }
    expect(planUnits(null)).toEqual({ all: true, backend: true });
    expect(planUnits([])).toEqual({ all: true, backend: true });
  });
});

describe("the commands", () => {
  const readers = ["convex/a.test.ts", "src/b.test.ts"];

  test("everything: all but what the coverage step runs", () => {
    expect(unitCommands({ all: true, backend: true }, readers, "")).toEqual([["vitest", "run", "--tagsFilter=!simulation", "--exclude", "convex/**", "--exclude", "shared/**"]]);
    expect(lintCommands({ backend: true }).map((args) => args.join(" "))).toEqual([
      "eslint src --max-warnings 0 --concurrency off",
      "eslint . --max-warnings 0 --concurrency off --ignore-pattern src/**",
    ]);
  });

  test("a change to the backend: the scripts' tests, those that read files, and those it can reach in src/", () => {
    expect(unitCommands({ all: false, backend: true }, readers, "HEAD^1")).toEqual([
      ["vitest", "run", "--tagsFilter=!simulation", "scripts/", "src/b.test.ts"],
      ["vitest", "run", "--tagsFilter=!simulation", "--changed=HEAD^1", "--exclude", "scripts/**", "--exclude", "convex/**", "--exclude", "shared/**"],
    ]);
  });

  test("any other change: those in convex/ and shared/ too, as the coverage step doesn't run", () => {
    expect(unitCommands({ all: false, backend: false }, readers, "HEAD^1")).toEqual([
      ["vitest", "run", "--tagsFilter=!simulation", "scripts/", "convex/a.test.ts", "src/b.test.ts"],
      ["vitest", "run", "--tagsFilter=!simulation", "--changed=HEAD^1", "--exclude", "scripts/**"],
    ]);
    expect(lintCommands({ backend: false }).map((args) => args.join(" "))).toEqual([
      "eslint src --max-warnings 0 --concurrency off",
      "eslint . --max-warnings 0 --concurrency off --ignore-pattern src/** --ignore-pattern convex/** --ignore-pattern shared/**",
    ]);
  });
});

describe("tests tagged as simulations", () => {
  const vitestTags = (text) => [...text.matchAll(/(?:\/\/|\*)\s*@module-tag\s+([\w\-/]+)\b/g)].map(([, tag]) => tag);

  test("every file Vitest tags, even by a string that looks like a tag, is one the simulated games step runs", () => {
    const tag = ["//", "@module-tag", "simulation"].join(" ");
    expect(vitestTags(`expect(ci).toContain("${tag}");`)).toEqual(["simulation"]);
    const [, pattern] = read(".github/workflows/ci.yml").match(/grep -rlE --include='\*\.test\.\*' '(.+)' [a-z ]+\)"/);
    const tagged = files("*.test.*").filter((file) => vitestTags(read(file)).includes("simulation"));
    expect(tagged.length).toBeGreaterThan(5);
    expect(tagged.filter((file) => !new RegExp(pattern, "m").test(read(file)))).toEqual([]);
  });
});

describe("the repo keeps to what the plan assumes", () => {
  const code = files("convex", "shared", "src").filter((file) => /\.(tsx?|m?js)$/.test(file) && !file.includes("_generated/"));

  test("only test files read files, so a test that does says so itself", () => {
    expect(code.filter((file) => !isTest(file) && READS_FILES.test(read(file)))).toEqual([]);
    // A helper in scripts/ that a test elsewhere imports would hide it.
    const helpers = code.filter(isTest).flatMap((file) => [...read(file).matchAll(/from "(?:\.\.\/)+(scripts\/[^"]+)"/g)].map((match) => match[1]));
    expect(helpers.length).toBeGreaterThan(0);
    expect(helpers.filter((file) => READS_FILES.test(read(file)) || /^import /m.test(read(file)))).toEqual([]);
  });

  test("a test that loads the code requiring pictures always runs: one deleted fails it, and nothing else in this job", () => {
    const pictures = code.filter((file) => isTest(file) && read(file).includes("require.extensions"));
    expect(pictures).toContain("src/world/plains/plainsArt.test.ts");
    expect(pictures.filter((file) => !READS_FILES.test(read(file)))).toEqual([]);
  });

  test("the files in src/ that tests in convex/ and shared/ import are the listed ones", () => {
    const imported = code
      .filter((file) => /^(convex|shared)\//.test(file) && isTest(file))
      .flatMap((file) => [...read(file).matchAll(/"(?:@\/|(?:\.\.\/)+src\/)([^"]+)"/g)].map((match) => `src/${match[1]}`));
    expect([...new Set(imported)].sort()).toEqual(BACKEND_TEST_HELPERS.map((file) => file.replace(/\.ts$/, "")));
  });

  test("no code in convex/ or shared/ imports from outside them", () => {
    const outside = /(?:from|import\()\s*"(?:@\/|(?:\.\.\/)+(?:src|scripts|assets|plains-server)\/)/;
    expect(code.filter((file) => /^(convex|shared)\//.test(file) && !isTest(file) && outside.test(read(file)))).toEqual([]);
  });
});
