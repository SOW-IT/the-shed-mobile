import { type SetStateAction, useState } from "react";

/**
 * A list being edited over the saved one. It keeps the edits until `discard`, however often the live query sends its
 * result again (it does after every reconnect). Edits that ended up `same` as the list they started from are dropped
 * when a new one arrives, so they can't put back what someone else has changed since.
 */
export const useDraftOver = <Item>(saved: Item[], same: (a: Item[], b: Item[]) => boolean) => {
  const [edits, setEdits] = useState<Item[] | null>(null);
  const [from, setFrom] = useState(saved);
  if (from !== saved) {
    setFrom(saved);
    if (edits && same(edits, from)) setEdits(null);
  }
  const setDraft = (next: SetStateAction<Item[]>) =>
    setEdits((current) => (typeof next === "function" ? next(current ?? saved) : next));
  return { draft: edits ?? saved, setDraft, discard: () => setEdits(null) };
};
