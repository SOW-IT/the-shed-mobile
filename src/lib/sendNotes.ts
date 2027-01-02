import { ConvexError } from "convex/values";
import { useSyncExternalStore } from "react";
import { noteShelf, oneAtATime, onShelfChange } from "./noteShelf";
import { createUnsentNotes, type NotePlace, type SendNote, type UnsentNote, type UnsentNotes } from "./unsentNotes";

export const unsentNotes = createUnsentNotes(noteShelf);
onShelfChange(unsentNotes.reread);

const NOBODY: readonly UnsentNote[] = [];

export const useUnsentNotes = (owner: string | null): readonly UnsentNote[] => {
  const get = () => (owner ? unsentNotes.all(owner) : NOBODY);
  return useSyncExternalStore(unsentNotes.subscribe, get, get);
};

export const useUnsentNote = (place: NotePlace): UnsentNote | undefined => {
  const get = () => unsentNotes.find(place);
  return useSyncExternalStore(unsentNotes.subscribe, get, get);
};

export const sendNote = (place: NotePlace, save: SendNote, { now = false, notes = unsentNotes }: { now?: boolean; notes?: UnsentNotes } = {}) =>
  oneAtATime(async () => {
    const begun = notes.begin(place, now);
    if (!begun) return;
    const { sent, over } = begun;
    const { owner, groupId, studyId, questionId } = place;
    try {
      const answer = await save({ groupId, studyId, questionId, ...sent, over, writer: owner });
      if (answer === "otherAccount") notes.fail(place, sent);
      else notes.finish(place, sent);
    } catch (error) {
      notes.fail(place, sent, error instanceof ConvexError ? String(error.data) : undefined);
    }
  });

export const sendAllNotes = async (owner: string, save: SendNote) => {
  await Promise.all(unsentNotes.all(owner).map((note) => sendNote(note, save, { now: true })));
};
