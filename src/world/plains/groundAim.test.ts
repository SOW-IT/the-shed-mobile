import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, lockOn, newField, newFighter, type Field, type FieldEvent } from "../../../shared/plains";
import { GROUND_AIM_NEAR, tiltDistance } from "../../../shared/plainsGroundAim";
import { JOB_BASICS } from "../../../shared/plainsJobs";
import { AIM_EASE_MS, AIM_LET_GO_MS, aimingStick, easeAim, fineStick, groundAim, holdAim, KEY_AIM_PRESS_MS, KEY_AIM_SPEED, keysAimNow, lockHolds, nextAim, NO_AIM, NO_EASED_AIM, NO_KEY_AIM, restartKeyAim, steerKeyAim, walkKeyAim, type AimState, type EasedAim, type KeyAim } from "./groundAim";

const MAP = "forest1";
const T0 = 1_000_000;
const REACH = JOB_BASICS.archer.reach;
const me = { x: 0, z: 0, heading: 0 };

const archer = () => {
  const field = newField(MAP, T0, 11);
  addFighter(field, newFighter("me", { level: 15, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "archer", [{ id: "arrowrain", level: 1 }]));
  field.fighters.me.heading = 0;
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.monsters = [];
  return field;
};

const slime = (field: Field, at: { x: number; z: number }) => {
  field.monsters = [{ id: 100, kind: "slime", x: at.x, z: at.z, heading: 0, moving: false, hp: 2000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity }];
  lockOn(field, "me", 100);
  return { ...field.monsters[0] };
};

const castSpot = (field: Field, aim: { offset: { x: number; z: number } }) => {
  askCast(field, "me", "arrowrain", "charge", null);
  advance(field, field.now + 400);
  askCast(field, "me", "arrowrain", "release", aim.offset, true, 400, aim.offset);
  const events: FieldEvent[] = advance(field, field.now + 50);
  return events.flatMap((e) => (e.kind === "cast" && e.skill === "arrowrain" ? [e.spot] : []))[0];
};

describe("the phone's ground aim", () => {
  test("Sanctuary's ring is where the room lays it: on the Mage with the stick at rest, pushed out by the stick, never onto the lock", () => {
    for (const stick of [null, { x: 0.05, z: 0.02 }, { x: 0.6, z: 0.2 }, { x: 0, z: -1 }]) {
      const field = newField(MAP, T0, 11);
      addFighter(field, newFighter("me", { level: 20, exp: 0 }, { x: 3, z: -2 }, T0, undefined, {}, [], "mage", [{ id: "groupheal", level: 10 }, { id: "sanctuary", level: 1 }]));
      field.fighters.me.heading = 0;
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      const locked = slime(field, { x: 5, z: -2 });
      const at = { x: 3, z: -2, heading: 0 };
      const aim = groundAim("sanctuary", 1, fineStick(stick), at, locked, field.now, MAP);
      expect(aim).not.toBeNull();
      if (!aim) continue;
      const atRest = stick === null || Math.hypot(stick.x, stick.z) < 0.1;
      expect(aim.source).toBe(atRest ? "default" : "stick");
      if (atRest) expect(aim.spot).toEqual({ x: 3, z: -2 });
      else expect(Math.hypot(aim.spot.x - 3, aim.spot.z + 2)).toBeCloseTo(tiltDistance(Math.hypot(stick.x, stick.z), 4.5), 2);
      askCast(field, "me", "sanctuary", "charge", null);
      advance(field, field.now + 350);
      askCast(field, "me", "sanctuary", "release", aim.offset, true, 350, aim.offset);
      const laid = advance(field, field.now + 50).flatMap((e) => (e.kind === "cast" && e.skill === "sanctuary" ? [e.spot] : []))[0];
      expect(laid?.x).toBeCloseTo(aim.spot.x, 2);
      expect(laid?.z).toBeCloseTo(aim.spot.z, 2);
    }
    expect(groundAim("guardianlight", 1, null, me, undefined, T0, MAP)).toBeNull();
  });

  test("the ring the phone draws is where the room lands the rain, for a pushed stick, a held stick in the dead zone and none", () => {
    for (const stick of [{ x: 0.6, z: 0.2 }, { x: -0.1, z: 0.05 }, { x: 0.3, z: -0.9 }, null]) {
      const field = archer();
      const aim = groundAim("arrowrain", 1, fineStick(stick), me, undefined, field.now, MAP);
      expect(aim).not.toBeNull();
      if (!aim) continue;
      const landed = castSpot(field, aim);
      expect(landed?.x).toBeCloseTo(aim.spot.x, 6);
      expect(landed?.z).toBeCloseTo(aim.spot.z, 6);
    }
  });

  test("a held stick in the dead zone aims near on its bearing, not full reach ahead", () => {
    const aim = groundAim("arrowrain", 1, fineStick({ x: 0.14, z: 0 }), me, undefined, T0, MAP);
    expect(aim?.source).toBe("stick");
    expect(aim?.spot.x).toBeCloseTo(GROUND_AIM_NEAR, 2);
    expect(aim?.spot.z).toBeCloseTo(0, 2);
    const none = groundAim("arrowrain", 1, null, me, undefined, T0, MAP);
    expect(none?.source).toBe("default");
    expect(none?.spot.z).toBeCloseTo(REACH, 2);
  });

  test("a lock takes the ring whatever the stick says, and the room agrees", () => {
    const field = archer();
    const monster = slime(field, { x: 3, z: 1 });
    const aim = groundAim("arrowrain", 1, fineStick({ x: -1, z: 0 }), me, monster, field.now, MAP);
    expect(aim?.source).toBe("lock");
    expect(aim?.spot.x).toBeCloseTo(3, 2);
    expect(aim?.spot.z).toBeCloseTo(1, 2);
    if (aim) expect(castSpot(field, aim)).toEqual({ x: 3, z: 1 });
    expect(groundAim("arrowrain", 1, null, me, { x: 3, z: 1, bornAt: T0 }, T0, MAP)?.source).toBe("default");
  });

  const feed = (samples: [number, { x: number; z: number } | null][]) => samples.reduce<AimState>((aim, [at, stick]) => nextAim(aim, fineStick(stick), T0 + at), NO_AIM);

  const landsWhereShown = (aim: AimState, at: number) => {
    const field = archer();
    const shown = groundAim("arrowrain", 1, aimingStick(aim, T0 + at), me, undefined, field.now, MAP);
    expect(shown).not.toBeNull();
    if (shown) expect(castSpot(field, shown)?.z).toBeCloseTo(shown.spot.z, 6);
    return shown?.spot.z;
  };

  test("letting go of the stick just before the skill keeps the last aim for the let-go window, then falls back", () => {
    const lifted = feed([[0, { x: 0, z: 0.4 }], [100, null]]);
    expect(landsWhereShown(lifted, 100 + AIM_LET_GO_MS)).toBeCloseTo(tiltDistance(0.4, REACH), 2);
    expect(aimingStick(lifted, T0 + 100 + AIM_LET_GO_MS + 1)).toBeNull();
    expect(landsWhereShown(lifted, 100 + AIM_LET_GO_MS + 1)).toBeCloseTo(REACH, 2);
    const steady = feed([[0, { x: 0, z: 0.4 }], [5000, null]]);
    expect(aimingStick(steady, T0 + 5050)).toEqual({ x: 0, z: 0.4 });
  });

  test("a thumb relaxing through the dead zone as it lifts keeps the aim it had outside it, and the room lands there", () => {
    const relaxed = feed([[0, { x: 0, z: 0.6 }], [40, { x: 0, z: 0.14 }], [60, { x: 0, z: 0.05 }], [80, null]]);
    const shown = landsWhereShown(relaxed, 90);
    expect(shown).toBeCloseTo(tiltDistance(0.6, REACH), 2);
    const held = feed([[0, { x: 0, z: 0.6 }], [40, { x: 0, z: 0.14 }]]);
    expect(landsWhereShown(held, 50)).toBeCloseTo(tiltDistance(0.6, REACH), 2);
    expect(landsWhereShown(held, 40 + AIM_LET_GO_MS + 1)).toBeCloseTo(GROUND_AIM_NEAR, 2);
  });

  const feedHolding = (since: number, samples: [number, { x: number; z: number } | null][]) => samples.reduce<AimState>((aim, [at, stick]) => nextAim(aim, fineStick(stick), T0 + at), holdAim(NO_AIM, T0 + since));

  test("while the skill is held, a stick resting in the dead zone keeps the last pushed aim past the let-go window", () => {
    const full = feedHolding(0, [[10, { x: 0, z: 1 }], [100, { x: 0, z: 0.05 }]]);
    expect(landsWhereShown(full, 100 + AIM_LET_GO_MS + 500)).toBeCloseTo(REACH, 2);
    const half = feedHolding(0, [[10, { x: 0, z: 0.45 }], [100, { x: 0, z: 0.1 }], [400, { x: 0, z: 0.02 }]]);
    expect(landsWhereShown(half, 100 + AIM_LET_GO_MS + 5000)).toBeCloseTo(tiltDistance(0.45, REACH), 2);
  });

  test("while the skill is held, lifting the stick thumb keeps the last pushed aim past the let-go window, never full reach ahead", () => {
    const lifted = feedHolding(0, [[10, { x: 0, z: 0.45 }], [100, null]]);
    expect(aimingStick(lifted, T0 + 100 + AIM_LET_GO_MS + 600)).toEqual({ x: 0, z: 0.45 });
    expect(landsWhereShown(lifted, 100 + AIM_LET_GO_MS + 600)).toBeCloseTo(tiltDistance(0.45, REACH), 2);
  });

  test("a stick never pushed during the hold keeps the default", () => {
    const never = feedHolding(0, [[10, { x: 0, z: 0.05 }], [50, null]]);
    expect(landsWhereShown(never, 50 + AIM_LET_GO_MS + 600)).toBeCloseTo(REACH, 2);
    expect(aimingStick(never, T0 + 50 + AIM_LET_GO_MS + 600)).toBeNull();
  });

  test("an aim let go just before the skill is pressed is carried into the hold and kept to the release", () => {
    const before: [number, { x: number; z: number } | null][] = [[0, { x: 0, z: 0.45 }], [50, null]];
    const carried = holdAim(feed(before), T0 + 150);
    expect(aimingStick(carried, T0 + 150 + 300 + AIM_LET_GO_MS)).toEqual({ x: 0, z: 0.45 });
    expect(landsWhereShown(carried, 150 + 300 + AIM_LET_GO_MS)).toBeCloseTo(tiltDistance(0.45, REACH), 2);
    const replaced = nextAim(nextAim(carried, { x: 0.8, z: 0 }, T0 + 200), null, T0 + 220);
    expect(aimingStick(replaced, T0 + 2000)).toEqual({ x: 0.8, z: 0 });
    const stale = holdAim(feed(before), T0 + 50 + AIM_LET_GO_MS + 1);
    expect(aimingStick(stale, T0 + 50 + AIM_LET_GO_MS + 1)).toBeNull();
  });

  test("a press that waits behind a swing still carries the aim let go just before it was pressed", () => {
    const before: [number, { x: number; z: number } | null][] = [[0, { x: 0, z: 0.45 }], [50, { x: 0, z: 0.05 }]];
    const pressedAt = T0 + 150;
    const holdStarts = T0 + 600;
    const waited = holdAim(feed(before), holdStarts, pressedAt);
    expect(aimingStick(waited, holdStarts + 300 + AIM_LET_GO_MS)).toEqual({ x: 0, z: 0.45 });
    expect(landsWhereShown(waited, 600 + 300 + AIM_LET_GO_MS)).toBeCloseTo(tiltDistance(0.45, REACH), 2);
    const tooLate = holdAim(feed(before), holdStarts, T0 + 50 + AIM_LET_GO_MS + 1);
    expect(landsWhereShown(tooLate, 600 + 300)).toBeCloseTo(GROUND_AIM_NEAR, 2);
  });

  test("a dead-zone aim lifted just before the press is not carried, so the ring starts at the default and stays there", () => {
    const lifted = holdAim(feed([[0, { x: 0.1, z: 0 }], [50, null]]), T0 + 100);
    expect(aimingStick(lifted, T0 + 100)).toBeNull();
    expect(landsWhereShown(lifted, 100)).toBeCloseTo(REACH, 2);
    expect(landsWhereShown(lifted, 100 + 300)).toBeCloseTo(REACH, 2);
  });

  test("an aim carried into a hold that is cancelled is not carried again by a quick re-press", () => {
    const carried = holdAim(feed([[0, { x: 0, z: 0.45 }], [50, null]]), T0 + 600, T0 + 150);
    const cancelled = holdAim(carried, null);
    expect(aimingStick(cancelled, T0 + 700)).toBeNull();
    const repressed = holdAim(cancelled, T0 + 750);
    expect(aimingStick(repressed, T0 + 750 + 300)).toBeNull();
    expect(landsWhereShown(repressed, 750 + 300)).toBeCloseTo(REACH, 2);
  });

  test("letting go of the skill ends the hold, so the kept aim expires again", () => {
    const released = holdAim(feedHolding(0, [[10, { x: 0, z: 0.45 }], [100, null]]), null);
    expect(aimingStick(released, T0 + 100 + AIM_LET_GO_MS + 1)).toBeNull();
  });

  test("a deliberate aim inside the dead zone is kept through the lift, never full reach", () => {
    const near = feed([[0, { x: 0, z: 0.1 }], [3000, null]]);
    expect(landsWhereShown(near, 3050)).toBeCloseTo(GROUND_AIM_NEAR, 2);
    const between = feed([[0, { x: 0, z: 0.13 }]]);
    expect(landsWhereShown(between, 10)).toBeCloseTo(GROUND_AIM_NEAR, 2);
  });

  test("the unrounded stick is kept to a thousandth and never longer than full tilt", () => {
    expect(fineStick({ x: 0.12345, z: -0.6789 })).toEqual({ x: 0.123, z: -0.679 });
    const long = fineStick({ x: 3, z: 4 });
    expect(long).toEqual({ x: 0.6, z: 0.8 });
    expect(fineStick(null)).toBeNull();
  });

  test("a skill that isn't ground-aimed has no ground aim", () => {
    expect(groundAim("doubleshot", 1, { x: 1, z: 0 }, me, undefined, T0, MAP)).toBeNull();
    expect(groundAim("cleave", 3, null, me, undefined, T0, MAP)).toBeNull();
  });

  test("the Gale Arrow flies along the stick near a wall, whatever the tilt, and the phone's line agrees with the room", () => {
    const wall = { x: 10.5, z: 0, heading: Math.PI };
    for (const tilt of [0.3, 0.6, 1]) {
      const stick = { x: tilt * Math.SQRT1_2, z: tilt * Math.SQRT1_2 };
      const aim = groundAim("galearrow", 1, stick, wall, undefined, T0, MAP);
      expect(aim?.heading).toBeCloseTo(Math.PI / 4, 3);
      const field = newField(MAP, T0, 11);
      addFighter(field, newFighter("me", { level: 15, exp: 0 }, { x: wall.x, z: wall.z }, T0, undefined, {}, [], "archer", []));
      field.fighters.me.heading = wall.heading;
      field.fighters.me.ult = 1;
      field.monsters = [];
      field.respawns = Array.from({ length: 30 }, () => Infinity);
      askCast(field, "me", "galearrow", "charge", null);
      advance(field, field.now + 100);
      askCast(field, "me", "galearrow", "release", aim?.offset ?? null, true, 100, aim?.offset);
      advance(field, field.now + 50);
      expect(field.fighters.me.heading).toBeCloseTo(aim?.heading ?? NaN, 3);
    }
  });

  test("held keys walk the spot from where the stick had it, at a steady speed, and stop at the reach", () => {
    const start = { x: 0, z: REACH };
    const walk = (was: KeyAim, ms: number) => walkKeyAim(was, "arrowrain", 1, start, T0 + ms);
    let keys = walk(NO_KEY_AIM, 0);
    expect(keys.offset).toBeNull();
    keys = walk(steerKeyAim(keys, { x: 0, z: -1 }), 200);
    expect(keys.offset?.x).toBeCloseTo(0, 6);
    expect(keys.offset?.z).toBeCloseTo(REACH - KEY_AIM_SPEED * 0.2, 6);
    keys = walk(steerKeyAim(keys, null), 1000);
    expect(keys.offset?.z).toBeCloseTo(REACH - KEY_AIM_SPEED * 0.2, 6);
    keys = walk(steerKeyAim(keys, { x: 1, z: 0 }), 5000);
    expect(Math.hypot(keys.offset?.x ?? NaN, keys.offset?.z ?? NaN)).toBeCloseTo(REACH, 2);
    expect(restartKeyAim(steerKeyAim(keys, { x: 1, z: 0 }))).toEqual({ ...NO_KEY_AIM, dir: { x: 1, z: 0 } });
  });

  test("a frame-by-frame walk ends where one long step does, so the spot's speed doesn't depend on the frame rate", () => {
    const start = { x: 0, z: 0 };
    let small = walkKeyAim(steerKeyAim(NO_KEY_AIM, { x: 0.6, z: 0.8 }), "sanctuary", 1, start, T0);
    for (let ms = 16; ms <= 480; ms += 16) small = walkKeyAim(small, "sanctuary", 1, start, T0 + ms);
    const big = walkKeyAim(walkKeyAim(steerKeyAim(NO_KEY_AIM, { x: 0.6, z: 0.8 }), "sanctuary", 1, start, T0), "sanctuary", 1, start, T0 + 480);
    expect(small.offset?.x).toBeCloseTo(big.offset?.x ?? NaN, 2);
    expect(small.offset?.z).toBeCloseTo(big.offset?.z ?? NaN, 2);
  });

  test("Gale Arrow aims a bearing, so the keys never walk a spot for it", () => {
    const keys = walkKeyAim(walkKeyAim(steerKeyAim(NO_KEY_AIM, { x: 1, z: 0 }), "galearrow", 1, { x: 0, z: 3 }, T0), "galearrow", 1, { x: 0, z: 3 }, T0 + 500);
    expect(keys.offset).toBeNull();
    expect(groundAim("galearrow", 1, { x: 0, z: 1 }, me, undefined, T0, MAP, { offset: { x: 2, z: 0 }, source: "keys" })?.source).toBe("stick");
  });

  test("the ring the keys walk is where the room lands the rain, and a lock still wins over them", () => {
    const field = archer();
    const keyed = { x: -1.5, z: 2.5 };
    const aim = groundAim("arrowrain", 1, { x: 0, z: 1 }, me, undefined, field.now, MAP, { offset: keyed, source: "keys" });
    expect(aim?.source).toBe("keys");
    expect(aim?.spot).toEqual(keyed);
    const landed = aim ? castSpot(field, aim) : undefined;
    expect(landed?.x).toBeCloseTo(keyed.x, 6);
    expect(landed?.z).toBeCloseTo(keyed.z, 6);
    const locked = archer();
    const target = slime(locked, { x: 2, z: 3 });
    expect(groundAim("arrowrain", 1, null, me, target, locked.now, MAP, { offset: keyed, source: "keys" })?.source).toBe("lock");
  });

  test("the ring eases after the stick: never faster than the stick would move it, all the way to full reach when held", () => {
    const stickSpot = (tilt: number) => groundAim("arrowrain", 1, { x: tilt, z: 0 }, me, undefined, T0, MAP)?.offset ?? { x: NaN, z: NaN };
    // A sweep from the middle to full tilt in 300 ms, then held: frame by frame, the ring never outruns the stick's own spot.
    let eased: EasedAim = easeAim(NO_EASED_AIM, stickSpot(0.2), T0);
    let wasStick = stickSpot(0.2);
    let fastestRing = 0;
    let fastestStick = 0;
    for (let ms = 16; ms <= 1200; ms += 16) {
      const now = stickSpot(Math.min(1, 0.2 + (0.8 * ms) / 300));
      const was = eased.offset ?? { x: NaN, z: NaN };
      eased = easeAim(eased, now, T0 + ms);
      fastestRing = Math.max(fastestRing, Math.hypot((eased.offset?.x ?? NaN) - was.x, (eased.offset?.z ?? NaN) - was.z));
      fastestStick = Math.max(fastestStick, Math.hypot(now.x - wasStick.x, now.z - wasStick.z));
      wasStick = now;
    }
    expect(fastestStick).toBeGreaterThan(0.1);
    expect(fastestRing).toBeLessThan(fastestStick);
    expect(eased.offset?.x).toBeCloseTo(REACH, 2);
  });

  test("a quick wobble of the thumb moves the ring a fraction of what it moved the stick's spot", () => {
    const stickSpot = (tilt: number) => groundAim("arrowrain", 1, { x: tilt, z: 0 }, me, undefined, T0, MAP)?.offset ?? { x: NaN, z: NaN };
    let eased: EasedAim = easeAim(NO_EASED_AIM, stickSpot(0.6), T0);
    let low = Infinity;
    let high = -Infinity;
    // 5 wobbles a second between 0.5 and 0.7 tilt, for a second.
    for (let ms = 16; ms <= 1000; ms += 16) {
      eased = easeAim(eased, stickSpot(0.6 + 0.1 * Math.sin((2 * Math.PI * 5 * ms) / 1000)), T0 + ms);
      if (ms > 400) {
        low = Math.min(low, eased.offset?.x ?? NaN);
        high = Math.max(high, eased.offset?.x ?? NaN);
      }
    }
    expect(high - low).toBeLessThan((stickSpot(0.7).x - stickSpot(0.5).x) * 0.5);
    expect(AIM_EASE_MS).toBeLessThanOrEqual(150);
  });

  test("the keys walk the ring only when its aim uses them: not under a live lock for the rain, and Sanctuary always", () => {
    const pressed = (skill: "arrowrain" | "sanctuary" | "twinclaw", ago = 0, cooling = false) => [{ skill, at: T0 - ago, cooling }];
    expect(keysAimNow("arrowrain", [], false, T0)).toBe(true);
    expect(keysAimNow("arrowrain", [], true, T0)).toBe(false);
    expect(keysAimNow("fallingstar", [], true, T0)).toBe(false);
    expect(keysAimNow("sanctuary", [], true, T0)).toBe(true);
    expect(keysAimNow("galearrow", [], false, T0)).toBe(false);
    expect(keysAimNow(null, pressed("arrowrain"), true, T0)).toBe(false);
    const field = archer();
    const target = slime(field, { x: 2, z: 3 });
    expect(lockHolds(target, field.now)).toBe(true);
    expect(lockHolds({ ...target, bornAt: field.now }, field.now)).toBe(false);
    expect(lockHolds(undefined, field.now)).toBe(false);
  });

  test("a charge from a skill button aims with the keys though no skill key is down", () => {
    expect(keysAimNow("arrowstorm", [], false, T0)).toBe(true);
    expect(keysAimNow("pierce", [], false, T0)).toBe(false);
  });

  test("a skill key counts just before its charge shows, never while cooling, and gives the keys back once its charge ends or never came", () => {
    const press = (ago: number, cooling = false) => [{ skill: "sanctuary" as const, at: T0 - ago, cooling }];
    expect(keysAimNow(null, press(0), false, T0)).toBe(true);
    expect(keysAimNow(null, press(0, true), false, T0)).toBe(false);
    // The room fizzled or cancelled the charge (or never began it) with the key still down: the keys walk the player again.
    expect(keysAimNow(null, press(KEY_AIM_PRESS_MS + 1), false, T0)).toBe(false);
    expect(keysAimNow("sanctuary", press(5000), false, T0)).toBe(true);
  });
});
