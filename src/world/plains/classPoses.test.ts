import { describe, expect, test } from "vitest";
import { hitAtMs, swingMs } from "../../../shared/plains";
import { JOB_SKILL_TABLE } from "../../../shared/plainsJobs";
import { AT_REST, bowDraw, bowPose, keyed, motionOf, ORB_RAISE_MS, rollOf, stabKeys, staffKeys, stompDrop, stompSquash } from "./classPoses";

describe("the bow (Daniel, 6 Dec: draw the string, loose at the hit, recover)", () => {
  const ms = swingMs("archer");
  const hit = hitAtMs("archer");

  test("the string is drawn up to the hit moment, the arrow leaves at it, and the bow comes back down", () => {
    expect(bowDraw(0, ms, [hit])).toMatchObject({ raise: 0, draw: 0, nocked: false });
    const drawing = [hit * 0.3, hit * 0.6, hit * 0.9].map((t) => bowDraw(t, ms, [hit]));
    expect(drawing.every((d) => d.nocked && d.raise === 1)).toBe(true);
    expect(drawing[0].draw).toBeLessThan(drawing[1].draw);
    expect(drawing[1].draw).toBeLessThan(drawing[2].draw);
    expect(bowDraw(hit, ms, [hit]).nocked).toBe(false);
    expect(bowDraw(hit + 30, ms, [hit]).draw).toBeLessThan(0);
    expect(bowDraw(hit + 200, ms, [hit]).draw).toBe(0);
    expect(bowDraw(ms, ms, [hit]).raise).toBe(0);
  });

  test("Double Shot draws twice and Roll Shot once", () => {
    const double = JOB_SKILL_TABLE.doubleshot;
    const nocks = (releases: readonly number[], lasts: number) => {
      let draws = 0;
      let was = false;
      for (let t = 0; t <= lasts; t += 5) {
        const now = bowDraw(t, lasts, releases).nocked;
        if (now && !was) draws += 1;
        was = now;
      }
      return draws;
    };
    expect(nocks(double.hitsAtMs, double.lastsMs)).toBe(2);
    expect(nocks(JOB_SKILL_TABLE.rollshot.hitsAtMs, JOB_SKILL_TABLE.rollshot.lastsMs)).toBe(1);
  });

  test("a loosed arrow kicks the bow back a little", () => {
    const snap = bowPose({ raise: 1, draw: -0.18, nocked: false, sky: false });
    const still = bowPose({ raise: 1, draw: 0, nocked: false, sky: false });
    expect(snap.lunge).toBeLessThan(still.lunge);
    expect(bowPose({ raise: 0, draw: 0, nocked: false, sky: true })).toEqual(AT_REST);
  });
});

describe("one beat per class", () => {
  test("the staff dips down and back, then peaks forward and up at the claw", () => {
    const keys = staffKeys(800, [350]);
    const dip = keyed(175, keys);
    const peak = keyed(350, keys);
    expect(dip.hand[1]).toBeLessThan(AT_REST.hand[1]);
    expect(dip.angle).toBeLessThan(0);
    expect(peak.hand[1]).toBeGreaterThan(AT_REST.hand[1]);
    expect(peak.angle).toBeGreaterThan(AT_REST.angle);
    expect(keyed(800, keys)).toEqual(AT_REST);
    const twin = staffKeys(600, [200, 420]);
    expect(keyed(200, twin)).toEqual(peak);
    expect(keyed(420, twin)).toEqual(peak);
    expect(keyed(310, twin).hand[1]).toBeLessThan(peak.hand[1]);
  });

  test("the Rogue's stab coils, drives straight out at the hit, and comes back", () => {
    const keys = stabKeys(600, [261]);
    expect(keyed(130, keys).hand[0]).toBeLessThan(AT_REST.hand[0]);
    const out = keyed(261, keys);
    expect(out.hand[0]).toBeGreaterThan(0.8);
    expect(out.angle).toBeGreaterThan(85);
    expect(keyed(270, keys)).toEqual(out);
    expect(keyed(600, keys)).toEqual(AT_REST);
    expect(keyed(-5, keys)).toEqual(AT_REST);
  });

  test("the Cleave stomp drops the body at the hit and stands back up", () => {
    expect(stompDrop(0, 150, 500)).toBe(0);
    expect(stompDrop(120, 150, 500)).toBeLessThan(0);
    expect(stompDrop(150, 150, 500)).toBeGreaterThan(0.1);
    expect(stompDrop(399, 150, 500)).toBeLessThan(0.02);
    expect(stompDrop(500, 150, 500)).toBe(0);
  });
});

describe("which motion a fighter is in", () => {
  const at = 10_000;
  test("each class's basic attack has its own motion, and only swords and greatswords swing", () => {
    expect(motionOf({ swingAt: at }, at + 100)).toMatchObject({ kind: "swing", big: false });
    expect(motionOf({ job: "warrior", swingAt: at }, at + 100)).toMatchObject({ kind: "swing", ms: swingMs("warrior") });
    expect(motionOf({ job: "archer", swingAt: at }, at + 100)?.kind).toBe("bow");
    expect(motionOf({ job: "mage", swingAt: at }, at + 100)?.kind).toBe("pose");
    expect(motionOf({ job: "rogue", swingAt: at }, at + 100)?.kind).toBe("pose");
    expect(motionOf({ job: "rogue", swingAt: at }, at + swingMs("rogue"))).toBeNull();
    expect(motionOf({ swingAt: null }, at)).toBeNull();
  });

  test("an Ultimate seen only as running still poses the body: the Rage stomp, the beam's staff, the Gale Arrow's bow", () => {
    expect(motionOf({ job: "warrior", swingAt: null, cast: null, ultimate: { skill: "rage", at, until: at + 12_000 } }, at + 100)).toMatchObject({ kind: "swing", big: true, stomp: true });
    expect(motionOf({ job: "warrior", swingAt: null, cast: null, ultimate: { skill: "rage", at, until: at + 12_000 } }, at + 1000)).toBeNull();
    expect(motionOf({ job: "mage", swingAt: null, cast: null, ultimate: { skill: "arcanebeam", at, until: at + 8000 } }, at + 4000)?.kind).toBe("pose");
    expect(motionOf({ job: "archer", swingAt: null, cast: null, ultimate: { skill: "galearrow", at, until: at + 2000 } }, at + 400)?.kind).toBe("bow");
    expect(motionOf({ job: "rogue", swingAt: null, cast: null, ultimate: { skill: "shadowveil", at, until: at + 10_000 } }, at + 100)).toBeNull();
  });

  test("class skills pose the body for their whole cast", () => {
    const cast = (skill: "cleave" | "doubleshot" | "rollshot" | "twinclaw" | "twinstab" | "rush" | "heavy" | "dodge" | "pierce") => motionOf({ swingAt: null, cast: { skill, at } }, at + 100);
    expect(cast("cleave")).toMatchObject({ kind: "swing", big: true, stomp: true, hitShare: 0.3 });
    expect(cast("heavy")).toMatchObject({ kind: "swing", big: true, stomp: false });
    expect(cast("doubleshot")?.kind).toBe("bow");
    expect(cast("rollshot")?.kind).toBe("bow");
    expect(cast("twinclaw")?.kind).toBe("pose");
    expect(cast("twinstab")?.kind).toBe("pose");
    expect(cast("rush")?.kind).toBe("pose");
    expect(cast("dodge")).toBeNull();
    expect(cast("pierce")).toBeNull();
    expect(motionOf({ swingAt: null, cast: { skill: "cleave", at } }, at + 600)).toBeNull();
    for (const skill of ["heavy", "cleave", "doubleshot", "rollshot", "twinclaw", "twinstab", "rush"] as const) expect(motionOf({ swingAt: null, cast: { skill, at } }, at - 40)).toBeNull();
    expect(motionOf({ job: "archer", swingAt: at - 200, cast: { skill: "doubleshot", at } }, at - 40)?.kind).toBe("bow");
  });

  test("Arcane Orb lifts the staff as the orb sets off, and lets it back down by the cast's end, for each orb (Daniel, 20 Dec 2026)", () => {
    for (const skill of ["arcaneorb", "orbexplosion", "chainreaction"] as const) {
      const lasts = JOB_SKILL_TABLE[skill].lastsMs;
      const pose = (t: number) => {
        const motion = motionOf({ job: "mage", swingAt: null, cast: { skill, at } }, at + t);
        return motion?.kind === "pose" ? motion.pose : null;
      };
      expect(pose(0), skill).toEqual(AT_REST);
      expect(pose(ORB_RAISE_MS)?.hand[1], skill).toBeGreaterThan(AT_REST.hand[1] + 0.4);
      expect(pose(lasts - 1)?.hand[1] ?? NaN, skill).toBeCloseTo(AT_REST.hand[1], 1);
      expect(motionOf({ job: "mage", swingAt: null, cast: { skill, at } }, at + lasts), skill).toBeNull();
    }
  });

  test("Arcane Orb's staff goes straight up as the orb leaves it and stays up while the orb rolls off, never dipping first", () => {
    for (const skill of ["arcaneorb", "orbexplosion", "chainreaction"] as const) {
      const lasts = JOB_SKILL_TABLE[skill].lastsMs;
      const pose = (t: number) => {
        const motion = motionOf({ job: "mage", swingAt: null, cast: { skill, at } }, at + t);
        return motion?.kind === "pose" ? motion.pose : AT_REST;
      };
      for (let t = 0; t < lasts; t += 4) {
        expect(pose(t).hand[1], `${skill} at ${t}`).toBeGreaterThanOrEqual(AT_REST.hand[1]);
        expect(pose(t).angle, `${skill} at ${t}`).toBeGreaterThanOrEqual(AT_REST.angle);
      }
      expect(ORB_RAISE_MS).toBeLessThanOrEqual(80);
      for (let t = ORB_RAISE_MS; t <= ORB_RAISE_MS + 140; t += 4) expect(pose(t).hand[1], `${skill} at ${t}`).toBeGreaterThan(AT_REST.hand[1] + 0.5);
    }
  });

  test("an orb cast the moment a basic swing lands (the room holds it until then) is back at the top within the raise, not tilted back", () => {
    const hit = hitAtMs("mage");
    const swingTop = motionOf({ job: "mage", swingAt: 0, cast: null }, hit);
    const orbAt = (t: number) => motionOf({ job: "mage", swingAt: null, cast: { skill: "arcaneorb", at: hit } }, hit + t);
    const top = swingTop?.kind === "pose" ? swingTop.pose : null;
    const raised = orbAt(ORB_RAISE_MS);
    expect(raised?.kind === "pose" ? raised.pose : null).toEqual(top);
    for (let t = 0; t <= ORB_RAISE_MS; t += 4) {
      const motion = orbAt(t);
      expect(motion?.kind === "pose" ? motion.pose.angle : NaN).toBeGreaterThanOrEqual(AT_REST.angle);
    }
  });

  test("Claw Barrage and Pyroblast swing the staff at each hit, as Triple Claw and Fireball do", () => {
    for (const skill of ["clawbarrage", "pyroblast"] as const) {
      const { lastsMs, hitsAtMs } = JOB_SKILL_TABLE[skill];
      for (const hit of hitsAtMs) {
        const motion = motionOf({ job: "mage", swingAt: null, cast: { skill, at } }, at + hit);
        expect(motion?.kind === "pose" ? motion.pose.hand[1] : NaN, `${skill} at ${hit}`).toBeGreaterThan(AT_REST.hand[1] + 0.5);
      }
      expect(motionOf({ job: "mage", swingAt: null, cast: { skill, at } }, at + lastsMs)).toBeNull();
    }
  });

  test("holding Meteor Orb or Meteor Shower raises the staff, as holding Falling Star raises the bow", () => {
    for (const charged of ["meteororb", "meteorshower"] as const) {
      const held = (t: number) => motionOf({ job: "mage", swingAt: null, charging: at, charged }, at + t);
      expect(held(0)).toEqual({ kind: "pose", pose: AT_REST });
      const up = held(1000);
      expect(up?.kind === "pose" ? up.pose.hand[1] : NaN, charged).toBeGreaterThan(AT_REST.hand[1] + 0.5);
    }
    expect(motionOf({ job: "mage", swingAt: null, charging: at, charged: "groupheal" }, at + 1000)).toBeNull();
  });

  test("Twin Stab's stabs follow the lunge the room made, not the longest one", () => {
    const outAt = (moveMs: number | undefined) => {
      let best = { t: 0, reach: -Infinity };
      for (let t = 0; t <= 250; t += 5) {
        const motion = motionOf({ swingAt: null, cast: { skill: "twinstab", at, ...(moveMs === undefined ? {} : { moveMs }) } }, at + t);
        const reach = motion?.kind === "pose" ? motion.pose.hand[0] : -Infinity;
        if (reach > best.reach + 1e-9) best = { t, reach };
      }
      return best.t;
    };
    expect(outAt(undefined)).toBe(JOB_SKILL_TABLE.twinstab.moveMs);
    expect(outAt(120)).toBe(120);
    expect(outAt(0)).toBeGreaterThan(40);
    expect(outAt(0)).toBeLessThan(100);
  });

  test("Roll Shot tucks into a backward roll, comes up on a knee for the arrow and stays there a beat, then stands", () => {
    const { lastsMs, hitsAtMs } = JOB_SKILL_TABLE.rollshot;
    expect(rollOf(0, lastsMs, hitsAtMs[0])).toEqual({ spin: 0, tuck: 0 });
    expect(rollOf(100, lastsMs, hitsAtMs[0]).tuck).toBe(1);
    expect(rollOf(hitsAtMs[0], lastsMs, hitsAtMs[0])).toMatchObject({ spin: 1 });
    expect(rollOf(hitsAtMs[0], lastsMs, hitsAtMs[0]).tuck).toBeCloseTo(0.55, 5);
    expect(rollOf(hitsAtMs[0] + 100, lastsMs, hitsAtMs[0]).tuck).toBeCloseTo(0.55, 5);
    expect(rollOf(hitsAtMs[0] + 200, lastsMs, hitsAtMs[0]).tuck).toBeLessThan(0.55);
    expect(rollOf(170, lastsMs, hitsAtMs[0]).tuck).toBeLessThan(1);
    expect(rollOf(lastsMs, lastsMs, hitsAtMs[0])).toEqual({ spin: 1, tuck: 0 });
    expect(motionOf({ swingAt: null, cast: { skill: "rollshot", at } }, at + 100)).toMatchObject({ kind: "bow", roll: { tuck: 1 } });
    expect(motionOf({ swingAt: null, cast: { skill: "doubleshot", at } }, at + 100)).not.toHaveProperty("roll");
  });

  test("holding Arrow Rain raises the bow to the sky and draws it with the hold", () => {
    const early = motionOf({ swingAt: null, charging: at, charged: "arrowrain" }, at + 300);
    const full = motionOf({ swingAt: null, charging: at, charged: "arrowrain" }, at + 2000);
    expect(early).toMatchObject({ kind: "bow", bow: { sky: true, nocked: true } });
    expect(early?.kind === "bow" && full?.kind === "bow" && early.bow.draw < full.bow.draw).toBe(true);
    expect(motionOf({ swingAt: null, charging: at, charged: "cleave" }, at + 300)).toBeNull();
  });
});

test("Cleave's stomp squashes the warrior for a moment at the hit, then lets go", () => {
  const hitMs = JOB_SKILL_TABLE.cleave.hitsAtMs[0];
  expect(stompSquash(hitMs - 10, hitMs)).toBe(0);
  expect(stompSquash(hitMs + 25, hitMs)).toBeGreaterThan(0);
  expect(stompSquash(hitMs + 50, hitMs)).toBe(1);
  expect(stompSquash(hitMs + 120, hitMs)).toBeLessThan(1);
  expect(stompSquash(hitMs + 400, hitMs)).toBe(0);
});
