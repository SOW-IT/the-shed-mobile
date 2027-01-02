import { createElement, type ReactElement } from "react";
// @ts-expect-error -- react-dom comes with no types, and @types/react-dom would be a new package for one test
import * as server from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import type { NotePlace, UnsentNote } from "../../lib/unsentNotes";

const files = vi.hoisted(() => new Map<string, string>());
const connection = vi.hoisted(() => ({ offline: true }));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("../../hooks/useOffline", () => ({ useOffline: () => connection.offline }));
vi.mock("../../lib/noteShelf", () => ({
  noteShelf: {
    names: () => [...files.keys()],
    read: (name: string) => files.get(name) ?? null,
    write: (name: string, text: string) => void files.set(name, text),
    remove: (name: string) => void files.delete(name),
  },
  onShelfChange: () => {},
  oneAtATime: (task: () => Promise<void>) => task(),
}));

const { renderToString } = server as { renderToString: (element: ReactElement) => string };
const NO_NOTE = { text: "", shared: false };
const ANN = { owner: "ann", groupId: "group", studyId: "study", questionId: "q1" } as NotePlace;

const openApp = async () => {
  vi.resetModules();
  const { useSavedNote, noteState } = await import("./useSavedNote");
  const { sendNote } = await import("../../lib/sendNotes");
  const look = (place = ANN, stored = NO_NOTE) => {
    let seen: ReturnType<typeof useSavedNote> | undefined;
    const Screen = () => {
      seen = useSavedNote(place, "Abide", stored);
      return null;
    };
    renderToString(createElement(Screen));
    if (!seen) throw new Error("nothing drawn");
    return seen;
  };
  return { look, sendNote, noteState };
};

beforeEach(() => {
  files.clear();
  connection.offline = true;
});

test("typed offline, closed, opened again and sent once it's back online", async () => {
  const before = await openApp();
  expect(before.look()).toMatchObject({ note: NO_NOTE, state: null, error: null });
  before.look().change({ text: "Stay close", shared: true });
  expect(before.look()).toMatchObject({ note: { text: "Stay close", shared: true }, state: "Kept on this phone. It'll send when you're back online." });

  const after = await openApp();
  const older = { text: "Older", shared: false };
  expect(after.look(ANN, older).note).toMatchObject({ text: "Stay close", shared: true });
  connection.offline = false;
  expect(after.look(ANN, older).state).toBe("Saving…");
  const save = vi.fn(() => Promise.resolve(null));
  await after.sendNote(ANN, save, { now: true });
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ text: "Stay close", shared: true, over: [NO_NOTE] }));
  expect(after.look(ANN, { text: "Stay close", shared: true })).toMatchObject({ note: { text: "Stay close" }, state: null });
});

test("another account on the phone sees its own note", async () => {
  const app = await openApp();
  app.look().change({ text: "Ann's", shared: false });
  expect(app.look({ ...ANN, owner: "bo" } as NotePlace).note).toEqual(NO_NOTE);
});

test("a refused note says why, keeps the words, and can be tried again", async () => {
  const { ConvexError } = await import("convex/values");
  const app = await openApp();
  app.look().change({ text: "Mine", shared: false });
  await app.sendNote(ANN, () => Promise.reject(new ConvexError("This group has ended.")), { now: true });
  expect(app.look()).toMatchObject({ note: { text: "Mine" }, error: "This group has ended.", state: "Not sent." });
  app.look().saveAgain();
  expect(app.look().error).toBeNull();
});

test("the words beside the note", async () => {
  const { noteState } = await openApp();
  const note = { kept: true } as UnsentNote;
  expect(noteState(undefined, false, true)).toBe("Saved");
  expect(noteState({ ...note, failing: true }, false, false)).toBe("Kept on this phone. It hasn't sent yet, and we'll keep trying.");
  for (const offline of [true, false]) expect(noteState({ ...note, kept: false, failing: true }, offline, false)).toBe("Not saved yet. Keep this open until it is.");
});
