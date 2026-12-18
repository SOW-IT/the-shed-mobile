// Where Guess!'s own decks live: a file each on a phone, localStorage on the
// web, like kept games (keptGameStore). The keychain the small settings use
// isn't meant for lists this long. Reads and writes are synchronous, so the
// setup shows your decks from its first frame.
import { File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { type AddedDeck, type MyDeck, restoreAddedDecks, restoreMyDecks } from "./guessLibrary";

const onWeb = () => Platform.OS === "web" && typeof window !== "undefined";

const read = (name: string): string | null => {
  try {
    if (onWeb()) return window.localStorage.getItem(`guess.${name}`);
    const file = new File(Paths.document, `guess-${name}.json`);
    return file.exists ? file.textSync() : null;
  } catch {
    return null;
  }
};

const write = (name: string, value: string): void => {
  try {
    if (onWeb()) {
      window.localStorage.setItem(`guess.${name}`, value);
      return;
    }
    const file = new File(Paths.document, `guess-${name}.json`);
    if (!file.exists) file.create();
    file.writeSync(value);
  } catch {
    // Not saved: the decks stay for as long as the app is open.
  }
};

const listStore = <T>(name: string, restore: (saved: string) => T[] | null) => {
  let value: T[] | null = null;
  const listeners = new Set<() => void>();
  const get = (): T[] => {
    if (value === null) {
      const saved = read(name);
      value = (saved === null ? null : restore(saved)) ?? [];
    }
    return value;
  };
  const set = (next: T[]) => {
    value = next;
    write(name, JSON.stringify(next));
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return { get, set, subscribe };
};

const myDecks = listStore<MyDeck>("my-decks", restoreMyDecks);
const addedDecks = listStore<AddedDeck>("added-decks", restoreAddedDecks);

/** Your own decks, and a way to change them. */
export const useMyDecks = () => [useSyncExternalStore(myDecks.subscribe, myDecks.get, myDecks.get), myDecks.set] as const;

/** The shared decks you added, and a way to change them. */
export const useAddedDecks = () => [useSyncExternalStore(addedDecks.subscribe, addedDecks.get, addedDecks.get), addedDecks.set] as const;

/** For changes made after an await, when the list may have moved on. */
export const currentMyDecks = (): MyDeck[] => myDecks.get();
export const setMyDecks = (next: MyDeck[]): void => myDecks.set(next);
export const currentAddedDecks = (): AddedDeck[] => addedDecks.get();
export const setAddedDecks = (next: AddedDeck[]): void => addedDecks.set(next);
