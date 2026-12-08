import { describe, expect, test } from "vitest";
import { JOB_BASICS } from "./plainsJobs";
import { GROUND_AIM_DEAD_ZONE, GROUND_AIM_NEAR, aimsCircle, groundAimOf, groundAimSpot, isGroundAimed, stickGroundAim, tiltDistance, withinReach } from "./plainsGroundAim";

const REACH = 6.5;

describe("stick-aimed ground targets", () => {
  test("Arrow Rain and Sanctuary draw a circle where they are aimed; Gale Arrow is ground-aimed but draws its own line", () => {
    expect((["arrowrain", "sanctuary", "galearrow", "blink"] as const).map((skill) => [isGroundAimed(skill), aimsCircle(skill)])).toEqual([[true, true], [true, true], [true, false], [false, false]]);
  });

  test("a slight tilt lands about 1 unit out, full tilt at full reach, and the distance grows with the tilt in between", () => {
    expect(tiltDistance(GROUND_AIM_DEAD_ZONE, REACH)).toBeCloseTo(GROUND_AIM_NEAR, 5);
    expect(tiltDistance(1, REACH)).toBeCloseTo(REACH, 5);
    expect(tiltDistance(1.4, REACH)).toBeCloseTo(REACH, 5);
    expect(tiltDistance((1 + GROUND_AIM_DEAD_ZONE) / 2, REACH)).toBeCloseTo(GROUND_AIM_NEAR + (REACH - GROUND_AIM_NEAR) / 4, 5);
    const steps = [0.25, 0.5, 0.75, 1].map((tilt) => tiltDistance(tilt, REACH));
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    expect(new Set(steps).size).toBe(4);
    expect(tiltDistance(1, 0.5)).toBeCloseTo(0.5, 5);
  });

  test("a small push in the inner half of the stick moves the spot less than the same push did when distance grew evenly with tilt (Daniel, 9 Dec)", () => {
    const even = (tilt: number) => GROUND_AIM_NEAR + (REACH - GROUND_AIM_NEAR) * ((tilt - GROUND_AIM_DEAD_ZONE) / (1 - GROUND_AIM_DEAD_ZONE));
    for (const tilt of [0.2, 0.3, 0.4]) {
      const moved = tiltDistance(tilt + 0.1, REACH) - tiltDistance(tilt, REACH);
      expect(moved).toBeGreaterThan(0);
      expect(moved).toBeLessThan((even(tilt + 0.1) - even(tilt)) * 0.75);
    }
    expect(tiltDistance(0.25, REACH) - GROUND_AIM_NEAR).toBeLessThan(0.1);
  });

  test("the stick sets the bearing and its tilt the distance; with no stick the spot is straight ahead at full reach", () => {
    const half = stickGroundAim({ x: -0.5, z: 0 }, 0, REACH);
    expect(half.source).toBe("stick");
    expect(half.offset.x).toBeCloseTo(-tiltDistance(0.5, REACH), 5);
    expect(half.offset.z).toBeCloseTo(0, 5);
    const diagonal = stickGroundAim({ x: 1, z: 1 }, 0, REACH).offset;
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(REACH, 5);
    expect(diagonal.x).toBeCloseTo(diagonal.z, 5);
    const none = stickGroundAim(null, Math.PI / 2, REACH);
    expect(none.source).toBe("default");
    expect(none.offset.x).toBeCloseTo(REACH, 5);
    expect(none.offset.z).toBeCloseTo(0, 5);
  });

  test("a held stick inside the dead zone stays near on its own bearing, never jumping to full reach", () => {
    for (const tilt of [0.149, 0.151, 0.13, 0.05]) {
      const aimed = stickGroundAim({ x: 0, z: -tilt }, Math.PI / 2, REACH);
      expect(aimed.source).toBe("stick");
      expect(aimed.offset.x).toBeCloseTo(0, 5);
      expect(aimed.offset.z).toBeCloseTo(-GROUND_AIM_NEAR, 1);
    }
    const centred = stickGroundAim({ x: 0, z: 0 }, Math.PI / 2, REACH);
    expect(centred.offset.x).toBeCloseTo(GROUND_AIM_NEAR, 5);
    expect(centred.offset.z).toBeCloseTo(0, 5);
  });

  test("a lock wins over the stick, clamped to reach along the way to the monster", () => {
    const from = { x: 2, z: 1 };
    expect(groundAimSpot(from, { x: 0, z: 5 }, { x: 5, z: 1 }, REACH)).toEqual({ x: 5, z: 1 });
    const far = groundAimSpot(from, { x: 0, z: 5 }, { x: 12, z: 1 }, REACH);
    expect(far.x).toBeCloseTo(2 + REACH, 5);
    expect(far.z).toBeCloseTo(1, 5);
  });

  test("an offset past reach is pulled back to reach on its own bearing; one inside is kept", () => {
    const pulled = withinReach({ x: 30, z: 40 }, REACH);
    expect(Math.hypot(pulled.x, pulled.z)).toBeCloseTo(REACH, 5);
    expect(pulled.x / pulled.z).toBeCloseTo(0.75, 5);
    expect(withinReach({ x: 1, z: -2 }, REACH)).toEqual({ x: 1, z: -2 });
    expect(groundAimSpot({ x: 1, z: 1 }, { x: 0, z: -100 }, undefined, REACH)).toEqual({ x: 1, z: 1 - REACH });
  });

  test("Arrow Rain is the one ground-aimed skill: the Archer's reach, and the lock wins", () => {
    expect(groundAimOf("arrowrain", 1)).toEqual({ reach: JOB_BASICS.archer.reach, lockWins: true, bearingOnly: false, rest: "ahead" });
    expect(isGroundAimed("arrowrain")).toBe(true);
    for (const skill of ["doubleshot", "rollshot", "cleave", "groupheal", "pierce", "dash"] as const) {
      expect(isGroundAimed(skill)).toBe(false);
      expect(groundAimOf(skill, 1)).toBeNull();
    }
  });
});
