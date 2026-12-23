import { describe, expect, test } from "vitest";
import { sloppyHits, solveHole } from "../../src/lib/golf/testSolver";
import { backNine, MOST_HITS } from "./backNine";
import { buildHole, courseFor, EIGHTEEN, GOLF_RULES, HOLE_KINDS, isCourse, isGolfDay, MAX_HITS, NINE } from "./course";
import { ballAt, groundAt, isShot, playShot, sliderShift, slabHeight, spinnerWay, stepBall, teeBall, type Ball, type Hole, type Shot } from "./physics";
import { playHole, readRound, readShots, scoreRound, toPar, totalHits } from "./round";
import { addDays } from "../twigAbsence";

const DAY = "2026-12-23";
const FEEBLE: Shot = [0, -1000, 1, 0];
const pickedUp = Array.from({ length: MAX_HITS }, () => FEEBLE);

const lawn: Hole = {
  kind: "test",
  name: "Test",
  par: 2,
  tee: { x: 0, z: 5 },
  cup: { x: 0, z: -5 },
  slabs: [{ x0: -10, x1: 10, z0: -10, z1: 10, low: 0, high: 0, axis: "z" }],
  rails: [],
  blocks: [],
  posts: [],
  ponds: [],
  sands: [],
  gates: [],
  sliders: [],
  spinners: [],
  tunnels: [],
};
const box = { x0: -0.5, x1: 0.5, z0: -0.5, z1: 0.5, base: 0, top: 1 };
const at = (x: number, z: number, vx = 0, vz = 0): Ball => ({ x, y: 0, z, vx, vy: 0, vz });

describe("courses", () => {
  test("a day always has the same hole, and the next day has another", () => {
    const first = courseFor(DAY);
    expect(courseFor(DAY)).toBe(first);
    for (let i = 1; i <= 4; i++) courseFor(addDays(DAY, i));
    expect(courseFor(DAY)).not.toBe(first);
    expect(courseFor(DAY)).toEqual(first);
    expect(courseFor(DAY).holes).toHaveLength(1);
    expect(courseFor(DAY).holes).not.toEqual(courseFor(addDays(DAY, 1)).holes);
  });

  test("a day's hole is always in one piece, with every obstacle turning up", () => {
    const seen = { blocks: 0, posts: 0, ponds: 0, gates: 0, sliders: 0, spinners: 0 };
    for (let i = 0; i < 200; i++) {
      const hole = courseFor(addDays(DAY, i)).holes[0];
      for (const { x, z } of [hole.tee, hole.cup]) expect(groundAt(hole, x, z)).not.toBeNull();
      expect(hole.rails.every((rail) => rail.ax !== rail.bx || rail.az !== rail.bz)).toBe(true);
      expect([...hole.blocks, ...hole.ponds].every((area) => area.x1 > area.x0)).toBe(true);
      for (const kind of ["blocks", "posts", "ponds", "gates", "sliders", "spinners"] as const) seen[kind] += Math.min(1, hole[kind].length);
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(20);
  });

  test.each(Array.from({ length: 10 }, (_, i) => addDays(DAY, i * 29)))("the hole for %s can be finished", (day) => {
    expect(solveHole(courseFor(day).holes[0], MAX_HITS - 2)).not.toBeNull();
  });

  test("a day's hole usually takes a few hits", () => {
    const usual = Array.from({ length: 4 }, (_, i) => sloppyHits(courseFor(addDays(DAY, i * 29)).holes[0], MAX_HITS, i * 57 + 3));
    expect(totalHits(usual) / usual.length).toBeGreaterThan(3);
  });

  test("the nine-hole course never changes: nine different holes that get harder, up to the windmill", () => {
    const course = courseFor(NINE);
    const pars = course.holes.map((hole) => hole.par);
    expect(course.holes.map((hole) => hole.kind)).toMatchInlineSnapshot(`
      [
        "dogleg",
        "plateau",
        "hairpin",
        "pinball",
        "dare",
        "spinner",
        "doors",
        "bridge",
        "windmill",
      ]
    `);
    expect(new Set(course.holes.map((hole) => hole.kind)).size).toBe(9);
    expect(course.par).toBe(totalHits(pars));
    expect(pars.slice(0, 2)).toEqual([2, 2]);
    expect(pars.slice(-4)).toEqual([3, 3, 3, 3]);
  });

  test("the eighteen are the nine and then nine harder ones, which never change", () => {
    const { holes, par } = courseFor(EIGHTEEN);
    expect(holes.slice(0, 9)).toEqual(courseFor(NINE).holes);
    expect(holes.slice(9).map(({ kind }) => kind)).toEqual(["switchback", "rushHour", "doubleLeap", "warren", "causeway", "ridge", "clockwork", "gauntlet", "longRoad"]);
    expect(par).toBe(totalHits(holes.map((hole) => hole.par)));
    expect(new Set(holes.map(({ kind }) => kind)).size).toBe(18);
  });

  test("each three of the last nine take more hits than the three before", () => {
    const careless = backNine().map((hole) => totalHits([3, 60, 117].map((seed) => sloppyHits(hole, MOST_HITS, seed))) / 3);
    const [early, middle, late] = [0, 3, 6].map((from) => totalHits(careless.slice(from, from + 3)) / 3);
    expect(early).toBeGreaterThan(4);
    expect(middle).toBeGreaterThan(early);
    expect(late).toBeGreaterThan(middle);
  });

  test.each(backNine().map((hole) => [hole.kind, hole] as const))("%s can be finished in par, never in one, and never traps a ball", (_, hole) => {
    const solved = solveHole(hole, hole.par);
    expect(solved?.length).toBeGreaterThan(1);
    for (const [dx, power] of [[600, 100], [-600, 85], [0, 60]]) {
      const stray = playShot(hole, teeBall(hole), [dx, -800, power, 40]);
      if (stray.outcome !== "holed") expect(solveHole(hole, MOST_HITS, stray.ball), `${dx}`).not.toBeNull();
    }
  });

  test("the harder holes allow more hits before you pick up", () => {
    const course = courseFor(EIGHTEEN);
    const feebly = (hits: number) => Array.from({ length: hits }, () => FEEBLE);
    expect(playHole(course, 0, feebly(MAX_HITS)).done).toBe(true);
    expect(playHole(course, 9, feebly(MAX_HITS)).done).toBe(false);
    expect(playHole(course, 9, feebly(MOST_HITS)).done).toBe(true);
  });

  test.each(HOLE_KINDS)("%s can be finished however it's laid out", (kind) => {
    for (let i = 0; i < 5; i++) expect(solveHole(buildHole(kind, `s${i}`), MAX_HITS - 2), `${kind} s${i}`).not.toBeNull();
  });

  test("the hard holes take more hits than the easy ones", () => {
    const usual = (kind: "bunkers" | "bend" | "snail" | "doors") => Array.from({ length: 2 }, (_, i) => sloppyHits(buildHole(kind, `s${i}`), MAX_HITS, i * 57 + 3)).reduce((sum, n) => sum + n, 0);
    expect(usual("snail") + usual("doors")).toBeGreaterThan(usual("bunkers") + usual("bend"));
  });

  test.each(HOLE_KINDS)("%s never traps a ball", (kind) => {
    for (let i = 0; i < 2; i++) {
      const hole = buildHole(kind, `s${i}`);
      const stray = playShot(hole, teeBall(hole), [i % 2 ? 600 : -600, -800, 100 - i * 15, i * 40]);
      if (stray.outcome !== "holed") expect(solveHole(hole, MAX_HITS - 2, stray.ball), `${kind} ${i}`).not.toBeNull();
    }
  });

  test("a day is written as a date", () => {
    expect(isGolfDay(DAY)).toBe(true);
    expect(isGolfDay("today")).toBe(false);
    expect([DAY, NINE, EIGHTEEN, "nine"].map(isCourse)).toEqual([true, true, true, false]);
  });
});

describe("the ball", () => {
  test("every hole always plays out the same way under these rules", () => {
    const ends = HOLE_KINDS.map((kind) => buildHole(kind, DAY)).map((hole) => playShot(hole, teeBall(hole), [120, -990, 70, 30]));
    expect(GOLF_RULES).toBe(1);
    expect(ends.map(({ ball, outcome, ticks }) => [ball.x, ball.z, outcome, ticks].join(" "))).toMatchInlineSnapshot(`
      [
        "1.7850213618537314 5.109385414620224 stopped 244",
        "1.035215074936784 -5.319693263468623 stopped 321",
        "0.7746578672245209 -0.1659274046023054 stopped 113",
        "-0.9 5.4 lost 42",
        "-0.5636224404358597 -2.832604004747611 stopped 309",
        "1.7265145233578032 -5.661086556542966 stopped 306",
        "1.6884354935584756 -5.32116295674433 stopped 323",
        "-0.15 5.4 lost 73",
        "1 -5.1 holed 180",
        "-1.0519381931249938 -3.8497107690607506 stopped 320",
        "0.668507732959795 3.852937639892783 stopped 289",
        "-0.2 -5 holed 279",
        "1.5571586591012927 -2.6732473946215576 stopped 365",
        "1.7914560964215613 -3.6529786179347665 stopped 354",
        "1.2 5.4 lost 189",
        "1.7559275651911874 1.3967855001275138 stopped 435",
        "-0.9717917223858273 1.2344313392038944 stopped 223",
        "0.8574368609083857 5.114719818875884 stopped 246",
        "0.4376195121142508 5.949282935209257 stopped 263",
        "-0.1425166644837014 -3.1872777137895523 stopped 312",
        "-0.6540666127343805 -3.027695166237646 stopped 307",
        "0.882734959862121 -3.5325634188625084 stopped 170",
        "0.4734411123990657 3.852968052478045 stopped 290",
      ]
    `);
  });

  test("a straight hit rolls, slows and stops", () => {
    const { ball, outcome } = playShot(lawn, teeBall(lawn), [0, -1000, 30, 0]);
    expect(outcome).toBe("stopped");
    expect(ball.z).toBeLessThan(4);
    expect(ball.x).toBe(0);
  });

  test("sand stops it sooner", () => {
    const sandy = { ...lawn, sands: [{ x0: -10, x1: 10, z0: -10, z1: 10, round: false }] };
    expect(playShot(sandy, teeBall(sandy), [0, -1000, 30, 0]).ball.z).toBeGreaterThan(playShot(lawn, teeBall(lawn), [0, -1000, 30, 0]).ball.z);
  });

  test("a gentle roll drops in the hole and a fast one skims over it", () => {
    expect(stepBall(lawn, at(0, -4.9, 0, -2), 0).outcome).toBe("holed");
    expect(stepBall(lawn, at(0, -4.9, 0, -9), 0).outcome).toBe("rolling");
  });

  test("water puts it back where it was hit", () => {
    const wet = { ...lawn, ponds: [{ x0: -2, x1: 2, z0: 0, z1: 3, round: true }] };
    const from = teeBall(wet);
    expect(playShot(wet, from, [0, -1000, 60, 0])).toMatchObject({ outcome: "lost", ball: from });
  });

  test("it comes back after falling off the edge", () => {
    expect(playShot(lawn, at(0, 9), [0, 1000, 100, 0])).toMatchObject({ outcome: "lost", ball: at(0, 9) });
  });

  test("it drops off a step and settles on the ground below", () => {
    const step = {
      ...lawn,
      slabs: [
        { x0: -10, x1: 10, z0: 2, z1: 10, low: 1, high: 1, axis: "z" as const },
        { x0: -10, x1: 10, z0: -10, z1: 2, low: 0, high: 0, axis: "z" as const },
      ],
    };
    const { ball } = playShot(step, ballAt(step, { x: 3, z: 3 }), [0, -1000, 40, 0]);
    expect(ball.y).toBe(0);
    const landing = { x0: -10, x1: 10, z0: -10, z1: 2, low: 0, high: 0, axis: "z" as const };
    expect(stepBall({ ...step, slabs: [landing] }, { ...at(3, 0), y: 0.07, vy: -9 }, 0).ball.vy).toBeGreaterThan(2);
  });

  test("a slope across the hole pushes it downhill, and a steep one won't hold it", () => {
    const tilted = { ...lawn, slabs: [{ x0: -10, x1: 10, z0: -10, z1: 10, low: 0, high: 4, axis: "x" as const }] };
    expect(slabHeight(tilted.slabs[0], 0, 0)).toBe(2);
    expect(playShot(tilted, ballAt(tilted, { x: 0, z: 0 }), [0, -1000, 20, 0]).ball.x).toBeLessThan(-0.1);
    const steep = { ...lawn, slabs: [{ x0: -10, x1: 10, z0: -10, z1: 10, low: 0, high: 10, axis: "x" as const }] };
    expect(stepBall(steep, { ...at(0, 0), y: 5 }, 0).outcome).toBe("rolling");
  });

  test("a shot that never settles is stopped where it is", () => {
    const pit = {
      ...lawn,
      slabs: [
        { x0: -10, x1: 0, z0: -10, z1: 10, low: 9, high: 0, axis: "x" as const },
        { x0: 0, x1: 10, z0: -10, z1: 10, low: 0, high: 9, axis: "x" as const },
      ],
    };
    const played = playShot(pit, ballAt(pit, { x: 3, z: 0 }), [1000, 0, 5, 0]);
    expect(played.outcome).toBe("stopped");
    expect([played.ball.vx, played.ball.vz]).toEqual([0, 0]);
  });

  test("it bounces off every side of a block", () => {
    const blocked = { ...lawn, blocks: [box] };
    const after = (ball: Ball) => stepBall(blocked, ball, 0).ball;
    expect(after(at(-0.62, 0, 5, 0)).vx).toBeLessThan(0);
    expect(after(at(-0.45, 0, 5, 0)).vx).toBeLessThan(0);
    expect(after(at(0.45, 0, -5, 0)).vx).toBeGreaterThan(0);
    expect(after(at(0, -0.45, 0, 5)).vz).toBeLessThan(0);
    expect(after(at(0, 0.45, 0, -5)).vz).toBeGreaterThan(0);
    expect(after(at(0, 0.45, 0, 5)).vz).toBeGreaterThan(0);
    expect(after(at(-0.45, 0, -5, 0)).vx).toBeLessThan(0);
    expect(after({ ...at(0, 0, 1, 0), y: 1.2 }).y).toBeGreaterThan(1);
  });

  test("a post kicks it away and a rail turns it back", () => {
    const posted = { ...lawn, posts: [{ x: 0, z: 0, r: 0.3, base: 0 }] };
    expect(stepBall(posted, at(0, 0.45, 0, -5), 0).ball.vz).toBeGreaterThan(5);
    const railed = { ...lawn, rails: [{ ax: -1, az: 0, bx: 1, bz: 0, top: 0.36 }] };
    expect(stepBall(railed, at(0, 0.15, 0, -5), 0).ball.vz).toBeGreaterThan(0);
    expect(stepBall(railed, { ...at(0, 0.15, 0, -5), y: 0.4 }, 0).ball.vz).toBe(-5);
  });

  test("a gate only blocks while it's shut", () => {
    const gated = { ...lawn, gates: [{ ...box, period: 100, shut: 40 }] };
    expect(stepBall(gated, at(0, 0.6, 0, -5), 10).ball.vz).toBeGreaterThan(0);
    expect(stepBall(gated, at(0, 0.6, 0, -5), 60).ball.vz).toBeLessThan(0);
  });

  test("a slider goes there and back and pushes a waiting ball", () => {
    const slider = { ...box, axis: "x" as const, travel: 1, period: 120 };
    expect([0, 30, 60, 90].map((tick) => sliderShift(slider, tick))).toEqual([-1, 0, 1, 0]);
    const slid = { ...lawn, sliders: [slider] };
    const pushed = stepBall(slid, at(0.6, 0), 30);
    expect(pushed.outcome).toBe("rolling");
    expect(pushed.ball.vx).toBeGreaterThan(0);
    expect(stepBall(slid, at(-0.6, 0), 90).ball.vx).toBeLessThan(0);
  });

  test("a slider can go up and down the hole too", () => {
    const slid = { ...lawn, sliders: [{ ...box, axis: "z" as const, travel: 1, period: 120 }] };
    expect(stepBall(slid, at(0, 0.6), 30).ball.vz).toBeGreaterThan(0);
  });

  test("a ball resting where something will sweep past keeps the shot going", () => {
    const swept = { ...lawn, spinners: [{ x: 0, z: 0, reach: 1, thick: 0.1, base: 0, top: 0.5, period: 240 }] };
    expect(stepBall(swept, at(0, 0.9), 0).outcome).toBe("rolling");
    expect(stepBall(swept, at(0, 1.4), 0).outcome).toBe("stopped");
    expect(playShot(swept, at(0, 1.1), [0, -1000, 1, 0]).ball.x).toBeLessThan(-0.2);
  });

  test("a spinner turns once a period and knocks the ball the way it's going", () => {
    const spinner = { x: 0, z: 0, reach: 1, thick: 0.1, base: 0, top: 0.5, period: 240 };
    expect([0, 60, 120, 180, 240].map((tick) => spinnerWay(spinner, tick))).toEqual([
      { x: 1, z: 0 },
      { x: 0, z: 1 },
      { x: -1, z: 0 },
      { x: 0, z: -1 },
      { x: 1, z: 0 },
    ]);
    const spun = { ...lawn, spinners: [spinner] };
    expect(stepBall(spun, at(0.8, 0.2), 0).ball.vz).toBeGreaterThan(0);
    expect(stepBall(spun, { ...at(0.8, 0.2), y: 0.6 }, 0).ball.vz).toBe(0);
  });

  test("a tunnel takes a slower ball to its other end and lets a fast one by", () => {
    const dug = { ...lawn, tunnels: [{ from: { x: 0, z: 0 }, to: { x: 3, z: -3 }, r: 0.3, dx: -1, dz: 0 }] };
    const out = stepBall(dug, at(0, 0.1, 0, -4), 0);
    expect(out).toMatchObject({ outcome: "rolling", ball: { x: 3, z: -3 } });
    expect(out.ball.vx).toBeLessThan(-3);
    expect(stepBall(dug, at(0, 0.1, 0, -12), 0).ball.x).toBe(0);
  });

  test("a fast ball flies off the end of a ramp over the water and a slow one drops in", () => {
    const ramp = {
      ...lawn,
      slabs: [
        { x0: -10, x1: 10, z0: 2, z1: 4, low: 0.6, high: 0, axis: "z" as const },
        { x0: -10, x1: 10, z0: 4, z1: 10, low: 0, high: 0, axis: "z" as const },
        { x0: -10, x1: 10, z0: -10, z1: 2, low: 0, high: 0, axis: "z" as const },
      ],
      ponds: [{ x0: -10, x1: 10, z0: 0.5, z1: 2, round: false }],
    };
    expect(playShot(ramp, at(3, 5), [0, -1000, 55, 0])).toMatchObject({ outcome: "stopped" });
    expect(playShot(ramp, at(3, 5), [0, -1000, 42, 0])).toMatchObject({ outcome: "lost" });
  });

  test("a ball goes under a bridge or over it, whichever it's level with", () => {
    const bridged = {
      ...lawn,
      slabs: [...lawn.slabs, { x0: -2, x1: 2, z0: -1, z1: 1, low: 0.8, high: 0.8, axis: "z" as const }],
      blocks: [{ x0: -2, x1: 2, z0: 0, z1: 0.1, base: 0.8, top: 1.1 }],
    };
    expect(stepBall(bridged, at(0, 0.2, 0, -5), 0).ball).toMatchObject({ y: 0 });
    expect(stepBall(bridged, at(0, 0.2, 0, -5), 0).ball.vz).toBeLessThan(-4);
    expect(ballAt(bridged, { x: 0, z: 0, y: 0 }).y).toBe(0);
    expect(stepBall(bridged, { ...at(0, 0.2, 0, -5), y: 0.8 }, 0).ball.vz).toBeGreaterThan(0);
    const spinning = { ...bridged, blocks: [], spinners: [{ x: 0, z: 0, reach: 1, thick: 0.1, base: 0.8, top: 1.2, period: 240 }] };
    expect(stepBall(spinning, at(0.5, 0.2, 0, -5), 0).ball.vz).toBeLessThan(0);
  });

  test("a ball wedged against a post on a slope settles", () => {
    const held = { ...lawn, slabs: [{ x0: -10, x1: 10, z0: -10, z1: 10, low: 0, high: 10, axis: "x" as const }], posts: [{ x: 0, z: 0, r: 0.3, base: 5 }] };
    const played = playShot(held, ballAt(held, { x: 0.6, z: 0 }), [-1000, 0, 5, 0]);
    expect(played.outcome).toBe("stopped");
    expect(played.ticks).toBeLessThan(1000);
  });

  test("the ground is the highest slab under the ball", () => {
    const stacked = { ...lawn, slabs: [...lawn.slabs, { x0: -1, x1: 1, z0: -1, z1: 1, low: 2, high: 2, axis: "z" as const }] };
    expect(groundAt(stacked, 0, 0)?.y).toBe(2);
    expect(groundAt(stacked, 0, 0, 1)?.y).toBe(0);
    expect(groundAt(stacked, 50, 0)).toBeNull();
    expect(ballAt(stacked, { x: 50, z: 0 }).y).toBe(0);
  });
});

describe("rounds", () => {
  test("only real shots are read", () => {
    expect(isShot(FEEBLE)).toBe(true);
    for (const bad of [[0, 0, 50, 0], [0, 1, 0, 0], [0, 1, 101, 0], [0.5, 1, 50, 0], [0, 1, 50, -1], [2000, 1, 50, 0], [0, 1, 50]]) expect(isShot(bad)).toBe(false);
    expect(readShots([[0, 0, 0, 0]])).toBeNull();
    expect(readShots(Array.from({ length: MOST_HITS + 1 }, () => FEEBLE))).toBeNull();
  });

  test("a round is every hole, each played to its end", () => {
    const course = courseFor(NINE);
    const full = course.holes.map(() => pickedUp);
    const round = readRound(course, full);
    expect(round && scoreRound(course, round)).toEqual(course.holes.map(() => MAX_HITS));
    expect(readRound(course, full.slice(1))).toBeNull();
    expect(readRound(course, [[], ...full.slice(1)])).toBeNull();
    const short = readRound(course, [[FEEBLE], ...full.slice(1)]);
    expect(short && scoreRound(course, short)).toBeNull();
    expect(readRound(courseFor(DAY), [pickedUp])).toEqual([pickedUp]);
  });

  test("shots after the ball is in don't finish a hole", () => {
    const course = courseFor(NINE);
    const solved = solveHole(course.holes[0], MAX_HITS) ?? [];
    expect(playHole(course, 0, solved)).toMatchObject({ done: true, holed: true, hits: solved.length });
    expect(playHole(course, 0, [...solved, FEEBLE]).done).toBe(false);
  });

  test("the total is read against par", () => {
    expect(totalHits([1, 2, 3])).toBe(6);
    expect([toPar(20, 23), toPar(23, 23), toPar(25, 23)]).toEqual(["3 under par", "Even par", "2 over par"]);
  });
});
