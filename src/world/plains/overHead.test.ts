import { describe, expect, test } from "vitest";
import { BUBBLE_MS, EMOTE_MS, EMOTES } from "../../../shared/world";
import { overHeadOf, talkerOf, talkUntil, type Talker } from "./overHead";

const ann: Talker = { member: "m-ann", me: false, say: { text: "over here", at: 10_000 }, act: { emote: "wave", at: 12_000 } };
const me: Talker = { member: "m-me", me: true, act: { emote: "cheer", at: 10_000 } };

describe("what shows over a fighter", () => {
  test("their line while the World's bubble would show it, fading in and out the same way", () => {
    expect(overHeadOf(ann, 9_000, false)).toBeNull();
    expect(overHeadOf({ ...ann, act: undefined }, 10_000 + BUBBLE_MS / 2, false)).toEqual({ line: "over here", lineFade: 1, emoteRise: 0 });
    expect(overHeadOf({ ...ann, act: undefined }, 10_000 + BUBBLE_MS - 200, false)?.lineFade).toBeCloseTo(0.5);
    expect(overHeadOf({ ...ann, act: undefined }, 10_000 + BUBBLE_MS, false)).toBeNull();
  });

  test("a line holds still under the battery saver", () => {
    expect(overHeadOf({ ...ann, act: undefined }, 10_000 + BUBBLE_MS - 200, true)?.lineFade).toBe(1);
  });

  test("a reaction's icon rises for EMOTE_MS, beside any line", () => {
    expect(overHeadOf(ann, 12_000 + EMOTE_MS / 2, false)).toEqual({ line: "over here", lineFade: 1, emote: EMOTES.wave.icon, emoteRise: 0.5 });
    expect(overHeadOf({ ...ann, say: undefined }, 12_000 + EMOTE_MS, false)).toBeNull();
  });

  test("a reaction the phone sent a moment ahead of the server's clock starts at the bottom", () => {
    expect(overHeadOf(me, 9_900, false)).toEqual({ emote: EMOTES.cheer.icon, emoteRise: 0, lineFade: 1 });
  });

  test("an emote id this app doesn't know shows nothing", () => {
    expect(overHeadOf({ member: "m", me: false, act: { emote: "moonwalk", at: 10_000 } }, 10_500, false)).toBeNull();
  });
});

describe("whose talk a fighter shows", () => {
  const talkers = [ann, me];
  test("your own fighter shows yours, found without the room naming your member", () => {
    expect(talkerOf(talkers, {}, true)).toBe(me);
  });

  test("another fighter shows the World member the room named for them", () => {
    expect(talkerOf(talkers, { member: "m-ann" }, false)).toBe(ann);
    expect(talkerOf(talkers, { member: "m-me" }, false)).toBeUndefined();
  });

  test("a fighter the room named no member for, from an older room, shows nothing", () => {
    expect(talkerOf(talkers, {}, false)).toBeUndefined();
    expect(talkerOf(talkers, { member: "m-gone" }, false)).toBeUndefined();
  });
});

describe("how long the field draws talk over heads", () => {
  test("until the last bubble or reaction is gone", () => {
    expect(talkUntil([ann, me])).toBe(Math.max(10_000 + BUBBLE_MS, 12_000 + EMOTE_MS));
    expect(talkUntil([me])).toBe(10_000 + EMOTE_MS);
  });

  test("not at all when nobody has said or done anything this app can show", () => {
    expect(talkUntil([])).toBeNull();
    expect(talkUntil([{ member: "m", me: false, act: { emote: "moonwalk", at: 10_000 } }])).toBeNull();
  });
});
