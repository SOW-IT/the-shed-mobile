import { beforeEach, expect, test, vi } from "vitest";

const files = new Map<string, string>();
const folders = new Set<string>();
const disk = { breaksOn: null as string | null };

class FakeFile {
  name: string;
  constructor(_folder: unknown, name: string) {
    this.name = name;
  }
  get exists() {
    return files.has(this.name);
  }
  textSync = () => files.get(this.name);
  create = () => void files.set(this.name, "");
  writeSync = (text: string) => {
    if (disk.breaksOn && this.name.endsWith(disk.breaksOn)) {
      files.set(this.name, text.slice(0, 5));
      throw new Error("The app was closed");
    }
    files.set(this.name, text);
  };
  delete = () => void files.delete(this.name);
}
class FakeDirectory {
  path: string;
  constructor(...parts: string[]) {
    this.path = parts.join("/");
  }
  get exists() {
    return folders.has(this.path);
  }
  create = () => void folders.add(this.path);
  list = () => [...files.keys()].map((name) => ({ name }));
}
vi.mock("expo-file-system", () => ({ Directory: FakeDirectory, File: FakeFile, Paths: { document: "documents" } }));
const platform = { OS: "ios" };
vi.mock("react-native", () => ({ Platform: platform }));

beforeEach(() => {
  files.clear();
  folders.clear();
  disk.breaksOn = null;
  vi.resetModules();
  vi.unstubAllGlobals();
  platform.OS = "ios";
});

const note = (text: string) => JSON.stringify({ text });

test("on a phone each note is a file, whole even when a write is cut short", async () => {
  const { noteShelf: shelf } = await import("./noteShelf");
  expect(shelf.names()).toEqual([]);
  shelf.write("ann.q1", note("one"));
  expect(shelf.names()).toEqual(["ann.q1"]);
  expect([...files.keys()]).toEqual(["ann.q1.json"]);
  disk.breaksOn = ".new";
  expect(() => shelf.write("ann.q1", note("two"))).toThrow();
  expect(shelf.read("ann.q1")).toBe(note("one"));
  disk.breaksOn = ".json";
  expect(() => shelf.write("ann.q1", note("three"))).toThrow();
  expect(shelf.read("ann.q1")).toBe(note("three"));
  disk.breaksOn = ".new";
  expect(() => shelf.write("ann.q1", note("four"))).toThrow();
  expect(shelf.read("ann.q1")).toBe(note("three"));
  expect(shelf.names()).toEqual(["ann.q1"]);
  shelf.remove("ann.q1");
  expect(files.size).toBe(0);
  expect(shelf.read("ann.q1")).toBeNull();
});

test("on a phone one note is sent at a time, and one that breaks doesn't stop the next", async () => {
  const { oneAtATime, onShelfChange } = await import("./noteShelf");
  onShelfChange(() => {});
  const order: string[] = [];
  const first = oneAtATime(async () => {
    await Promise.resolve();
    order.push("first");
    throw new Error("broken");
  });
  const second = oneAtATime(async () => void order.push("second"));
  await expect(first).rejects.toThrow("broken");
  await second;
  expect(order).toEqual(["first", "second"]);
});

test("in a browser it's kept beside other things, another tab's change is heard, and one tab sends at a time", async () => {
  platform.OS = "web";
  const stored: Record<string, string> = { other: "1" };
  const localStorage = Object.defineProperties(stored, {
    getItem: { value: (key: string) => stored[key] ?? null },
    setItem: { value: (key: string, value: string) => void (stored[key] = value) },
    removeItem: { value: (key: string) => void delete stored[key] },
  });
  const events = new EventTarget();
  const request = vi.fn((_name: string, task: () => Promise<void>) => task());
  vi.stubGlobal("window", { localStorage, navigator: { locks: { request } }, addEventListener: events.addEventListener.bind(events) });
  const { noteShelf: shelf, oneAtATime, onShelfChange } = await import("./noteShelf");
  shelf.write("ann.q1", note("one"));
  expect(shelf.names()).toEqual(["ann.q1"]);
  expect(shelf.read("ann.q1")).toBe(note("one"));
  const heard = vi.fn();
  onShelfChange(heard);
  for (const key of ["reap.note.ann.q1", "other", null]) events.dispatchEvent(Object.assign(new Event("storage"), { key }));
  expect(heard.mock.calls).toEqual([["ann.q1"]]);
  await oneAtATime(() => Promise.resolve());
  expect(request).toHaveBeenCalledOnce();
  shelf.remove("ann.q1");
  expect(stored).toEqual({ other: "1" });
});
