import { describe, expect, test } from "vitest";
import { buildHole, courseFor } from "../../../shared/golf/course";
import { inPatch, teeBall, type Hole } from "../../../shared/golf/physics";
import { aimPath, CANCEL_PULL, clicked, fullPull, heatOf, shareOf } from "./golfAim";
import { ageOf, cueFor, CUP_TIME, cupDrop, dustOf, eventsBetween, paperOf, ringsOf, scoreWords, specksOf, squashAt, type GolfEvent } from "./golfEffects";
import { aimFrom, hit, liveAt, passTime, turnedAim, type Aim } from "./golfLive";

const course = courseFor("2026-12-23");
const UP: Aim = { dx: 0, dz: -1000, power: 100 };
const flat: Hole = {
  kind: "flat", name: "Flat", par: 2, tee: { x: 0, z: 0 }, cup: { x: 0, z: -20 },
  slabs: [{ x0: -3, x1: 3, z0: -30, z1: 30, low: 0, high: 0, axis: "z" }],
  rails: [], blocks: [], posts: [], ponds: [], sands: [], gates: [], sliders: [], spinners: [], tunnels: [],
};
const played = (hole: Hole, aim: Aim) => {
  let live = hit(liveAt(hole, null), [aim.dx, aim.dz, aim.power, 0]);
  const met: GolfEvent[] = [...live.events];
  while (live.outcome === "rolling") {
    const before = live.events;
    live = passTime(hole, live, 1 / 60);
    met.push(...live.events.filter((event) => !before.includes(event)));
  }
  return { live, met, kinds: met.map(({ kind }) => kind) };
};

const shotThat = (hole: Hole, starts: string) => {
  for (let turn = 0; turn < 360; turn += 2) {
    for (const power of [100, 80, 60]) {
      const shot = played(hole, turnedAim({ ...UP, power }, turn, 0));
      if (shot.kinds.join(" ").startsWith(starts)) return shot;
    }
  }
  throw new Error(`No shot on ${hole.name} goes ${starts}`);
};

describe("pulling", () => {
  const full = fullPull(390, 844);

  test("is gentler at low power, and reaches every power from 1 to 100", () => {
    const powers = Array.from({ length: Math.ceil(full) + 20 }, (_, px) => aimFrom({ x: 0, z: 0 }, { x: 0, z: 1 }, shareOf(px, full))?.power ?? 0);
    expect(Math.min(...powers)).toBe(1);
    expect(Math.max(...powers)).toBe(100);
    expect(powers.every((power, n) => Number.isInteger(power) && (n === 0 || power >= powers[n - 1]))).toBe(true);
    expect(shareOf(CANCEL_PULL + (full - CANCEL_PULL) / 2, full)).toBeLessThan(0.36);
  });

  test("clicks as the power passes each ten, and changes colour", () => {
    expect([clicked(null, 4), clicked(9, 10), clicked(11, 19), clicked(20, 19), clicked(20, null)]).toEqual([false, true, false, true, false]);
    expect([heatOf(1), heatOf(40), heatOf(75)]).toEqual(["soft", "firm", "hot"]);
  });
});

describe("the aim line", () => {
  test("bounces where the ball will, and stops soon after", () => {
    const hole = buildHole("zigzag", "feel");
    const aim = turnedAim(UP, -52, 0);
    const { points, bounce } = aimPath(hole, teeBall(hole), aim, 0);
    const first = played(hole, aim).met.find(({ kind }) => kind === "rail");
    expect(bounce).not.toBeNull();
    expect(Math.hypot((bounce?.[0] ?? 9) - (first?.at[0] ?? 0), (bounce?.[2] ?? 9) - (first?.at[2] ?? 0))).toBeLessThan(0.2);
    const end = points[points.length - 1];
    expect(Math.hypot(end[0] - (bounce?.[0] ?? 9), end[2] - (bounce?.[2] ?? 9))).toBeLessThan(1.4);
  });

  test("stops well short of where a straight shot ends up", () => {
    for (const hole of [flat, ...course.holes.filter(({ slabs }) => slabs.every(({ low, high }) => low === high))]) {
      for (let turn = -180; turn < 180; turn += 15) {
        for (const power of [30, 60, 100]) {
          const aim = turnedAim({ ...UP, power }, turn, 0);
          const from = teeBall(hole);
          const { points, bounce } = aimPath(hole, from, aim, 0);
          const { live, kinds } = played(hole, aim);
          const end = points[points.length - 1];
          if (!end || bounce || live.outcome !== "stopped" || kinds.some((kind) => kind === "rail" || kind === "post")) continue;
          expect(Math.hypot(end[0] - live.ball.x, end[2] - live.ball.z), `${hole.name} ${turn} ${power}`).toBeGreaterThan(0.4);
        }
      }
    }
  });
});

describe("what the ball meets", () => {
  test("a splash in the pond, drawn on the water", () => {
    const hole = buildHole("pond", "feel");
    const { live, met, kinds } = shotThat(hole, "hit splash");
    expect(kinds).toEqual(["hit", "splash"]);
    expect(live.outcome).toBe("lost");
    expect(inPatch(hole.ponds[0], met[1].at[0], met[1].at[2])).toBe(true);
    expect(ringsOf(met[1], 0.5)).toHaveLength(3);
    expect(specksOf(met[1], 0.3).length).toBeGreaterThan(9);
    expect(specksOf(met[1], 2)).toEqual([]);
  });

  test("sand and rails, with the bounce pointing off the rail", () => {
    const { met, kinds } = shotThat(buildHole("bunkers", "feel"), "hit rail sand");
    expect(kinds.slice(0, 3)).toEqual(["hit", "rail", "sand"]);
    expect(Math.hypot(met[1].nx, met[1].nz)).toBeCloseTo(1);
    expect(squashAt([met[1]], met[1].tick + 2)?.by).toBeGreaterThan(0.1);
    expect(squashAt([met[1]], met[1].tick + 60)).toBeNull();
  });

  test("the cup last, at the tick the ball stopped being in play", () => {
    const { live, met, kinds } = shotThat({ ...flat, cup: { x: 0, z: -6 } }, "hit cup");
    expect(kinds).toEqual(["hit", "cup"]);
    expect(live.ended).toBe(met[1].tick + 1);
    expect(ageOf(met[1], live.tick)).toBeGreaterThan(0);
  });

  test("rolling along flat turf meets nothing, and dust only comes from sand", () => {
    expect(played(flat, { ...UP, power: 30 }).kinds).toEqual(["hit"]);
    const ball = { ...teeBall(flat), vz: -4 };
    expect(dustOf(flat, ball, 3)).toEqual([]);
    expect(dustOf({ ...flat, sands: [{ x0: -1, x1: 1, z0: -1, z1: 1, round: false }] }, ball, 3)).toHaveLength(4);
  });
});

describe("the ball", () => {
  test("falls into the cup from where it got there, knocks about and stays", () => {
    const cup = { x: 1, z: 2 };
    const live = hit(liveAt(flat, null), [0, -1000, 100, 0]);
    const from = { ...live.ball, x: 1, z: 2.1, vx: 0, vz: -3 };
    const [event] = eventsBetween(flat, from, { ...from, z: 2 }, "holed", 0);
    expect(event).toMatchObject({ kind: "cup", nx: 0, nz: -1 });
    expect(cupDrop(0, event, cup).z).toBeCloseTo(0.1);
    expect(cupDrop(0.17, event, cup).z).toBeLessThan(-0.09);
    expect(cupDrop(0.42, event, cup).y).toBeGreaterThan(cupDrop(0.3, event, cup).y);
    const end = cupDrop(CUP_TIME * 9, event, cup);
    expect(Math.hypot(end.x, end.z)).toBeCloseTo(0);
    expect(end.y).toBeCloseTo(-0.45);
  });
});

test("the score has a name", () => {
  const names = [[1, 3], [2, 5], [2, 4], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [2, 6]].map(([hits, par]) => scoreWords(hits, par, true));
  expect(names).toEqual(["Hole in one!", "Albatross!", "Eagle!", "Birdie!", "Par", "Bogey", "Double bogey", "Triple bogey", "4 over par", "4 under par!"]);
  expect(scoreWords(8, 3, false)).toBeNull();
});

test("harder hits sound louder, never past full", () => {
  const cue = (kind: GolfEvent["kind"], speed: number) => cueFor({ kind, speed, tick: 0, at: [0, 0, 0], nx: 0, nz: 0 });
  for (const kind of ["hit", "rail", "post", "land", "sand"] as const) {
    expect(cue(kind, 12)?.volume).toBeGreaterThan(cue(kind, 2)?.volume ?? 1);
    expect(cue(kind, 99)?.volume).toBeLessThanOrEqual(1);
  }
  expect([cue("cup", 1)?.sound, cue("splash", 1)?.sound, cue("launch", 1), cue("land", 0.5)]).toEqual(["cup", "splash", null, null]);
});

test("confetti goes up from the cup, or down from the top", () => {
  expect(paperOf(20, 0.3, true).filter(({ y }) => y < 0).length).toBeGreaterThan(15);
  expect(paperOf(20, 3, false).every(({ y }) => y > 0)).toBe(true);
});
