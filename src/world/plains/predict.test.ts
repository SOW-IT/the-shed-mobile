import "../../../test/openMeadow";
import { describe, expect, test } from "vitest";
import { addFighter, advance, arrivalSpot, blinkEnd, edgesOf, headingToLock, lockOn, GATE_SPOTS, PIERCE_MS, PIERCE_SAFE_LEEWAY_MS, pierceSafeMs, inBounds, KNOCK_MS, KNOCKBACK, knockFor, newFighter, newField, PLAINS, PLAINS_MAPS, PRESS_KEEP_MS, pushEnd, steer, SWING_MS, swingMs, TREE_TRUNK, treesOf, type PlainsMap, streamStep } from "../../../shared/plains";
import { clearWay } from "../../../shared/plainsGround";
import { dodgeSafeMs, RUSH_GRACE_MS } from "../../../shared/plainsJobs";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { randomLook, WALK_SPEED } from "../../../shared/world";
import { onWalledRuins } from "../../../test/walledRuins";
import { blinkOwn, bumpProof, heardOwn, hpWhileDrinking, LEAD_MS, moveOwn, nextAttackFacing, nextLocalSwing, pushOwn, safeAfterCast, safeAfterRelease, safeAfterRush, shownOwn, shownSwingAt, startOwn, type AttackFacing, type Own } from "./predict";

const fighter = (over: Partial<SeenFighter> = {}): SeenFighter => ({
  id: "me",
  x: 0,
  z: 0,
  heading: 0,
  walking: false,
  level: 1,
  exp: 0,
  hp: 50,
  swingAt: null,
  guardUntil: 0,
  lockedOn: null,
  portalSince: null,
  dead: false,
  name: "Sweep S.",
  look: randomLook(() => 0.5),
  ...over,
});

describe("your own fighter on the phone", () => {
  const walk = (own: Own, stick: { x: number; z: number } | null, from: number, to: number) => {
    let at = own;
    for (let t = from; t <= to; t += 16) at = moveOwn(at, { map: "plains1", stick, walkTo: null, swinging: false }, t);
    return at;
  };

  test("the stick moves you at walking speed, every frame, before the room answers", () => {
    const own = walk(startOwn(fighter(), 1000), { x: 1, z: 0 }, 1000, 2000);
    expect(own.x).toBeCloseTo(WALK_SPEED * 0.992, 1);
    expect(own.heading).toBeCloseTo(Math.PI / 2);
    expect(own.walking).toBe(true);
  });

  test("a room update that agrees with where you were a round trip ago changes nothing", () => {
    const own = walk(startOwn(fighter(), 1000), { x: 1, z: 0 }, 1000, 2000);
    const was = own.history.find((h) => h.at >= 1800);
    const heard = heardOwn(own, fighter({ x: was?.x ?? 0 }), 1800, 2000, "plains1");
    expect(heard.fix).toEqual({ x: 0, z: 0 });
  });

  test("a frame keeps the points it already had instead of copying them, and drops those over 1.5 s old", () => {
    const own = walk(startOwn(fighter(), 1000), { x: 1, z: 0 }, 1000, 3000);
    const next = moveOwn(own, { map: "plains1", stick: { x: 1, z: 0 }, walkTo: null, swinging: false }, 3016);
    const kept = own.history.filter((h) => h.at >= 3016 - 1500);
    expect(kept.length).toBeLessThan(own.history.length);
    expect(next.history.slice(0, -1)).toHaveLength(kept.length);
    next.history.slice(0, -1).forEach((h, i) => expect(h).toBe(kept[i]));
    expect(next.history.at(-1)).toEqual({ at: 3016, x: next.x, z: next.z });
    expect(own.history.at(-1)?.at).toBe(3000);
  });

  test("a correction moves the whole history with you, so the next check still lines up", () => {
    const own = walk(startOwn(fighter(), 1000), null, 1000, 1500);
    const heard = heardOwn(own, fighter({ x: 0.5 }), 1500, 1500, "plains1");
    const next = moveOwn(heard, { map: "plains1", stick: null, walkTo: null, swinging: false }, 1516);
    const shift = next.x - own.x;
    expect(shift).toBeGreaterThan(0);
    next.history.slice(0, -1).forEach((h, i) => {
      expect(h).not.toBe(own.history[i]);
      expect(h.at).toBe(own.history[i].at);
      expect(h.x).toBeCloseTo(own.history[i].x + shift);
    });
    expect(own.history.every((h) => h.x === 0)).toBe(true);
  });

  test("a disagreement is worked off over a few frames, not in one jump", () => {
    const own = startOwn(fighter(), 1000);
    const heard = heardOwn(own, fighter({ x: 0.5 }), 1000, 1000, "plains1");
    const next = moveOwn(heard, { map: "plains1", stick: null, walkTo: null, swinging: false }, 1016);
    expect(next.x).toBeGreaterThan(0);
    expect(next.x).toBeLessThan(0.1);
    const later = walk(next, null, 1032, 3000);
    expect(later.x).toBeCloseTo(0.5, 2);
  });

  test("far from the room, or down, you snap to it", () => {
    const own = startOwn(fighter(), 1000);
    expect(heardOwn(own, fighter({ x: 5 }), 1000, 1000, "plains1").x).toBe(5);
    expect(heardOwn(own, fighter({ x: 0.2, dead: true, heading: 2 }), 1000, 1000, "plains1")).toMatchObject({ x: 0.2, heading: 2 });
  });

  test("tapping the ground walks you there, swinging holds you, and the stick overrides a tap", () => {
    let own = moveOwn(startOwn(fighter(), 1000), { map: "plains1", stick: null, walkTo: { x: 0, z: 1 }, swinging: false }, 1000);
    own = walk(own, null, 1016, 2000);
    expect(own.z).toBeCloseTo(1, 5);
    expect(own.walking).toBe(false);
    const held = moveOwn(own, { map: "plains1", stick: { x: 1, z: 0 }, walkTo: null, swinging: true }, 2100);
    expect(held.x).toBe(own.x);
    const tapped = moveOwn(own, { map: "plains1", stick: null, walkTo: { x: 3, z: 1 }, swinging: false }, 2100);
    expect(moveOwn(tapped, { map: "plains1", stick: { x: 0, z: -1 }, walkTo: null, swinging: false }, 2200).walkTo).toBeNull();
    expect(shownOwn(tapped, fighter({ hp: 7 }))).toMatchObject({ hp: 7, x: tapped.x, walking: true });
    expect(shownOwn(tapped, fighter({ dead: true, heading: 1 })).heading).toBe(1);
  });

  test("a swing starts when you press, repeats while held, and the room's copy of it isn't played twice", () => {
    let swing = nextLocalSwing({ at: null, lastEnd: 0 }, false, false, 1000);
    expect(swing).toEqual({ at: null, lastEnd: 0 });
    swing = nextLocalSwing(swing, true, false, 1000);
    expect(swing.at).toBe(1000);
    expect(nextLocalSwing(swing, true, false, 1500)).toBe(swing);
    expect(shownSwingAt(swing, 1080, 1500)).toBe(1000);
    const again = nextLocalSwing(swing, true, false, 1000 + SWING_MS);
    expect(again).toEqual({ at: 1000 + SWING_MS, lastEnd: 1000 + SWING_MS });
    const released = nextLocalSwing(again, false, false, 1000 + 2 * SWING_MS);
    expect(released).toEqual({ at: null, lastEnd: 1000 + 2 * SWING_MS });
    expect(shownSwingAt(released, 1000 + SWING_MS + 80, 1000 + 2 * SWING_MS + 10)).toBeNull();
    expect(shownSwingAt(released, 1000 + 2 * SWING_MS - LEAD_MS + 20, 1000 + 2 * SWING_MS + 30)).toBe(1000 + 2 * SWING_MS - LEAD_MS + 20);
    expect(shownSwingAt(released, null, 5000)).toBeNull();
    expect(nextLocalSwing(again, true, true, 1100 + SWING_MS)).toEqual({ at: null, lastEnd: 1000 + SWING_MS });
  });
});

describe("a press of attack is kept, as the room keeps it", () => {
  const press = (id: number, now: number) => ({ id, ago: now - id });

  test("a tap let go before any frame saw it held still swings, once", () => {
    let swing = nextLocalSwing({ at: null, lastEnd: 0 }, false, false, 1016, press(1005, 1016));
    expect(swing.at).toBe(1016);
    for (let now = 1032; now < 1016 + SWING_MS; now += 16) swing = nextLocalSwing(swing, false, false, now, press(1005, now));
    expect(swing.at).toBe(1016);
    // The swing is over and the same press is still the last one: it doesn't swing again.
    const after = nextLocalSwing(swing, false, false, 1016 + SWING_MS + 10, press(1005, 1016 + SWING_MS + 10));
    expect(after.at).toBeNull();
    expect(nextLocalSwing(after, false, false, 1016 + SWING_MS + 26, press(1005, 1016 + SWING_MS + 26)).at).toBeNull();
  });

  test("a tap in the last PRESS_KEEP_MS of a swing starts the next on its beat; an earlier one is a mash that does nothing", () => {
    const first = nextLocalSwing({ at: null, lastEnd: 0 }, true, false, 1000, press(1000, 1000));
    const end = 1000 + SWING_MS;
    const letGo = nextLocalSwing(first, false, false, 1100, press(1000, 1100));
    expect(letGo).toMatchObject({ at: 1000, letGo: true });
    const late = end - PRESS_KEEP_MS + 60;
    expect(nextLocalSwing(letGo, false, false, end + 5, press(late, end + 5))).toMatchObject({ at: end, press: late });
    const early = end - PRESS_KEEP_MS - 100;
    expect(nextLocalSwing(letGo, false, false, end + 5, press(early, end + 5)).at).toBeNull();
    // A press after the swing ended starts on the press, not on the old beat.
    expect(nextLocalSwing(letGo, true, false, end + 40, press(end + 30, end + 40)).at).toBe(end + 40);
  });

  test("a press kept from before you died doesn't swing", () => {
    expect(nextLocalSwing({ at: null, lastEnd: 0 }, false, true, 1016, press(1005, 1016)).at).toBeNull();
  });
});

describe("holding attack", () => {
  test("each swing starts where the last one ended, however late the frame, so the phone keeps the room's 0.8 s beat", () => {
    let swing = nextLocalSwing({ at: null, lastEnd: 0 }, true, false, 1000);
    const starts = [swing.at];
    for (let frame = 1000; frame < 1000 + 5 * SWING_MS; frame += 33) {
      const next = nextLocalSwing(swing, true, false, frame);
      if (next.at !== swing.at) starts.push(next.at);
      swing = next;
    }
    expect(starts).toEqual([1000, 1000 + SWING_MS, 1000 + 2 * SWING_MS, 1000 + 3 * SWING_MS, 1000 + 4 * SWING_MS]);
  });

  test("a press after a pause starts on the press, not on the old beat", () => {
    const first = nextLocalSwing({ at: null, lastEnd: 0 }, true, false, 1000);
    const released = nextLocalSwing(first, false, false, 1000 + SWING_MS + 10);
    expect(nextLocalSwing(released, true, false, 1000 + SWING_MS + 40).at).toBe(1000 + SWING_MS + 40);
    expect(nextLocalSwing(first, true, false, 1000 + SWING_MS + 400).at).toBe(1000 + SWING_MS + 400);
  });

  test("letting go during a swing and pressing again just after it ends starts on the press, not on the old beat", () => {
    const first = nextLocalSwing({ at: null, lastEnd: 0 }, true, false, 1000);
    const letGo = nextLocalSwing(first, false, false, 1500);
    expect(letGo.at).toBe(1000);
    expect(nextLocalSwing(letGo, false, false, 1600)).toBe(letGo);
    expect(nextLocalSwing(letGo, true, false, 1000 + SWING_MS + 10).at).toBe(1000 + SWING_MS + 10);
    expect(nextLocalSwing(first, true, false, 1000 + SWING_MS + 10).at).toBe(1000 + SWING_MS);
  });
});

describe("being bumped", () => {
  test("a bump you saw pushes you back the full step at once, and the stick waits until it's done", () => {
    let own = pushOwn(startOwn(fighter(), 0), knockFor({ x: 0, z: 1 }, { x: 0, z: 0 }, 0, KNOCKBACK));
    for (let t = 50; t <= KNOCK_MS; t += 50) own = moveOwn(own, { map: "plains1", stick: { x: 1, z: 0 }, walkTo: null, swinging: false }, t);
    expect(own.z).toBeCloseTo(-KNOCKBACK, 5);
    expect(own.x).toBe(0);
    expect(own.push).toBeNull();
    own = moveOwn(own, { map: "plains1", stick: { x: 1, z: 0 }, walkTo: null, swinging: false }, KNOCK_MS + 50);
    expect(own.x).toBeGreaterThan(0);
  });
});

describe("corrections at the edges", () => {
  test("a correction never carries you off the map", () => {
    let own: Own = { ...startOwn(fighter({ x: 11.4 }), 0), fix: { x: 0.5, z: 0 } };
    for (let t = 50; t <= 1000; t += 50) own = moveOwn(own, { map: "plains1", stick: null, walkTo: null, swinging: false }, t);
    expect(own.x).toBe(11.4);
    expect(Math.max(...own.history.map((h) => h.x))).toBe(11.4);
  });

  test("an update older than everything remembered changes nothing, instead of snapping you back", () => {
    let own = startOwn(fighter(), 2000);
    for (let t = 2050; t <= 4000; t += 50) own = moveOwn(own, { map: "plains1", stick: { x: 1, z: 0 }, walkTo: null, swinging: false }, t);
    expect(heardOwn(own, fighter({ x: 0 }), 400, 4000, "plains1")).toBe(own);
  });
});

describe("HP shown while a drink is on its way", () => {
  test("the heal is added to the HP the server shows now, so damage taken while waiting still shows", () => {
    expect(hpWhileDrinking({ hp: 20, level: 1, dead: false }, "red-potion")).toBe(50);
    expect(hpWhileDrinking({ hp: 12, level: 1, dead: false }, "red-potion")).toBe(42);
    expect(hpWhileDrinking({ hp: 12, level: 1, dead: false }, null)).toBe(12);
    expect(hpWhileDrinking({ hp: 0, level: 1, dead: true }, "red-potion")).toBe(0);
    expect(hpWhileDrinking({ hp: 160, level: 10, dead: false, job: "warrior" }, "red-potion")).toBe(175);
    expect(hpWhileDrinking({ hp: 100, level: 10, dead: false, job: "mage" }, "red-potion")).toBe(112);
  });

  test("rogue prediction matches 15% faster walk and 30% faster swing duration", () => {
    const plain = moveOwn(startOwn(fighter(), 0), { map: "plains1", stick: { x: 1, z: 0 }, walkTo: null, swinging: false }, 100);
    const rogue = moveOwn(startOwn(fighter(), 0), { map: "plains1", stick: { x: 1, z: 0 }, walkTo: null, swinging: false, job: "rogue" }, 100);
    expect(rogue.x / plain.x).toBeCloseTo(1.15, 5);
    const rogueSwing = swingMs("rogue");
    const first = nextLocalSwing({ at: null, lastEnd: 0 }, true, false, 1000, null, rogueSwing);
    expect(shownSwingAt(first, null, 1000 + rogueSwing - 1, rogueSwing)).toBe(1000);
    expect(shownSwingAt(first, null, 1000 + rogueSwing, rogueSwing)).toBeNull();
    expect(nextLocalSwing(first, true, false, 1000 + rogueSwing, null, rogueSwing).at).toBe(1000 + rogueSwing);
  });
});

describe("trees (Daniel, 4 Dec: solid, go round them; 6 Dec, Q91: a row along each map's side edges; 7 Dec: a fence, not trees, along the top; 8 Dec: off the edges, through the middle)", () => {
  const tree = treesOf("plains1")[4];
  const start = { x: tree.x, z: tree.z + 2 };
  const inside = (map: PlainsMap, at: { x: number; z: number }) => treesOf(map).some((t) => Math.hypot(at.x - t.x, at.z - t.z) < TREE_TRUNK - 1e-6);

  test("walking into a trunk stops you at its edge, in the room and on the phone alike, with 150 ms of lag each way", () => {
    const lag = 150;
    const stick = { x: 0, z: -1 };
    const field = newField("plains1", 0, 7);
    field.monsters = [];
    field.respawns = Array.from({ length: 20 }, () => Infinity);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, start, 0));
    advance(field, lag);
    steer(field, "me", { stick, walkTo: null, attack: false });
    advance(field, 3000);
    let own = startOwn(fighter(start), 0);
    for (let t = 0; t <= 3000; t += 16) {
      own = moveOwn(own, { map: "plains1", stick, walkTo: null, swinging: false }, t);
      expect(inside("plains1", own)).toBe(false);
    }
    const room = field.fighters.me;
    expect(inside("plains1", room)).toBe(false);
    expect(Math.hypot(room.x - tree.x, room.z - tree.z)).toBeCloseTo(TREE_TRUNK, 2);
    expect(Math.hypot(own.x - room.x, own.z - room.z)).toBeLessThan(0.01);
    const heard = heardOwn(own, fighter({ x: room.x, z: room.z }), 3000 - lag, 3000, "plains1");
    expect(Math.hypot(heard.fix.x, heard.fix.z)).toBeLessThan(0.01);
  });

  test("walking past a trunk at an angle slides round it, and the room and phone agree", () => {
    const stick = { x: 0.25, z: -0.97 };
    const from = { x: tree.x - 0.3, z: tree.z + 2 };
    const field = newField("plains1", 0, 7);
    field.monsters = [];
    field.respawns = Array.from({ length: 20 }, () => Infinity);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, from, 0));
    steer(field, "me", { stick, walkTo: null, attack: false });
    advance(field, 3000);
    let own = startOwn(fighter(from), 0);
    for (let t = 0; t <= 3000; t += 50) own = moveOwn(own, { map: "plains1", stick, walkTo: null, swinging: false }, t);
    expect(field.fighters.me.x).toBeGreaterThan(tree.x + TREE_TRUNK);
    expect(Math.hypot(own.x - field.fighters.me.x, own.z - field.fighters.me.z)).toBeLessThan(0.05);
  });

  test("each map has its own trees: a trunk in The Forest 1 is open ground in The Plains 1", () => {
    const pine = treesOf("forest1").find((t) => !inside("plains1", t) && t.x >= PLAINS.plains1.layout.edges.minX && t.x <= PLAINS.plains1.layout.edges.maxX && treesOf("plains1").every((p) => Math.hypot(p.x - t.x, p.z - t.z) > 1));
    if (!pine) throw new Error("every Forest 1 tree stands where a Plains 1 tree does");
    const spot = { x: pine.x, z: pine.z };
    expect(inBounds(spot, "plains1")).toEqual(spot);
    expect(inBounds(spot, "forest1")).not.toEqual(spot);
    expect(inside("forest1", inBounds(spot, "forest1"))).toBe(false);
  });

  const toward = (p: { x: number; z: number }) => {
    const length = Math.hypot(p.x, p.z);
    return { x: p.x - (p.x / length) * 1.7, z: p.z - (p.z / length) * 1.7 };
  };

  // The maps of the first layout: a cave's solid things are its crystals, kept off its rock and edges in plainsFence.test.ts.
  test.each(PLAINS_MAPS.filter((map) => PLAINS[map].layout.round === 0))("%s's trees stand in the middle, clear of gates, arrivals, start and signpost, 2.5 apart, in bounds", (map) => {
    const trees = treesOf(map);
    expect(trees.length).toBeGreaterThanOrEqual(6);
    const { portals, layout } = PLAINS[map];
    // On the first layout every map's gates stood on the same three spots, and the trees keep clear of all three.
    const firstGates = layout.round === 0 ? [...GATE_SPOTS, ...GATE_SPOTS.map(toward)] : [];
    const clear = [...portals, ...portals.map((p) => arrivalSpot(map, p.to)), ...firstGates, PLAINS[map].start, ...(PLAINS[map].signpost ? [PLAINS[map].signpost] : [])];
    const { edges } = layout;
    for (const t of trees) {
      expect(t.x >= edges.minX && t.x <= edges.maxX && t.z >= edges.minZ && t.z <= edges.maxZ, t.id).toBe(true);
      for (const spot of clear) expect(Math.hypot(t.x - spot.x, t.z - spot.z), t.id).toBeGreaterThanOrEqual(2.2);
      for (const other of trees) if (other !== t) expect(Math.hypot(t.x - other.x, t.z - other.z), `${t.id} ${other.id}`).toBeGreaterThanOrEqual(2.5);
      expect(inside(map, inBounds(t, map))).toBe(false);
    }
    expect(new Set(trees.map((t) => t.id)).size).toBe(trees.length);
  });

  test("the kinds follow each map's art", () => {
    const kinds = (map: PlainsMap) => new Set(treesOf(map).map((t) => t.kind));
    expect(kinds("plains1")).toEqual(new Set(["round"]));
    expect(kinds("plains2")).toEqual(new Set(["round"]));
    expect(kinds("plains3")).toEqual(new Set(["autumn"]));
    expect(kinds("forest1")).toEqual(new Set(["pine", "round"]));
    expect(kinds("forest2")).toEqual(new Set(["pine", "round"]));
    expect(kinds("forest3")).toEqual(new Set(["palm"]));
  });
});

describe("a small correction melts away under your feet", () => {
  test("a correction beside a trunk that isn't in its way goes straight to the room's spot, at the usual pace", () => {
    const [tree] = PLAINS.plains1.trees;
    const own: Own = { ...startOwn(fighter({ x: tree.x - 0.1, z: tree.z + 0.5 }), 0), fix: { x: 0.2, z: 0 } };
    const next = moveOwn(own, { map: "plains1", stick: null, walkTo: null, swinging: false }, 16);
    expect(next.z).toBe(own.z);
    expect(next.x - own.x).toBeCloseTo(0.5 * 0.016, 9);
  });

  test("standing still, 0.3 off is put right at a gentle pace, not in one tug", () => {
    let own: Own = { ...startOwn(fighter({}), 0), fix: { x: 0.3, z: 0 } };
    const steps: number[] = [];
    for (let at = 16; at <= 1000; at += 16) {
      const was = own.x;
      own = moveOwn(own, { map: "plains1", stick: null, walkTo: null, swinging: false }, at);
      steps.push((own.x - was) / 0.016);
    }
    expect(Math.max(...steps)).toBeLessThanOrEqual(0.5 + 1e-9);
    expect(own.fix.x).toBeLessThan(0.01);
  });

  test("walking, a correction against you never slows you below three quarters of walking speed", () => {
    let own: Own = { ...startOwn(fighter({}), 0), fix: { x: -0.4, z: 0 } };
    for (let at = 16; at <= 600; at += 16) {
      const was = own.x;
      own = moveOwn(own, { map: "plains1", stick: { x: 1, z: 0 }, walkTo: null, swinging: false }, at);
      expect((own.x - was) / 0.016).toBeGreaterThan(2.2 * 0.75);
    }
  });

  test("a big error (just under a snap) is put right within 2 s", () => {
    let own: Own = { ...startOwn(fighter({}), 0), fix: { x: 1.4, z: 0 } };
    for (let at = 16; at <= 2000; at += 16) own = moveOwn(own, { map: "plains1", stick: null, walkTo: null, swinging: false }, at);
    expect(own.fix.x).toBeLessThan(0.05);
  });
});

describe("a blink over a wall that the phone and the room call differently", () => {
  /** Blinks near walls, where the room (`trail` behind the phone as it runs) and the phone may land on different sides. */
  const blinks = (map: PlainsMap) => {
    const { minX, maxX, minZ, maxZ } = edgesOf(map);
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    return Array.from({ length: 3000 }, () => {
      const from = inBounds({ x: minX + random() * (maxX - minX), z: minZ + random() * (maxZ - minZ) }, map);
      const angle = random() * 2 * Math.PI;
      const push = { x: Math.sin(angle), z: Math.cos(angle), speed: 60, left: 2.5 + random() * 1.35, wait: 0 };
      const trail = random() * 1.2;
      return { from, push, behind: inBounds({ x: from.x - push.x * trail, z: from.z - push.z * trail }, map) };
    });
  };
  const walled = PLAINS_MAPS.filter((map) => PLAINS[map].layout.blocks.length > 0);
  const still = (map: PlainsMap) => ({ map, stick: null, walkTo: null, swinging: false });

  // An app from before blinks crossed walls (23 Dec 2026) knows no `blinkOwn`: it has only the snap for a big error.
  test.each(walled)("%s: an older app, which drew it stopping at the wall, ends where the room put you", (map) => {
    for (const { from, push } of blinks(map)) {
      const room = blinkEnd(from, push, map);
      const guess = pushEnd(from, push, map);
      if (Math.hypot(room.x - guess.x, room.z - guess.z) < 0.03) continue;
      let own = startOwn(fighter(guess), 1000);
      // Standing in a stream, the room's fighter is carried as well.
      let there = { x: room.x, z: room.z };
      for (let at = 1000; at <= 5000; at += 50) {
        own = moveOwn(heardOwn(own, fighter(there), at, at, map), still(map), at + 50);
        there = streamStep(map, there, 0.05);
      }
      expect(Math.hypot(own.x - there.x, own.z - there.z), JSON.stringify({ map, from, push, room, guess })).toBeLessThan(0.1);
    }
  });

  test.each(walled)("%s: drawn on one side of a wall with the room on the other, you jump to the room's spot on its first word", (map) => {
    const { layout } = PLAINS[map];
    for (const { from, push, behind } of blinks(map)) {
      const across = blinkEnd(from, push, map);
      // The room a step back, and the furthest it can be from the phone: it kept you on the near side.
      for (const room of [blinkEnd(behind, push, map), pushEnd(from, push, map)]) {
        if (clearWay(layout, across, room)) continue;
        for (const [phone, server] of [[across, room], [room, across]]) {
          const own = blinkOwn(startOwn(fighter(from), 900), phone, 1000);
          const heard = heardOwn(moveOwn(own, still(map), 1016), fighter(server), 1016, 1300, map);
          expect(Math.hypot(heard.x - server.x, heard.z - server.z), JSON.stringify({ map, from, push, phone, server })).toBeLessThan(1e-9);
        }
      }
    }
  });

  describe("beside a wall 1.5 thick", () => {
    onWalledRuins();

    test("a small error with no wall between still melts away, and so does one long after the room answered the blink", () => {
      const at = { x: -2, z: -5 };
      const own = blinkOwn(startOwn(fighter(at), 900), at, 1000);
      expect(heardOwn(own, fighter({ x: -2.4, z: -5 }), 1000, 1200, "ruins1")).toMatchObject({ x: -2, fix: { z: 0 } });
      // The end of The Ruins 1's wall (x -1 to 0.5, down to z -2.5) between the two.
      const corner = { x: -1.1, z: -2.9 };
      const round = fighter({ x: -0.6, z: -2.4 });
      const blinked = blinkOwn(startOwn(fighter(corner), 900), corner, 1000);
      // The room answered in time and agreed; much later it has you round the corner, as walking there does.
      const settled = heardOwn(moveOwn(blinked, still("ruins1"), 3000), fighter(corner), 3000, 3000, "ruins1");
      expect(heardOwn(settled, round, 3000, 3050, "ruins1")).toMatchObject(corner);
      expect(heardOwn(settled, round, 3000, 3050, "ruins1").fix.x).toBeCloseTo(0.5, 6);
      // It agreed just after the blink, and the next word is this one, after the 1.5 s: that eases too.
      const agreed = heardOwn(moveOwn(blinked, still("ruins1"), 1050), fighter(corner), 1050, 1100, "ruins1");
      const later = heardOwn(moveOwn(agreed, still("ruins1"), 3000), round, 3000, 3000, "ruins1");
      expect(later).toMatchObject(corner);
      expect(later.fix.x).toBeCloseTo(0.5, 6);
      // Within the 1.5 s, a wall between still means you jump.
      expect(heardOwn(moveOwn(agreed, still("ruins1"), 1200), round, 1200, 1250, "ruins1")).toMatchObject({ x: round.x, z: round.z });
      // Its first word since the blink, on a link that dropped for two seconds: you jump.
      expect(heardOwn(moveOwn(blinked, still("ruins1"), 3000), round, 3000, 3000, "ruins1")).toMatchObject({ x: round.x, z: round.z });
    });
  });
});

describe("a bump the phone missed after a blink", () => {
  // CI on #1054 saw the page a whole bump (1 unit) off the room 1.5 s after a Warp: the blink must not be why.
  test.each([200, 1000, 1450, 1600, 3000])("%i ms after it, the phone eases to the room's spot just as one that never blinked", (after) => {
    const landed = { x: -6.6, z: 1.35 };
    const bumped = { x: -7.6, z: 1.35 };
    let own = blinkOwn(startOwn(fighter({ x: -6.6, z: -2.5 }), 900), landed, 1000);
    let walker = startOwn(fighter(landed), 1000);
    const step = (from: Own, at: number, room: { x: number; z: number }) => {
      const moved = moveOwn(from, { map: "mountains1", stick: null, walkTo: null, swinging: false }, at);
      // The room's words come about 20 a second, 60 ms old.
      return at % 48 < 16 && at - 60 >= 1000 ? heardOwn(moved, fighter(room), at - 60, at, "mountains1") : moved;
    };
    for (let at = 1016; at <= 1000 + after + 3000; at += 16) {
      const room = at - 60 >= 1000 + after ? bumped : landed;
      own = step(own, at, room);
      walker = step(walker, at, room);
      // Under 0.03 the phone leaves an error be.
      if (at >= 1000 + after) expect(Math.hypot(own.x - walker.x, own.z - walker.z), `at ${at}`).toBeLessThan(0.03);
    }
    expect(Math.hypot(own.x - bumped.x, own.z - bumped.z)).toBeLessThan(0.05);
  });
});

describe("auto-lock facing after a kill", () => {
  test("a sword swing started facing a locked monster holds that heading when the monster dies mid swing, then turns to the stick after", () => {
    let held: AttackFacing = null;
    const start = nextAttackFacing(held, { key: "swing:1000" }, Math.PI / 2, -Math.PI / 2);
    held = start.held;
    expect(start.heading).toBeCloseTo(Math.PI / 2);
    const midKill = nextAttackFacing(held, { key: "swing:1000" }, null, -Math.PI / 2);
    held = midKill.held;
    expect(midKill.heading).toBeCloseTo(Math.PI / 2);
    const ended = nextAttackFacing(held, null, null, -Math.PI / 2);
    expect(ended.held).toBeNull();
    expect(ended.heading).toBeCloseTo(-Math.PI / 2);
  });

  test("chaining into the next swing after the kill turns to the stick heading immediately", () => {
    const start = nextAttackFacing(null, { key: "swing:1000" }, Math.PI / 2, -Math.PI / 2);
    const nextSwing = nextAttackFacing(start.held, { key: "swing:1800" }, null, -Math.PI / 2);
    expect(nextSwing.held).toBeNull();
    expect(nextSwing.heading).toBeCloseTo(-Math.PI / 2);
  });

  test("an unlocked sword swing follows the stick immediately", () => {
    const start = nextAttackFacing(null, { key: "swing:1000" }, null, 0);
    const turned = nextAttackFacing(start.held, { key: "swing:1000" }, null, -Math.PI / 2);
    expect(turned.heading).toBeCloseTo(-Math.PI / 2);
  });

  test("a lock turns you toward the locked monster, a hawk in the air included", () => {
    const me = { x: 0, z: 0 };
    expect(headingToLock({ x: 1, z: 0 }, me)).toBeCloseTo(Math.PI / 2);
    expect(headingToLock({ x: 0, z: 0 }, me)).toBeNull();
    expect(headingToLock(undefined, me)).toBeNull();
    expect(nextAttackFacing(null, null, headingToLock({ x: 1, z: 0 }, me), -1.5).heading).toBeCloseTo(Math.PI / 2);
  });

  test("the room follows the same rule: a lock on a hawk in the air turns your fighter toward it, as on the phone", () => {
    const field = newField("highlands2", 1_000_000, 11);
    addFighter(field, newFighter("me", { level: 23, exp: 0 }, { x: 0, z: 0 }, field.now));
    field.monsters = [{ id: 7, kind: "hawk", x: 2, z: 0, heading: 0, moving: false, hp: 400, chasing: "me", farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, aloftSince: field.now }];
    field.respawns = Array.from({ length: 30 }, () => Infinity);
    lockOn(field, "me", 7);
    field.fighters.me.heading = -1.5;
    advance(field, field.now + 50);
    const hawk = field.monsters[0];
    const me = field.fighters.me;
    expect(hawk.aloftSince).not.toBeNull();
    expect(me.lockedOn).toBe(7);
    expect(me.heading).toBeCloseTo(headingToLock(hawk, me) ?? NaN);
  });

  test("heavy and pierce hold their cast heading through the animation even after the target dies", () => {
    const heavy = nextAttackFacing(null, { key: "heavy:1000", heading: 1.2 }, null, -1.5);
    expect(heavy.heading).toBeCloseTo(1.2);
    const pierce = nextAttackFacing(null, { key: "pierce:2000", heading: 0.8 }, null, -1.5);
    expect(pierce.heading).toBeCloseTo(0.8);
    const after = nextAttackFacing(pierce.held, null, null, -1.5);
    expect(after.heading).toBeCloseTo(-1.5);
  });
});

describe("Nova Step's untouchable moment on the phone", () => {
  test("starts at the press and lasts what the room gives at that rank; Blink and Warp give none", () => {
    expect(safeAfterCast("novastep", 1, 10_000, 0)).toBeCloseTo(10_433.3, 1);
    expect(safeAfterCast("novastep", 5, 10_000, 0)).toBeCloseTo(10_700, 1);
    expect(safeAfterCast("blink", 5, 10_000, 123)).toBe(123);
    expect(safeAfterCast("warp", 5, 10_000, 123)).toBe(123);
    // A beginner skill gives none either.
    expect(safeAfterCast("dash", 3, 10_000, 123)).toBe(123);
  });
});

describe("Dodge's bump-proof window on the phone", () => {
  test("lasts the full dodgeSafeMs after the cast is cleared or another cast follows", () => {
    const at = 10_000;
    for (const level of [1, 10]) {
      const safeUntil = safeAfterCast("dodge", level, at, 0);
      expect(safeUntil).toBe(at + dodgeSafeMs(level));
      expect(bumpProof(null, safeUntil, at + 250)).toBe(true);
      const next = safeAfterCast("fanofknives", level, at + 200, safeUntil);
      expect(next).toBe(safeUntil);
      expect(bumpProof({ skill: "fanofknives", at: at + 200 }, next, safeUntil - 1)).toBe(true);
      expect(bumpProof({ skill: "fanofknives", at: at + 200 }, next, safeUntil)).toBe(false);
    }
  });

  test("lunges stay bump-proof for their own window, and a cleared window is not", () => {
    expect(bumpProof({ skill: "twinstab", at: 0 }, 0, 100)).toBe(true);
    expect(bumpProof({ skill: "pierce", at: 0 }, 0, 100)).toBe(true);
    expect(bumpProof({ skill: "dodge", at: 0 }, 0, 100)).toBe(false);
    expect(bumpProof(null, 0, 100)).toBe(false);
  });

  test("Charge, Stunning Charge and Trample are bump-proof from the press until the grace after the run, as in the room, and no longer", () => {
    for (const skill of ["rush", "stunningcharge", "trample"] as const) {
      const safeUntil = safeAfterRush(skill, 450, 0, 0);
      // Held in safeUntil, so it lasts after the phone lets go of the cast (CodeRabbit on #895).
      expect(bumpProof(null, safeUntil, 0), skill).toBe(true);
      expect(bumpProof(null, safeUntil, 450 + RUSH_GRACE_MS - 1), skill).toBe(true);
      expect(bumpProof(null, safeUntil, 450 + RUSH_GRACE_MS), skill).toBe(false);
    }
    // A Charge that stopped early, at the first monster, is safe only until the grace after that.
    expect(bumpProof(null, safeAfterRush("rush", 200, 0, 0), 200 + RUSH_GRACE_MS)).toBe(false);
    // A longer window already running is kept, and other skills leave it as it is.
    expect(safeAfterRush("rush", 200, 0, 5000)).toBe(5000);
    expect(safeAfterRush("dodge", 450, 0, 0)).toBe(0);
  });
});

test("a released Pierce keeps you bump-proof through its lunge and the leeway, the same window as the room's; other releases change nothing", () => {
  const at = 10_000;
  const full = safeAfterRelease("pierce", 600, at, 0);
  expect(full).toBe(at + PIERCE_MS + PIERCE_SAFE_LEEWAY_MS);
  expect(bumpProof(null, full, at + PIERCE_MS + 100)).toBe(true);
  expect(bumpProof(null, full, full)).toBe(false);
  expect(safeAfterRelease("pierce", 300, at, 0)).toBe(at + pierceSafeMs(300));
  expect(safeAfterRelease("pierce", 300, at, at + 5000)).toBe(at + 5000);
  expect(safeAfterRelease("twinstab", 350, at, 0)).toBe(0);
  expect(safeAfterRelease("cleave", 1200, at, 0)).toBe(0);
});

describe("a Leap's flight on the phone", () => {
  test("a correction in the air leaves it over a trunk, as the room's flight is, and the trunk stops it once it lands (CodeRabbit on #1032)", () => {
    const tree = treesOf("plains1")[0];
    const flying = { ...startOwn(fighter({ x: tree.x, z: tree.z - 0.05 }), 1000), push: { x: 0, z: 1, speed: 5, left: 0.5, wait: 0, over: true as const }, fix: { x: 0.02, z: 0 } };
    const mid = moveOwn(flying, { map: "plains1", stick: null, walkTo: null, swinging: false }, 1016);
    expect(mid.push).not.toBeNull();
    expect(Math.hypot(mid.x - tree.x, mid.z - tree.z)).toBeLessThan(TREE_TRUNK);
    const landed = moveOwn({ ...flying, push: { ...flying.push, left: 0.01 } }, { map: "plains1", stick: null, walkTo: null, swinging: false }, 1016);
    expect(landed.push).toBeNull();
    expect(Math.hypot(landed.x - tree.x, landed.z - tree.z)).toBeGreaterThanOrEqual(TREE_TRUNK - 1e-9);
  });
});
