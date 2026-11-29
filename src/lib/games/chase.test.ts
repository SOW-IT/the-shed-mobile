import { describe, expect, test } from "vitest";
import { CURRENT_GAME_VERSION, SCORE_LIMITS, scoreProblem } from "../../../shared/games";
import { isValidLook, JOSH_QUEK, WILFRED } from "../../../shared/world";
import {
  airTime,
  autopilot,
  autoStep,
  autoStepTo,
  CHASE_PREVIEWS,
  hitAt,
  inTurnWindow,
  isChasePreview,
  jumpLead,
  makeSegment,
  maxPointsPerSecond,
  newChase,
  occupiedLanes,
  previewChase,
  rowSpacing,
  segmentEnd,
  skyAt,
  slideLead,
  speedAt,
  stepChase,
  swipe,
  turnWindow,
  warned,
  type ChaseState,
  type Row,
  type Segment,
} from "./chase";
import { CHASE } from "./chaseTuning";

const DT = 1 / 60;

const run = (state: ChaseState, seconds: number, step: (s: ChaseState, dt: number) => ChaseState = stepChase) => {
  let current = state;
  for (let i = 0; i < Math.round(seconds / DT) && !current.over; i++) current = step(current, DT);
  return current;
};

/** A state on a straight, empty segment, with the rows given. */
const onRows = (rows: Row[], patch: Partial<ChaseState> = {}): ChaseState => {
  const base = newChase(1);
  const seg: Segment = { ...base.segments[0], length: 400, rows, coins: [] };
  return { ...base, time: 10, chaserGap: CHASE.chasers.far, segments: [seg, ...base.segments.slice(1)], ...patch };
};

const row = (kind: Row["kind"], s: number, lanes: [boolean, boolean, boolean] = [true, true, true]): Row => ({
  id: Math.round(s * 10),
  s,
  length: CHASE.obstacles[kind].length,
  kind,
  lanes,
});

describe("speed", () => {
  test("starts at the start speed, rises with distance and never passes the top", () => {
    expect(speedAt(0)).toBe(CHASE.speed.start);
    let last = 0;
    for (let d = 0; d <= 50_000; d += 250) {
      const v = speedAt(d);
      expect(v).toBeGreaterThanOrEqual(last);
      expect(v).toBeLessThanOrEqual(CHASE.speed.top);
      last = v;
    }
    expect(speedAt(CHASE.speed.rise * 3)).toBeGreaterThan(CHASE.speed.top - 1);
  });

  test("a run speeds up as it goes", () => {
    const later = run(newChase(4), 20, autoStep);
    expect(later.over).toBe(false);
    expect(later.speed).toBeGreaterThan(CHASE.speed.start);
  });
});

describe("the track", () => {
  const segmentsOf = (seed: number, count: number) => {
    const rng = { seed };
    const out: Segment[] = [];
    for (let i = 0; i < count; i++) out.push(makeSegment(rng, i, out[i - 1] ?? null));
    return out;
  };

  test("is the same for the same seed", () => {
    expect(segmentsOf(9, 6)).toEqual(segmentsOf(9, 6));
  });

  test("segments join end to start, turning a quarter at each corner", () => {
    const segs = segmentsOf(3, 12);
    for (let i = 1; i < segs.length; i++) {
      const end = segmentEnd(segs[i - 1]);
      expect(segs[i].x).toBeCloseTo(end.x);
      expect(segs[i].z).toBeCloseTo(end.z);
      expect(segs[i].heading).toBe(segs[i - 1].heading + segs[i - 1].turn);
      expect(segs[i].from).toBeCloseTo(segs[i - 1].from + segs[i - 1].length);
    }
  });

  test("every row leaves a way through, spaced far enough apart to reach it, and clear of corners", () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const seg of segmentsOf(seed, 15)) {
        expect(seg.rows[0]?.s ?? Infinity).toBeGreaterThanOrEqual(seg.id === 0 ? CHASE.runUp : CHASE.afterCorner);
        seg.rows.forEach((r, i) => {
          // A wall never fills all three lanes; gaps and branches have their own way through.
          if (r.kind === "wall") expect(r.lanes.filter(Boolean).length).toBeLessThan(3);
          const speed = speedAt(seg.from + r.s);
          const next = seg.rows[i + 1];
          if (next) expect(next.s - r.s).toBeGreaterThanOrEqual(rowSpacing(speed) - 1e-9);
          expect(r.s + r.length).toBeLessThan(seg.length - turnWindow(speedAt(seg.from + seg.length)));
        });
        // A gap can always be jumped from where the autopilot takes off.
        for (const gap of seg.rows.filter((r) => r.kind === "gap")) {
          const speed = speedAt(seg.from + gap.s);
          expect(speed * airTime() - jumpLead(speed)).toBeGreaterThan(gap.length);
        }
      }
    }
  });

  test("coins sit on the path's lanes, never inside a row", () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const seg of segmentsOf(seed, 10)) {
        for (const coin of seg.coins) {
          expect(CHASE.lanes).toContain(coin.lane);
          const inside = seg.rows.find((r) => r.kind !== "gap" && coin.s > r.s - CHASE.half && coin.s < r.s + r.length + CHASE.half);
          expect(inside).toBeUndefined();
        }
      }
    }
  });

  test("a careful player can always get through: the autopilot runs far on every seed without a trip", () => {
    for (let seed = 1; seed <= 30; seed++) {
      let state = newChase(seed);
      while (state.distance < 3000 && !state.over && state.end === null) state = autoStep(state, DT);
      expect({ seed, end: state.end, stumbled: state.stumbledAt }).toEqual({ seed, end: null, stumbled: null });
      expect(state.distance).toBeGreaterThanOrEqual(3000);
    }
  });

  test("the autopilot also gets through at top speed", () => {
    let state = newChase(77);
    while (state.distance < 9000 && state.end === null) state = autoStep(state, DT);
    expect(state.end).toBeNull();
    expect(state.speed).toBeGreaterThan(CHASE.speed.top - 1);
  });
});

describe("hits", () => {
  test("a wall in your lane is a crash; one in another lane isn't", () => {
    const wall = row("wall", 5, [false, true, false]);
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [wall], 4.6, 5.1)?.kind).toBe("crash");
    expect(hitAt({ laneX: 1, y: 0, slideFor: 0, hit: [] }, [wall], 4.6, 5.1)).toBeNull();
  });

  test("halfway through a lane change you're in both lanes", () => {
    expect(occupiedLanes(0.5)).toEqual([false, true, true]);
    expect(occupiedLanes(0)).toEqual([false, true, false]);
    const wall = row("wall", 5, [false, false, true]);
    expect(hitAt({ laneX: 0.5, y: 0, slideFor: 0, hit: [] }, [wall], 4.8, 5.2)?.kind).toBe("crash");
  });

  test("a fence trips you unless you're over it, and only once", () => {
    const fence = row("fence", 5, [false, true, false]);
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [fence], 4.6, 5.0)?.kind).toBe("stumble");
    expect(hitAt({ laneX: 0, y: 0.8, slideFor: 0, hit: [] }, [fence], 4.6, 5.0)).toBeNull();
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [fence.id] }, [fence], 4.6, 5.0)).toBeNull();
  });

  test("a branch hits you standing or jumping, not sliding", () => {
    const branch = row("branch", 5);
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [branch], 4.8, 5.1)?.kind).toBe("crash");
    expect(hitAt({ laneX: 0, y: 1.1, slideFor: 0, hit: [] }, [branch], 4.8, 5.1)?.kind).toBe("crash");
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0.3, hit: [] }, [branch], 4.8, 5.1)).toBeNull();
  });

  test("you fall into a gap on the ground, not over it, and its edges forgive a foot", () => {
    const gap = row("gap", 5);
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [gap], 6, 6.2)?.kind).toBe("crash");
    expect(hitAt({ laneX: 0, y: 0.4, slideFor: 0, hit: [] }, [gap], 6, 6.2)).toBeNull();
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [gap], 5, 5.1)).toBeNull();
  });

  test("a fast step can't pass through a wall", () => {
    const wall = row("wall", 5, [false, true, false]);
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [wall], 3, 8)?.kind).toBe("crash");
  });

  test("a jump clears a fence and a slide passes a branch at every speed, from the autopilot's leads", () => {
    for (const speed of [CHASE.speed.start, 12, 16, CHASE.speed.top]) {
      const at = 20;
      const fence = row("fence", at, [true, true, true]);
      let jumper = swipe(onRows([fence], { s: at - jumpLead(speed), distance: 0 }), "up");
      let slider = swipe(onRows([row("branch", at)], { s: at - slideLead(speed) }), "down");
      for (let i = 0; i < 90; i++) {
        jumper = { ...stepChase(jumper, DT), speed };
        slider = { ...stepChase(slider, DT), speed };
      }
      expect(jumper.end).toBeNull();
      expect(jumper.stumbledAt).toBeNull();
      expect(slider.end).toBeNull();
    }
  });
});

describe("stumble, then caught", () => {
  test("the first stumble brings them close; a second while they're close catches you", () => {
    let state = onRows([row("fence", 4), row("fence", 20)]);
    state = run(state, 0.5);
    expect(state.stumbledAt).not.toBeNull();
    expect(state.end).toBeNull();
    expect(warned(state)).toBe(true);
    state = run(state, 0.6);
    expect(state.chaserGap).toBeLessThan(CHASE.chasers.far);
    state = run(state, 2);
    expect(state.end?.kind).toBe("stumble");
    const caughtAt = state.time;
    state = run(state, 3);
    expect(state.over).toBe(true);
    expect(state.time - caughtAt).toBeLessThan(CHASE.chasers.catchSeconds + 0.1);
    expect(state.chaserGap).toBeLessThan(0.5);
  });

  test("a stumble long after the last is forgiven: they'd dropped back", () => {
    const far = CHASE.chasers.recover * CHASE.speed.start + 30;
    let state = onRows([row("fence", 4), row("fence", far)]);
    state = run(state, (far + 4) / CHASE.speed.start);
    expect(state.stumbledAt).not.toBeNull();
    expect(state.end).toBeNull();
    expect(state.chaserGap).toBeGreaterThan(CHASE.chasers.close);
  });

  test("a crash is caught straight away, and nothing moves you after", () => {
    let state = run(onRows([row("wall", 4, [false, true, false])]), 1);
    expect(state.end?.kind).toBe("wall");
    // The score is for where you stopped, not the step before.
    expect(state.score).toBe(Math.floor(state.distance) + state.coins * CHASE.coins.points);
    const { distance, score } = state;
    expect(swipe(state, "left")).toBe(state);
    state = run(state, 0.5);
    expect(state.distance).toBe(distance);
    expect(state.score).toBe(score);
  });

  test("they start on your heels and drop back after the start", () => {
    const start = newChase(5);
    expect(start.chaserGap).toBe(CHASE.chasers.close);
    const later = run(start, CHASE.chasers.intro + 3, autoStep);
    expect(later.chaserGap).toBeGreaterThan(CHASE.chasers.close + 5);
  });
});

describe("corners", () => {
  const nearCorner = (back: number) => {
    const base = onRows([]);
    const seg = { ...base.segments[0], length: 60 };
    return { ...base, segments: [seg, ...base.segments.slice(1)], s: seg.length - back };
  };

  test("a swipe the corner's way in the window turns there; the run carries on along the next segment", () => {
    const state = nearCorner(4);
    const way = state.segments[0].turn < 0 ? "left" : "right";
    expect(inTurnWindow(state)).toBe(true);
    const queued = swipe(state, way);
    expect(queued.turnQueued).toBe(state.segments[0].turn);
    expect(queued.lane).toBe(state.lane);
    const after = run(queued, 1);
    expect(after.end).toBeNull();
    expect(after.segments[0].id).toBe(state.segments[1].id);
    expect(after.camHeading).toBeCloseTo(after.segments[0].heading);
  });

  test("not turning runs you into the hedge", () => {
    const after = run(nearCorner(4), 1);
    expect(after.end?.kind).toBe("corner");
    expect(after.s).toBe(after.segments[0].length);
    expect(after.score).toBe(Math.floor(after.distance) + after.coins * CHASE.coins.points);
  });

  test("before the window, or the other way, a swipe changes lanes", () => {
    const early = nearCorner(50);
    expect(inTurnWindow(early)).toBe(false);
    expect(swipe(early, "left").lane).toBe(-1);
    const late = nearCorner(4);
    const other = late.segments[0].turn < 0 ? "right" : "left";
    expect(swipe(late, other).turnQueued).toBe(0);
  });
});

describe("moves", () => {
  test("left and right stop at the edge lanes", () => {
    let state = onRows([]);
    state = swipe(swipe(swipe(state, "left"), "left"), "left");
    expect(state.lane).toBe(-1);
    state = run(state, 0.5);
    expect(state.laneX).toBe(-1);
  });

  test("a jump goes up and comes down in its air time; you can't jump again in the air", () => {
    let state = swipe(onRows([]), "up");
    expect(swipe(run(state, 0.1), "up").vy).toBeLessThan(CHASE.jumpSpeed);
    state = run(state, airTime() / 2);
    expect(state.y).toBeGreaterThan(1);
    state = run(state, airTime() / 2 + 0.05);
    expect(state.y).toBe(0);
  });

  test("down in the air drops you into a slide", () => {
    const state = swipe(run(swipe(onRows([]), "up"), 0.15), "down");
    expect(state.vy).toBeLessThanOrEqual(-CHASE.fastFall);
    expect(state.slideFor).toBe(CHASE.slideSeconds);
  });
});

describe("scoring", () => {
  test("a point a unit run, and each coin's points", () => {
    const coin = { id: 7, s: 3, lane: 0 as const, y: CHASE.coins.lift };
    const base = onRows([]);
    const state = run({ ...base, segments: [{ ...base.segments[0], coins: [coin] }, ...base.segments.slice(1)] }, 1);
    expect(state.coins).toBe(1);
    expect(state.score).toBe(Math.floor(state.distance) + CHASE.coins.points);
    // Picked up once.
    expect(run(state, 0.5).coins).toBe(1);
  });

  test("a coin in another lane isn't picked up", () => {
    const coin = { id: 7, s: 3, lane: 1 as const, y: CHASE.coins.lift };
    const base = onRows([]);
    const state = run({ ...base, segments: [{ ...base.segments[0], coins: [coin] }, ...base.segments.slice(1)] }, 1);
    expect(state.coins).toBe(0);
  });

  test("no run can score faster than the server's limit", () => {
    const limit = SCORE_LIMITS[CURRENT_GAME_VERSION.chase].chase;
    expect(maxPointsPerSecond()).toBeLessThanOrEqual(limit.perSecond);
    let state = newChase(11);
    while (state.distance < 4000 && state.end === null) state = autoStep(state, DT);
    expect(state.score / state.time).toBeLessThanOrEqual(maxPointsPerSecond());
    const entry = { runId: "abcdefgh12", game: "chase" as const, version: CURRENT_GAME_VERSION.chase, score: state.score, durationMs: state.time * 1000, playedAt: Date.now() };
    expect(scoreProblem(entry, Date.now())).toBeNull();
  });
});

describe("autoplay and previews", () => {
  test("a test build's autoplay plays to its score, then the next corner ends the run", () => {
    let state = newChase(3);
    for (let i = 0; i < 60 * 120 && !state.over; i++) state = autoStepTo(200)(state, DT);
    expect(state.over).toBe(true);
    expect(state.score).toBeGreaterThanOrEqual(200);
    expect(state.end?.kind).toBe("corner");
  });

  test("the autopilot does nothing once you've crashed", () => {
    expect(autopilot({ ...newChase(1), end: { kind: "wall", at: 0, from: 14 } })).toBeNull();
  });

  test("each preview is the moment it names", () => {
    expect(CHASE_PREVIEWS.every(isChasePreview)).toBe(true);
    expect(isChasePreview("nope")).toBe(false);
    expect(previewChase("start").end).toBeNull();
    expect(previewChase("stumble").stumbledAt).not.toBeNull();
    expect(previewChase("jump").y).toBeGreaterThan(1);
    expect(previewChase("slide").slideFor).toBeGreaterThan(0);
    expect(inTurnWindow(previewChase("corner"))).toBe(true);
    expect(skyAt(previewChase("dusk").distance).dusk).toBe(1);
    expect(skyAt(previewChase("night").distance).night).toBe(1);
    const caught = previewChase("caught");
    expect(caught.end).not.toBeNull();
    expect(caught.over).toBe(false);
  });

  test("the sky is day at the start, then sunset, then night", () => {
    expect(skyAt(0)).toEqual({ dusk: 0, night: 0 });
    expect(skyAt(CHASE.sky.duskAt).dusk).toBe(1);
    expect(skyAt(CHASE.sky.duskAt).night).toBe(0);
    expect(skyAt(CHASE.sky.nightAt).night).toBe(1);
  });
});

describe("the chasers", () => {
  test("Wilfred and Josh Q. are looks the World can draw", () => {
    expect(isValidLook(WILFRED.look)).toBe(true);
    expect(isValidLook(JOSH_QUEK.look)).toBe(true);
  });
});
