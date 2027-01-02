import { useState } from "react";
import { Platform } from "react-native";
import { useOffline } from "../../hooks/useOffline";
import { unsentNotes, useUnsentNote } from "../../lib/sendNotes";
import { type NotePlace, sameWords, type UnsentNote, type Words } from "../../lib/unsentNotes";

const KEPT = Platform.OS === "web" ? "Kept in this browser." : "Kept on this phone.";

export const noteState = (unsent: UnsentNote | undefined, offline: boolean, sent: boolean): string | null => {
  if (!unsent) return sent ? "Saved" : null;
  if (unsent.refused !== undefined) return "Not sent.";
  if (!offline && !unsent.failing) return "Saving…";
  if (!unsent.kept) return "Not saved yet. Keep this open until it is.";
  return offline ? `${KEPT} It'll send when you're back online.` : `${KEPT} It hasn't sent yet, and we'll keep trying.`;
};

export const useSavedNote = (place: NotePlace, study: string, stored: Words) => {
  const unsent = useUnsentNote(place);
  const offline = useOffline();
  const [draft, setDraft] = useState(stored);
  const [waited, setWaited] = useState(false);
  if (unsent && !waited) setWaited(true);

  const note: Words = unsent ?? (sameWords(draft, stored) ? draft : stored);
  const change = (next: Words, atOnce = false) => {
    setDraft(next);
    unsentNotes.keep(place, study, next, stored, atOnce);
  };
  return {
    note,
    state: noteState(unsent, offline, waited),
    error: unsent?.refused ?? null,
    change,
    saveAgain: () => change(note, true),
  };
};
