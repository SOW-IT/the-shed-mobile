import type { Vec3 } from "../camera";
import { shade } from "../palette";
import type { GolfCamera } from "./golfCamera";
import { laidOut, type Flat, type Plane } from "./golfDrawTurf";

type Spot = readonly [x: number, z: number];
type Pt = { x: number; y: number };
export type Drawn =
  | { kind: "quad"; pts: Pt[]; fill: string }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill: string }
  | { kind: "line"; a: Pt; b: Pt; width: number; colour: string }
  | { kind: "orb"; x: number; y: number; r: number; fill: string };

const SUN_X = 0.55;
const SUN_Z = 0.83;

export const sideTone = (nx: number, nz: number) => -0.27 + 0.2 * Math.max(0, nx * SUN_X + nz * SUN_Z);

const SLIVER = 0.2;
const SEAM = 0.012;
const WELL_POINTS = 14;
const area = (pts: readonly Pt[]) => {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const next = pts[(i + 1) % pts.length];
    sum = sum + pts[i].x * next.y - next.x * pts[i].y;
  }
  return sum / 2;
};

export class Pen {
  private out: Drawn[] = [];
  constructor(readonly cam: GolfCamera) {}

  face(corners: readonly Vec3[], fill: string) {
    const pts: Pt[] = [];
    for (let i = 0; i < corners.length; i++) pts.push(this.cam.project(corners[i]));
    if (Math.abs(area(pts)) >= SLIVER) this.quad(pts, fill);
  }

  private quad(pts: Pt[], fill: string) {
    this.out.push({ kind: "quad", pts, fill });
  }

  flat(plane: Plane, flat: Flat) {
    const spots = laidOut(plane, flat);
    if (spots.length <= 2) return;
    const pts: Pt[] = [];
    for (let i = 0; i < spots.length; i++) pts.push(this.cam.project(spots[i]));
    this.quad(pts, flat.fill);
  }

  line(a: Vec3, b: Vec3, thick: number, colour: string, least = 1) {
    const from = this.cam.project(a);
    this.out.push({ kind: "line", a: from, b: this.cam.project(b), width: Math.max(least, thick * from.scale), colour });
  }

  disc([x, y, z]: Vec3, r: number, fill: string) {
    const at = this.cam.project([x, y, z]);
    this.out.push({ kind: "ellipse", cx: at.x, cy: at.y, rx: r * at.scale, ry: r * at.scale * Math.sin((this.cam.tilt * Math.PI) / 180), fill });
  }

  well([x, y, z]: Vec3, r: number, deep: number, fill: string) {
    const mouth = this.cam.project([x, y, z]);
    const low = this.cam.project([x, y - deep, z]);
    const wide = r * mouth.scale;
    const tall = wide * Math.sin((this.cam.tilt * Math.PI) / 180);
    const [dx, dy] = [low.x - mouth.x, low.y - mouth.y];
    const [aside, below] = [dx / wide, dy / tall];
    const half = Math.hypot(aside, below) / 2;
    if (half >= 1) return;
    const reach = Math.acos(half);
    const from = Math.atan2(below, aside) - reach;
    const pts = Array.from({ length: WELL_POINTS * 2 }, (_, n): Pt => {
      const near = n < WELL_POINTS;
      const turn = from + (2 * reach * (n % WELL_POINTS)) / (WELL_POINTS - 1);
      const [across, down] = [Math.cos(turn) * wide, Math.sin(turn) * tall];
      return near ? { x: mouth.x + across, y: mouth.y + down } : { x: mouth.x + dx - across, y: mouth.y + dy - down };
    });
    this.quad(pts, fill);
  }

  dot(at: Vec3, r: number, fill: string) {
    const { x, y, scale } = this.cam.project(at);
    this.out.push({ kind: "ellipse", cx: x, cy: y, rx: r * scale, ry: r * scale, fill });
  }

  orb(at: Vec3, r: number, fill: string) {
    const { x, y, scale } = this.cam.project(at);
    this.out.push({ kind: "orb", x, y, r: r * scale, fill });
  }

  cone([x, , z]: Vec3, y0: number, y1: number, r0: number, r1: number, fill: string, cap = true) {
    const low = this.cam.project([x, y0, z]);
    const top = this.cam.project([x, y1, z]);
    const flat = Math.sin((this.cam.tilt * Math.PI) / 180);
    const [wide, narrow] = [r0 * low.scale, r1 * top.scale];
    this.out.push({ kind: "ellipse", cx: low.x, cy: low.y, rx: wide, ry: wide * flat, fill: shade(fill, -0.16) });
    this.out.push({ kind: "quad", pts: [{ x: top.x - narrow, y: top.y }, { x: top.x + narrow, y: top.y }, { x: low.x + wide, y: low.y }, { x: low.x - wide, y: low.y }], fill: shade(fill, -0.16) });
    const edge = (at: { x: number; y: number }, r: number, share: number) => ({ x: at.x + r * share, y: at.y + r * flat * Math.sqrt(1 - share * share) });
    for (const [from, to, tone] of [[-0.35, 0.2, -0.07], [0.2, 0.72, 0.03]]) {
      this.out.push({ kind: "quad", pts: [edge(top, narrow, from), edge(top, narrow, to), edge(low, wide, to), edge(low, wide, from)], fill: shade(fill, tone) });
    }
    if (cap) this.out.push({ kind: "ellipse", cx: top.x, cy: top.y, rx: narrow, ry: narrow * flat, fill: shade(fill, 0.14) });
  }

  prism(foot: readonly Spot[], tops: readonly number[], feet: readonly (readonly [number, number] | null)[], fill: string, bevel = 0, meets = false) {
    const count = foot.length;
    const area = foot.reduce((sum, [x, z], i) => sum + x * foot[(i + 1) % count][1] - foot[(i + 1) % count][0] * z, 0);
    const turned = area > 0 ? 1 : -1;
    const along = (i: number): Vec3 => {
      const [x, z] = foot[i];
      const other = foot[i ^ 1];
      const long = Math.hypot(x - other[0], z - other[1]) || 1;
      return [x + ((x - other[0]) / long) * SEAM, tops[i], z + ((z - other[1]) / long) * SEAM];
    };
    const lit: (readonly [Vec3, Vec3, Vec3, Vec3, number])[] = [];
    foot.forEach(([ax, az], i) => {
      const next = (i + 1) % count;
      const [bx, bz] = foot[next];
      const down = feet[i];
      const long = Math.hypot(bx - ax, bz - az);
      if (long < 1e-6) return;
      const nx = (turned * (bz - az)) / long;
      const nz = (turned * (ax - bx)) / long;
      const a: Vec3 = [ax, tops[i], az];
      const b: Vec3 = [bx, tops[next], bz];
      if (!this.cam.faces(a, [nx, 0, nz])) return;
      if (down) {
        const [from, to] = meets && i % 2 === 0 ? [along(i), along(next)] : [a, b];
        this.face([from, to, [to[0], down[1], to[2]], [from[0], down[0], from[2]]], shade(fill, sideTone(nx, nz)));
      }
      if (bevel === 0 || long < 0.45) return;
      const inward = (from: Vec3, k: number): Vec3 => {
        const [x, z] = foot[k];
        const deep = (from[0] - x) * nx + (from[2] - z) * nz;
        const share = deep > 1e-6 ? Math.min(1, bevel / deep) : 0;
        return [from[0] + (x - from[0]) * share, from[1] + (tops[k] - from[1]) * share, from[2] + (z - from[2]) * share];
      };
      lit.push([a, b, inward(b, (next + 1) % count), inward(a, (i + count - 1) % count), nx * SUN_X + nz * SUN_Z]);
    });
    this.face(foot.map(([x, z], i): Vec3 => (meets ? along(i) : [x, tops[i], z])), shade(fill, 0.08));
    for (const [a, b, d, e, sun] of lit) this.face([a, b, d, e], shade(fill, sun > 0 ? 0.6 : 0.34));
  }

  box(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, fill: string, bevel = 0.045) {
    const down = [y0, y0] as const;
    this.prism([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], [y1, y1, y1, y1], [down, down, down, down], fill, bevel);
  }

  take(): Drawn[] {
    const out = this.out;
    this.out = [];
    return out;
  }
}
