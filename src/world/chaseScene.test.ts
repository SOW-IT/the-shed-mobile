import { describe, expect, test } from "vitest";
import { autoStep, CHASE_PREVIEWS, newChase, outsOf, previewChase, stepChase, swipe, waysOf, type ChaseState, type Row } from "../lib/games/chase";
import { buildChaseScene, chaseBackdrop, worldOf, segmentsInView, CHASE_CAMERA, chasersInView, lookAt, PATH_HALF, type ChaseScene } from "./chaseScene";
import { CHASE } from "../lib/games/chaseTuning";

const W = 390;
const H = 640;

const points = (scene: ChaseScene) =>
  [...scene.ground, ...scene.items.flatMap((item) => ("prims" in item ? item.prims : []))].flatMap((prim) =>
    prim.kind === "quad" ? prim.pts : prim.kind === "line" ? [prim.a, prim.b] : [{ x: prim.cx, y: prim.cy }]
  );

const sane = (scene: ChaseScene) => {
  // Nothing behind the camera comes back as a shape flung across the
  // screen: a wide lawn beside the camera can reach well off the board's
  // side, but nowhere near what a point behind it would. (Checked point by
  // point, then asserted once: thousands of expects a frame are slow.)
  const flung = points(scene).filter((p) => !(Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) < W * 80 && Math.abs(p.y) < H * 80));
  expect(flung).toEqual([]);
  const unsorted = scene.items.findIndex((item, i) => i > 0 && scene.items[i - 1].depth < item.depth);
  expect(unsorted).toBe(-1);
};

describe("the scene", () => {
  test("the camera looks where it's told: the target is in the middle, things further are smaller", () => {
    const cam = lookAt(W, H, [0, 3, 6], [0, 0, -6], 300);
    const mid = cam.project([0, 0, -6]);
    expect(mid.x).toBeCloseTo(W / 2);
    expect(mid.y).toBeCloseTo(H / 2);
    expect(cam.project([0, 0, -20]).scale).toBeLessThan(cam.project([0, 0, -2]).scale);
    // Right is right.
    expect(cam.project([1, 0, -6]).x).toBeGreaterThan(mid.x);
  });

  test("every moment of a run draws sanely: the runner always, and the chasers once they're close", () => {
    for (const kind of CHASE_PREVIEWS) {
      const state = previewChase(kind);
      const scene = buildChaseScene(state, W, H);
      sane(scene);
      expect(scene.items.some((item) => "figure" in item && item.figure === "player")).toBe(true);
      // The runner stands on the path, in the lower half of the board.
      const player = scene.items.find((item) => "figure" in item && item.figure === "player");
      if (player && "spot" in player) {
        expect(player.spot.y).toBeGreaterThan(H * 0.5);
        expect(player.spot.x).toBeGreaterThan(0);
        expect(player.spot.x).toBeLessThan(W);
      }
    }
    expect(buildChaseScene(previewChase("start"), W, H).tags.length).toBe(3);
    expect(buildChaseScene(previewChase("caught"), W, H).tags.length).toBe(0);
  });

  const figureOf = (scene: ChaseScene, id: string) => {
    const item = scene.items.find((it) => "figure" in it && it.figure === id);
    return item && "spot" in item ? item.spot : null;
  };

  test("the chase camera is close: the runner is big on the board, at an iPhone SE's size and a Pro Max's", () => {
    // Well into a straight, the chasers dropped back: the tight camera.
    const state = previewChase("fast");
    expect(chasersInView(state.chaserGap)).toBe(0);
    for (const [w, h] of [[375, 560], [440, 800]] as const) {
      const player = figureOf(buildChaseScene(state, w, h), "player");
      // A person is about 1.6 units tall: over a fifth of the board's width. (It was an eighth.)
      expect((player?.scale ?? 0) * 1.6).toBeGreaterThan(w * 0.28);
      expect(player?.y).toBeLessThan(h * 0.85);
    }
  });

  test("when the chasers close in the camera eases back and they're in the picture, below the runner; then it tightens again", () => {
    expect(chasersInView(2)).toBe(1);
    expect(chasersInView(14)).toBe(0);
    const start = buildChaseScene(previewChase("start"), W, H);
    const player = figureOf(start, "player");
    for (const id of ["joshk", "wilfred", "joshq"]) {
      const chaser = figureOf(start, id);
      expect(chaser).not.toBeNull();
      // Nearer the camera than you, so lower on the board and bigger: never over the path ahead of you.
      expect(chaser?.y ?? 0).toBeGreaterThan(player?.y ?? 0);
      expect(chaser?.x).toBeGreaterThan(-W * 0.2);
      expect(chaser?.x).toBeLessThan(W * 1.2);
    }
    expect(figureOf(buildChaseScene(previewChase("fast"), W, H), "joshk")).toBeNull();
    expect(CHASE_CAMERA.close.back).toBeGreaterThan(CHASE_CAMERA.tight.back);
  });

  test("the camera stays above everything at the path's sides, so a swing round a corner never puts it inside a hedge", () => {
    expect(CHASE_CAMERA.tight.up).toBeGreaterThan(2.3);
  });

  test("round a corner the picture never jumps: the runner moves a little each frame, through the turn and the camera's swing", () => {
    for (const seed of [3, 8, 21]) {
      let state: ChaseState = newChase(seed);
      let last = figureOf(buildChaseScene(state, W, H), "player");
      let turns = 0;
      for (let i = 0; i < 60 * 40 && state.end === null; i++) {
        const before = state.segments[0].id;
        state = autoStep(state, 1 / 60);
        if (state.segments[0].id !== before) turns++;
        const scene = buildChaseScene(state, W, H);
        const now = figureOf(scene, "player");
        expect(Math.hypot((now?.x ?? 0) - (last?.x ?? 0), (now?.y ?? 0) - (last?.y ?? 0))).toBeLessThan(W * 0.05);
        last = now;
      }
      expect(turns).toBeGreaterThan(4);
    }
  });

  test("what's drawn ahead before a turn is what's there after it: round corners and down every way of a split", () => {
    let splitsSeen = 0;
    for (const seed of [2, 5, 9, 14]) {
      let state: ChaseState = newChase(seed);
      while (state.distance < 1800 && state.end === null) {
        const before = state;
        state = autoStep(state, 1 / 60);
        if (state.segments[0].id === before.segments[0].id) continue;
        if (before.segments[0].exits.length > 1) splitsSeen++;
        const seen = new Map(segmentsInView(before).map((seg) => [seg.id, seg]));
        // A split shows every way out, a good way down each.
        for (const out of outsOf(before.segments[0])) expect(seen.has(out.id)).toBe(true);
        for (const seg of segmentsInView(state)) {
          const was = seen.get(seg.id);
          if (was) expect(seg).toEqual(was);
        }
        // The way taken was in sight, and is drawn the same now.
        expect(seen.get(state.segments[0].id)).toEqual(state.segments[0]);
      }
    }
    expect(splitsSeen).toBeGreaterThan(2);
  });

  /** A run on a long straight with one row on it, `back` units before the row. */
  const beforeRow = (kind: Row["kind"], back: number, patch: Partial<ChaseState> = {}): ChaseState => {
    const base = newChase(1);
    const row: Row = { id: 7, s: 40, length: CHASE.obstacles[kind].length, kind, lanes: kind === "wall" || kind === "fence" ? [true, false, false] : [true, true, true] };
    const seg = { ...base.segments[0], length: 400, rows: [row], coins: [{ id: 9, s: 40.2, lane: 1 as const, y: 1.0 }] };
    return { ...base, time: 10, chaserGap: CHASE.chasers.far, lane: 1, laneX: 1, segments: [seg, ...base.segments.slice(1)], s: 40 - back, ...patch };
  };
  const drawnAt = (scene: ChaseScene, key: string) => scene.items.findIndex((item) => item.key === key);

  test("a hedge never covers what's on the path beside it: a wall in the edge lane is drawn after every piece of hedge alongside it", () => {
    for (const back of [30, 20, 12, 6, 2]) {
      // Past the middle of the piece of hedge beside it (36 to 48), where ordering by a piece's middle went wrong.
      const base = beforeRow("wall", back);
      const seg = base.segments[0];
      const state = { ...base, s: 46 - back, segments: [{ ...seg, rows: seg.rows.map((row) => ({ ...row, s: 46 })) }, ...base.segments.slice(1)] };
      const scene = buildChaseScene(state, W, H);
      const wall = drawnAt(scene, "row-7");
      expect(wall).toBeGreaterThanOrEqual(0);
      // The left hedge's pieces (12 units each from the start of the path) that reach the wall's stretch.
      const pieces = scene.items.map((item, i) => [item.key, i] as const).filter(([key]) => key.startsWith("side-0--1-"));
      expect(pieces.length).toBeGreaterThan(0);
      for (const [key, i] of pieces) {
        const k = Number(key.split("-").at(-1));
        const from = -12 + k * 12;
        if (from <= 46 + CHASE.obstacles.wall.length && from + 12 >= 46) expect(i).toBeLessThan(wall);
      }
    }
  });

  test("one order for everything: far to near over the ground, the runner slotted in where they stand", () => {
    for (const kind of ["branch", "wall", "fence", "pit"] as const) {
      // Ahead of you it's drawn first, so you're in front of it. Once you're past, it's in front of you.
      for (const back of [12, 6, 2, 0.6]) {
        const scene = buildChaseScene(beforeRow(kind, back), W, H);
        expect(drawnAt(scene, "row-7")).toBeGreaterThanOrEqual(0);
        expect(drawnAt(scene, "row-7")).toBeLessThan(drawnAt(scene, "figure-player"));
      }
      const end = kind === "pit" ? CHASE.obstacles.pit.length : CHASE.obstacles[kind].length;
      const past = buildChaseScene(beforeRow(kind, -end - 0.4), W, H);
      expect(drawnAt(past, "row-7")).toBeGreaterThan(drawnAt(past, "figure-player"));
    }
  });

  test("a branch passes over you as you slide under it: behind, then in front, and it never swaps back", () => {
    let state = beforeRow("branch", 5, { lane: 0, laneX: 0 });
    let flips = 0;
    let last = false;
    for (let i = 0; i < 80; i++) {
      if (state.s > 38.5 && state.slideFor <= 0) state = swipe(state, "down");
      state = stepChase(state, 1 / 60);
      const scene = buildChaseScene(state, W, H);
      // Until it's behind the camera.
      if (drawnAt(scene, "row-7") < 0) break;
      const over = drawnAt(scene, "row-7") > drawnAt(scene, "figure-player");
      if (over !== last) flips++;
      last = over;
      // It goes over you while you're under it, not before you reach it.
      if (over) expect(state.s).toBeGreaterThan(40 - CHASE.half);
    }
    expect(state.end).toBeNull();
    expect(flips).toBe(1);
    expect(last).toBe(true);
  });

  test("a jump doesn't move you in the order: the coin beside you and the row ahead stay where they were", () => {
    const ground = buildChaseScene(beforeRow("fence", 1.2), W, H);
    const air = buildChaseScene(beforeRow("fence", 1.2, { y: 1.3, vy: 1 }), W, H);
    const order = (scene: ChaseScene) => ["row-7", "coin-9", "figure-player"].sort((a, b) => drawnAt(scene, a) - drawnAt(scene, b));
    expect(order(air)).toEqual(order(ground));
    expect(order(ground)).toEqual(["coin-9", "row-7", "figure-player"]);
  });

  test("the chasers are slotted in too: in front of you on your heels, behind what's ahead", () => {
    const scene = buildChaseScene(beforeRow("wall", 6, { chaserGap: CHASE.chasers.close }), W, H);
    expect(drawnAt(scene, "figure-player")).toBeGreaterThanOrEqual(0);
    expect(drawnAt(scene, "row-7")).toBeGreaterThanOrEqual(0);
    for (const id of ["joshk", "wilfred", "joshq"]) {
      expect(drawnAt(scene, `figure-${id}`)).toBeGreaterThan(drawnAt(scene, "figure-player"));
      expect(drawnAt(scene, `figure-${id}`)).toBeGreaterThan(drawnAt(scene, "row-7"));
    }
  });

  test("no seams: paving is one strip a stretch with tiles laid over it, and strokes stay thin up close", () => {
    for (const kind of ["start", "corner", "fork", "pit", "fast"] as const) {
      const scene = buildChaseScene(previewChase(kind), W, H);
      const prims = [...scene.ground, ...scene.items.flatMap((item) => ("prims" in item ? item.prims : []))];
      for (const prim of prims) if (prim.kind === "line") expect(prim.width).toBeLessThanOrEqual(4.5);
      // The stretch you're on is paved in one piece, from under the camera on up the board: not tile by tile.
      const tallest = Math.max(
        ...scene.ground.map((prim) => (prim.kind === "quad" ? Math.max(...prim.pts.map((p) => p.y)) - Math.min(...prim.pts.map((p) => p.y)) : 0))
      );
      expect(tallest).toBeGreaterThan(H * 0.3);
    }
  });

  test("every way out of a split, straight on too, and a fall in a pit draw sanely", () => {
    for (const kind of ["fork", "threeway"] as const) {
      const at = previewChase(kind);
      for (const way of waysOf(at.segments[0])) {
        // Straight on is no swipe at all.
        let state = way === 0 ? at : swipe(at, way < 0 ? "left" : "right");
        for (let i = 0; i < 90 && state.end === null; i++) {
          state = stepChase(state, 1 / 60);
          sane(buildChaseScene(state, W, H));
        }
        expect(state.end).toBeNull();
        expect(state.segments[0].heading).toBe(at.segments[0].heading + way);
        expect(state.segments[0].entry).toBe(way);
      }
    }
    const fell = previewChase("fell");
    expect(fell.y).toBeLessThan(0);
    // You sink where you stand: the figure stays on the ground, and the board shrinks it.
    expect(figureOf(buildChaseScene(fell, W, H), "player")?.y).toBeGreaterThan(H * 0.4);
  });

  test("a whole run draws sanely, round corners and into the night", () => {
    let state: ChaseState = newChase(8);
    for (let i = 0; state.distance < CHASE.sky.nightAt + 200 && state.end === null; i++) {
      state = autoStep(state, 1 / 60);
      if (i % 45 === 0) sane(buildChaseScene(state, W, H));
    }
    expect(state.end).toBeNull();
    const night = buildChaseScene(state, W, H);
    expect(night.night).toBe(1);
    expect(night.sky).not.toBe(buildChaseScene(newChase(8), W, H).sky);
  });

  test("the run passes through the Garden, the Forest and the Farm, then round again; a stretch is all in one world", () => {
    const span = CHASE.worlds.span;
    expect([0, span - 1, span, 2 * span, 3 * span + 5].map((from) => worldOf({ from }))).toEqual(["garden", "garden", "forest", "farm", "garden"]);
    const worlds = new Set<string>();
    let state: ChaseState = newChase(4);
    while (state.distance < span * 3 && state.end === null) {
      state = autoStep(state, 1 / 30);
      worlds.add(worldOf(state.segments[0]));
    }
    expect([...worlds].sort()).toEqual(["farm", "forest", "garden"]);
    // Each world draws sanely, with the motion saver on and off.
    sane(buildChaseScene(state, W, H, true));
    sane(buildChaseScene(state, W, H, false));
    expect(PATH_HALF).toBeGreaterThan(1.5 * CHASE.laneWidth);
  });

  test("the motion saver stills the farm's animals: two moments of the same scene draw the same", () => {
    let state: ChaseState = newChase(4);
    while (worldOf(state.segments[0]) !== "farm" && state.end === null) state = autoStep(state, 1 / 30);
    const later = { ...state, time: state.time + 0.4 };
    const shapes = (st: ChaseState, calm: boolean) => JSON.stringify(buildChaseScene(st, W, H, calm).items.filter((it) => it.key.startsWith("scenery")));
    expect(shapes(later, true)).toBe(shapes(state, true));
    expect(shapes(later, false)).not.toBe(shapes(state, false));
  });
});

describe("the painted horizon", () => {
  test("turning left wraps both strips and turning a full circle brings the barns back", () => {
    const left = chaseBackdrop(0, -1);
    const right = chaseBackdrop(0, 3);
    expect(left.woods).toBeCloseTo(right.woods);
    expect(left.clouds).toBeCloseTo(1 + 0.25 / 1.5 - 0.35);
    for (const heading of [-100.2, -4, 0, 1, 5.3, 124.6]) {
      const { clouds, woods } = chaseBackdrop(0, heading);
      for (const offset of [clouds, woods]) {
        expect(offset).toBeGreaterThanOrEqual(0);
        expect(offset).toBeLessThan(1);
      }
    }
  });

  test("the next landscape fades in with the lawn at each world boundary", () => {
    const { span } = CHASE.worlds;
    for (const [index, world] of CHASE.worlds.order.entries()) {
      const start = chaseBackdrop(index * span, 0);
      const halfway = chaseBackdrop((index + 0.95) * span, 0);
      const after = chaseBackdrop((index + 1) * span, 0);
      expect(start.world).toBe(world);
      expect(start.blend).toBe(0);
      expect(halfway.next).toBe(after.world);
      expect(halfway.blend).toBeCloseTo(0.5);
      expect(chaseBackdrop((index + 1) * span - 0.0001, 0).lawn).toBe(after.lawn);
    }
  });
});
