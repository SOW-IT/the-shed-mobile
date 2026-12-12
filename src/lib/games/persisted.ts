import { readStored, tryWriteStored } from "../deviceStorage";

/**
 * A saved value that loads before any change is made to it, so a run
 * finished while the phone is still reading the saved best can't overwrite
 * it.
 */
export const persisted = <T>(
  key: string,
  parse: (saved: string) => T,
  initial: T,
  stringify: (value: T) => string = JSON.stringify
) => {
  let value = initial;
  let loading: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const load = () =>
    (loading ??= readStored(key).then((saved) => {
      if (saved === null) return;
      value = parse(saved);
      notify();
    }));
  // A write that failed stays owed, so the next change saves it even when
  // that change leaves the value as it was.
  let unsaved = false;
  let writing: Promise<void> = Promise.resolve();
  const save = () =>
    (writing = writing.then(async () => {
      unsaved = !(await tryWriteStored(key, stringify(value)));
    }));
  const update = async (change: (current: T) => T) => {
    await load();
    const next = change(value);
    if (next === value && !unsaved) return;
    if (next !== value) {
      value = next;
      notify();
    }
    await save();
  };
  /**
   * Saves a change before anyone sees it, and says whether it was saved. One
   * that wasn't is as if it was never asked for.
   */
  const commit = async (change: (current: T) => T): Promise<boolean> => {
    await load();
    const job = writing.then(async () => {
      for (;;) {
        const from = value;
        const next = change(from);
        if (next === from && !unsaved) return true;
        if (!(await tryWriteStored(key, stringify(next)))) return false;
        // Something else changed it meanwhile: make this change to that too.
        if (value !== from) continue;
        unsaved = false;
        if (next !== from) {
          value = next;
          notify();
        }
        return true;
      }
    });
    writing = job.then(() => {});
    return job;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    void load();
    return () => {
      listeners.delete(listener);
    };
  };
  return { get: () => value, update, commit, subscribe };
};
