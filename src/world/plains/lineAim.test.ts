import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, newField, newFighter, skillAim, STEP_MS, type FieldEvent } from "../../../shared/plains";
import { isChargeSkill, orbOf, type LearnedJobSkills } from "../../../shared/plainsJobs";
import { aimsLine, holdLines, lineAim, lineHeld, lineShown, newestLine, releaseAim } from "./lineAim";
import { touchAsk } from "./skillQueue";

// Arcane Orb held to aim (Daniel, 20 Dec 2026): a held press shows the lane its orb rolls along, the stick turns it,
// letting go casts it that way; a quick tap casts at once as before, and there is no charge.

const T0 = 1_000_000;
const ORB: LearnedJobSkills = [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "groupheal", level: 5 }, { id: "arcaneorb", level: 1 }];
const me = { x: 0, z: 0, heading: 0 };
const east = { x: 1, z: 0 };

/** Where the room rolls an orb cast with `aim`, as the phone sends it: the heading of the cast it tells phones about. */
const rolled = (aim: { x: number; z: number } | null) => {
  const field = newField("plains1", T0, 11);
  addFighter(field, newFighter("me", { level: 45, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "mage", ORB));
  field.monsters = [];
  askCast(field, "me", "arcaneorb", "cast", aim);
  const cast = advance(field, field.now + STEP_MS).find((e): e is Extract<FieldEvent, { kind: "cast" }> => e.kind === "cast" && e.skill === "arcaneorb");
  return cast ? { heading: cast.heading, to: cast.to } : null;
};

describe("which skills hold to aim a lane", () => {
  test("the rolling orbs do, and none of them charges: the press still casts as the finger lifts", () => {
    for (const skill of ["arcaneorb", "orbexplosion", "chainreaction"] as const) {
      expect(aimsLine(skill), skill).toBe(true);
      expect(isChargeSkill(skill), skill).toBe(false);
      expect(touchAsk(skill, "down", false), skill).toBeNull();
      expect(touchAsk(skill, "up", false), skill).toBe("press");
      // Slid off the button and let go: nothing is cast, as for any other press.
      expect(touchAsk(skill, "up", true), skill).toBeNull();
    }
  });

  test("Meteor Orb's family is held and aimed at a spot instead, and other skills draw no lane", () => {
    for (const skill of ["meteororb", "meteorshower", "twinclaw", "fireball", "galearrow", "pierce"] as const) expect(aimsLine(skill), skill).toBe(false);
    expect(aimsLine(null)).toBe(false);
  });
});

describe("the lane", () => {
  test("a tap with the stick at rest goes straight ahead, as today, and the lane shows that", () => {
    const line = lineAim("arcaneorb", 1, null, { ...me, heading: Math.PI / 2 }, undefined, "plains1");
    expect(line?.heading).toBeCloseTo(Math.PI / 2);
    expect(skillAim("arcaneorb", null, { ...me, heading: Math.PI / 2 }, undefined).x).toBeCloseTo(1);
  });

  test("with a monster locked and the stick at rest, it points at the monster", () => {
    expect(lineAim("arcaneorb", 1, null, me, { x: -3, z: 0 }, "plains1")?.heading).toBeCloseTo(-Math.PI / 2);
  });

  test("a held stick turns it, past a lock too", () => {
    expect(lineAim("arcaneorb", 1, east, me, undefined, "plains1")?.heading).toBeCloseTo(Math.PI / 2);
    expect(lineAim("arcaneorb", 1, east, me, { x: -3, z: 0 }, "plains1")?.heading).toBeCloseTo(Math.PI / 2);
    expect(lineAim("arcaneorb", 1, { x: 0, z: -1 }, me, undefined, "plains1")?.heading).toBeCloseTo(Math.PI);
  });

  test("it is as long and wide as the orb's roll, and stops where the map does", () => {
    const orb = orbOf(1);
    expect(lineAim("arcaneorb", 1, null, me, undefined, "plains1")).toMatchObject({ length: orb.length, width: orb.radius * 2 });
    expect(lineAim("arcaneorb", 1, east, { x: 0, z: 0, heading: 0 }, undefined, "plains1")?.length).toBe(orb.length);
    // Off the map's east edge (The Plains 1 is 30 units across), the lane can't go far.
    expect(lineAim("arcaneorb", 1, east, { x: 13, z: 0, heading: 0 }, undefined, "plains1")?.length).toBeLessThan(orb.length);
  });

  test("the lane is where the room rolls the orb, for a tap and for a held stick", () => {
    for (const [stick, facing] of [[null, 0], [east, 0], [{ x: -0.6, z: 0.6 }, 0]] as const) {
      const at = { ...me, heading: facing };
      const line = lineAim("arcaneorb", 1, stick, at, undefined, "plains1");
      const cast = rolled(skillAim("arcaneorb", stick, at, undefined));
      expect(cast?.heading, JSON.stringify(stick)).toBeCloseTo(line?.heading ?? NaN);
      expect(cast?.to?.x, JSON.stringify(stick)).toBeCloseTo(Math.sin(line?.heading ?? 0) * (line?.length ?? 0));
      expect(cast?.to?.z, JSON.stringify(stick)).toBeCloseTo(Math.cos(line?.heading ?? 0) * (line?.length ?? 0));
    }
  });
});

describe("when the lane is drawn (Fable on #1033)", () => {
  test("a finger down on the orb's ring draws it, slid off it goes and back on it returns, and lifting ends it", () => {
    expect(lineHeld("arcaneorb", "down", false)).toBe("arcaneorb");
    expect(lineHeld("arcaneorb", "move", false)).toBe("arcaneorb");
    // Off the button a lift casts nothing (touchAsk), so nothing is promised.
    expect(lineHeld("arcaneorb", "move", true)).toBeNull();
    expect(touchAsk("arcaneorb", "up", true)).toBeNull();
    expect(lineHeld("chainreaction", "move", false)).toBe("chainreaction");
    // Lifting on the button casts (touchAsk "press") and the lane goes with it.
    expect(lineHeld("arcaneorb", "up", false)).toBeNull();
    expect(touchAsk("arcaneorb", "up", false)).toBe("press");
    for (const skill of ["meteororb", "twinclaw", null, undefined] as const) expect(lineHeld(skill, "down", false), String(skill)).toBeNull();
  });

  test("only while letting go would cast: not at rank 0, down, mid-charge, cooling down, or while the room is quiet", () => {
    const ready = { dead: false, charging: false, stalled: false, readyAt: 1000, at: 1000 };
    expect(lineShown("arcaneorb", 1, ready)).toBe("arcaneorb");
    expect(lineShown("arcaneorb", 1, { ...ready, readyAt: undefined })).toBe("arcaneorb");
    expect(lineShown(null, 1, ready)).toBeNull();
    expect(lineShown("arcaneorb", 0, ready)).toBeNull();
    expect(lineShown("arcaneorb", 1, { ...ready, dead: true })).toBeNull();
    expect(lineShown("arcaneorb", 1, { ...ready, charging: true })).toBeNull();
    expect(lineShown("arcaneorb", 1, { ...ready, readyAt: 1001 })).toBeNull();
    expect(lineShown("arcaneorb", 1, { ...ready, stalled: true })).toBeNull();
  });
});

describe("each input's hold is its own (CodeRabbit on #1033)", () => {
  test("a key and a ring both holding: letting one go keeps the other's lane, and the newest is drawn", () => {
    let holds = holdLines(new Map(), "key:f", "arcaneorb");
    holds = holdLines(holds, "ring:skill4", "chainreaction");
    expect(newestLine(holds)).toBe("chainreaction");
    holds = holdLines(holds, "ring:skill4", null);
    expect(newestLine(holds)).toBe("arcaneorb");
    holds = holdLines(holds, "key:f", null);
    expect(newestLine(holds)).toBeNull();
    // Letting go of an input that holds nothing changes nothing.
    expect(newestLine(holdLines(holdLines(new Map(), "key:f", "arcaneorb"), "ring:skill4", null))).toBe("arcaneorb");
  });
});

describe("the aim an orb keeps as it is let go (CodeRabbit on #1033)", () => {
  const heading = (aim: { x: number; z: number } | undefined) => (aim ? Math.atan2(aim.x, aim.z) : NaN);

  test("with no stick and no lock it keeps the facing shown, though you turn before the next frame", () => {
    const shown = { me, locked: undefined };
    const kept = releaseAim("arcaneorb", null, shown);
    expect(heading(kept)).toBeCloseTo(lineAim("arcaneorb", 1, null, me, undefined, "plains1")?.heading ?? NaN);
    // The next frame faces east: the kept aim still rolls the orb straight ahead, where the lane was.
    expect(rolled(kept ?? null)?.heading).toBeCloseTo(0);
    expect(heading(skillAim("arcaneorb", null, { ...me, heading: Math.PI / 2 }, undefined))).toBeCloseTo(Math.PI / 2);
  });

  test("it keeps a lock's aim and a pushed stick's, as the lane showed them", () => {
    expect(heading(releaseAim("chainreaction", null, { me, locked: { x: -3, z: 0 } }))).toBeCloseTo(-Math.PI / 2);
    expect(heading(releaseAim("orbexplosion", east, { me, locked: { x: -3, z: 0 } }))).toBeCloseTo(Math.PI / 2);
  });

  test("other skills, and a press before any frame was drawn, keep none and aim when the press is sent", () => {
    expect(releaseAim("fireball", east, { me, locked: undefined })).toBeUndefined();
    expect(releaseAim("meteororb", east, { me, locked: undefined })).toBeUndefined();
    expect(releaseAim("arcaneorb", east, null)).toBeUndefined();
  });
});
