// Where kept games live: a file each on a phone, localStorage on the web.
// Reads and writes are synchronous, so a game is saved in full before the app
// restarts for an update, and a game screen opens on its kept state at once.
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { decodeKept, encodeKept, KEPT_KINDS, type Kept, type KeptKind } from "./keptGame";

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

const write = (slot: Slot, value: string): void => {
  try {
    if (onWeb()) {
      window.localStorage.setItem(keyFor(slot), value);
      return;
    }
    const file = fileFor(slot);
    if (!file.exists) file.create();
    file.writeSync(value);
  } catch {
    // Nothing kept: the game goes on, as it did before games were kept.
  }
};

export const readKept = (kind: KeptKind): Kept<unknown> | null => decodeKept(read(kind), kind);

export const keepGame = <T>(kind: KeptKind, state: T, owner: string | null = null): void =>
  write(kind, encodeKept({ format: 1, kind, owner, savedAt: Date.now(), state }));

export const dropKept = (kind: KeptKind): void => {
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
};

/** Every game kept on this phone, for the one to open on a cold start. */
export const allKept = (): Kept<unknown>[] => KEPT_KINDS.flatMap((kind) => readKept(kind) ?? []);

/**
 * The kept game last opened on a cold start, by when it was kept. A game
 * opens that way once per save: if it closes the app again before it's saved
 * again (a crash), the next start doesn't open it again, and again.
 */
export const reopenedSave = (): string | null => read("reopened");

export const noteReopened = (save: string): void => write("reopened", save);
