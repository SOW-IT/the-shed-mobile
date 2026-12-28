import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";
import { afterAll, describe, expect, test } from "vitest";
import { blockedWorkletCalls, liftedOutOfWorklets } from "./workletCalls.mjs";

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

const JSX_OPTIONS = { ...OPTIONS, jsx: ts.JsxEmit.Preserve };
const lifted = (name, text) => {
  writeFileSync(join(dir, name), text);
  return liftedOutOfWorklets({ files: [join(dir, name)], options: JSX_OPTIONS, root: dir }).map((line) => line.split(" ")[0]);
};
const HOOKS = 'import { useAnimatedReaction, useAnimatedStyle, withTiming } from "react-native-reanimated";\nimport { Gesture } from "react-native-gesture-handler";\n';

describe("liftedOutOfWorklets", () => {
  test("a function inside a component's worklet that uses nothing around it is lifted out, as the crash in #1240 was", () => {
    const source = `${HOOKS}export function useLit(levels: { value: number }[]) {\n  useAnimatedReaction(() => levels.map((level) => level.value >= 1), () => undefined);\n  useAnimatedReaction(() => levels.map((level) => {\n    "worklet";\n    return level.value >= 1;\n  }), () => undefined);\n  useAnimatedReaction(() => {\n    const least = levels.length;\n    return levels.map((level) => level.value >= least);\n  }, () => undefined);\n}\n`;
    expect(lifted("lit.tsx", source)).toEqual(["lit.tsx:4"]);
  });

  test("a helper inside a hook's worklet is lifted too, but not one in a worklet outside any component", () => {
    const source = `${HOOKS}export const useWide = () => useAnimatedStyle(() => {\n  const inside = () => 2;\n  return { width: inside() };\n});\nexport const wide = () => {\n  "worklet";\n  const inside = () => 2;\n  return inside();\n};\n`;
    expect(lifted("wide.tsx", source)).toEqual(["wide.tsx:4"]);
  });

  test("a component's own value keeps a function in place, unless it is a constant the compiler writes in", () => {
    const source = `${HOOKS}export const Card = ({ size }: { size: number }) => {\n  const LIMIT = 4;\n  const a = useAnimatedStyle(() => ({ width: [1].map((x) => x * size)[0] }));\n  const b = useAnimatedStyle(() => ({ width: [1].map((x) => x * LIMIT)[0] }));\n  return [a, b];\n};\n`;
    expect(lifted("card.tsx", source)).toEqual(["card.tsx:6"]);
  });

  test("a gesture's step inside a component counts as a worklet unless it runs on JS, and an animation's end is a worklet itself", () => {
    const source = `${HOOKS}export const Pad = () => {\n  const on = Gesture.Manual().onTouchesDown((event: any) => event.changedTouches.forEach((touch: any) => console.log(touch.x)));\n  const js = Gesture.Manual().runOnJS(true).onTouchesDown((event: any) => event.changedTouches.forEach((touch: any) => console.log(touch.x)));\n  const style = useAnimatedStyle(() => ({ width: withTiming(1, {}, (finished: boolean) => console.log(finished)) }));\n  return [on, js, style];\n};\n`;
    expect(lifted("pad.tsx", source)).toEqual(["pad.tsx:4"]);
  });
});

const appFiles = () => {
  const root = resolve(import.meta.dirname, "../..");
  const config = ts.getParsedCommandLineOfConfigFile(join(root, "tsconfig.json"), { noEmit: true }, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => undefined });
  const files = execFileSync("git", ["ls-files", "src", "shared"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
    .map((file) => join(root, file))
    .filter((file) => /"worklet"|useAnimated|useDerivedValue|useFrameCallback|Gesture\.|with(Timing|Spring|Decay|Repeat)\(|runOnUI|scheduleOnUI/.test(readFileSync(file, "utf8")));
  return { root, files, options: config.options };
};

test("nothing the app runs on the phone's animation thread calls a function that can't run there", () => {
  const app = appFiles();
  expect(app.files.length).toBeGreaterThan(30);
  expect(blockedWorkletCalls(app)).toEqual([]);
}, 60_000);

test("no function in a component's worklet is lifted out of it by the React Compiler", () => {
  const app = appFiles();
  expect(app.files.length).toBeGreaterThan(30);
  expect(liftedOutOfWorklets(app)).toEqual([]);
}, 60_000);
