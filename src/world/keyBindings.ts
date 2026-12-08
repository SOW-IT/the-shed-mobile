export const KEY_ACTIONS = ["up", "left", "down", "right", "attack", "skill1", "skill2", "skill3", "skill4", "ultimate", "potion", "chat", "map", "bag", "skills", "quests", "card", "keys"] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];
export type Bindings = Readonly<Record<KeyAction, string>>;

export const SKILL_ACTIONS = ["skill1", "skill2", "skill3", "skill4"] as const satisfies readonly KeyAction[];

export const DEFAULT_BINDINGS: Bindings = {
  up: "w",
  left: "a",
  down: "s",
  right: "d",
  attack: " ",
  skill1: "q",
  skill2: "e",
  skill3: "r",
  skill4: "f",
  ultimate: "t",
  potion: "1",
  chat: "Enter",
  map: "m",
  bag: "b",
  skills: "k",
  quests: "j",
  card: "c",
  keys: "h",
};

export const ARROWS = ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"] as const;
const FIXED_KEYS: readonly string[] = ["Escape", "?", "Tab", ...ARROWS];
const LONE_MODIFIERS: readonly string[] = ["Shift", "Control", "Meta", "Alt", "AltGraph", "CapsLock", "Fn", "FnLock", "Hyper", "Super", "Symbol", "NumLock", "ScrollLock", "Dead", "Unidentified", "Process"];

export const keyName = (key: string) => (key.length === 1 ? key.toLowerCase() : key);

const bindable = (key: string) => key.length > 0 && !FIXED_KEYS.includes(key) && !LONE_MODIFIERS.includes(key) && keyName(key) === key;

type Pressed = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean };
type Captured = { kind: "key"; key: string } | { kind: "cancel" } | { kind: "refuse" } | { kind: "ignore" };

export const capturedKey = (event: Pressed): Captured => {
  if (event.key === "Escape") return { kind: "cancel" };
  if (event.key === "Tab" || LONE_MODIFIERS.includes(event.key)) return { kind: "ignore" };
  if (event.ctrlKey || event.metaKey || event.altKey) return { kind: "refuse" };
  const key = keyName(event.key);
  return bindable(key) ? { kind: "key", key } : { kind: "refuse" };
};

export const rebind = (bindings: Bindings, action: KeyAction, key: string): Bindings => {
  if (!bindable(key) || bindings[action] === key) return bindings;
  const other = KEY_ACTIONS.find((a) => a !== action && bindings[a] === key);
  return { ...bindings, [action]: key, ...(other ? { [other]: bindings[action] } : {}) };
};

export const bindingsFrom = (stored: unknown): Bindings => {
  if (typeof stored !== "object" || stored === null) return DEFAULT_BINDINGS;
  const saved = new Map<string, unknown>(Object.entries(stored));
  const next = { ...DEFAULT_BINDINGS };
  for (const action of KEY_ACTIONS) {
    const key = saved.get(action);
    if (typeof key === "string" && bindable(key)) next[action] = key;
  }
  const keys = KEY_ACTIONS.map((action) => next[action]);
  return new Set(keys).size === keys.length ? next : DEFAULT_BINDINGS;
};

export const keyLabel = (key: string) => (key === " " ? "Space" : key.length === 1 ? key.toUpperCase() : key);

type KeyStore = { getItem: (name: string) => string | null; setItem: (name: string, value: string) => void; removeItem: (name: string) => void };

const STORAGE_NAME = "theshed.webKeys.v1";

export const readBindings = (store: KeyStore | null): Bindings => {
  if (!store) return DEFAULT_BINDINGS;
  try {
    const raw = store.getItem(STORAGE_NAME);
    return raw === null ? DEFAULT_BINDINGS : bindingsFrom(JSON.parse(raw));
  } catch {
    return DEFAULT_BINDINGS;
  }
};

const writeBindings = (store: KeyStore | null, bindings: Bindings) => {
  if (!store) return;
  try {
    if (bindings === DEFAULT_BINDINGS) store.removeItem(STORAGE_NAME);
    else store.setItem(STORAGE_NAME, JSON.stringify(bindings));
  } catch {
    return;
  }
};

const browserStore = (): KeyStore | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

let current: Bindings | null = null;
let capturing = false;

export const keyCapturing = () => capturing;

export const setKeyCapturing = (on: boolean) => {
  capturing = on;
};

const listeners = new Set<() => void>();

export const currentBindings = (): Bindings => {
  current ??= readBindings(browserStore());
  return current;
};

export const setBindings = (next: Bindings) => {
  current = next;
  writeBindings(browserStore(), next);
  for (const listener of listeners) listener();
};

export const subscribeBindings = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
