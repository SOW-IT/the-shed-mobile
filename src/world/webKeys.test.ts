import { describe, expect, test } from "vitest";
import { closeTopmost, drinksPotion, swallowsHeldPress, fighterPanelOf, keyName, keyOutcome, keysFor, MOVE_KEYS, playKeysFree, shortcutOf, SWING_KEY, typingIn, WEB_KEYS } from "./webKeys";

const press = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, ...mods });

describe("shortcutOf", () => {
  test("binds the decided keymap in both places", () => {
    for (const where of ["plains", "world"] as const) {
      expect(shortcutOf(press("Enter"), where)).toBe("chat");
      expect(shortcutOf(press("m"), where)).toBe("map");
      expect(shortcutOf(press("b"), where)).toBe("bag");
      expect(shortcutOf(press("k"), where)).toBe("skills");
      expect(shortcutOf(press("j"), where)).toBe("quests");
      expect(shortcutOf(press("Escape"), where)).toBe("close");
      expect(shortcutOf(press("?"), where)).toBe("keys");
      expect(shortcutOf(press("h"), where)).toBe("keys");
    }
  });

  test("reads letters the same with Shift or Caps Lock", () => {
    expect(shortcutOf(press("M"), "plains")).toBe("map");
    expect(shortcutOf(press("H"), "world")).toBe("keys");
  });

  test("C is your fighter card, in the Plains only", () => {
    expect(shortcutOf(press("c"), "plains")).toBe("card");
    expect(shortcutOf(press("C"), "plains")).toBe("card");
    expect(shortcutOf(press("c"), "world")).toBeNull();
    expect(shortcutOf(press("c", { metaKey: true }), "plains")).toBeNull();
  });

  test("ignores keys held with Ctrl, Cmd or Alt", () => {
    expect(shortcutOf(press("m", { metaKey: true }), "plains")).toBeNull();
    expect(shortcutOf(press("b", { ctrlKey: true }), "world")).toBeNull();
    expect(shortcutOf(press("Enter", { altKey: true }), "plains")).toBeNull();
  });

  test("movement, attack and skill keys are not shortcuts", () => {
    for (const key of [...Object.keys(MOVE_KEYS), SWING_KEY, "1", "q"]) expect(shortcutOf(press(key), "plains")).toBeNull();
  });
});

test("no key is bound twice", () => {
  const keys = WEB_KEYS.flatMap((row) => row.keys);
  expect(new Set(keys).size).toBe(keys.length);
});

test("the keys card lists walking and skills only in the Plains", () => {
  expect(keysFor("plains").map((row) => row.does)).toContain("Walk");
  expect(keysFor("world").map((row) => row.does)).not.toContain("Walk");
  expect(keysFor("world").map((row) => row.shown)).toEqual(["Enter", "M", "B", "K", "J", "Esc", "? or H"]);
});

test("keyName lowercases single characters only", () => {
  expect(keyName("M")).toBe("m");
  expect(keyName("Escape")).toBe("Escape");
});

describe("typingIn", () => {
  test("is true in text fields and editable content", () => {
    expect(typingIn({ tagName: "INPUT" })).toBe(true);
    expect(typingIn({ tagName: "TEXTAREA" })).toBe(true);
    expect(typingIn({ tagName: "SELECT" })).toBe(true);
    expect(typingIn({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  test("is false elsewhere", () => {
    expect(typingIn({ tagName: "DIV", isContentEditable: false })).toBe(false);
    expect(typingIn({ tagName: "BODY" })).toBe(false);
    expect(typingIn(null)).toBe(false);
    expect(typingIn({})).toBe(false);
  });
});

describe("keyOutcome", () => {
  test("opens a panel when nothing is open", () => {
    expect(keyOutcome("map", null, false)).toEqual({ open: "map" });
    expect(keyOutcome("keys", null, false)).toEqual({ open: "keys" });
  });

  test("the same key closes its own panel, even when busy", () => {
    expect(keyOutcome("bag", "bag", false)).toEqual({ close: "bag" });
    expect(keyOutcome("map", "map", true)).toEqual({ close: "map" });
  });

  test("switches between menu tabs but not from the map or bag", () => {
    expect(keyOutcome("quests", "skills", false)).toEqual({ open: "quests" });
    expect(keyOutcome("skills", "settings", false)).toEqual({ open: "skills" });
    expect(keyOutcome("skills", "map", false)).toBeNull();
    expect(keyOutcome("map", "bag", false)).toBeNull();
  });

  test("chat opens only with nothing open", () => {
    expect(keyOutcome("chat", null, false)).toEqual({ chat: true });
    expect(keyOutcome("chat", "map", false)).toBeNull();
    expect(keyOutcome("chat", null, true)).toBeNull();
  });

  test("does nothing new while something else covers the screen", () => {
    expect(keyOutcome("map", null, true)).toBeNull();
  });

  test("C toggles your card and swaps another player's card for yours", () => {
    expect(keyOutcome("card", null, false)).toEqual({ open: "card" });
    expect(keyOutcome("card", "card", false)).toEqual({ close: "card" });
    expect(keyOutcome("card", "fighter", false)).toEqual({ open: "card" });
  });

  test("C does nothing while another panel or overlay is open", () => {
    for (const open of ["map", "bag", "skills", "quests", "settings", "keys"] as const) expect(keyOutcome("card", open, false)).toBeNull();
    expect(keyOutcome("card", null, true)).toBeNull();
    expect(keyOutcome("card", "fighter", true)).toBeNull();
  });

  test("other keys leave a player's card alone", () => {
    expect(keyOutcome("map", "fighter", false)).toBeNull();
    expect(keyOutcome("map", "card", false)).toBeNull();
    expect(keyOutcome("chat", "card", false)).toBeNull();
  });
});

describe("closeTopmost", () => {
  test("runs only the first open layer", () => {
    const ran: string[] = [];
    const closed = closeTopmost([
      [false, () => ran.push("a")],
      [true, () => ran.push("b")],
      [true, () => ran.push("c")],
    ]);
    expect(closed).toBe(true);
    expect(ran).toEqual(["b"]);
  });

  test("reports when nothing was open", () => {
    expect(closeTopmost([[false, () => undefined]])).toBe(false);
  });
});

describe("fighterPanelOf", () => {
  test("names your card and another player's card while they are in view", () => {
    expect(fighterPanelOf("me", "me", true)).toBe("card");
    expect(fighterPanelOf("them", "me", true)).toBe("fighter");
  });

  test("a card whose fighter left the map is not a panel, so keys and Esc work again", () => {
    expect(fighterPanelOf("them", "me", false)).toBeNull();
    expect(fighterPanelOf("them", "me", false) === null && keyOutcome("map", fighterPanelOf("them", "me", false), false)).toEqual({ open: "map" });
    expect(fighterPanelOf(null, "me", true)).toBeNull();
  });
});

describe("playKeysFree", () => {
  test("walking, Space and skill keys play only with nothing open", () => {
    expect(playKeysFree(false, null)).toBe(true);
  });

  test("with a panel or dialog open they are left to it", () => {
    for (const panel of ["map", "bag", "skills", "quests", "settings", "keys", "card", "fighter"] as const) expect(playKeysFree(false, panel)).toBe(false);
    expect(playKeysFree(true, null)).toBe(false);
  });
});

describe("drinksPotion", () => {
  const key1 = { ...press("1"), repeat: false };

  test("1 drinks the slot's potion", () => {
    expect(drinksPotion(key1)).toBe(true);
  });

  test("a held 1 drinks once, and Cmd, Ctrl or Alt with 1 is left to the browser", () => {
    expect(drinksPotion({ ...key1, repeat: true })).toBe(false);
    expect(drinksPotion({ ...key1, metaKey: true })).toBe(false);
    expect(drinksPotion({ ...key1, ctrlKey: true })).toBe(false);
    expect(drinksPotion({ ...key1, altKey: true })).toBe(false);
    expect(drinksPotion({ ...key1, key: "2" })).toBe(false);
  });

  test("the keys card lists 1 in the Plains only", () => {
    expect(keysFor("plains").find((row) => row.shown === "1")?.does).toBe("Drink a potion");
    expect(keysFor("world").some((row) => row.shown === "1")).toBe(false);
    expect(shortcutOf(press("1"), "plains")).toBeNull();
  });
});

test("the keys card lists T for the Ultimate in the Plains only, and T is no shortcut", () => {
  expect(keysFor("plains").find((row) => row.shown === "T")?.does).toBe("Use your Ultimate");
  expect(keysFor("world").some((row) => row.shown === "T")).toBe(false);
  expect(shortcutOf(press("t"), "plains")).toBeNull();
});

describe("swallowsHeldPress", () => {
  test("a Space or Enter held from before a dialog opened never presses its button", () => {
    expect(swallowsHeldPress(" ", true, false)).toBe(true);
    expect(swallowsHeldPress("Enter", true, false)).toBe(true);
  });

  test("a fresh press in the dialog, or a held Space in play, goes through", () => {
    expect(swallowsHeldPress(" ", false, false)).toBe(false);
    expect(swallowsHeldPress("Enter", false, false)).toBe(false);
    expect(swallowsHeldPress(" ", true, true)).toBe(false);
    expect(swallowsHeldPress("Tab", true, false)).toBe(false);
  });
});
