import { afterEach, describe, expect, test, vi } from "vitest";
import { lineUp, targetOf } from "./plainsLineUp.mjs";
import { plainsGround } from "./plainsWalkToGate.mjs";

const { runnerImport } = await import("vite");
const { moveTo } = (await runnerImport(new URL("../../shared/plains.ts", import.meta.url).pathname, { configFile: false, logLevel: "silent" })).module;
/** How far a walk goes in 50 ms. */
const STEP = 0.11;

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

describe("lineUp beside a wall", () => {
  afterEach(() => vi.unstubAllGlobals());

  // Where #1141's CI had its Mage in The Ruins 3: against the lower wall, a mummy past its end and lower, another
  // monster straight above. Down into the wall hid the mummy, so it turned to the one above; a step up showed the mummy
  // again, and it went down and up until its tries ran out.
  test("walks to the wall's end, where straight down to the monster is blocked", async () => {
    const mummy = { x: 5.1, z: 3 };
    const seen = { me: { x: 2.4, z: 1.5, heading: 0 }, now: 10_000, monsters: [{ id: 1, ...mummy, bornAt: 0 }, { id: 2, x: 2.5, z: -2.5, bornAt: 0 }] };
    vi.stubGlobal("window", { seen });
    const held = new Set();
    const way = (more, less) => (held.has(more) ? STEP : 0) - (held.has(less) ? STEP : 0);
    const step = () => {
      seen.now += 50;
      const dx = way("ArrowRight", "ArrowLeft");
      const dz = way("ArrowDown", "ArrowUp");
      if (dx !== 0 || dz !== 0) seen.me = { ...moveTo(seen.me, { x: seen.me.x + dx, z: seen.me.z + dz }, "ruins3"), heading: Math.atan2(dx, dz) };
    };
    const waitForFunction = async (ready, given) => {
      for (let n = 0; !ready(given); n++) {
        if (n > 200) throw new Error("timed out");
        step();
      }
    };
    const page = { evaluate: async (fn, given) => fn(given), waitForFunction, waitForTimeout: async () => step(), keyboard: { down: async (key) => void held.add(key), up: async (key) => void held.delete(key) } };
    expect(await lineUp(page, "ruins3", { side: 0.3, ahead: { min: 1.5, max: 2.8 }, spawnMs: 1000, room: 1 })).toBe("ArrowRight");
    expect(Math.abs(seen.me.z - mummy.z)).toBeLessThanOrEqual(0.3);
  });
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
