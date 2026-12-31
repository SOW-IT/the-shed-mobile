type SaveState = "saving" | "saved" | "failed";

export const saveInTurn = <T>(save: (value: T) => Promise<unknown>, tell: (state: SaveState, error?: unknown) => void) => {
  let waiting: { value: T } | null = null;
  let sending = false;
  const send = async () => {
    if (sending || !waiting) return;
    sending = true;
    tell("saving");
    while (waiting) {
      const next: { value: T } = waiting;
      waiting = null;
      try {
        await save(next.value);
      } catch (error) {
        waiting ??= next;
        sending = false;
        tell("failed", error);
        return;
      }
    }
    sending = false;
    tell("saved");
  };
  return { queue: (value: T) => void (waiting = { value }), send };
};
