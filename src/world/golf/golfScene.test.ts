// @module-tag simulation
import { describe, expect, test } from "vitest";
import { backNine } from "../../../shared/golf/backNine";
import { buildHole, courseFor, HOLE_KINDS } from "../../../shared/golf/course";
import { BALL_R, groundAt, type Hole } from "../../../shared/golf/physics";
import { addDays } from "../../../shared/twigAbsence";
import { worldColours } from "../../worldColours";
import { FIT, STEEPEST, FLATTEST } from "../../lib/golf/golfView";
import { boundsOf, golfCamera, orbitCamera, shownThrough } from "./golfCamera";
import { inFront, orderOf, stackOf } from "./golfDrawOrder";
import { cutTo, inPlayOf, outlineOf } from "./golfDrawTurf";
import { ballDepth, buildGolfScene, depthsFor, drawSolid, isHidden, movingSolids, sceneFor } from "./golfScene";
import { VIEW_HOLES } from "./golfViewHoles";

const SCENE = sceneFor("2026-12-23");
const PHONE = { width: 390, height: 844, top: 62, bottom: 54 };
const ROOMS = [PHONE, { width: 375, height: 667, top: 62, bottom: 54 }, { width: 844, height: 390, top: 62, bottom: 54 }, { width: 1280, height: 800, top: 62, bottom: 54 }];
const TURNS = [0, 37, 90, 135, 180, -120, -45];
const TILTS = [FLATTEST, FIT.tilt, STEEPEST];
const DAILY = Array.from({ length: 12 }, (_, i) => addDays("2026-12-23", i));
const HOLES: (readonly [string, Hole])[] = [...DAILY.map((day) => [day, courseFor(day).holes[0]] as const), ...HOLE_KINDS.map((kind) => [kind, buildHole(kind, "view")] as const), ...[...backNine(), ...VIEW_HOLES].map((hole) => [hole.kind, hole] as const)];

const everyView = (run: (turn: number, tilt: number) => void) => TURNS.forEach((turn) => TILTS.forEach((tilt) => run(turn, tilt)));
const ballAt = (x: number, z: number, y = 0) => ({ key: "ball", foot: [[x, z] as const], y0: y, y1: y + BALL_R * 2 });

describe("the camera", () => {
  test.each(HOLES)("%s fits every screen at first", (_, hole) => {
    for (const room of ROOMS) {
      const cam = golfCamera(hole, room);
      for (const { x, z } of [hole.tee, hole.cup]) {
        const on = cam.project([x, groundAt(hole, x, z)?.y ?? 0, z]);
        expect(on.x).toBeGreaterThan(0);
        expect(on.x).toBeLessThan(room.width);
        expect(on.y).toBeGreaterThan(room.top - 1);
        expect(on.y).toBeLessThan(room.height - room.bottom + 1);
      }
    }
  });

  test.each(HOLES)("%s never zooms or slides by itself as it turns and tilts", (_, hole) => {
    const b = boundsOf(hole);
    const middle = [(b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2] as const;
    const first = golfCamera(hole, PHONE).project([...middle]);
    everyView((turn, tilt) => {
      const now = orbitCamera(hole, PHONE, turn, tilt).project([...middle]);
      expect(now.scale).toBeCloseTo(first.scale, 6);
      expect(now.x).toBeCloseTo(first.x, 6);
      expect(now.y).toBeCloseTo(first.y, 6);
    });
  });

  test("a touch finds the ground it's over at any turn, tilt, zoom and pan", () => {
    const hole = VIEW_HOLES[1];
    everyView((turn, tilt) => {
      for (const zoom of [0.6, 1, 2.3]) {
        const cam = shownThrough(orbitCamera(hole, PHONE, turn, tilt), { zoom, x: -70, y: 35, turn, tilt });
        for (const [x, z] of [[0, 0], [hole.cup.x, hole.cup.z], [-3, 6]]) {
          const on = cam.project([x, 0, z]);
          const back = cam.ground(on.x, on.y);
          expect(back?.x).toBeCloseTo(x, 6);
          expect(back?.z).toBeCloseTo(z, 6);
        }
      }
    });
  });
});

describe("what covers what", () => {
  test.each(HOLES)("%s draws every piece once with finite points from every side", (_, hole) => {
    everyView((turn, tilt) => {
      const cam = orbitCamera(hole, PHONE, turn, tilt);
      const { pieces, stack } = buildGolfScene(cam, hole, SCENE);
      const moving = movingSolids(hole, 77);
      expect(pieces.filter((piece) => piece.under)).toHaveLength(hole.slabs.length + 1);
      expect(new Set(pieces.map((piece) => piece.key)).size).toBe(pieces.length);
      expect(moving).toHaveLength((hole.gates.length ? 1 : 0) + hole.sliders.length + hole.spinners.length);
      expect(orderOf(cam, stack, moving).size).toBe(stack.items.length + moving.length);
      for (const key of ["cup", "flag"]) expect(pieces.some((piece) => piece.key === key)).toBe(true);
      const drawn = JSON.stringify([...pieces, ...moving.map((solid) => drawSolid(cam, solid))]);
      expect(drawn).not.toContain("null");
    });
  });

  test("the nearer of two walls wins from every side", () => {
    const hole = VIEW_HOLES[0];
    for (let turn = 0; turn < 360; turn += 15) {
      const cam = orbitCamera(hole, PHONE, turn, 45);
      const { stack } = buildGolfScene(cam, hole, SCENE);
      for (const [key, x, z, outX, outZ] of [["wall0", 0, -6.2, 0, -1], ["wall1", 1.9, 0, 1, 0], ["wall2", 0, 6.2, 0, 1], ["wall3", -1.9, 0, -1, 0]] as const) {
        const ball = ballAt(x, z);
        const wall = stack.items.find((item) => item.key === key);
        if (!wall) throw new Error("no wall there");
        const wallNearer = (cam.eye[0] - x - outX * 0.3) * outX + (cam.eye[2] - z - outZ * 0.3) * outZ > 0;
        expect(inFront(wall, ball, cam.eye[0], cam.eye[2])).toBe(wallNearer ? -1 : 1);
        const at = cam.project([x, BALL_R, z]);
        if (at.x < wall.left || at.x > wall.right || at.y < wall.top || at.y > wall.bottom) continue;
        const order = orderOf(cam, stack, [ball]);
        expect((order.get("ball") ?? 0) < (order.get(key) ?? 0)).toBe(wallNearer);
      }
    }
  });

  test.each(HOLES)("%s has no pieces covering each other in a loop", (_, hole) => {
    let looped = 0;
    everyView((turn, tilt) => {
      const cam = orbitCamera(hole, PHONE, turn, tilt);
      const { stack } = buildGolfScene(cam, hole, SCENE);
      const order = orderOf(cam, stack, movingSolids(hole, 60));
      const place = (i: number) => order.get(stack.items[i].key) ?? 0;
      stack.under.forEach((below, i) => below.forEach((j) => (looped += place(j) > place(i) ? 1 : 0)));
    });
    expect(looped).toBeLessThanOrEqual(4);
  });

  test("grass covers the buried part of a wall even with the ball at its corner", () => {
    const hole = courseFor("2026-12-23").holes[0];
    for (const turn of [15, 24, 34]) {
      const cam = orbitCamera(hole, PHONE, turn, 45);
      const at = depthsFor(cam, buildGolfScene(cam, hole, SCENE).stack, hole, { x: 1.34, y: 0, z: -1.66 }, []);
      expect(at("wall5base")).toBeLessThan(at("side1"));
      expect(at("wall5")).toBeGreaterThan(at("ball"));
    }
  });

  test("a ball under a deck is drawn below it and marked as hidden", () => {
    const hole = buildHole("underpass", "view");
    everyView((turn, tilt) => {
      const cam = orbitCamera(hole, PHONE, turn, tilt);
      const deck = hole.slabs.findIndex((slab) => slab.low === slab.high && slab.low > 0.5);
      const { stack } = buildGolfScene(cam, hole, SCENE);
      const at = (y: number) => depthsFor(cam, stack, hole, { x: 0, y, z: 0 }, []);
      expect(at(0)("ball")).toBeLessThan(at(0)(`side${deck}`));
      expect(at(0.8)("ball")).toBeGreaterThan(at(0.8)(`side${deck}`));
      expect(isHidden(cam, hole, { x: 0, y: 0.8, z: 0 })).toBe(false);
    });
    expect(isHidden(orbitCamera(hole, PHONE, 0, 60), hole, { x: 0, y: 0, z: 0 })).toBe(true);
  });

  test("a sinking ball stays above the cup and below the flag", () => {
    const hole = buildHole("pinball", "view");
    everyView((turn, tilt) => {
      const cam = orbitCamera(hole, PHONE, turn, tilt);
      const at = depthsFor(cam, buildGolfScene(cam, hole, SCENE).stack, hole, { ...hole.cup, y: -0.25 }, []);
      expect(at("ball")).toBeGreaterThan(at("cup"));
      expect(at("ball")).toBeLessThan(at("flag"));
      expect(ballDepth(cam, hole, SCENE, { ...hole.cup, y: -0.25 }, 0)).toBe(at("ball"));
    });
  });

  test("a ball goes behind and in front of the windmill as the view turns", () => {
    const hole = buildHole("windmill", "view");
    const block = hole.blocks[0];
    const ball = ballAt((block.x0 + block.x1) / 2, block.z1 + 0.5);
    const above = (turn: number) => {
      const cam = orbitCamera(hole, PHONE, turn, 35);
      const order = orderOf(cam, stackOf(cam, [{ key: "mill", foot: [[block.x0, block.z0], [block.x1, block.z0], [block.x1, block.z1], [block.x0, block.z1]], y0: 0, y1: 0.8 }]), [ball]);
      return (order.get("ball") ?? 0) > (order.get("mill") ?? 0);
    };
    expect(above(0)).toBe(true);
    expect(above(180)).toBe(false);
  });
});

test("only the ground inside the rails counts as turf", () => {
  const inPlay = inPlayOf(VIEW_HOLES[3]);
  expect(inPlay(-2.6, 1.5)).toBe(true);
  expect(inPlay(0, -1.9)).toBe(true);
  expect(inPlay(0, 2)).toBe(false);
  expect(inPlay(-3.5, -2.5)).toBe(false);
});

test("each stretch of turf stops at its own edge", () => {
  const plane = { x0: -1, x1: 1, z0: 0, z1: 4 };
  const over = cutTo(plane, [[0, 3], [3, 3], [3, 6], [0, 6]]);
  expect(over.every(([x, z]) => x >= -1 && x <= 1 && z >= 0 && z <= 4)).toBe(true);
  expect(over).toHaveLength(4);
  expect(cutTo(plane, [[2, 5], [3, 5], [3, 6], [2, 6]])).toHaveLength(0);
  const round = outlineOf({ kind: "disc", key: "d", x: 0, z: 2, rx: 0.5, rz: 0.5, fill: "red" });
  expect(cutTo(plane, round)).toBe(round);
});

test("planks are laid on the floor that crosses the water, not hidden under a raised one", () => {
  const ridge = backNine().find(({ kind }) => kind === "ridge");
  if (!ridge) throw new Error("no ridge");
  const planked = buildGolfScene(golfCamera(ridge, PHONE).drawn, ridge, SCENE).pieces.filter((piece) => JSON.stringify(piece).includes(worldColours.golf.plankEdge));
  expect(planked).toHaveLength(2);
  const lifted = ridge.slabs.flatMap((slab, i) => (slab.low === slab.high && slab.low > 0 ? [`slab${i}`] : []));
  for (const { key } of planked) expect(lifted.some((slab) => key.startsWith(slab))).toBe(true);
});
