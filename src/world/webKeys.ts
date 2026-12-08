import { SKILL_RINGS, ULTIMATE_KEY } from "./plains/hudLayout";

export type KeysPlace = "plains" | "world";
export type Shortcut = "chat" | "map" | "bag" | "skills" | "quests" | "card" | "close" | "keys";
export type KeyPanel = "map" | "bag" | "skills" | "quests" | "settings" | "keys" | "card" | "fighter";

type KeyRow = { keys: readonly string[]; shown: string; does: string; where: readonly KeysPlace[]; shortcut?: Shortcut };

export const MOVE_KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  w: [0, -1],
  s: [0, 1],
};
export const SWING_KEY = " ";
const POTION_KEY = "1";
const BOTH: readonly KeysPlace[] = ["plains", "world"];
const PLAINS_ONLY: readonly KeysPlace[] = ["plains"];

export const WEB_KEYS: readonly KeyRow[] = [
  { keys: Object.keys(MOVE_KEYS), shown: "W A S D or arrows", does: "Walk", where: PLAINS_ONLY },
  { keys: [SWING_KEY], shown: "Space", does: "Attack", where: PLAINS_ONLY },
  { keys: SKILL_RINGS.map((ring) => ring.key), shown: SKILL_RINGS.map((ring) => ring.key.toUpperCase()).join(" "), does: "Use the skill in that slot", where: PLAINS_ONLY },
  { keys: [ULTIMATE_KEY], shown: ULTIMATE_KEY.toUpperCase(), does: "Use your Ultimate", where: PLAINS_ONLY },
  { keys: [POTION_KEY], shown: "1", does: "Drink a potion", where: PLAINS_ONLY },
  { keys: ["Enter"], shown: "Enter", does: "Chat. Enter again sends, or closes an empty chat", where: BOTH, shortcut: "chat" },
  { keys: ["m"], shown: "M", does: "World map", where: BOTH, shortcut: "map" },
  { keys: ["b"], shown: "B", does: "Bag", where: BOTH, shortcut: "bag" },
  { keys: ["k"], shown: "K", does: "Skills", where: BOTH, shortcut: "skills" },
  { keys: ["j"], shown: "J", does: "Quests", where: BOTH, shortcut: "quests" },
  { keys: ["c"], shown: "C", does: "Your fighter card", where: PLAINS_ONLY, shortcut: "card" },
  { keys: ["Escape"], shown: "Esc", does: "Close what's open, or Settings when nothing is", where: BOTH, shortcut: "close" },
  { keys: ["?", "h"], shown: "? or H", does: "These keys", where: BOTH, shortcut: "keys" },
];

export const keysFor = (where: KeysPlace) => WEB_KEYS.filter((row) => row.where.includes(where));

export const keyName = (key: string) => (key.length === 1 ? key.toLowerCase() : key);

type Pressed = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean };

export const drinksPotion = (event: Pressed & { repeat: boolean }) => event.key === POTION_KEY && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey;

export const shortcutOf = (event: Pressed, where: KeysPlace): Shortcut | null => {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = keyName(event.key);
  return WEB_KEYS.find((row) => row.shortcut && row.where.includes(where) && row.keys.includes(key))?.shortcut ?? null;
};

const TYPING_TAGS: readonly string[] = ["INPUT", "TEXTAREA", "SELECT"];

export const typingIn = (target: unknown) =>
  typeof target === "object" &&
  target !== null &&
  (("isContentEditable" in target && target.isContentEditable === true) || ("tagName" in target && typeof target.tagName === "string" && TYPING_TAGS.includes(target.tagName)));

const MENU_TABS: readonly KeyPanel[] = ["skills", "quests", "settings"];

type KeyOutcome = { open: KeyPanel } | { close: KeyPanel } | { chat: true } | null;

export const keyOutcome = (shortcut: Exclude<Shortcut, "close">, open: KeyPanel | null, busy: boolean): KeyOutcome => {
  if (shortcut === "chat") return open === null && !busy ? { chat: true } : null;
  if (open === shortcut) return { close: shortcut };
  if (busy) return null;
  if (open === null) return { open: shortcut };
  if (shortcut === "card" && open === "fighter") return { open: shortcut };
  return MENU_TABS.includes(shortcut) && MENU_TABS.includes(open) ? { open: shortcut } : null;
};

export const closeTopmost = (layers: readonly (readonly [boolean, () => void])[]) => {
  const top = layers.find(([open]) => open);
  top?.[1]();
  return top !== undefined;
};

export const fighterPanelOf = (open: string | null, me: string | null, shown: boolean): KeyPanel | null => (open === null || !shown ? null : open === me ? "card" : "fighter");

export const swallowsHeldPress = (key: string, repeat: boolean, playFree: boolean) => repeat && !playFree && (key === SWING_KEY || key === "Enter");

export const playKeysFree = (busy: boolean, panel: KeyPanel | null) => !busy && panel === null;
