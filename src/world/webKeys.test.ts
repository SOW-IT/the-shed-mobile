import { describe, expect, test } from "vitest";
import { DEFAULT_BINDINGS, keyName, rebind } from "./keyBindings";
import { allKeys, closeTopmost, drinksPotion, swallowsHeldPress, fighterPanelOf, keyOutcome, keysFor, moveOf, playKeysFree, shortcutOf, skillSlotOf, steersOrAttacks, typingIn } from "./webKeys";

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
    for (const key of ["w", "a", "s", "d", "ArrowUp", " ", "1", "q", "t"]) expect(shortcutOf(press(key), "plains")).toBeNull();
  });

  test("follows custom bindings at once", () => {
    const custom = rebind(DEFAULT_BINDINGS, "bag", "i");
    expect(shortcutOf(press("i"), "world", custom)).toBe("bag");
    expect(shortcutOf(press("b"), "world", custom)).toBeNull();
    expect(shortcutOf(press("?"), "world", rebind(DEFAULT_BINDINGS, "keys", "g"))).toBe("keys");
    expect(shortcutOf(press("g"), "world", rebind(DEFAULT_BINDINGS, "keys", "g"))).toBe("keys");
    expect(shortcutOf(press("Escape"), "plains", custom)).toBe("close");
  });
});

test("no key is bound twice", () => {
  const keys = keysFor("plains").flatMap((row) => row.keys);
  expect(new Set(keys).size).toBe(keys.length);
});

test("walking keeps the arrows when the letters are rebound", () => {
  const custom = rebind(DEFAULT_BINDINGS, "up", "i");
  expect(moveOf("i", custom)).toEqual([0, -1]);
  expect(moveOf("ArrowUp", custom)).toEqual([0, -1]);
  expect(moveOf("w", custom)).toBeNull();
  expect(moveOf("a")).toEqual([-1, 0]);
});

test("skill slots follow their bindings", () => {
  expect(skillSlotOf("q")).toBe(0);
  expect(skillSlotOf("f")).toBe(3);
  expect(skillSlotOf("q", rebind(DEFAULT_BINDINGS, "skill1", "z"))).toBe(-1);
  expect(skillSlotOf("z", rebind(DEFAULT_BINDINGS, "skill1", "z"))).toBe(0);
});

test("the keys card lists walking and skills only in the Plains", () => {
  expect(keysFor("plains").map((row) => row.does)).toContain("Walk up");
  expect(keysFor("world").map((row) => row.does)).not.toContain("Walk up");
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

  test("1 follows its binding", () => {
    expect(drinksPotion({ ...key1, key: "g" }, rebind(DEFAULT_BINDINGS, "potion", "g"))).toBe(true);
    expect(drinksPotion(key1, rebind(DEFAULT_BINDINGS, "potion", "g"))).toBe(false);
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

test("the keys card lists every action in both places so a swap is never hidden", () => {
  const swapped = rebind(DEFAULT_BINDINGS, "bag", "e");
  const rows = allKeys(swapped);
  expect(rows.map((row) => row.action)).toEqual(expect.arrayContaining(["skill2", "bag", "up", "attack", "card"]));
  expect(rows.find((row) => row.action === "skill2")?.keys).toContain("b");
  expect(rows.find((row) => row.action === "skill2")?.where).not.toContain("world");
  expect(rows.find((row) => row.action === "bag")?.keys).toContain("e");
});

describe("steersOrAttacks", () => {
  test("walk keys, arrows and the attack key steer or attack", () => {
    expect(steersOrAttacks(press("a"))).toBe(true);
    expect(steersOrAttacks(press("ArrowUp"))).toBe(true);
    expect(steersOrAttacks(press(" "))).toBe(true);
    expect(steersOrAttacks(press("m"))).toBe(false);
  });

  test("Cmd, Ctrl or Alt with a walk or attack key is left to the browser, so it never sticks as held", () => {
    for (const mod of ["metaKey", "ctrlKey", "altKey"] as const) {
      expect(steersOrAttacks({ ...press("a"), [mod]: true })).toBe(false);
      expect(steersOrAttacks({ ...press("d"), [mod]: true })).toBe(false);
      expect(steersOrAttacks({ ...press(" "), [mod]: true })).toBe(false);
    }
  });

  test("a rebound attack key follows the bindings", () => {
    const bindings = rebind(DEFAULT_BINDINGS, "attack", "x");
    expect(steersOrAttacks(press("x"), bindings)).toBe(true);
    expect(steersOrAttacks(press(" "), bindings)).toBe(false);
  });
});

test("on the defeat card Esc still closes a panel over it, but never falls back to Settings", () => {
  let closed = "";
  const layers = (mapOpen: boolean, stuck: boolean) =>
    closeTopmost([
      [mapOpen, () => (closed = "map")],
      [!stuck, () => (closed = "settings")],
    ]);
  expect(layers(true, true)).toBe(true);
  expect(closed).toBe("map");
  closed = "";
  expect(layers(false, true)).toBe(false);
  expect(closed).toBe("");
  expect(layers(false, false)).toBe(true);
  expect(closed).toBe("settings");
});
