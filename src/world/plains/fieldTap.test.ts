import { expect, test } from "vitest";
import { fieldTap, onBody, opensOwnCard, toggledOwnCard, unmodified } from "./fieldTap";
import { fixedCamera } from "./plainsCamera";

const nothing = { sign: null, fighter: null, monster: null, me: false, onStickSide: false, locked: true };

test("a tap on your own fighter opens your card and leaves the lock alone, on either side of the screen", () => {
  expect(fieldTap({ ...nothing, me: true })).toEqual({ mine: true });
  expect(fieldTap({ ...nothing, me: true, onStickSide: true })).toEqual({ mine: true });
  expect(fieldTap({ ...nothing, me: true, locked: false })).toEqual({ mine: true });
});

test("the ground off the joystick side lets go of a lock, and on it keeps it", () => {
  expect(fieldTap(nothing)).toEqual({ lock: null });
  expect(fieldTap({ ...nothing, onStickSide: true })).toBeNull();
  expect(fieldTap({ ...nothing, locked: false })).toBeNull();
});

test("a monster over your fighter is still locked on to, and another player over you opens theirs", () => {
  expect(fieldTap({ ...nothing, me: true, monster: 4 })).toEqual({ lock: 4 });
  expect(fieldTap({ ...nothing, me: true, fighter: { id: "them", tagged: false } })).toEqual({ fighter: "them" });
});

test("a signpost comes first, then a name tag, then a monster, then a body", () => {
  expect(fieldTap({ ...nothing, sign: "sign", me: true, monster: 1 })).toEqual({ quests: "sign" });
  expect(fieldTap({ ...nothing, fighter: { id: "them", tagged: true }, monster: 1 })).toEqual({ fighter: "them" });
  expect(fieldTap({ ...nothing, fighter: { id: "them", tagged: false }, monster: 1 })).toEqual({ lock: 1 });
});

test("your body is the area just above your feet, as wide as another player's", () => {
  const cam = fixedCamera(400, 800, 60, { x: 5, z: 5 });
  const foot = cam.project([5, 0, 5]);
  expect(onBody(cam, { x: 5, z: 5 }, foot.x, foot.y - 0.75 * cam.k)).toBe(true);
  expect(onBody(cam, { x: 5, z: 5 }, foot.x + 0.6 * cam.k, foot.y - 0.75 * cam.k)).toBe(true);
  expect(onBody(cam, { x: 5, z: 5 }, foot.x + 0.8 * cam.k, foot.y - 0.75 * cam.k)).toBe(false);
  expect(onBody(cam, { x: 5, z: 5 }, foot.x, foot.y - 2 * cam.k)).toBe(false);
});

test("C opens your own card, closes it when it is open, and swaps another player's card for yours", () => {
  expect(toggledOwnCard(null, "me")).toBe("me");
  expect(toggledOwnCard("me", "me")).toBeNull();
  expect(toggledOwnCard("them", "me")).toBe("me");
  expect(toggledOwnCard(null, null)).toBeNull();
});

test("C on its own opens your card, but Cmd, Ctrl or Alt with C is left to the browser", () => {
  const bare = { metaKey: false, ctrlKey: false, altKey: false };
  expect(opensOwnCard("c", bare)).toBe(true);
  expect(opensOwnCard("x", bare)).toBe(false);
  expect(opensOwnCard("c", { ...bare, metaKey: true })).toBe(false);
  expect(opensOwnCard("c", { ...bare, ctrlKey: true })).toBe(false);
  expect(opensOwnCard("c", { ...bare, altKey: true })).toBe(false);
});

test("a key pressed with Cmd, Ctrl or Alt is not a bare press", () => {
  const bare = { metaKey: false, ctrlKey: false, altKey: false };
  expect(unmodified(bare)).toBe(true);
  expect(unmodified({ ...bare, metaKey: true })).toBe(false);
  expect(unmodified({ ...bare, ctrlKey: true })).toBe(false);
  expect(unmodified({ ...bare, altKey: true })).toBe(false);
});
