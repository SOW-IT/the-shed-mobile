import type { Hole } from "../../../shared/golf/physics";
import { FIT, type View } from "../../lib/golf/golfView";
import type { Camera, Vec3 } from "../camera";

const DISTANCE = 70;
const EDGE = 0.75;
const RAIL_TOP = 0.36;
const DEGREE = Math.PI / 180;

export type Room = { width: number; height: number; top: number; bottom: number };
type Bounds = { x0: number; x1: number; z0: number; z1: number; high: number };

export type GolfCamera = Camera & {
  turn: number;
  tilt: number;
  target: Vec3;
  drawn: GolfCamera;
  shown: { x: number; y: number; scale: number };
  faces: (at: Vec3, normal: Vec3) => boolean;
};

const bounds = new WeakMap<Hole, Bounds>();

export const boundsOf = (hole: Hole): Bounds => {
  const known = bounds.get(hole);
  if (known) return known;
  const made = {
    x0: Math.min(...hole.slabs.map((s) => s.x0)),
    x1: Math.max(...hole.slabs.map((s) => s.x1)),
    z0: Math.min(...hole.slabs.map((s) => s.z0)),
    z1: Math.max(...hole.slabs.map((s) => s.z1)),
    high: Math.max(...hole.slabs.map((s) => Math.max(s.low, s.high))),
  };
  bounds.set(hole, made);
  return made;
};

const cornersOf = (hole: Hole): Vec3[] =>
  hole.slabs.flatMap((s) =>
    [s.x0 - EDGE, s.x1 + EDGE].flatMap((x) =>
      [s.z0 - EDGE, s.z1 + EDGE].map((z): Vec3 => [x, Math.max(s.low, s.high) + RAIL_TOP, z])
    )
  );

const lookFrom = (target: Vec3, turn: number, tilt: number) => {
  const [sinTurn, cosTurn] = [Math.sin(turn * DEGREE), Math.cos(turn * DEGREE)];
  const [sinTilt, cosTilt] = [Math.sin(tilt * DEGREE), Math.cos(tilt * DEGREE)];
  const back: Vec3 = [sinTurn * cosTilt, sinTilt, cosTurn * cosTilt];
  const right: Vec3 = [cosTurn, 0, -sinTurn];
  const up: Vec3 = [-sinTurn * sinTilt, cosTilt, -cosTurn * sinTilt];
  const eye: Vec3 = [target[0] + back[0] * DISTANCE, target[1] + back[1] * DISTANCE, target[2] + back[2] * DISTANCE];
  return { back, right, up, eye };
};

type Fit = { target: Vec3; focal: number; midX: number; midY: number };

const fitFor = (hole: Hole, { width, height, top, bottom }: Room): Fit => {
  const b = boundsOf(hole);
  const target: Vec3 = [(b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2];
  const { back, right, up, eye } = lookFrom(target, FIT.turn, FIT.tilt);
  const seen = cornersOf(hole).map((corner) => {
    const [x, y, z] = [corner[0] - eye[0], corner[1] - eye[1], corner[2] - eye[2]];
    const depth = -(x * back[0] + y * back[1] + z * back[2]);
    return { u: (x * right[0] + z * right[2]) / depth, v: (x * up[0] + y * up[1] + z * up[2]) / depth };
  });
  const left = Math.min(...seen.map((c) => c.u));
  const far = Math.max(...seen.map((c) => c.u));
  const low = Math.min(...seen.map((c) => c.v));
  const high = Math.max(...seen.map((c) => c.v));
  const free = Math.max(1, height - top - bottom);
  const focal = Math.min(width / (far - left), free / (high - low));
  return { target, focal, midX: width / 2 - ((left + far) / 2) * focal, midY: top + free / 2 + ((low + high) / 2) * focal };
};

type Looked = { room: Room; fit: Fit; turn: number; tilt: number; cam: GolfCamera };
const looked = new WeakMap<Hole, Looked>();
const sameRoom = (a: Room, b: Room) => a.width === b.width && a.height === b.height && a.top === b.top && a.bottom === b.bottom;

export const orbitCamera = (hole: Hole, room: Room, turn: number, tilt: number): GolfCamera => {
  const last = looked.get(hole);
  const fitted = last && sameRoom(last.room, room) ? last : null;
  if (fitted && fitted.turn === turn && fitted.tilt === tilt) return fitted.cam;
  const fit = fitted?.fit ?? fitFor(hole, room);
  const { width, height } = room;
  const { target, focal, midX, midY } = fit;
  const { back, right, up, eye } = lookFrom(target, turn, tilt);
  const [eyeX, eyeY, eyeZ] = eye;
  const [backX, backY, backZ] = back;
  const [rightX, , rightZ] = right;
  const [upX, upY, upZ] = up;
  const camera = {
    width,
    height,
    eye,
    turn,
    tilt,
    target,
    shown: { x: 0, y: 0, scale: 1 },
    project: (p: Vec3) => {
      const x = p[0] - eyeX;
      const y = p[1] - eyeY;
      const z = p[2] - eyeZ;
      const depth = -(x * backX + y * backY + z * backZ);
      const scale = focal / depth;
      return { x: midX + (x * rightX + z * rightZ) * scale, y: midY - (x * upX + y * upY + z * upZ) * scale, depth, scale };
    },
    ground: (sx: number, sy: number) => {
      const u = (sx - midX) / focal;
      const v = (midY - sy) / focal;
      const falls = up[1] * v - back[1];
      if (falls >= -1e-6) return null;
      const reach = -eye[1] / falls;
      return {
        x: eye[0] + (right[0] * u + up[0] * v - back[0]) * reach,
        z: eye[2] + (right[2] * u + up[2] * v - back[2]) * reach,
      };
    },
    faces: (at: Vec3, normal: Vec3) => (eyeX - at[0]) * normal[0] + (eyeY - at[1]) * normal[1] + (eyeZ - at[2]) * normal[2] > 0,
  };
  const whole: GolfCamera = { ...camera, get drawn() { return whole; } };
  looked.set(hole, { room: { width, height, top: room.top, bottom: room.bottom }, fit, turn, tilt, cam: whole });
  return whole;
};

export const shownThrough = (drawn: GolfCamera, { zoom: scale, x, y }: View): GolfCamera => {
  return {
    ...drawn,
    drawn,
    shown: { x, y, scale },
    project: (p) => {
      const at = drawn.project(p);
      return { x: at.x * scale + x, y: at.y * scale + y, depth: at.depth, scale: at.scale * scale };
    },
    ground: (sx, sy) => drawn.ground((sx - x) / scale, (sy - y) / scale),
  };
};

export const golfCamera = (hole: Hole, room: Room, view: View = FIT): GolfCamera =>
  shownThrough(orbitCamera(hole, room, view.turn, view.tilt), view);
