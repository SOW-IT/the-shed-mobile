import { describe, expect, test } from "vitest";
import { HIT_KNOCKBACK, HIT_STOP_MS, KNOCK_MS, STEP_MS } from "../../../shared/plains";
import type { SeenFighter, SeenMonster } from "../../../shared/plainsRoom";
import { AHEAD_MAX_MS, barHp, BEHIND_MS, behindFor, BLEND_MS, cachedBehind, drawnBehind, drawnLater, glide, holdsGround, keepLate, keepSnapshot, placedFor, playout, sampleAt, serverAhead, startStrike, stepStrike, struck, type Snapshot, type Strike } from "./smooth";

const snail = (id: number, x: number, z = 0): SeenMonster => ({ id, kind: "green-snail", x, z, heading: 0, moving: true, hp: 30, hitAt: 0, bornAt: 0 });
const snap = (at: number, monsters: SeenMonster[]): Snapshot => ({ at, fighters: [], monsters });
const monsters = (s: Snapshot) => s.monsters;

describe("drawing the room between its updates", () => {
  const buffer = [snap(1000, [snail(1, 0)]), snap(1100, [snail(1, 1)]), snap(1200, [snail(1, 2)])];

  test("a time between two updates blends their positions", () => {
    expect(sampleAt(buffer, monsters, 1050)[0].x).toBeCloseTo(0.5);
    expect(sampleAt(buffer, monsters, 1175)[0].x).toBeCloseTo(1.75);
  });

  test("a bat skims smoothly through 100 ms room updates at 60 fps, stopping at the mark", () => {
    const dive = { kind: "dive" as const, at: 1000, from: { x: 4.5, z: 0 }, to: { x: 0, z: 0 } };
    const bat = (x: number, landed = false): SeenMonster => ({ ...snail(7, x), kind: "bat", ...(landed ? { lowUntil: 3150 } : { move: dive, aloftSince: 100 }) });
    const frames = [snap(1650, [bat(4.03)]), snap(1750, [bat(1.58)]), snap(1850, [bat(0, true)])];
    const xs = Array.from({ length: 13 }, (_, i) => sampleAt(frames, monsters, 1650 + i * 1000 / 60)[0].x);
    expect(xs[0]).toBe(4.03);
    expect(xs.at(-1)).toBeCloseTo(0);
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i - 1] - xs[i]).toBeGreaterThan(0);
      expect(xs[i - 1] - xs[i]).toBeLessThan(0.42);
    }
    expect(sampleAt(frames, monsters, 1900)[0].x).toBe(0);
  });

  test("past the newest update it carries on briefly, then holds", () => {
    expect(sampleAt(buffer, monsters, 1250)[0].x).toBeCloseTo(2.5);
    expect(sampleAt(buffer, monsters, 1200 + AHEAD_MAX_MS * 5)[0].x).toBeCloseTo(2 + AHEAD_MAX_MS / 100);
  });

  test("before the oldest update, or with one update, it shows what it has", () => {
    expect(sampleAt(buffer, monsters, 900)[0].x).toBe(0);
    expect(sampleAt([buffer[0]], monsters, 1500)[0].x).toBe(0);
    expect(sampleAt([], monsters, 1500)).toEqual([]);
  });

  test("a monster that jumps far, or is new, isn't slid there", () => {
    const jumped = [snap(1000, [snail(1, 0)]), snap(1100, [snail(1, 5), snail(2, 3)])];
    expect(sampleAt(jumped, monsters, 1050).map((m) => m.x)).toEqual([5, 3]);
  });

  test("old and out-of-order updates are dropped", () => {
    const kept = keepSnapshot(keepSnapshot(keepSnapshot([], snap(1000, [])), snap(2100, [])), snap(2000, []));
    expect(kept.map((s) => s.at)).toEqual([2000]);
  });

  test("the room's clock follows the quickest update and slowly lets go", () => {
    expect(serverAhead(null, 50)).toBe(50);
    expect(serverAhead(50, 80)).toBe(80);
    expect(serverAhead(80, 20)).toBe(79);
  });

  test("the clock it draws by glides to a new estimate instead of jumping, unless it's far off", () => {
    expect(glide(null, 300, 16)).toBe(300);
    expect(glide(100, 130, 100)).toBeCloseTo(108);
    expect(glide(100, 90, 100)).toBeCloseTo(92);
    expect(glide(100, 2000, 16)).toBe(2000);
  });

  test("updates that arrive late push the drawing further back, to a limit", () => {
    expect(behindFor([])).toBe(BEHIND_MS);
    const steady = Array.from({ length: 50 }, () => 5);
    expect(behindFor(steady)).toBeLessThan(BEHIND_MS + 40);
    const jittery = keepLate(steady.slice(0, 40), 120);
    expect(behindFor([...jittery, ...Array.from({ length: 10 }, () => 150)])).toBeGreaterThan(BEHIND_MS + 100);
    expect(behindFor(Array.from({ length: 50 }, () => 5000))).toBe(400);
    expect(keepLate(Array.from({ length: 60 }, () => 1), -3)).toHaveLength(50);
    expect(keepLate([], -3)).toEqual([0]);
  });

  test("works out how far back to draw once per new set of late samples, not every frame", () => {
    let measured = 0;
    const behind = cachedBehind((late) => {
      measured += 1;
      return behindFor(late);
    });
    const steady = Array.from({ length: 50 }, () => 5);
    for (let frame = 0; frame < 60; frame++) expect(behind(steady)).toBe(behindFor(steady));
    expect(measured).toBe(1);
    const later = keepLate(steady, 300);
    expect(behind(later)).toBe(behindFor(later));
    expect(behind(later)).toBe(behindFor(later));
    expect(measured).toBe(2);
    expect(behind([])).toBe(BEHIND_MS);
    expect(measured).toBe(3);
  });
});

const live = (strike: Strike | null) => {
  if (!strike) throw new Error("the hit ended early");
  return strike;
};
const released = (strike: Strike) => {
  if (!strike.release) throw new Error("the hit was not released");
  return strike.release;
};
const pushed = (strike: Strike) => {
  if (!strike.push) throw new Error("the hit has no push");
  return strike.push;
};

describe("a special move between the room's updates (CodeRabbit on #787)", () => {
  const move = { kind: "throw" as const, at: 900, from: { x: 0, z: 0 }, to: { x: 0, z: 3 } };
  const monkey = (x: number, moving: boolean): SeenMonster => ({ ...snail(4, x), kind: "monkey", ...(moving ? { move } : {}) });

  test("a move the later update no longer has stays shown until the shown time passes that update", () => {
    const buffer = [snap(1000, [monkey(0, true)]), snap(1100, [monkey(0, false)])];
    expect(sampleAt(buffer, monsters, 1050)[0].move).toEqual(move);
    expect(sampleAt([snap(1000, [monkey(0, false)]), snap(1100, [monkey(0, false)])], monsters, 1050)[0].move).toBeUndefined();
    expect(sampleAt([snap(1000, [monkey(0, false)]), snap(1100, [monkey(0, true)])], monsters, 1050)[0].move).toEqual(move);
    // Across a jump too: the move is kept, the spot is the later one.
    expect(sampleAt([snap(1000, [monkey(0, true)]), snap(1100, [monkey(5, false)])], monsters, 1050)[0]).toMatchObject({ x: 5, move });
  });

  test("your strike doesn't knock a monster back while it makes a move, as the room doesn't", () => {
    const strike = startStrike({ x: 0, z: 0, heading: 0 }, snail(4, 0, 1), 1000, 500);
    const making = { ...snail(4, 0, 1), move };
    expect(placedFor(making, strike, 1050)).toBe(making);
    expect(placedFor(snail(4, 0, 1), undefined, 1050)).toMatchObject({ x: 0, z: 1 });
    expect(placedFor(snail(4, 0, 2), strike, 1050)).toMatchObject({ x: strike.x, z: strike.z, moving: false });
  });

  test("a hawk's dive kept past the landing update keeps it out of reach until the dive ends, a dive the room cancelled ends at that update, and a hawk in the air is never knocked back", () => {
    const dive = { kind: "dive" as const, at: 900, from: { x: 0, z: 0 }, to: { x: 0, z: 3 } };
    const hawk = (diving: boolean): SeenMonster => ({ ...snail(5, 0), kind: "hawk", ...(diving ? { move: dive, aloftSince: 400 } : { lowUntil: 4100 }) });
    expect(sampleAt([snap(1000, [hawk(true)]), snap(1100, [hawk(false)])], monsters, 1050)[0]).toMatchObject({ move: dive, aloftSince: 400 });
    const landed = sampleAt([snap(1800, [hawk(true)]), snap(1900, [hawk(false)])], monsters, 1860)[0];
    expect(landed).toMatchObject({ move: dive });
    expect(landed.aloftSince ?? null).toBeNull();
    const cancel = { ...dive, at: 1000 };
    const cancelled = [snap(1000, [{ ...hawk(true), move: cancel }]), snap(1100, [{ ...snail(5, 0), kind: "hawk" }])];
    expect(sampleAt(cancelled, monsters, 1050)[0]).toMatchObject({ move: cancel, aloftSince: 400 });
    for (const at of [1100, 1100 + AHEAD_MAX_MS / 2]) {
      const grounded = sampleAt(cancelled, monsters, at)[0];
      expect(grounded.move ?? null).toBeNull();
      expect(grounded.aloftSince ?? null).toBeNull();
    }
    const flying = { ...snail(5, 0, 1), kind: "hawk" as const, aloftSince: 400 };
    expect(placedFor(flying, startStrike({ x: 0, z: 0, heading: 0 }, flying, 1000, 500), 1050)).toBe(flying);
  });

  test("your strike doesn't knock a boss back while it winds up a stomp, as the room doesn't", () => {
    const strike = startStrike({ x: 0, z: 0, heading: 0 }, snail(4, 0, 1), 1000, 500);
    const stomping = { ...snail(4, 0, 1), stompAt: 900 };
    expect(placedFor(stomping, strike, 1050)).toBe(stomping);
    expect(placedFor({ ...snail(4, 0, 1), stompAt: null }, strike, 1050)).toMatchObject({ x: strike.x, z: strike.z, moving: false });
    expect(holdsGround(stomping)).toBe(true);
    expect(holdsGround({ ...snail(4, 0, 1), move })).toBe(true);
    expect(holdsGround({ ...snail(4, 0, 1), stompAt: null, move: null })).toBe(false);
  });
});

describe("hits shown before the room confirms them", () => {
  const me = { x: 0, z: 0, heading: 0 };
  const target = snail(1, 0, 1);

  test("the snail holds for the hit-stop, then slides the full knockback at once, without waiting for the room", () => {
    let strike = startStrike(me, target, 1000, 500);
    strike = live(stepStrike(strike, target, 600, 1050, 0.05, "plains1"));
    expect(struck(target, strike, 1050)).toMatchObject({ x: 0, z: 1, moving: false });
    for (let t = 1100; t <= 1400; t += 50) strike = live(stepStrike(strike, target, 600, t, 0.05, "plains1"));
    expect(struck(target, strike, 1400).z).toBeCloseTo(1 + HIT_KNOCKBACK, 5);
  });

  test("a knockback already sliding stops when the monster is shown pinned, and blends back to where the room holds it (CodeRabbit on #864)", () => {
    let strike = startStrike(me, target, 1000, 500);
    for (let t = 1050; t <= 1150; t += 50) strike = live(stepStrike(strike, target, 600, t, 0.05, "plains1"));
    const slid = struck(target, strike, 1150).z;
    expect(slid).toBeGreaterThan(1);
    const pinned = live(stepStrike(strike, { ...target, pinnedUntil: 2000 }, 700, 1200, 0.05, "plains1"));
    expect(pinned.push).toBeNull();
    expect(pinned.release).toMatchObject({ at: 1200 });
    expect(struck(target, pinned, 1200).z).toBeCloseTo(slid, 5);
    expect(stepStrike(pinned, { ...target, pinnedUntil: 2000 }, 700, 1200 + BLEND_MS, 0.05, "plains1")).toBeNull();
    // A pin that has run out by the time shown leaves a knockback alone.
    expect(live(stepStrike(strike, { ...target, pinnedUntil: 650 }, 700, 1200, 0.05, "plains1")).release).toBeNull();
  });

  test("it ignores the room's position until the room's own knockback has been drawn, then blends the gap away", () => {
    let strike: Strike = { ...startStrike(me, target, 1000, 5000), ackAt: 1100 };
    for (let t = 1050; t <= 1400; t += 50) strike = live(stepStrike(strike, target, 1200, t, 0.05, "plains1"));
    expect(strike.release).toBeNull();
    const caughtUp = snail(1, 0, 1.4);
    strike = live(stepStrike(strike, caughtUp, 1100 + HIT_STOP_MS + KNOCK_MS + STEP_MS, 1450, 0.05, "plains1"));
    expect(strike.release).toMatchObject({ at: 1450, dx: 0 });
    expect(released(strike).dz).toBeCloseTo(0.1, 5);
    expect(struck(caughtUp, strike, 1450).z).toBeCloseTo(1.5, 5);
    expect(struck(caughtUp, strike, 1450 + BLEND_MS / 2).z).toBeCloseTo(1.45, 5);
    expect(stepStrike(strike, caughtUp, 2000, 1450 + BLEND_MS, 0.05, "plains1")).toBeNull();
  });

  test("a hit the room never confirms blends back instead of snapping", () => {
    let strike = startStrike(me, target, 1000, 300);
    for (let t = 1050; t <= 1300; t += 50) strike = live(stepStrike(strike, target, 900, t, 0.05, "plains1"));
    expect(strike.release?.at).toBe(1300);
    expect(struck(target, strike, 1300).z).toBeCloseTo(1 + HIT_KNOCKBACK, 5);
  });

  test("a snail that is gone ends its hit", () => {
    expect(stepStrike(startStrike(me, target, 1000, 300), undefined, 900, 1050, 0.05, "plains1")).toBeNull();
  });

  test("a snail on top of you is pushed the way you face", () => {
    const strike = startStrike({ x: 0, z: 1, heading: Math.PI / 2 }, target, 1000, 300);
    expect(strike.push).toMatchObject({ z: expect.closeTo(0, 5) as number });
    expect(pushed(strike).x).toBeCloseTo(1, 5);
  });
});

describe("the field slows down instead of freezing when snapshots run late", () => {
  test("with snapshots to spare it eases toward the target like glide", () => {
    expect(playout(null, 200, 16, 100)).toBe(200);
    expect(playout(100, 130, 100, 200)).toBeCloseTo(glide(100, 130, 100));
  });

  test("starved, it draws further behind at up to half speed, so motion slows but never stops", () => {
    expect(playout(150, 150, 16, 10)).toBeCloseTo(158);
    expect(playout(150, 150, 16, -100)).toBeCloseTo(158);
    expect(playout(150, 150, 16, 25)).toBeCloseTo(155);
    expect(playout(398, 150, 16, -100)).toBe(400);
  });
});

describe("another player is drawn behind the room, their swing and casts included", () => {
  const archer: SeenFighter = { id: "you", x: 0, z: 0, heading: 0, walking: false, level: 12, exp: 0, hp: 50, swingAt: 1000, guardUntil: 900, lockedOn: null, portalSince: null, dead: false, name: "You", look: {} as SeenFighter["look"], job: "archer" };

  test("every moment they carry moves by the playout delay, so the bow draws from its start in step with where they stand", () => {
    expect(drawnLater({ ...archer, cast: { skill: "doubleshot", at: 2000, heading: 1 }, charging: 3000, wallUntil: 4000, shieldUntil: 4500, portalSince: 5000 }, 150)).toMatchObject({
      swingAt: 1150,
      guardUntil: 1050,
      cast: { skill: "doubleshot", at: 2150, heading: 1 },
      charging: 3150,
      wallUntil: 4150,
      shieldUntil: 4650,
      portalSince: 5150,
    });
    const still = drawnLater({ ...archer, swingAt: null, cast: null, charging: null }, 150);
    expect(still).toMatchObject({ swingAt: null, cast: null, charging: null, portalSince: null });
    expect(still).not.toHaveProperty("wallUntil");
    expect(still).not.toHaveProperty("shieldUntil");
    expect(still).not.toHaveProperty("ultimate");
    expect(drawnLater({ ...archer, ultimate: { skill: "shadowveil", at: 2000, until: 12000 } }, 150).ultimate).toEqual({ skill: "shadowveil", at: 2150, until: 12150 });
    expect(drawnLater({ ...archer, shadows: { skill: "splitshade", at: 2000, until: 9000 } }, 150).shadows).toEqual({ skill: "splitshade", at: 2150, until: 9150 });
    expect(still).not.toHaveProperty("shadows");
  });

  test("the delay moves in steps, so a gliding playout doesn't redraw everyone each frame", () => {
    expect(drawnBehind(143)).toBe(140);
    expect(drawnBehind(146)).toBe(150);
  });
});

describe("a monster's HP bar, from the newest hit", () => {
  const hurt = (at: number, hp: number) => snap(at, [{ ...snail(1, 0), hp }]);
  // The room hit the snail at 1200 (30 to 18) and again at 1300 (18 to 6); its states come every 100 ms.
  const buffer = [hurt(1000, 30), hurt(1100, 30), hurt(1200, 18), hurt(1300, 6)];
  const drawnAt = (at: number) => sampleAt(buffer, monsters, at)[0].hp;

  test("drops to what the newest hit left while the field is still drawn from before it", () => {
    expect(drawnAt(1050)).toBe(30);
    expect(barHp(drawnAt(1050), { hp: 6, at: 1300 }, 1050)).toBe(6);
  });

  test("takes the snapshot's HP once the drawn time reaches the hit", () => {
    expect(barHp(drawnAt(1300), { hp: 6, at: 1300 }, 1300)).toBe(6);
    expect(barHp(4, { hp: 6, at: 1300 }, 1310)).toBe(4);
  });

  test("never steps back up as the delayed snapshots catch up", () => {
    const known = { hp: 6, at: 1300 };
    const shown = [1000, 1050, 1100, 1150, 1200, 1250, 1290, 1300, 1350].map((at) => barHp(drawnAt(at), known, at));
    expect(shown).toEqual(shown.map(() => 6));
  });

  test("is never higher than the snapshot drawn", () => {
    expect(barHp(5, { hp: 9, at: 1300 }, 1100)).toBe(5);
  });

  test("a heal or a fresh monster after the hit shows as the snapshot has it, not the old hit", () => {
    // Healed back to 30 by 1400: once the drawn time is past the hit, the bar follows the snapshot up.
    expect(barHp(30, { hp: 6, at: 1300 }, 1400)).toBe(30);
    // A monster with no hit on record shows its own HP.
    expect(barHp(30, undefined, 1100)).toBe(30);
  });
});
