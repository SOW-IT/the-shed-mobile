import { ConvexError } from "convex/values";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Id } from "@convex/_generated/dataModel";
import type { NoteShelf } from "./noteShelf";
import { createUnsentNotes, nextToSend, noteName, type NotePlace, type SendNote, waitFor, type Words } from "./unsentNotes";

vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("expo-file-system", () => ({ Directory: class {}, File: class {}, Paths: {} }));
const { sendNote } = await import("./sendNotes");

const words = (text: string, shared = false): Words => ({ text, shared });
const placeOf = (owner: string, questionId = "Q-1"): NotePlace => ({
  owner: owner as Id<"users">,
  groupId: "group" as Id<"reapGroups">,
  studyId: "study" as Id<"studies">,
  questionId,
});
const ANN = placeOf("ann");
const BO = placeOf("bo");

const phone = () => {
  const files = new Map<string, string>();
  const disk = { full: false, stuck: false };
  const shelf: NoteShelf = {
    names: () => [...files.keys()],
    read: (name) => files.get(name) ?? null,
    write: (name, text) => {
      if (disk.full) throw new Error("No space left");
      files.set(name, text);
    },
    remove: (name) => {
      if (disk.stuck) throw new Error("Can't delete");
      files.delete(name);
    },
  };
  return { files, disk, shelf, open: () => createUnsentNotes(shelf) };
};

const server = () => {
  const calls: Parameters<SendNote>[0][] = [];
  const answers: (() => Promise<"otherAccount" | null>)[] = [];
  const save: SendNote = (args) => {
    calls.push(args);
    return (answers.shift() ?? (() => Promise.resolve(null)))();
  };
  return { calls, answers, save };
};

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => void vi.useRealTimers());

test("a note is on the phone from the first keystroke, and is there when the app is opened again", () => {
  const { files, open } = phone();
  const app = open();
  const told = vi.fn();
  app.subscribe(told);
  app.keep(ANN, "Abide", words("S"), words(""));
  expect(files.size).toBe(1);
  expect(told).toHaveBeenCalled();
  app.keep(ANN, "Abide", words("Stay close", true), words(""));
  expect(open().all("ann")).toMatchObject([{ ...ANN, text: "Stay close", shared: true, over: [words("")], kept: true }]);
  expect(open().find(ANN)?.text).toBe("Stay close");
});

test("it waits for a pause in typing, then goes, and leaves the phone once the server has it", async () => {
  const { files, open } = phone();
  const { calls, save } = server();
  const notes = open();
  notes.keep(ANN, "Abide", words("Stay"), words("Old"));
  await sendNote(ANN, save, { notes });
  expect(calls).toEqual([]);
  const [note] = notes.all("ann");
  expect(waitFor(note, Date.now())).toBe(1000);
  expect(waitFor(note, 0)).toBe(0);
  vi.advanceTimersByTime(1000);
  await sendNote(ANN, save, { notes });
  expect(calls).toEqual([{ groupId: "group", studyId: "study", questionId: "Q-1", text: "Stay", shared: false, over: [words("Old")], writer: "ann" }]);
  expect(files.size).toBe(0);
  expect(notes.all("ann")).toEqual([]);
  await sendNote(ANN, save, { notes });
  expect(calls).toHaveLength(1);
});

test("sharing goes at once", () => {
  const notes = phone().open();
  notes.keep(ANN, "Abide", words("Stay", true), words("Stay"), true);
  expect(waitFor(notes.all("ann")[0], Date.now())).toBe(0);
});

test("words typed while it sends go next, over the ones just sent", async () => {
  const { open } = phone();
  const { calls, answers, save } = server();
  const notes = open();
  notes.keep(ANN, "Abide", words("One"), words(""), true);
  answers.push(async () => {
    notes.keep(ANN, "Abide", words("One two"), words(""), true);
    return null;
  });
  await sendNote(ANN, save, { notes });
  expect(notes.find(ANN)).toMatchObject({ text: "One two", over: [words("One")] });
  await sendNote(ANN, save, { notes });
  expect(calls[1]).toMatchObject({ text: "One two", over: [words("One")] });
  expect(notes.find(ANN)).toBeUndefined();
});

test("closed while it was sending, it goes again and says it may have arrived already", async () => {
  const { open } = phone();
  const { calls, save } = server();
  const before = open();
  before.keep(ANN, "Abide", words("One"), words(""), true);
  before.begin(ANN, true);
  before.keep(ANN, "Abide", words("One two"), words(""));
  await sendNote(ANN, save, { notes: open(), now: true });
  expect(calls).toMatchObject([{ text: "One two", over: [words(""), words("One")] }]);
});

test("two accounts on one phone never see or send each other's, and forgetting one leaves the other", async () => {
  const { files, open } = phone();
  const { calls, save } = server();
  const notes = open();
  notes.keep(ANN, "Abide", words("Ann's"), words(""), true);
  notes.keep(BO, "Abide", words("Bo's"), words(""), true);
  expect(notes.all("ann").map(({ text }) => text)).toEqual(["Ann's"]);
  expect(notes.all("bo").map(({ text }) => text)).toEqual(["Bo's"]);
  await sendNote(BO, save, { notes });
  expect(calls).toMatchObject([{ text: "Bo's", writer: "bo" }]);
  notes.keep(BO, "Abide", words("Bo again"), words(""), true);
  expect(notes.forget("ann")).toBe(true);
  expect([...files.keys()]).toEqual([noteName(BO)]);
  expect(open().all("ann")).toEqual([]);
});

test("sent while another account is signed in, it stays for its own and is tried again later", async () => {
  const { open } = phone();
  const { answers, save } = server();
  const notes = open();
  notes.keep(ANN, "Abide", words("Ann's"), words(""), true);
  answers.push(() => Promise.resolve("otherAccount"));
  await sendNote(ANN, save, { notes });
  expect(notes.find(ANN)).toMatchObject({ text: "Ann's", failing: true, over: [words("")] });
  expect(waitFor(notes.all("ann")[0], Date.now())).toBe(30_000);
});

test("a send that breaks is tried again, and one that's refused isn't until it's asked for", async () => {
  const { calls, answers, save } = server();
  const notes = phone().open();
  notes.keep(ANN, "Abide", words("Mine"), words(""), true);
  answers.push(() => Promise.reject(new Error("Server Error")));
  await sendNote(ANN, save, { notes });
  expect(notes.find(ANN)).toMatchObject({ failing: true });
  vi.advanceTimersByTime(30_000);
  answers.push(() => Promise.reject(new ConvexError("This group has ended, so it can only be read.")));
  await sendNote(ANN, save, { notes });
  expect(notes.find(ANN)).toMatchObject({ text: "Mine", refused: "This group has ended, so it can only be read." });
  expect(nextToSend(notes.all("ann"))).toBeUndefined();
  await sendNote(ANN, save, { notes, now: true });
  expect(calls).toHaveLength(2);
  notes.keep(ANN, "Abide", words("Mine"), words(""), true);
  await sendNote(ANN, save, { notes });
  expect(calls).toHaveLength(3);
  expect(notes.all("ann")).toEqual([]);
});

test("refused words changed since get their own answer, and a refused clearing has nothing to keep", async () => {
  const { answers, save } = server();
  const notes = phone().open();
  const refuse = () => Promise.reject(new ConvexError("No"));
  notes.keep(ANN, "Abide", words("One"), words(""), true);
  answers.push(() => {
    notes.keep(ANN, "Abide", words(" "), words(""), true);
    return refuse();
  }, refuse);
  await sendNote(ANN, save, { notes });
  expect(notes.find(ANN)).toMatchObject({ text: " " });
  expect(notes.find(ANN)?.refused).toBeUndefined();
  await sendNote(ANN, save, { notes });
  expect(notes.find(ANN)).toBeUndefined();
});

test("a note that can't be written stays in the open app, says so, and still sends", async () => {
  const { disk, files, open } = phone();
  const { calls, save } = server();
  disk.full = true;
  const notes = open();
  notes.keep(ANN, "Abide", words("Mine"), words(""), true);
  expect(notes.find(ANN)).toMatchObject({ text: "Mine", kept: false });
  expect(files.size).toBe(0);
  await sendNote(ANN, save, { notes });
  expect(calls).toHaveLength(1);
  expect(notes.find(ANN)).toBeUndefined();
});

test("another tab's words show here, and one it has sent isn't sent twice", async () => {
  const { files, open } = phone();
  const { calls, save } = server();
  const [here, there] = [open(), open()];
  expect(here.all("ann")).toEqual([]);
  there.keep(ANN, "Abide", words("There"), words(""), true);
  here.reread(noteName(ANN));
  expect(here.all("ann")).toMatchObject([{ text: "There" }]);
  await sendNote(ANN, save, { notes: there });
  await sendNote(ANN, save, { notes: here });
  expect(calls).toHaveLength(1);
  expect(here.all("ann")).toEqual([]);
  files.set(noteName(ANN), "{ broken");
  files.set(noteName(placeOf("ann", "q2")), JSON.stringify({ ...placeOf("ann", "q2"), text: "Whole", shared: false, over: [], due: 0 }));
  expect(open().all("ann").map(({ text }) => text)).toEqual(["Whole"]);
});

test.each([
  ["saved", () => Promise.resolve(null), { over: [words("Here")] }],
  ["not sent", () => Promise.reject(new Error("Server Error")), { failing: true }],
  ["refused", () => Promise.reject(new ConvexError("No")), { over: [words("")] }],
] as const)("words another tab typed while this one was sending are kept when it's %s", async (_, answer, left) => {
  const { answers, save } = server();
  const { open } = phone();
  const [here, there] = [open(), open()];
  here.keep(ANN, "Abide", words("Here"), words(""), true);
  answers.push(() => {
    there.keep(ANN, "Abide", words("Here and there"), words(""), true);
    return answer();
  });
  await sendNote(ANN, save, { notes: here });
  expect(open().find(ANN)).toMatchObject({ text: "Here and there", ...left });
  expect(here.find(ANN)?.refused).toBeUndefined();
});

test("a note whose file can't be deleted doesn't come back", async () => {
  const { disk, files, open } = phone();
  const { save } = server();
  const notes = open();
  disk.stuck = true;
  notes.keep(ANN, "Abide", words("Sent"), words(""), true);
  await sendNote(ANN, save, { notes });
  expect(files.size).toBe(1);
  expect(open().all("ann")).toEqual([]);
  notes.keep(ANN, "Abide", words("Mine"), words(""));
  expect(notes.forget("ann")).toBe(true);
  expect(open().all("ann")).toEqual([]);
  notes.keep(ANN, "Abide", words("Mine"), words(""));
  disk.full = true;
  expect(notes.forget("ann")).toBe(false);
});

test("the note due first goes first", () => {
  const notes = phone().open();
  notes.keep(ANN, "Abide", words("One"), words(""));
  notes.keep(placeOf("ann", "q2"), "Abide", words("Two"), words(""), true);
  expect(nextToSend(notes.all("ann"))?.text).toBe("Two");
});
