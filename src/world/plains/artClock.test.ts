import { describe, expect, test } from "vitest";
import { castLasts, HEAVY_MS, swingMs } from "../../../shared/plains";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { randomLook } from "../../../shared/world";
import { artClock, BIG_CROWD, BLINK_MS, crowdClock, crowdPose, samePose, SHADOW_FADE_MS } from "./artClock";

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

describe("the clock a fighter is drawn at", () => {
  test("standing still, the drawing never changes", () => {
    expect(artClock(fighter(), 1000)).toBe(artClock(fighter(), 5000));
  });

  // Found by the plains-mage-upgrades check: a still fighter's clock is far in the future, so the bubble was gone as soon as the cast ended.
  test("under a Guardian Light's shield every frame is drawn, so a fighter standing still keeps the bubble until its time is up", () => {
    const shielded = fighter({ shieldUntil: 6000 });
    expect(artClock(shielded, 1000)).toBe(1000);
    expect(artClock(shielded, 5999)).toBe(5999);
    expect(artClock(shielded, 6000)).toBe(artClock(fighter(), 6000));
  });

  // CodeRabbit on #1013: Lifeward's ward outlasts its shield, and its wings were frozen gone once the shield ended.
  test("under Lifeward's ward every frame is drawn, after its shield is over too, so its wings last as long as it does", () => {
    const warded = fighter({ shieldUntil: 6000, wardUntil: 7500 });
    expect(artClock(warded, 7000)).toBe(7000);
    expect(artClock(warded, 7500)).toBe(artClock(fighter(), 7500));
  });

  // CodeRabbit on #1023: a Warrior standing still after Juggernaut lost the glow on their greatsword once the cast ended.
  test("with Juggernaut's sure swing or a Rallying Cry's lift, every frame is drawn until it ends", () => {
    for (const lifted of [fighter({ sureUntil: 3000 }), fighter({ rallyUntil: 3000 })]) {
      expect(artClock(lifted, 2500)).toBe(2500);
      expect(artClock(lifted, 3000)).toBe(artClock(fighter(), 3000));
    }
  });

  test("a hawk circling over them doesn't draw them again: it flies on its own (PlainsView's CirclingHawk)", () => {
    expect(artClock(fighter({ hawk: { skill: "raptor", until: 3000, on: null } }), 2500)).toBe(artClock(fighter(), 2500));
  });

  test("with shadows out beside them, every frame is drawn as the shadows come and go, and one a blink while they stay", () => {
    const shadowed = fighter({ shadows: { skill: "shadowarmy", at: 1030, until: 3000 } });
    expect(artClock(shadowed, 1100)).toBe(1100);
    expect(artClock(shadowed, 2700)).toBe(2700);
    expect(artClock(shadowed, 2999)).toBe(2999);
    expect(artClock(shadowed, 3000)).toBe(artClock(fighter(), 3000));
    // Just after they have come, not a step back to when they were still coming.
    expect(artClock(shadowed, 1335)).toBe(1030 + SHADOW_FADE_MS);
    const drawnAt = new Set(Array.from({ length: 1300 }, (_, n) => artClock(shadowed, 1330 + n)));
    expect(drawnAt.size).toBeLessThanOrEqual(1300 / BLINK_MS + 2);
    // Walking, they are drawn every frame, shadows and all.
    expect(artClock(fighter({ walking: true, shadows: shadowed.shadows }), 2016)).toBe(2016);
  });

  test("walking, every frame is drawn", () => {
    expect(artClock(fighter({ walking: true }), 1016)).toBe(1016);
  });

  test("only blinking after a hit, it moves once a blink, so the blink looks the same at a sixth of the redraws", () => {
    const hurt = fighter({ guardUntil: 2000 });
    expect(artClock(hurt, 1016)).toBe(1000);
    expect(artClock(hurt, 1099)).toBe(1000);
    expect(artClock(hurt, 1100)).toBe(1000 + BLINK_MS);
    expect(artClock(hurt, 2100)).toBe(artClock(fighter(), 0));
  });
});

describe("the clock another player in a crowd is drawn at", () => {
  const walker = (id: string) => fighter({ id, walking: true });

  test("a walk is drawn about 30 times a second, never ahead of now and never a step behind", () => {
    const drawn = Array.from({ length: 1200 }, (_, n) => ({ now: 5000 + n * (1000 / 120), at: crowdClock(walker("mate1"), 5000 + n * (1000 / 120)) }));
    for (const { now, at } of drawn) {
      expect(at).toBeLessThanOrEqual(now);
      expect(now - at).toBeLessThan(32);
    }
    const steps = new Set(drawn.map((d) => d.at)).size;
    expect(steps).toBeGreaterThan(300);
    expect(steps).toBeLessThan(320);
  });

  test("six or more others are drawn about 15 times a second, a swing still from its start", () => {
    const drawn = Array.from({ length: 1200 }, (_, n) => ({ now: 5000 + n * (1000 / 120), at: crowdClock(walker("mate1"), 5000 + n * (1000 / 120), BIG_CROWD) }));
    for (const { now, at } of drawn) {
      expect(at).toBeLessThanOrEqual(now);
      expect(now - at).toBeLessThan(64);
    }
    const steps = new Set(drawn.map((d) => d.at)).size;
    expect(steps).toBeGreaterThan(150);
    expect(steps).toBeLessThan(160);
    for (let began = 5000; began < 5070; began++) expect(crowdClock(fighter({ id: "mate2", swingAt: began }), began + 1, BIG_CROWD)).toBeGreaterThanOrEqual(began);
  });

  test("in a crowd, someone turning as they walk is redrawn only as their pose steps", () => {
    const redraws = (others: number) => {
      let shown = crowdPose(walker("mate1"), 5000, others);
      let count = 0;
      for (let n = 1; n < 1200; n++) {
        const next = crowdPose(fighter({ id: "mate1", walking: true, heading: n / 100 }), 5000 + n * (1000 / 120), others);
        if (samePose(shown, next)) continue;
        shown = next;
        count++;
      }
      return count;
    };
    expect(redraws(1)).toBe(1199);
    expect(redraws(4)).toBeLessThan(320);
    expect(redraws(BIG_CROWD)).toBeLessThan(160);
  });

  test("as a sixth other player comes, nobody's pose steps back", () => {
    for (const id of ["a", "b", "c", "d"]) {
      for (let came = 5000; came < 5128; came++) {
        let shown = crowdPose(walker(id), came, BIG_CROWD - 1);
        for (let now = came + 5; now < came + 200; now += 5) {
          const next = crowdPose(walker(id), now, BIG_CROWD);
          if (samePose(shown, next)) continue;
          expect(next.now).toBeGreaterThan(shown.now);
          expect(now - next.now).toBeLessThan(64);
          shown = next;
        }
        expect(shown.now).toBeGreaterThan(came);
      }
    }
  });

  test("someone standing in a crowd turns at once", () => {
    expect(samePose(crowdPose(fighter({ heading: 0 }), 5000, BIG_CROWD), crowdPose(fighter({ heading: 1 }), 5000, BIG_CROWD))).toBe(false);
  });

  test("they take turns: four in a row never all change in one frame", () => {
    const four = ["a", "b", "c", "d"].map(walker);
    for (let now = 5000; now < 6000; now += 1000 / 120) {
      const changed = four.filter((f) => crowdClock(f, now) !== crowdClock(f, now + 1000 / 120));
      expect(changed.length).toBeLessThanOrEqual(2);
    }
  });

  test("a swing is drawn from its start, not from before it", () => {
    for (let began = 5000; began < 5040; began++) expect(crowdClock(fighter({ id: "mate2", swingAt: began }), began + 1)).toBeGreaterThanOrEqual(began);
  });

  // CodeRabbit on #1118: they stood at rest for a frame, then walked, and the step back showed the swing's end again.
  test("walking off just after a swing or a cast, its end isn't drawn again", () => {
    for (let began = 5000; began < 5040; began++) {
      const swung = began + swingMs("warrior");
      expect(crowdClock(fighter({ id: "mate2", job: "warrior", walking: true, swingAt: began }), swung + 1)).toBeGreaterThanOrEqual(swung);
      const cast = began + Math.max(HEAVY_MS, castLasts("cleave"));
      expect(crowdClock(fighter({ id: "mate2", job: "warrior", walking: true, cast: { skill: "cleave", at: began, heading: 0 } }), cast + 1)).toBeGreaterThanOrEqual(cast);
    }
  });

  test("standing still, the drawing never changes, as for anyone", () => {
    expect(crowdClock(fighter(), 1000)).toBe(crowdClock(fighter(), 5000));
  });
});
