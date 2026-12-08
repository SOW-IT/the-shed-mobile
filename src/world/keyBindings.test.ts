import { describe, expect, test } from "vitest";
import { bindingsFrom, capturedKey, DEFAULT_BINDINGS, KEY_ACTIONS, keyLabel, readBindings, rebind } from "./keyBindings";

const press = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, ...mods });

const store = (raw: string | null) => ({ getItem: () => raw, setItem: () => undefined, removeItem: () => undefined });

const unique = (bindings: Record<string, string>) => new Set(Object.values(bindings)).size === KEY_ACTIONS.length;

describe("rebind", () => {
  test("a free key moves to the action", () => {
    const next = rebind(DEFAULT_BINDINGS, "bag", "i");
    expect(next.bag).toBe("i");
    expect(unique(next)).toBe(true);
  });

  test("a key another action uses swaps the two", () => {
    const next = rebind(DEFAULT_BINDINGS, "bag", "m");
    expect(next.bag).toBe("m");
    expect(next.map).toBe("b");
    expect(unique(next)).toBe(true);
  });

  test("the same key, or a reserved one, changes nothing", () => {
    expect(rebind(DEFAULT_BINDINGS, "bag", "b")).toBe(DEFAULT_BINDINGS);
    for (const key of ["Escape", "?", "Tab", "ArrowUp", "Shift", "M"]) expect(rebind(DEFAULT_BINDINGS, "bag", key)).toBe(DEFAULT_BINDINGS);
  });

  test("never leaves an action unbound or two on one key across many swaps", () => {
    let next = DEFAULT_BINDINGS;
    const keys = ["m", "q", " ", "Enter", "1", "x", "w", "t"];
    for (const [i, action] of KEY_ACTIONS.entries()) next = rebind(next, action, keys[i % keys.length]);
    expect(unique(next)).toBe(true);
    expect(KEY_ACTIONS.every((action) => next[action].length > 0)).toBe(true);
  });
});

describe("capturedKey", () => {
  test("takes a plain key, lowercased", () => {
    expect(capturedKey(press("I"))).toEqual({ kind: "key", key: "i" });
    expect(capturedKey(press(" "))).toEqual({ kind: "key", key: " " });
    expect(capturedKey(press("Enter"))).toEqual({ kind: "key", key: "Enter" });
  });

  test("Esc cancels, Tab and lone modifiers are ignored", () => {
    expect(capturedKey(press("Escape"))).toEqual({ kind: "cancel" });
    expect(capturedKey(press("Tab"))).toEqual({ kind: "ignore" });
    expect(capturedKey(press("Shift"))).toEqual({ kind: "ignore" });
    expect(capturedKey(press("Meta", { metaKey: true }))).toEqual({ kind: "ignore" });
  });

  test("refuses combos with Cmd, Ctrl or Alt, the ? key and the arrows", () => {
    expect(capturedKey(press("i", { ctrlKey: true }))).toEqual({ kind: "refuse" });
    expect(capturedKey(press("i", { metaKey: true }))).toEqual({ kind: "refuse" });
    expect(capturedKey(press("i", { altKey: true }))).toEqual({ kind: "refuse" });
    expect(capturedKey(press("?"))).toEqual({ kind: "refuse" });
    expect(capturedKey(press("ArrowLeft"))).toEqual({ kind: "refuse" });
  });
});

describe("stored bindings", () => {
  test("nothing stored, broken JSON or a non-object gives the defaults", () => {
    expect(readBindings(null)).toBe(DEFAULT_BINDINGS);
    expect(readBindings(store(null))).toBe(DEFAULT_BINDINGS);
    expect(readBindings(store("{not json"))).toBe(DEFAULT_BINDINGS);
    expect(readBindings(store("42"))).toBe(DEFAULT_BINDINGS);
  });

  test("a saved binding is read back", () => {
    expect(readBindings(store(JSON.stringify(rebind(DEFAULT_BINDINGS, "bag", "i")))).bag).toBe("i");
  });

  test("a bad or stale entry falls back to its default, the rest are kept", () => {
    const read = bindingsFrom({ bag: "i", map: 7, skills: "Escape", gone: "z" });
    expect(read.bag).toBe("i");
    expect(read.map).toBe("m");
    expect(read.skills).toBe("k");
  });

  test("stored data that puts two actions on one key gives the defaults", () => {
    expect(bindingsFrom({ bag: "m" })).toBe(DEFAULT_BINDINGS);
  });

  test("reading storage that throws gives the defaults", () => {
    expect(readBindings({ getItem: () => { throw new Error("denied"); }, setItem: () => undefined, removeItem: () => undefined })).toBe(DEFAULT_BINDINGS);
  });
});

test("keyLabel names Space and capitalises letters", () => {
  expect(keyLabel(" ")).toBe("Space");
  expect(keyLabel("i")).toBe("I");
  expect(keyLabel("Enter")).toBe("Enter");
});
