import { describe, expect, test } from "vitest";
import { SCORE_LIMITS } from "../../../shared/games";
import {
  autoStepTo,
  bladeDown,
  bladeMove,
  bladeUp,
  boardPoint,
  clearOfHazards,
  cutPush,
  longestClear,
  HANG_Y,
  hangingStart,
  isHazard,
  KINDS,
  makeWave,
  newSlicer,
  previewSlicer,
  produceCount,
  SLICER,
  SLICER_PREVIEWS,
  segmentDistance,
  segmentHitsCircle,
  speedAt,
  stepSlicer,
  tossAt,
  visibleSeconds,
  type ItemKind,
  type SlicerState,
  type Wave,
} from "./slicer";

// Mechanics are checked on an abstract board; waves on the landscape boards
// the game is played on (GAME_VIEWS.slicer: 340 high, 1.25 to 2.35 times as
// wide with the score bar): the narrowest, an iPhone 15's and the widest.
const W = 390;
// The board's height on an iPhone SE, a common phone and a tall one.
const BOARDS = [
  { width: 491, height: 340 },
  { width: 760, height: 340 },
  { width: 924, height: 340 },
];
const L = BOARDS[1];

/** A run with nothing coming, and one piece hanging at (x, y). */
const withPiece = (kind: ItemKind, x = 200, y = 300) => {
  const state = newSlicer(W, 700, 1);
  state.nextWaveAt = Number.POSITIVE_INFINITY;
  const item = state.items[0];
  Object.assign(item, { active: true, kind, x, y, vx: 0, vy: 0, r: KINDS[kind].r, required: !isHazard(kind) && kind !== "golden" && kind !== "can", hit: false });
  return { state, item };
};

/** A straight swipe from (ax, ay) to (bx, by) over `seconds`, in `steps` moves. */
const swipe = (state: SlicerState, ax: number, ay: number, bx: number, by: number, seconds = 0.1, steps = 6, touch = 1) => {
  bladeDown(state, touch, ax, ay, 0);
  for (let i = 1; i <= steps; i++) bladeMove(state, touch, ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps, (seconds * i) / steps);
  bladeUp(state, touch);
};

const active = (state: SlicerState) => state.items.filter((item) => item.active);

describe("slice detection: a blade segment against a piece's circle", () => {
  test("a segment through, touching, or ending inside the circle hits; one passing by doesn't", () => {
    expect(segmentHitsCircle(0, 0, 100, 0, 50, 0, 10)).toBe(true);
    expect(segmentHitsCircle(0, 0, 100, 0, 50, 10, 10)).toBe(true);
    expect(segmentHitsCircle(0, 0, 100, 0, 50, 10.5, 10)).toBe(false);
    expect(segmentHitsCircle(0, 0, 45, 0, 50, 0, 10)).toBe(true);
    // Past the segment's end, the nearest point is the end itself.
    expect(segmentHitsCircle(0, 0, 30, 0, 50, 0, 10)).toBe(false);
    expect(segmentDistance(0, 0, 0, 0, 3, 4)).toBe(5);
  });

  test("a fast swipe across a piece cuts it in two, with its juice, and scores its points", () => {
    const { state, item } = withPiece("strawberry");
    swipe(state, 100, 300, 300, 300);
    expect(item.active).toBe(false);
    expect(state.score).toBe(KINDS.strawberry.points);
    expect(state.halves.filter((half) => half.active).map((half) => half.side)).toEqual([0, 1]);
    expect(state.halves.filter((half) => half.active).every((half) => half.kind === "strawberry" && half.angle === 0)).toBe(true);
    expect(state.drops.filter((drop) => drop.active).length).toBe(SLICER.drops);
  });

  test("the halves split along the swipe's direction and fly apart across it", () => {
    const { state } = withPiece("tomato");
    swipe(state, 200, 150, 200, 450);
    const [a, b] = state.halves.filter((half) => half.active);
    expect(a.angle).toBeCloseTo(90);
    // A downward cut pushes the halves apart sideways.
    expect(Math.sign(a.vx)).toBe(-Math.sign(b.vx));
    expect(Math.abs(a.vx)).toBeGreaterThan(50);
  });

  test("a tap on a piece doesn't slice it", () => {
    const { state, item } = withPiece("tomato");
    bladeDown(state, 1, item.x, item.y, 0);
    bladeUp(state, 1);
    expect(item.active).toBe(true);
    expect(state.score).toBe(0);
  });

  test("nor does a tap that wobbles a few pixels, however quickly", () => {
    const { state, item } = withPiece("tomato");
    bladeDown(state, 1, item.x - 4, item.y, 0);
    bladeMove(state, 1, item.x + 4, item.y, 0.005);
    bladeMove(state, 1, item.x - 4, item.y, 0.01);
    bladeUp(state, 1);
    expect(item.active).toBe(true);
  });

  test("nor does a slow drag across it", () => {
    const { state, item } = withPiece("tomato");
    // 200 pixels in two seconds: 100 a second, well under the blade's speed.
    swipe(state, 100, 300, 300, 300, 2, 40);
    expect(item.active).toBe(true);
  });

  test("two fingers are two blades", () => {
    const state = newSlicer(W, 700, 1);
    state.nextWaveAt = Number.POSITIVE_INFINITY;
    Object.assign(state.items[0], { active: true, kind: "tomato", x: 100, y: 300, r: 26, required: true });
    Object.assign(state.items[1], { active: true, kind: "tomato", x: 300, y: 300, r: 26, required: true });
    bladeDown(state, 1, 100, 200, 0);
    bladeDown(state, 2, 300, 200, 0);
    for (let i = 1; i <= 5; i++) {
      bladeMove(state, 1, 100, 200 + i * 40, i * 0.02);
      bladeMove(state, 2, 300, 200 + i * 40, i * 0.02);
    }
    expect(active(state)).toEqual([]);
  });
});

describe("combos", () => {
  const row = (kinds: ItemKind[]) => {
    const state = newSlicer(W, 700, 1);
    state.nextWaveAt = Number.POSITIVE_INFINITY;
    kinds.forEach((kind, i) => Object.assign(state.items[i], { active: true, kind, x: 60 + i * 70, y: 300, r: KINDS[kind].r, required: true }));
    return state;
  };

  test("three in one swipe is a combo: a point more for each, and a callout", () => {
    const state = row(["tomato", "tomato", "tomato"]);
    swipe(state, 10, 300, 380, 300);
    expect(state.score).toBe(3 + 3 * SLICER.comboEach);
    expect(state.combos).toBe(1);
    expect(state.callouts.find((callout) => callout.active && callout.tone === "combo")?.text).toBe("3 in one swipe! +3");
  });

  test("five in one swipe pays five more", () => {
    const state = row(["tomato", "lettuce", "tomato", "lettuce", "tomato"]);
    swipe(state, 10, 300, 380, 300);
    expect(state.score).toBe(5 + 5);
    expect(state.best).toBe(5);
  });

  test("two in a swipe, or three over two swipes, isn't a combo", () => {
    const two = row(["tomato", "tomato"]);
    swipe(two, 10, 300, 380, 300);
    expect(two.score).toBe(2);
    const three = row(["tomato", "tomato", "tomato"]);
    // The first two, then the third (at 200, reaching 165).
    swipe(three, 10, 300, 150, 300);
    swipe(three, 150, 300, 380, 300);
    expect(three.score).toBe(3);
    expect(three.combos).toBe(0);
  });

  test("a swipe held still for a moment between slices ends its combo there", () => {
    const state = row(["tomato", "tomato", "tomato"]);
    bladeDown(state, 1, 10, 300, 0);
    bladeMove(state, 1, 160, 300, 0.05);
    // Two sliced; the finger rests, and the game moves on past the combo gap
    // (the third piece held where it was).
    stepSlicer(state, SLICER.comboGap + 0.05);
    Object.assign(state.items[2], { y: 300, vy: 0 });
    bladeMove(state, 1, 380, 300, 0.5);
    bladeUp(state, 1);
    expect(state.score).toBe(3);
  });
});

describe("hazards and lives", () => {
  test("slicing a beehive or the gnome costs a life, scores nothing, and knocks it away", () => {
    for (const kind of ["hive", "gnome"] as const) {
      const { state, item } = withPiece(kind);
      swipe(state, 100, 300, 300, 300);
      expect(state.lives).toBe(SLICER.lives - 1);
      expect(state.score).toBe(0);
      expect(item.hit).toBe(true);
      // Tumbling away, it can't be hit again.
      swipe(state, 100, item.y, 300, item.y);
      expect(state.lives).toBe(SLICER.lives - 1);
    }
  });

  test("a hazard that falls unsliced costs nothing", () => {
    const { state } = withPiece("hive", 200, 690);
    state.items[0].vy = 400;
    stepSlicer(state, 0.5);
    expect(state.lives).toBe(SLICER.lives);
    expect(state.missed).toBe(0);
  });

  test("a piece of produce that falls unsliced costs a life; a special doesn't", () => {
    const fell = withPiece("tomato", 200, 690);
    fell.item.vy = 400;
    stepSlicer(fell.state, 0.5);
    expect(fell.state.lives).toBe(SLICER.lives - 1);
    expect(fell.state.missed).toBe(1);
    const golden = withPiece("golden", 200, 690);
    golden.item.vy = 400;
    stepSlicer(golden.state, 0.5);
    expect(golden.state.lives).toBe(SLICER.lives);
  });

  test("the last life ends the run, and says why", () => {
    const { state } = withPiece("gnome");
    state.lives = 1;
    swipe(state, 100, 300, 300, 300);
    expect(state.over).toBe(true);
    expect(state.end).toBe("gnome");
  });

  test("left alone, a run loses its three lives to falling produce and ends", () => {
    const state = newSlicer(L.width, L.height, 42);
    let seconds = 0;
    while (!state.over && seconds < 60) {
      stepSlicer(state, 1 / 60);
      seconds += 1 / 60;
    }
    expect(state.over).toBe(true);
    expect(state.end).toBe("misses");
    expect(state.missed).toBe(3);
    expect(state.lives).toBe(0);
    expect(seconds).toBeLessThan(15);
  });
});

describe("specials", () => {
  test("the golden pumpkin is worth a lot", () => {
    const { state } = withPiece("golden");
    swipe(state, 100, 300, 300, 300);
    expect(state.score).toBe(KINDS.golden.points);
    expect(state.callouts.some((callout) => callout.active && callout.tone === "golden")).toBe(true);
  });

  test("the watering can starts a frenzy: a burst from both sides that costs nothing if missed", () => {
    const { state } = withPiece("can");
    swipe(state, 100, 300, 300, 300);
    expect(state.score).toBe(KINDS.can.points);
    for (let i = 0; i < 60; i++) stepSlicer(state, 1 / 60);
    const burst = active(state);
    expect(burst.length).toBeGreaterThanOrEqual(4);
    expect(burst.every((item) => !item.required && !isHazard(item.kind))).toBe(true);
    expect(burst.some((item) => item.vx > 0)).toBe(true);
    expect(burst.some((item) => item.vx < 0)).toBe(true);
    for (let i = 0; i < 600 && !state.over; i++) stepSlicer(state, 1 / 60);
    expect(state.lives).toBe(SLICER.lives);
  });
});

/** Waves for every seed and wave number, on every board: made once, shared by the tests. */
let made: { width: number; height: number; wave: number; made: Wave }[] | null = null;
const allWaves = () => {
  if (made) return made;
  made = [];
  for (const { width, height } of BOARDS) {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = { seed };
      for (let wave = 0; wave <= 40; wave++) made.push({ width, height, wave, made: makeWave(rng, wave, width, height) });
    }
  }
  return made;
};

/**
 * Written apart from the generator's own check: for each piece of produce
 * (and any special), some stretch of its time on the board, at least the
 * reaction window, when a straight swipe through it misses every hazard's
 * hit circle (swipes tried every 15 degrees).
 */
const SWIPE_ANGLES = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 12);
const reachableClearOfHazards = (made: Wave, height: number) => {
  const hazards = made.tosses.filter((toss) => isHazard(toss.kind));
  const step = 1 / 90;
  return made.tosses
    .filter((toss) => !isHazard(toss.kind))
    .every((toss) => {
      let run = 0;
      let seen = false;
      for (let t = 0; t < 10; t += step) {
        const here = tossAt(toss, t, height);
        if (here.y > height - toss.r) {
          if (seen) break;
          continue;
        }
        seen = true;
        const there = hazards
          .filter((hazard) => toss.at + t >= hazard.at)
          .map((hazard) => ({ hazard, at: tossAt(hazard, toss.at + t - hazard.at, height) }));
        // Some straight swipe across the piece, running well past it on
        // both sides, misses every hazard's hit circle.
        const reach = toss.r + 60;
        const clear = SWIPE_ANGLES.some((angle) => {
          const ux = Math.cos(angle) * reach;
          const uy = Math.sin(angle) * reach;
          return there.every(({ hazard, at }) => !segmentHitsCircle(here.x - ux, here.y - uy, here.x + ux, here.y + uy, at.x, at.y, hazard.r));
        });
        run = clear ? run + step / made.speed : 0;
        if (run >= SLICER.clearWindow - 2 * step) return true;
      }
      return false;
    });
};

describe("the wave generator is fair", () => {
  test("every piece of produce is on the board long enough to slice, inside its edges and below the lives", () => {
    for (const { width, height, made } of allWaves()) {
      for (const toss of made.tosses) {
        if (toss.required) expect(visibleSeconds(toss, made.speed)).toBeGreaterThanOrEqual(SLICER.minVisible);
        const apex = tossAt(toss, -toss.vy / SLICER.gravity, height);
        expect(apex.y).toBeGreaterThanOrEqual(SLICER.topClear + toss.r - 1e-6);
        const flight = (2 * -toss.vy) / SLICER.gravity;
        for (const t of [0, 0.25, 0.5, 0.75, 1].map((k) => k * flight)) {
          const at = tossAt(toss, t, height);
          expect(at.x).toBeGreaterThanOrEqual(toss.r);
          expect(at.x).toBeLessThanOrEqual(width - toss.r);
        }
      }
    }
  });

  test("a hazard never sits on the only path to a piece of produce", () => {
    let hazards = 0;
    for (const { height, made } of allWaves()) {
      hazards += made.tosses.filter((toss) => isHazard(toss.kind)).length;
      expect(clearOfHazards(made, height)).toBe(true);
      expect(reachableClearOfHazards(made, height)).toBe(true);
    }
    // And there are hazards to be fair about.
    expect(hazards).toBeGreaterThan(1000);
  });

  test("a beehive on the same path as a piece of produce, or trailing it, fails the rule; one that only crosses it passes", () => {
    const height = L.height;
    const tomato = { at: 0, kind: "tomato" as const, required: true, x: 200, vx: 60, vy: -380, r: KINDS.tomato.r };
    const speed = 1;
    const wave = (hive: object): Wave => ({ tosses: [tomato, { ...tomato, kind: "hive", required: false, r: KINDS.hive.r, ...hive }], speed });
    // Fully overlapped, the whole flight.
    expect(longestClear(tomato, [wave({}).tosses[1]], height, speed)).toBe(0);
    expect(clearOfHazards(wave({}), height)).toBe(false);
    // The same path a moment behind: still in the way for nearly all of it.
    expect(clearOfHazards(wave({ at: 0.15 }), height)).toBe(false);
    // Tossed from across the board, it crosses the tomato once and is gone.
    expect(clearOfHazards(wave({ x: 700, vx: -200 }), height)).toBe(true);
    expect(longestClear(tomato, [wave({ x: 700, vx: -200 }).tosses[1]], height, speed)).toBeGreaterThanOrEqual(SLICER.clearWindow);
    // The independent check agrees.
    expect(reachableClearOfHazards(wave({}), height)).toBe(false);
    expect(reachableClearOfHazards(wave({ x: 700, vx: -200 }), height)).toBe(true);
  });

  test("the first two waves have no hazards or specials", () => {
    for (const { wave, made } of allWaves()) {
      if (wave < 2) expect(made.tosses.every((toss) => toss.required)).toBe(true);
    }
  });

  test("it gets harder: more produce, faster, more hazards, wider arcs", () => {
    expect(produceCount(0)).toBe(1);
    for (let wave = 1; wave < 40; wave++) {
      expect(produceCount(wave)).toBeGreaterThanOrEqual(produceCount(wave - 1));
      expect(speedAt(wave)).toBeGreaterThanOrEqual(speedAt(wave - 1));
    }
    expect(produceCount(20)).toBe(6);
    expect(speedAt(40)).toBe(SLICER.maxSpeed);
    const stats = (from: number, to: number) => {
      let tosses = 0;
      let hazards = 0;
      let drift = 0;
      for (const { wave, made } of allWaves()) {
        if (wave < from || wave > to) continue;
        for (const toss of made.tosses) {
          tosses++;
          if (isHazard(toss.kind)) hazards++;
          else drift += Math.abs(toss.vx);
        }
      }
      return { hazardShare: hazards / tosses, drift: drift / (tosses - hazards) };
    };
    const early = stats(2, 6);
    const late = stats(20, 40);
    expect(late.hazardShare).toBeGreaterThan(early.hazardShare);
    expect(late.drift).toBeGreaterThan(early.drift);
  });

  test("specials are rare: about one wave in ten", () => {
    let waves = 0;
    let specials = 0;
    for (const { wave, made } of allWaves()) {
      if (wave < 2) continue;
      waves++;
      specials += made.tosses.filter((toss) => toss.kind === "golden" || toss.kind === "can").length;
    }
    expect(specials / waves).toBeGreaterThan(0.05);
    expect(specials / waves).toBeLessThan(0.15);
  });
});

describe("scores the server will take", () => {
  const limit = SCORE_LIMITS[2].slicer;

  test("no wave can pay faster than the server's limit, even sliced the moment it's tossed", () => {
    const most = Math.max(...Object.values(KINDS).map((kind) => kind.points));
    expect(most).toBe(KINDS.golden.points);
    const frenzyTosses = Math.ceil(SLICER.frenzySeconds / SLICER.frenzyEvery) + 1;
    const produceMost = Math.max(...["lettuce", "tomato", "carrot", "strawberry", "pumpkin", "watermelon"].map((kind) => KINDS[kind as ItemKind].points));
    for (const { made } of allWaves()) {
      const slicable = made.tosses.filter((toss) => !isHazard(toss.kind));
      const frenzy = made.tosses.some((toss) => toss.kind === "can");
      const points =
        slicable.reduce((sum, toss) => sum + KINDS[toss.kind].points + SLICER.comboEach, 0) + (frenzy ? frenzyTosses * (produceMost + SLICER.comboEach) : 0);
      const last = Math.max(...made.tosses.map((toss) => toss.at)) + (frenzy ? SLICER.frenzySeconds : 0);
      const seconds = last / made.speed + SLICER.waveGap[1];
      expect(points / seconds).toBeLessThanOrEqual(limit.perSecond);
    }
  });

  test("a run that slices everything scores well within the limit, over several seeds", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const state = newSlicer(L.width, L.height, seed);
      const step = autoStepTo(Number.POSITIVE_INFINITY);
      for (let i = 0; i < 60 * 240 && !state.over; i++) step(state, 1 / 60);
      expect(state.score).toBeGreaterThan(300);
      expect(state.score).toBeLessThanOrEqual(100 + limit.perSecond * state.time);
    }
  });

  test("a self-playing run stops slicing at its target, then lets three fall", () => {
    const state = newSlicer(L.width, L.height, 3);
    const step = autoStepTo(60);
    for (let i = 0; i < 60 * 120 && !state.over; i++) step(state, 1 / 60);
    expect(state.over).toBe(true);
    expect(state.end).toBe("misses");
    expect(state.score).toBeGreaterThanOrEqual(60);
    expect(state.hazardsHit).toBe(0);
  });
});

describe("previews", () => {
  test("each still moment draws something, the same every time", () => {
    for (const preview of SLICER_PREVIEWS) {
      const state = previewSlicer(preview, W, 700);
      expect(active(state).length).toBeGreaterThan(0);
      expect(previewSlicer(preview, W, 700)).toEqual(state);
    }
  });

  test("the combo, hazard and game-over moments show what they're named for", () => {
    const combo = previewSlicer("combo", W, 700);
    expect(combo.callouts.some((callout) => callout.active && callout.tone === "combo")).toBe(true);
    expect(combo.halves.filter((half) => half.active).length).toBeGreaterThanOrEqual(6);
    const hazard = previewSlicer("hazard", W, 700);
    expect(hazard.callouts.some((callout) => callout.active && callout.tone === "hazard")).toBe(true);
    expect(hazard.lives).toBe(1);
    const over = previewSlicer("over", W, 700);
    expect(over.over).toBe(true);
    expect(over.lives).toBe(0);
  });
});

describe("pools", () => {
  test("a long run reuses the same slots: nothing is added to the state as it plays", () => {
    const state = newSlicer(L.width, L.height, 9);
    const sizes = () => [state.items.length, state.halves.length, state.drops.length, state.callouts.length, state.strokes.length, state.pending.length];
    const before = sizes();
    const firstItem = state.items[0];
    const step = autoStepTo(Number.POSITIVE_INFINITY);
    for (let i = 0; i < 60 * 60 && !state.over; i++) step(state, 1 / 60);
    expect(sizes()).toEqual(before);
    expect(state.items[0]).toBe(firstItem);
  });
});

describe("the hanging start, for checks", () => {
  test("three tomatoes hang still across the middle until one swipe slices them all, a combo; then the waves begin", () => {
    const state = hangingStart(newSlicer(W, 700, 5));
    for (let i = 0; i < 120; i++) stepSlicer(state, 1 / 60);
    const hanging = active(state);
    expect(hanging.map((item) => [item.kind, Math.round(item.y)])).toEqual([
      ["tomato", 315],
      ["tomato", 315],
      ["tomato", 315],
    ]);
    expect(state.wave).toBe(0);
    swipe(state, 10, HANG_Y * 700, 380, HANG_Y * 700);
    expect(active(state)).toEqual([]);
    expect(state.score).toBe(3 + 3 * SLICER.comboEach);
    for (let i = 0; i < 120; i++) stepSlicer(state, 1 / 60);
    expect(state.wave).toBe(1);
  });
});

describe("touches on a game drawn sideways", () => {
  test("a touch is turned back into the board's own directions", () => {
    // Upright: a board 760 wide shown 380 wide at (10, 20).
    expect(boardPoint({ x: 10, y: 20, w: 380, h: 170 }, false, 760, 200, 105)).toEqual({ x: 380, y: 170 });
    // Turned a quarter turn clockwise: the same board's box on the screen is
    // 170 wide and 380 tall. Its top-left corner is at the box's top-right,
    // its x runs down the screen and its y runs leftward.
    const box = { x: 10, y: 20, w: 170, h: 380 };
    expect(boardPoint(box, true, 760, 180, 20)).toEqual({ x: 0, y: 0 });
    expect(boardPoint(box, true, 760, 180, 400)).toEqual({ x: 760, y: 0 });
    expect(boardPoint(box, true, 760, 10, 20)).toEqual({ x: 0, y: 340 });
    // A swipe down the screen is a swipe across the board, left to right.
    const a = boardPoint(box, true, 760, 95, 50);
    const b = boardPoint(box, true, 760, 95, 350);
    expect(b.x - a.x).toBe(600);
    expect(b.y).toBe(a.y);
  });
});

describe("review fixes", () => {
  test("a combo still in the swipe when the last life goes is counted before the run ends, and only once", () => {
    const state = newSlicer(W, 700, 1);
    state.nextWaveAt = Number.POSITIVE_INFINITY;
    state.lives = 1;
    ["tomato", "tomato", "tomato"].forEach((kind, i) => Object.assign(state.items[i], { active: true, kind, x: 60 + i * 90, y: 300, r: KINDS.tomato.r, required: true }));
    Object.assign(state.items[3], { active: true, kind: "tomato", x: 330, y: 699, vy: 400, r: KINDS.tomato.r, required: true });
    bladeDown(state, 1, 10, 300, 0);
    bladeMove(state, 1, 280, 300, 0.05);
    expect(state.score).toBe(3);
    // The fourth falls before the swipe's combo gap is up: the last life.
    stepSlicer(state, 0.1);
    expect(state.over).toBe(true);
    expect(state.score).toBe(3 + 3 * SLICER.comboEach);
    bladeUp(state, 1);
    expect(state.score).toBe(6);
  });

  test("a wave is played at the pace it was checked at, not the next wave's", () => {
    const state = newSlicer(L.width, L.height, 4);
    const play = autoStepTo(Number.POSITIVE_INFINITY);
    for (let i = 0; i < 60 * 120 && state.wave < 3; i++) play(state, 1 / 60);
    expect(state.wave).toBe(3);
    // The wave in play was made as wave 2; the counter has moved on to 3.
    expect(state.speed).toBe(speedAt(2));
  });

  test("cut halves fade away within a second or so, so they never pile up", () => {
    const { state } = withPiece("watermelon", 200, 100);
    swipe(state, 100, 100, 300, 100);
    expect(state.halves.filter((half) => half.active).length).toBe(2);
    for (let i = 0; i < 60 * (SLICER.halfSeconds + 0.05); i++) stepSlicer(state, 1 / 60);
    expect(state.halves.filter((half) => half.active)).toEqual([]);
  });
});

describe("cut halves", () => {
  const separation = (seconds: number) => {
    const { state } = withPiece("watermelon", 200, 300);
    // 300 board px in `seconds`: the blade's speed sets the push.
    swipe(state, 50, 300, 350, 300, seconds, 6);
    const [a, b] = state.halves.filter((half) => half.active);
    return { speed: Math.hypot(a.vx - b.vx, a.vy - b.vy), r: a.r };
  };

  test("a faster cut flings the halves apart faster; a slow one parts them gently", () => {
    const slow = separation(0.6);
    const fast = separation(0.08);
    expect(fast.speed).toBeGreaterThan(slow.speed * 2);
    // Capped: past the fastest cut, no harder.
    expect(separation(0.01).speed).toBeCloseTo(separation(0.08).speed, 5);
    expect(cutPush(SLICER.fastCut * 3)).toBe(1);
    expect(cutPush(SLICER.minBladeSpeed)).toBeGreaterThanOrEqual(0.25);
  });

  test("halves are drawn a bit smaller than the whole piece", () => {
    expect(separation(0.1).r).toBeCloseTo(KINDS.watermelon.r * SLICER.halfScale);
  });
});
