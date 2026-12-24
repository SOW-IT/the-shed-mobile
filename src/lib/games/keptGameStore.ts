// Where kept games live: a file each on a phone, localStorage on the web.
// Reads and writes are synchronous, so a game is saved in full before the app
// restarts for an update, and a game screen opens on its kept state at once.
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { decodeKept, encodeKept, KEPT_KINDS, keptFormat, keptVersion, type Kept, type KeptKind } from "./keptGame";

const onWeb = () => Platform.OS === "web" && typeof window !== "undefined";

/** A kept game's slot, or the note of the last one opened on a cold start. */
type Slot = KeptKind | "reopened";

const keyFor = (slot: Slot) => `games.kept.${slot}`;
const fileFor = (slot: Slot) => new File(Paths.document, `kept-game-${slot}.json`);

const read = (slot: Slot): string | null => {
  try {
    if (onWeb()) return window.localStorage.getItem(keyFor(slot));
    const file = fileFor(slot);
    return file.exists ? file.textSync() : null;
  } catch {
    return null;
  }
};

/** Whether it was written. */
const write = (slot: Slot, value: string): boolean => {
  try {
    if (onWeb()) {
      window.localStorage.setItem(keyFor(slot), value);
      return true;
    }
    const file = fileFor(slot);
    if (!file.exists) file.create();
    file.writeSync(value);
    return true;
  } catch {
    // Nothing kept: the game goes on, as it did before games were kept.
    return false;
  }
};

/** The game kept for `kind`; one this version can't carry on (decodeKept) is let go. */
export const readKept = (kind: KeptKind): Kept<unknown> | null => {
  const saved = read(kind);
  const kept = decodeKept(saved, kind);
  if (saved !== null && kept === null) dropKept(kind);
  return kept;
};

/** Keeps a game on the phone; false when it couldn't be written. */
export const keepGame = <T>(kind: KeptKind, state: T, owner: string | null = null, { rescued = false } = {}): boolean =>
  write(kind, encodeKept({ format: keptFormat(kind), kind, version: keptVersion(kind), owner, savedAt: Date.now(), state, ...(rescued ? { rescued } : {}) }));

export function dropKept(kind: KeptKind): void {
  try {
    if (onWeb()) {
      window.localStorage.removeItem(keyFor(kind));
      return;
    }
    const file = fileFor(kind);
    if (file.exists) file.delete();
  } catch {
    return;
  }
}

/** Every game kept on this phone, for the one to open on a cold start. */
export const allKept = (): Kept<unknown>[] => KEPT_KINDS.flatMap((kind) => readKept(kind) ?? []);

/**
 * The kept game last opened on a cold start, by when it was kept. A game
 * opens that way once per save: if it closes the app again before it's saved
 * again (a crash), the next start doesn't open it again, and again.
 */
export const reopenedSave = (): string | null => read("reopened");

export const noteReopened = (save: string): void => {
  write("reopened", save);
};
