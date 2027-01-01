import { describe, expect, test } from "vitest";
import { nextOnMeet } from "./plainsMeet.mjs";

const { runnerImport } = await import("vite");
const { addFighter, advance, MONSTERS, newField, newFighter, PLAINS, STEP_MS } = (await runnerImport(new URL("../../shared/plains.ts", import.meta.url).pathname, { configFile: false, logLevel: "silent" })).module;
const { wayRound } = (await runnerImport(new URL("../../shared/plainsGround.ts", import.meta.url).pathname, { configFile: false, logLevel: "silent" })).module;

/** Meets one of `kind` in the room's own field, whose monsters start hurt and chasing nobody if `leftHurt`: how many strikes it took, or null if none attacked in 45 s. */
const meet = (map, kind, seed, leftHurt) => {
  const field = newField(map, 1_000_000, seed);
  addFighter(field, newFighter("me", { level: MONSTERS[kind].level, exp: 0 }, { x: 0, z: 0 }, field.now));
  for (let t = 0; t < 1500; t += STEP_MS) advance(field, field.now + STEP_MS);
  const me = field.fighters.me;
  if (leftHurt) for (const m of field.monsters) m.hp -= 100;
  let struck = null;
  let strikes = 0;
  for (let t = 0; t < 45_000; t += STEP_MS) {
    Object.assign(me, { hp: 1000, dead: false, push: null });
    const next = nextOnMeet({ me, monsters: field.monsters, now: field.now }, kind, struck);
    if (struck && next && (next.near.move || typeof next.near.stompAt === "number")) return strikes;
    me.input.walkTo = next?.act === "walk" ? wayRound(PLAINS[map].layout, me, next.near) : null;
    if (next?.act === "strike") {
      Object.assign(next.near, { hp: next.near.hp - 100, chasing: "me", damage: { me: 100 } });
      struck = { id: next.near.id, at: field.now };
      strikes++;
    }
    advance(field, field.now + STEP_MS);
  }
  return null;
};

describe("meeting a monster until it attacks", () => {
  test.each([
    ["terraces1", "blossom-hare"],
    ["terraces1", "stray-kite"],
    ["terraces2", "lantern-keeper"],
    ["terraces2", "drum-panda"],
    ["terraces3", "tile-gecko"],
    ["terraces4", "petal-mantis"],
  ])("on %s, a %s attacks, whether or not an earlier run left it hurt", (map, kind) => {
    for (let seed = 1; seed <= 10; seed++) for (const leftHurt of [false, true]) expect(meet(map, kind, seed, leftHurt), `seed ${seed}, left hurt: ${leftHurt}`).toBeGreaterThan(0);
  });

  test("a strike wears off after 10 s with no attack, so one that lost the chase is struck again", () => {
    const seen = (now) => ({ me: { x: 0, z: 0 }, monsters: [{ id: 7, kind: "stray-kite", x: 0.8, z: 0 }], now });
    expect(nextOnMeet(seen(0), "stray-kite", null)?.act).toBe("strike");
    expect(nextOnMeet(seen(9_999), "stray-kite", { id: 7, at: 0 })?.act).toBe("wait");
    expect(nextOnMeet(seen(10_000), "stray-kite", { id: 7, at: 0 })?.act).toBe("strike");
    expect(nextOnMeet(seen(0), "blossom-hare", null)).toBeNull();
  });

  test("once a strike wears off with no attack, another of the kind is tried first: a kite over a wall never swoops", () => {
    const seen = { me: { x: 0, z: 0 }, monsters: [{ id: 7, kind: "stray-kite", x: 0.8, z: 0 }, { id: 8, kind: "stray-kite", x: 4, z: 0 }], now: 10_000 };
    expect(nextOnMeet(seen, "stray-kite", { id: 7, at: 0 })?.near.id).toBe(8);
    expect(nextOnMeet(seen, "stray-kite", { id: 8, at: 0 })?.near.id).toBe(7);
  });
});
