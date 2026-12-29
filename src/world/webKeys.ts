import { ARROWS, currentBindings, keyLabel, keyName, SKILL_ACTIONS, type Bindings, type KeyAction } from "./keyBindings";

export type KeysPlace = "plains" | "world";
export type Shortcut = "chat" | "map" | "bag" | "skills" | "quests" | "card" | "close" | "keys";
export type KeyPanel = "map" | "bag" | "skills" | "quests" | "settings" | "keys" | "card" | "fighter";

type RowSpec = { action?: KeyAction; fixed?: readonly string[]; fixedShown?: string; does: string; where: readonly KeysPlace[]; shortcut?: Shortcut };
type KeyRow = { action: KeyAction | null; keys: readonly string[]; shown: string; extra: string | null; extraFirst: boolean; does: string; where: readonly KeysPlace[]; shortcut: Shortcut | null };

const BOTH: readonly KeysPlace[] = ["plains", "world"];
const PLAINS_ONLY: readonly KeysPlace[] = ["plains"];
const WALKS: readonly (readonly [KeyAction, (typeof ARROWS)[number], string, string, readonly [number, number]])[] = [
  ["up", "ArrowUp", "\u2191", "Walk up", [0, -1]],
  ["left", "ArrowLeft", "\u2190", "Walk left", [-1, 0]],
  ["down", "ArrowDown", "\u2193", "Walk down", [0, 1]],
  ["right", "ArrowRight", "\u2192", "Walk right", [1, 0]],
];

const ROWS: readonly RowSpec[] = [
  ...WALKS.map(([action, arrow, glyph, does]) => ({ action, fixed: [arrow], fixedShown: glyph, does, where: PLAINS_ONLY })),
  { action: "attack", does: "Attack", where: PLAINS_ONLY },
  ...SKILL_ACTIONS.map((action, i) => ({ action, does: `Skill in slot ${i + 1}`, where: PLAINS_ONLY })),
  { action: "ultimate", does: "Use your Ultimate", where: PLAINS_ONLY },
  { action: "potion", does: "Drink a potion", where: PLAINS_ONLY },
  { action: "chat", does: "Chat. Press again to send, or to close an empty chat", where: BOTH, shortcut: "chat" },
  { action: "map", does: "World map", where: BOTH, shortcut: "map" },
  { action: "bag", does: "Bag", where: BOTH, shortcut: "bag" },
  { action: "skills", does: "Skills", where: BOTH, shortcut: "skills" },
  { action: "quests", does: "Quests", where: BOTH, shortcut: "quests" },
  { action: "card", does: "Your fighter card", where: PLAINS_ONLY, shortcut: "card" },
  { fixed: ["Escape"], fixedShown: "Esc", does: "Close what's open, or Settings when nothing is", where: BOTH, shortcut: "close" },
  { action: "keys", fixed: ["?"], fixedShown: "?", does: "These keys", where: BOTH, shortcut: "keys" },
];

const rowOf = (spec: RowSpec, bindings: Bindings): KeyRow => {
  const bound = spec.action ? [bindings[spec.action]] : [];
  const fixed = spec.fixed ?? [];
  const extraFirst = spec.action === "keys";
  const extra = spec.fixedShown ?? null;
  const shown = [...(extra && extraFirst ? [extra] : []), ...bound.map(keyLabel), ...(extra && !extraFirst ? [extra] : [])].join(" or ");
  return { action: spec.action ?? null, keys: [...bound, ...fixed], shown, extra: spec.action ? extra : null, extraFirst, does: spec.does, where: spec.where, shortcut: spec.shortcut ?? null };
};

export const keysFor = (where: KeysPlace, bindings: Bindings = currentBindings()) => ROWS.filter((spec) => spec.where.includes(where)).map((spec) => rowOf(spec, bindings));

export const allKeys = (bindings: Bindings) => ROWS.map((spec) => rowOf(spec, bindings));

export const moveOf = (key: string, bindings: Bindings = currentBindings()): readonly [number, number] | null =>
  WALKS.find(([action, arrow]) => key === arrow || key === bindings[action])?.[4] ?? null;

export const skillSlotOf = (key: string, bindings: Bindings = currentBindings()) => SKILL_ACTIONS.findIndex((action) => bindings[action] === key);

type Pressed = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean };

export const drinksPotion = (event: Pressed & { repeat: boolean }, bindings: Bindings = currentBindings()) =>
  keyName(event.key) === bindings.potion && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey;

export const steersOrAttacks = (event: Pressed, bindings: Bindings = currentBindings()) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const key = keyName(event.key);
  return moveOf(key, bindings) !== null || key === bindings.attack;
};

export const shortcutOf = (event: Pressed, where: KeysPlace, bindings: Bindings = currentBindings()): Shortcut | null => {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = keyName(event.key);
  return keysFor(where, bindings).find((row) => row.shortcut && row.keys.includes(key))?.shortcut ?? null;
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

export const swallowsHeldPress = (key: string, repeat: boolean, playFree: boolean) => repeat && !playFree && (key === " " || key === "Enter");

export const playKeysFree = (busy: boolean, panel: KeyPanel | null) => !busy && panel === null;
