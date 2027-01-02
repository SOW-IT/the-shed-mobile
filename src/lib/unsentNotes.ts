import type { Id } from "@convex/_generated/dataModel";
import type { NoteShelf } from "./noteShelf";

export type Words = { text: string; shared: boolean };
export type NotePlace = { owner: Id<"users">; groupId: Id<"reapGroups">; studyId: Id<"studies">; questionId: string };
export type UnsentNote = NotePlace &
  Words & { study: string; over: Words[]; sending?: Words; due: number; refused?: string; failing?: boolean; kept: boolean };
export type SendNote = (args: Omit<NotePlace, "owner"> & Words & { over: Words[]; writer: Id<"users"> }) => Promise<"otherAccount" | null>;

const SEND_AFTER_MS = 1000;
const RETRY_MS = 30_000;
const NONE: readonly UnsentNote[] = [];

const attempt = <T>(task: () => T): T | undefined => {
  try {
    return task();
  } catch {
    return undefined;
  }
};

const wordsOf = ({ text, shared }: Words): Words => ({ text, shared });
export const sameWords = (a: Words, b: Words) => a.text.trim() === b.text.trim() && a.shared === b.shared;

export const noteName = ({ owner, groupId, studyId, questionId }: NotePlace) =>
  [owner, groupId, studyId, questionId.replace(/[^a-z0-9]/g, (c) => `_${c.charCodeAt(0).toString(16)}_`)].join(".");

export const waitFor = ({ due }: UnsentNote, now: number) => (due - now > RETRY_MS ? 0 : Math.max(0, due - now));

export const nextToSend = (notes: readonly UnsentNote[]) =>
  notes.filter(({ refused }) => refused === undefined).sort((a, b) => a.due - b.due).at(0);

export const createUnsentNotes = (shelf: NoteShelf) => {
  const people = new Map<string, Map<string, UnsentNote>>();
  const lists = new Map<string, readonly UnsentNote[]>();
  const listeners = new Set<() => void>();

  const read = (name: string): UnsentNote | null => {
    const text = shelf.read(name);
    const note = text === null ? null : (JSON.parse(text) as UnsentNote | null);
    return note && { ...note, kept: true };
  };

  const clear = (name: string): boolean =>
    attempt(() => {
      shelf.remove(name);
      return true;
    }) ??
    attempt(() => {
      shelf.write(name, "null");
      return true;
    }) ??
    false;

  const readAll = (owner: string) => {
    const mine = attempt(() => shelf.names().filter((name) => name.startsWith(`${owner}.`))) ?? [];
    return mine.flatMap((name) => {
      const note = attempt(() => read(name));
      return note ? [[name, note] as const] : [];
    });
  };

  const notesOf = (owner: string) => {
    const known = people.get(owner);
    if (known) return known;
    const notes = new Map(readAll(owner));
    people.set(owner, notes);
    return notes;
  };

  const changed = (owner: string) => {
    lists.delete(owner);
    listeners.forEach((listener) => listener());
  };

  const put = (note: UnsentNote) => {
    const name = noteName(note);
    const kept = attempt(() => {
      shelf.write(name, JSON.stringify(note));
      return true;
    });
    notesOf(note.owner).set(name, { ...note, kept: kept ?? false });
    changed(note.owner);
  };

  const drop = (place: NotePlace) => {
    const name = noteName(place);
    notesOf(place.owner).delete(name);
    clear(name);
    changed(place.owner);
  };

  const reread = (name: string) => {
    const owner = name.split(".")[0];
    const notes = people.get(owner);
    const note = attempt(() => read(name));
    if (!notes || note === undefined) return;
    if (note) notes.set(name, note);
    else if (notes.get(name)?.kept) notes.delete(name);
    changed(owner);
  };

  const find = (place: NotePlace) => notesOf(place.owner).get(noteName(place));

  const latest = (place: NotePlace) => {
    if (find(place)?.kept) reread(noteName(place));
    return find(place);
  };

  const all = (owner: string): readonly UnsentNote[] => {
    const list = lists.get(owner) ?? [...notesOf(owner).values()];
    lists.set(owner, list);
    return list.length === 0 ? NONE : list;
  };

  const keep = (place: NotePlace, study: string, words: Words, shown: Words, atOnce = false) => {
    const before = find(place);
    put({
      ...place,
      ...wordsOf(words),
      study,
      over: before?.over ?? [wordsOf(shown)],
      ...(before?.sending ? { sending: before.sending } : {}),
      due: Date.now() + (atOnce ? 0 : SEND_AFTER_MS),
      kept: false,
    });
  };

  const begin = (place: NotePlace, now: boolean) => {
    const note = latest(place);
    if (!note || note.refused !== undefined || (!now && waitFor(note, Date.now()) > 0)) return null;
    const sent = wordsOf(note);
    const over = note.sending ? [...note.over, note.sending] : note.over;
    put({ ...note, over, sending: sent });
    return { sent, over };
  };

  const finish = (place: NotePlace, sent: Words) => {
    const note = latest(place);
    if (!note) return;
    if (sameWords(note, sent)) drop(place);
    else put({ ...note, over: [sent], sending: undefined, failing: undefined });
  };

  const fail = (place: NotePlace, sent: Words, refused?: string) => {
    const note = latest(place);
    if (!note) return;
    const settled = { ...note, sending: undefined, failing: undefined };
    if (refused === undefined) put({ ...settled, failing: true, due: Date.now() + RETRY_MS });
    else if (!sameWords(note, sent)) put(settled);
    else if (note.text.trim() === "") drop(place);
    else put({ ...settled, refused });
  };

  const forget = (owner: string): boolean => {
    notesOf(owner).clear();
    changed(owner);
    const names = attempt(() => shelf.names().filter((name) => name.startsWith(`${owner}.`)));
    return names?.map(clear).every(Boolean) ?? false;
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };

  return { all, find, keep, begin, finish, fail, drop, forget, reread, subscribe };
};

export type UnsentNotes = ReturnType<typeof createUnsentNotes>;
