import { afterEach, describe, expect, test, vi } from "vitest";
import { PLAINS, walkStep } from "../../shared/plains";
import { isBlocked } from "../../shared/plainsGround";
import { lineUp, targetOf } from "./plainsLineUp.mjs";
import { plainsGround } from "./plainsWalkToGate.mjs";

describe("lineUp's target, in The Ruins 2's four rooms", () => {
  // From the south-east room, (1, 0.5) is nearer but across the crossed wall's middle; (8, 5) is in the same room.
  const me = { x: 3, z: 5 };
  const behind = { x: 1, z: 0.5 };
  const open = { x: 8, z: 5 };

  test("passes over a nearer monster across the wall for one in the same room", async () => {
    const ground = await plainsGround();
    expect(Math.hypot(behind.x - me.x, behind.z - me.z)).toBeLessThan(Math.hypot(open.x - me.x, open.z - me.z));
    expect(targetOf(ground, "ruins2", me, [behind, open])).toBe(open);
  });

  test("none when every monster is behind a wall", async () => {
    expect(targetOf(await plainsGround(), "ruins2", me, [behind])).toBeNull();
  });

  test("on a map with no walls, the nearest", async () => {
    expect(targetOf(await plainsGround(), "plains1", me, [behind, open])).toBe(behind);
  });
});

describe("lineUp's `still`, for a check that must not be hurt by a throw already in the air", () => {
  afterEach(() => vi.unstubAllGlobals());

  const pageWhereAMoveEndsAt = (endsAt) => {
    const seen = { me: { x: 3, z: 5, heading: Math.PI / 2 }, now: 10_000, monsters: [] };
    const look = () => void (seen.monsters = [{ id: 1, x: 5.2, z: 4.75, bornAt: 0, inMove: seen.now < endsAt }]);
    look();
    vi.stubGlobal("window", { seen });
    const waitForFunction = async (ready, given) => {
      while (!ready(given)) {
        seen.now += 50;
        look();
      }
    };
    const down = async (key) => void (seen.me.z += key === "ArrowUp" ? -0.25 : key === "ArrowDown" ? 0.25 : 0);
    return { seen, page: { evaluate: async (fn, given) => fn(given), waitForFunction, waitForTimeout: async () => {}, keyboard: { down, up: async () => {} } } };
  };
  const asked = { side: 0.35, ahead: { min: 2.1, max: 2.45 }, spawnMs: 1000 };

  test("waits, lined up, until the monster's move is over", async () => {
    const { seen, page } = pageWhereAMoveEndsAt(12_000);
    expect(await lineUp(page, "plains1", { ...asked, still: true })).toBe("ArrowRight");
    expect(seen.now).toBeGreaterThanOrEqual(12_000);
  });

  test("without it, a monster mid-move is lined up on as before", async () => {
    const { seen, page } = pageWhereAMoveEndsAt(12_000);
    expect(await lineUp(page, "plains1", asked)).toBe("ArrowRight");
    expect(seen.now).toBeLessThan(12_000);
  });
});

describe("lineUp's `leadMs`, for a check whose skill lands a while after the press", () => {
  afterEach(() => vi.unstubAllGlobals());

  const LEAD_MS = 900;
  const pageWithAWanderer = ({ restsAt }) => {
    const seen = { me: { x: 3, z: 5, heading: Math.PI / 2 }, now: 10_000, monsters: [{ id: 1, x: 5, z: 5.1, bornAt: 0 }] };
    const step = () => {
      seen.now += 50;
      const [golem] = seen.monsters;
      if (golem.z < restsAt) seen.monsters = [{ ...golem, z: golem.z + 0.04 }];
    };
    vi.stubGlobal("window", { seen });
    const waitForFunction = async (ready, given) => {
      while (!ready(given)) step();
    };
    const down = async (key) => void (seen.me.z += key === "ArrowUp" ? -0.25 : key === "ArrowDown" ? 0.25 : 0);
    return { seen, step, page: { evaluate: async (fn, given) => fn(given), waitForFunction, keyboard: { down, up: async () => {} } } };
  };
  const asked = { side: 0.3, ahead: { min: 1.5, max: 2.8 }, spawnMs: 1000 };
  const offLineAfter = async (more) => {
    const { seen, step, page } = pageWithAWanderer({ restsAt: 7 });
    expect(await lineUp(page, "plains1", { ...asked, ...more })).toBe("ArrowRight");
    for (const until = seen.now + LEAD_MS; seen.now < until; ) step();
    return Math.abs(seen.monsters[0].z - seen.me.z);
  };

  test("one strolling across the line is passed over until it stops", async () => {
    expect(await offLineAfter({ leadMs: LEAD_MS })).toBeLessThanOrEqual(asked.side);
  });

  test("without it, it is lined up on and has walked out of the beam by then", async () => {
    expect(await offLineAfter({})).toBeGreaterThan(0.6);
  });
});

test("a fighter that is defeated stops the check at once, and the failure says so", async () => {
  vi.stubGlobal("window", { seen: { me: { x: 3, z: 5, heading: 0, hp: 0, dead: { at: 1 } }, now: 10_000, monsters: [] } });
  const page = { evaluate: async (fn, given) => fn(given), waitForFunction: async () => { throw new Error("timed out"); }, keyboard: { down: async () => {}, up: async () => {}, press: async () => {} } };
  await expect(lineUp(page, "ruins2", { side: 0.35, ahead: { min: 2.1, max: 2.45 }, spawnMs: 1000 })).rejects.toThrow("the fighter was defeated");
  vi.unstubAllGlobals();
});

describe("lineUp's `room`, for a check that pushes its monster back", () => {
  afterEach(() => vi.unstubAllGlobals());

  // The Ruins 3's west edge is x = -17: where #1050's CI had its Mage and the mummy that could go no further.
  const me = { x: -14.3, z: 2 };
  const pinned = { x: -16.9, z: 2 };
  const free = { x: -10, z: 2 };

  test("passes over a monster against the map's edge for one with ground behind it", async () => {
    const ground = await plainsGround();
    expect(targetOf(ground, "ruins3", me, [pinned, free])).toBe(pinned);
    expect(targetOf(ground, "ruins3", me, [pinned, free], 1)).toBe(free);
    expect(targetOf(ground, "ruins3", me, [pinned], 1)).toBeNull();
  });

  test("passes over one with a wall close behind it", async () => {
    const ground = await plainsGround();
    const { blocks } = ground.PLAINS.ruins3.layout;
    const wall = blocks.find((block) => block.shape === "box" && block.minX > -16);
    const z = (wall.minZ + wall.maxZ) / 2;
    const from = { x: wall.minX - 3, z };
    const against = { x: wall.minX - 0.3, z };
    expect(targetOf(ground, "ruins3", from, [against])).toBe(against);
    expect(targetOf(ground, "ruins3", from, [against], 1)).toBeNull();
  });

  test("walks away from the edge until the monster has followed it off", async () => {
    const seen = { me: { ...me, heading: -Math.PI / 2 }, now: 10_000, monsters: [{ id: 1, ...pinned, bornAt: 0 }] };
    vi.stubGlobal("window", { seen });
    const held = new Set();
    const step = () => {
      seen.now += 50;
      const by = (held.has("ArrowRight") ? 0.15 : 0) - (held.has("ArrowLeft") ? 0.15 : 0);
      seen.me.x += by;
      if (by !== 0) seen.me.heading = (Math.sign(by) * Math.PI) / 2;
      const [mummy] = seen.monsters;
      const away = seen.me.x - mummy.x;
      if (Math.abs(away) > 1.2) seen.monsters = [{ ...mummy, x: mummy.x + Math.sign(away) * 0.1, z: seen.me.z }];
    };
    const waitForFunction = async (ready, given) => {
      for (let n = 0; !ready(given); n++) {
        if (n > 200) throw new Error("timed out");
        step();
      }
    };
    const down = async (key) => {
      held.add(key);
      seen.me.z += key === "ArrowUp" ? -0.25 : key === "ArrowDown" ? 0.25 : 0;
    };
    const page = { evaluate: async (fn, given) => fn(given), waitForFunction, waitForTimeout: async () => {}, keyboard: { down, up: async (key) => void held.delete(key) } };
    expect(await lineUp(page, "ruins3", { side: 0.3, ahead: { min: 1.5, max: 2.8 }, spawnMs: 1000, room: 1 })).toBe("ArrowLeft");
    expect(seen.monsters[0].x).toBeGreaterThanOrEqual(-16);
  });
});

describe("lineUp among walls, with monsters that follow the fighter", () => {
  afterEach(() => vi.unstubAllGlobals());

  const TICK_MS = 50;
  const CHASE = 1.2;
  const seeded = (seed) => () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

  const pageIn = (map, seed) => {
    const random = seeded(seed * 7919 + 1);
    const { layout, start } = PLAINS[map];
    const { minX, maxX, minZ, maxZ } = layout.edges;
    const openSpot = () => {
      const spot = { x: minX + random() * (maxX - minX), z: minZ + random() * (maxZ - minZ) };
      return isBlocked(layout, spot) ? openSpot() : spot;
    };
    const me = { ...start, heading: 0 };
    const seen = { me, now: 10_000, monsters: Array.from({ length: 8 }, (_, id) => ({ id, ...openSpot(), bornAt: 0 })) };
    const held = new Set();
    const pull = (more, less) => Number(held.has(more)) - Number(held.has(less));
    const tick = () => {
      seen.now += TICK_MS;
      const stick = { x: pull("ArrowRight", "ArrowLeft"), z: pull("ArrowDown", "ArrowUp") };
      if (stick.x !== 0 || stick.z !== 0) {
        Object.assign(me, walkStep(me, stick, TICK_MS / 1000, map));
        me.heading = Math.atan2(stick.x, stick.z);
      }
      for (const monster of seen.monsters) {
        const away = Math.hypot(me.x - monster.x, me.z - monster.z);
        if (away > 4 || away < 0.6) continue;
        const by = (CHASE * TICK_MS) / 1000 / away;
        const next = { x: monster.x + (me.x - monster.x) * by, z: monster.z + (me.z - monster.z) * by };
        if (!isBlocked(layout, next)) Object.assign(monster, next);
      }
    };
    vi.stubGlobal("window", { seen });
    const waitForFunction = async (ready, given) => {
      for (let n = 0; !ready(given); n++) {
        if (n > 200) throw new Error("timed out");
        tick();
      }
    };
    const keyboard = { down: async (key) => void held.add(key), up: async (key) => void held.delete(key) };
    return { evaluate: async (fn, given) => structuredClone(fn(given)), waitForFunction, waitForTimeout: async () => tick(), keyboard };
  };

  test.each([
    ["ruins3", { side: 0.3, ahead: { min: 1.5, max: 2.8 }, spawnMs: 1000, room: 1 }],
    ["ruins2", { side: 0.35, ahead: { min: 0.8, max: 1.6 }, spawnMs: 1000 }],
  ])("finds one on %s wherever they stand", async (map, asked) => {
    const lost = [];
    for (let seed = 0; seed < 150; seed++) if ((await lineUp(pageIn(map, seed), map, asked)) === null) lost.push(seed);
    expect(lost).toEqual([]);
  });
});
