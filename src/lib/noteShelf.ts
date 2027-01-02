import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";

export type NoteShelf = {
  names: () => string[];
  read: (name: string) => string | null;
  write: (name: string, text: string) => void;
  remove: (name: string) => void;
};

const KEY = "reap.note.";

const inBrowser: NoteShelf = {
  names: () => Object.keys(window.localStorage).flatMap((key) => (key.startsWith(KEY) ? [key.slice(KEY.length)] : [])),
  read: (name) => window.localStorage.getItem(KEY + name),
  write: (name, text) => window.localStorage.setItem(KEY + name, text),
  remove: (name) => window.localStorage.removeItem(KEY + name),
};

const SAVED = ".json";
const NEWEST = ".new";
const folder = () => new Directory(Paths.document, "reap-notes");
const fileOf = (name: string, ending: string) => new File(folder(), name + ending);

const whole = (file: File) => {
  if (!file.exists) return null;
  const text = file.textSync();
  try {
    JSON.parse(text);
    return text;
  } catch {
    return null;
  }
};

const put = (file: File, text: string) => {
  if (!file.exists) file.create();
  file.writeSync(text);
};

const take = (file: File) => {
  if (file.exists) file.delete();
};

const onPhone: NoteShelf = {
  names: () =>
    folder().exists
      ? [...new Set(folder().list().flatMap(({ name }) => [SAVED, NEWEST].flatMap((ending) => (name.endsWith(ending) ? [name.slice(0, -ending.length)] : []))))]
      : [],
  read: (name) => whole(fileOf(name, NEWEST)) ?? whole(fileOf(name, SAVED)),
  write: (name, text) => {
    if (!folder().exists) folder().create({ intermediates: true });
    const recovered = whole(fileOf(name, NEWEST));
    if (recovered !== null) put(fileOf(name, SAVED), recovered);
    put(fileOf(name, NEWEST), text);
    put(fileOf(name, SAVED), text);
    take(fileOf(name, NEWEST));
  },
  remove: (name) => {
    take(fileOf(name, SAVED));
    take(fileOf(name, NEWEST));
  },
};

const web = Platform.OS === "web" && typeof window !== "undefined";

export const noteShelf = web ? inBrowser : onPhone;

export const onShelfChange = (changed: (name: string) => void) => {
  if (!web) return;
  window.addEventListener("storage", ({ key }) => {
    if (key?.startsWith(KEY)) changed(key.slice(KEY.length));
  });
};

let last: Promise<unknown> = Promise.resolve();

export const oneAtATime = (task: () => Promise<void>): Promise<void> => {
  const locks = web ? window.navigator.locks : undefined;
  if (locks) return locks.request("reap.notes", task);
  const mine = last.then(task);
  last = mine.catch(() => undefined);
  return mine;
};
