import { type SetStateAction, useState } from "react";

/**
 * A list being edited over the saved one. It shows the saved list until the first edit, then keeps the edits until
 * `discard`, however often the live query sends its result again (it does after every reconnect).
 */
export const useDraftOver = <Item>(saved: Item[]) => {
  const [edits, setEdits] = useState<Item[] | null>(null);
  const setDraft = (next: SetStateAction<Item[]>) =>
    setEdits((current) => (typeof next === "function" ? next(current ?? saved) : next));
  return { draft: edits ?? saved, setDraft, discard: () => setEdits(null) };
};
