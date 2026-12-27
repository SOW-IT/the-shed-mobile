import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";
import { afterAll, describe, expect, test } from "vitest";
import { blockedWorkletCalls } from "./workletCalls.mjs";

const dir = mkdtempSync(join(tmpdir(), "worklet-calls-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const OPTIONS = { noEmit: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022 };
const check = (sources) => {
  const files = Object.entries(sources).map(([name, text]) => {
    writeFileSync(join(dir, name), text);
    return join(dir, name);
  });
  return blockedWorkletCalls({ files: [files[0]], options: OPTIONS, root: dir });
};

const RULES = 'export const tilts = (gait: string) => gait === "tumble";\n';

describe("blockedWorkletCalls", () => {
  test("a worklet that calls a plain function from another file is found", () => {
    const pose = 'import { tilts } from "./rules";\nexport const pose = (gait: string) => {\n  "worklet";\n  return tilts(gait) ? 1 : 0;\n};\n';
    expect(check({ "pose.ts": pose, "rules.ts": RULES })).toEqual(['pose.ts:4 calls tilts, which has no "worklet"']);
    expect(check({ "pose.ts": pose, "rules.ts": 'export const tilts = (gait: string) => {\n  "worklet";\n  return gait === "tumble";\n};\n' })).toEqual([]);
  });

  test("a hook's function runs there too, and so does what a worklet calls in turn", () => {
    const source =
      'declare const useAnimatedStyle: (make: () => object) => object;\nfunction plain() { return 1; }\nconst middle = () => {\n  "worklet";\n  return plain();\n};\nexport const style = useAnimatedStyle(() => ({ top: middle() }));\nexport const direct = useAnimatedStyle(() => ({ top: plain() }));\n';
    expect(check({ "style.ts": source })).toEqual(['style.ts:5 calls plain, which has no "worklet"', 'style.ts:8 calls plain, which has no "worklet"']);
  });

  test("handing a function over, a helper inside the worklet, and calls outside one are fine", () => {
    const source =
      'declare const runOnJS: (fn: () => void) => () => void;\nconst tell = () => undefined;\nexport const go = () => {\n  "worklet";\n  const inside = () => 2;\n  runOnJS(tell)();\n  return inside() + Math.max(1, 2);\n};\nexport const usual = () => tell();\n';
    expect(check({ "go.ts": source })).toEqual([]);
  });

  test("a gesture's steps and an animation's end run there, unless the gesture is told to run on JS", () => {
    const start = "declare const Gesture: any;\ndeclare const withTiming: (to: number, how: object, done: () => void) => number;\nconst plain = () => 1;\n";
    expect(check({ "a.ts": `${start}export const pan = Gesture.Pan().minDistance(4).onUpdate(() => plain());\n` })).toEqual(['a.ts:4 calls plain, which has no "worklet"']);
    expect(check({ "a.ts": `${start}export const pan = Gesture.Pan().onUpdate(() => plain()).runOnJS(true);\n` })).toEqual([]);
    expect(check({ "a.ts": `${start}export const go = () => withTiming(1, {}, () => { plain(); });\n` })).toEqual(['a.ts:4 calls plain, which has no "worklet"']);
  });

  test("an overloaded worklet, and a helper a worklet inside another shares, are fine", () => {
    const source =
      'function size(a: number): number;\nfunction size(a: string): number;\nfunction size(a: unknown) {\n  "worklet";\n  return a === 1 ? 1 : 2;\n}\nexport const outer = () => {\n  "worklet";\n  const helper = () => size(1);\n  const inner = () => {\n    "worklet";\n    return helper();\n  };\n  return inner();\n};\n';
    expect(check({ "o.ts": source })).toEqual([]);
  });
});

test("nothing the app runs on the phone's animation thread calls a function that can't run there", () => {
  const root = resolve(import.meta.dirname, "../..");
  const config = ts.getParsedCommandLineOfConfigFile(join(root, "tsconfig.json"), { noEmit: true }, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => undefined });
  const files = execFileSync("git", ["ls-files", "src", "shared"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
    .map((file) => join(root, file))
    .filter((file) => /"worklet"|useAnimated|useDerivedValue|useFrameCallback|Gesture\.|with(Timing|Spring|Decay|Repeat)\(/.test(readFileSync(file, "utf8")));
  expect(files.length).toBeGreaterThan(30);
  expect(blockedWorkletCalls({ files, options: config.options, root })).toEqual([]);
}, 60_000);
