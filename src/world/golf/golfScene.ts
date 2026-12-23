import { BALL_R, groundAt, slabHeight, sliderShift, spinnerWay, type Block, type Hole, type Patch, type Rail, type Slab, type Spinner, type Tunnel } from "../../../shared/golf/physics";
import { SPARE } from "../../lib/golf/golfView";
import { worldColours } from "../../worldColours";
import type { Vec3 } from "../camera";
import { shade } from "../palette";
import type { Pt } from "./golfBrush";
import { boundsOf, type GolfCamera } from "./golfCamera";
import { orderOf, stackOf, type Placed, type Stack, type Standing } from "./golfDrawOrder";
import { Pen, sideTone, type Drawn } from "./golfDrawShapes";
import { cutTo, inPlayOf, mown, outlineOf, planeOf, Sheet, type InPlay, type Plane } from "./golfDrawTurf";
import { between, ringAt, shadowOn, type Caster, type Spot } from "./golfShadow";

const c = worldColours.golf;
export type GolfScene = (typeof c.scenes)[number];
type Solid = Standing & { draw: (pen: Pen) => void; leafy?: boolean; casts?: Caster };
type Turf = { region: readonly Pt[][]; marks: readonly Drawn[]; shadows: readonly Pt[][]; fall: (caster: Caster, lasting: boolean) => Pt[] | null };
export type Piece = { key: string; readonly prims: readonly Drawn[]; faint?: boolean; under?: string; turf?: Turf; box?: Placed };
type GolfPicture = { pieces: readonly Piece[]; stack: Stack };

const SKIRT = -0.5;
const RAIL_H = 0.36;
const RAIL_W = 0.26;
const BURIED = 0.03;
const MOW = 1.1;
const LAWN = 17;
const HUB_Y = 2.05;
const SAIL = 1.75;
const MILL_FRONT = -0.5;
const MILL_DEEP = 1.8;
export const BALL = "ball";
const ROOF_FROM = 0.6;

export const sceneFor = (day: string): GolfScene => c.scenes[[...day].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % c.scenes.length];

const rolling = (seed: number) => {
  let at = Math.max(1, Math.round(seed) % 2147483647);
  return () => {
    at = (at * 16807) % 2147483647;
    return at / 2147483647;
  };
};

const seedOf = (hole: Hole) => (hole.cup.x + 9) * 1000 + (hole.tee.x + 9) * 77 + hole.kind.length * 131;
const square = (x: number, z: number, r: number): Spot[] => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];
const rectFoot = (r: { x0: number; x1: number; z0: number; z1: number }): Spot[] => [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]];
const heightAt = (hole: Hole, x: number, z: number) => groundAt(hole, x, z)?.y ?? 0;

type Wall = { rail: Rail; nx: number; nz: number; edge: boolean };
const spansOf = (rails: readonly Rail[]): Rail[] =>
  rails.flatMap((rail) => {
    const [ex, ez] = [rail.bx - rail.ax, rail.bz - rail.az];
    const long = Math.hypot(ex, ez);
    if (long < 0.01) return [];
    const along = (x: number, z: number) => ((x - rail.ax) * ex + (z - rail.az) * ez) / long;
    const off = (x: number, z: number) => Math.abs((x - rail.ax) * ez - (z - rail.az) * ex) / long;
    const covered = rails
      .filter((other) => Math.hypot(other.bx - other.ax, other.bz - other.az) < long - 0.01 && off(other.ax, other.az) < 0.01 && off(other.bx, other.bz) < 0.01)
      .map((other) => [along(other.ax, other.az), along(other.bx, other.bz)].sort((a, b) => a - b))
      .filter(([from, to]) => from > -0.01 && to < long + 0.01)
      .sort((a, b) => a[0] - b[0]);
    if (covered.length === 0) return [rail];
    const spans: Rail[] = [];
    let at = 0;
    for (const [from, to] of [...covered, [long, long]]) {
      const spot = (reach: number): Spot => [rail.ax + (ex * reach) / long, rail.az + (ez * reach) / long];
      const [[ax, az], [bx, bz]] = [spot(at), spot(from)];
      if (from - at > 0.01) spans.push({ ...rail, ax, az, bx, bz });
      at = Math.max(at, to);
    }
    return spans;
  });

const joinsAt = (ax: number, az: number, x: number, z: number) => Math.hypot(ax - x, az - z) < 0.01;
const joins = (rail: Rail, x: number, z: number) => joinsAt(rail.ax, rail.az, x, z) || joinsAt(rail.bx, rail.bz, x, z);

const wallOf = (inPlay: InPlay, rail: Rail): Wall => {
  const ex = rail.bx - rail.ax;
  const ez = rail.bz - rail.az;
  const long = Math.hypot(ex, ez) || 1;
  const nx = ez / long;
  const nz = -ex / long;
  const near = (side: number) => [0.5, 0.25, 0.75].some((share) => inPlay(rail.ax + ex * share + nx * side * 0.1, rail.az + ez * share + nz * side * 0.1));
  const one = near(1);
  return one && near(-1) ? { rail, nx, nz, edge: false } : one ? { rail, nx: -nx, nz: -nz, edge: true } : { rail, nx, nz, edge: true };
};

const wallSolid = (hole: Hole, walls: readonly Wall[], wall: Wall, key: string, fill: string): Solid[] => {
  const { rail, nx, nz, edge } = wall;
  const joined = (x: number, z: number) => walls.find((other) => other !== wall && other.edge === edge && joins(other.rail, x, z));
  const way = (x: number, z: number) => {
    const other = joined(x, z);
    if (!other) return { nx, nz };
    const flip = !edge && nx * other.nx + nz * other.nz < 0 ? -1 : 1;
    const share = Math.max(0.35, 1 + flip * (nx * other.nx + nz * other.nz));
    return { nx: (nx + flip * other.nx) / share, nz: (nz + flip * other.nz) / share };
  };
  const ex = rail.bx - rail.ax;
  const ez = rail.bz - rail.az;
  const long = Math.hypot(ex, ez) || 1;
  const ground = (x: number, z: number, along: number) => heightAt(hole, x - nx * 0.08 + (ex / long) * along * 0.04, z - nz * 0.08 + (ez / long) * along * 0.04);
  const [ga, gb] = [ground(rail.ax, rail.az, 1), ground(rail.bx, rail.bz, -1)];
  const [wa, wb] = [way(rail.ax, rail.az), way(rail.bx, rail.bz)];
  const [near, far] = edge ? [0, RAIL_W] : [-RAIL_W / 2, RAIL_W / 2];
  const foot: Spot[] = [
    [rail.ax + wa.nx * near, rail.az + wa.nz * near],
    [rail.bx + wb.nx * near, rail.bz + wb.nz * near],
    [rail.bx + wb.nx * far, rail.bz + wb.nz * far],
    [rail.ax + wa.nx * far, rail.az + wa.nz * far],
  ];
  const level = (x: number, z: number, own: number) => {
    const other = joined(x, z)?.rail;
    if (!other) return false;
    const share = joinsAt(other.ax, other.az, x, z) ? 0.04 : 0.96;
    return Math.abs(heightAt(hole, other.ax + (other.bx - other.ax) * share - nx * 0.08, other.az + (other.bz - other.az) * share - nz * 0.08) - own) < 0.1;
  };
  const [sealA, sealB] = [level(rail.ax, rail.az, ga), level(rail.bx, rail.bz, gb)];
  const [ta, tb] = [ga + RAIL_H, gb + RAIL_H];
  const upright = (pen: Pen, tops: readonly [number, number], inner: readonly [number, number] | null, outer: readonly [number, number], bevel: number) =>
    pen.prism(foot, [tops[0], tops[1], tops[1], tops[0]], [inner, sealB ? null : [outer[1], outer[1]], [outer[1], outer[0]], sealA ? null : [outer[0], outer[0]]], fill, bevel, true);
  const buried = edge ? BURIED : 0;
  return [
    {
      key,
      foot,
      casts: foot.flatMap(([x, z], n): Vec3[] => [[x, n === 1 || n === 2 ? tb : ta, z], [x, edge ? SKIRT : Math.min(ga, gb), z]]),
      y0: Math.min(ga, gb),
      y1: Math.max(ta, tb),
      draw: (pen) => upright(pen, [ta, tb], [ga, gb], [ga - buried, gb - buried], 0.05),
    },
    ...(edge ? [{ key: `${key}base`, foot, y0: SKIRT, y1: Math.min(ga, gb), draw: (pen: Pen) => upright(pen, [ga, gb], null, [SKIRT, SKIRT], 0) }] : []),
  ];
};

const LOW_BLOCK = 0.52;
const evenedWithWalls = (hole: Hole, block: Block): Block => {
  const besideRamp = hole.slabs.some((slab) => Math.max(slab.low, slab.high) > block.base + 0.1 && slab.x0 < block.x1 + 0.1 && slab.x1 > block.x0 - 0.1 && slab.z0 < block.z1 + 0.1 && slab.z1 > block.z0 - 0.1);
  return besideRamp || block.top - block.base > LOW_BLOCK ? block : { ...block, top: block.base + RAIL_H };
};

const blockSolid = (block: Block, key: string, fill: string, shiftX = 0, shiftZ = 0): Solid => {
  const at = { x0: block.x0 + shiftX, x1: block.x1 + shiftX, z0: block.z0 + shiftZ, z1: block.z1 + shiftZ };
  return { key, foot: rectFoot(at), casts: between(rectFoot(at), block.base, block.top), y0: block.base, y1: block.top, draw: (pen) => pen.box(at.x0, at.x1, at.z0, at.z1, block.base, block.top, fill) };
};

type Side = { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; floor: number };
const SIDE_STEP = 0.25;
const DECK = 0.14;

const isDeck = (hole: Hole, slab: Slab): boolean => {
  if (slab.low !== slab.high) return false;
  const under = groundAt(hole, (slab.x0 + slab.x1) / 2, (slab.z0 + slab.z1) / 2, slab.low - 0.3);
  return under !== null;
};

const sidesOf = (hole: Hole, slab: Slab, inPlay: InPlay): Side[] => {
  const corners = rectFoot(slab);
  const deck = isDeck(hole, slab);
  return corners.flatMap(([ax, az], i): Side[] => {
    const [bx, bz] = corners[(i + 1) % 4];
    const long = Math.hypot(bx - ax, bz - az);
    const [nx, nz] = [(bz - az) / long, (ax - bx) / long];
    const steps = Math.max(1, Math.round(long / SIDE_STEP));
    const spot = (n: number): Spot => [ax + ((bx - ax) * n) / steps, az + ((bz - az) * n) / steps];
    const floors = Array.from({ length: steps }, (_, n) => {
      const [x, z] = spot(n + 0.5);
      if (!inPlay(x - nx * 0.06, z - nz * 0.06)) return null;
      const own = slabHeight(slab, x, z);
      const next = groundAt(hole, x + nx * 0.05, z + nz * 0.05)?.y;
      return next !== undefined && next >= own - 0.06 ? null : deck ? own - DECK : (next ?? SKIRT);
    });
    const sides: Side[] = [];
    let from = 0;
    for (let n = 1; n <= steps; n++) {
      if (n < steps && floors[n] === floors[from]) continue;
      const floor = floors[from];
      const [[sx, sz], [ex, ez]] = [spot(from), spot(n)];
      if (floor !== null) sides.push({ ax: sx, az: sz, bx: ex, bz: ez, nx, nz, floor });
      from = n;
    }
    return sides;
  });
};

const slabSides = (hole: Hole, slab: Slab, inPlay: InPlay, key: string, fill: string): Solid => {
  const sides = sidesOf(hole, slab, inPlay);
  return {
    key,
    foot: rectFoot(slab),
    y0: Math.min(slab.low, slab.high) - (isDeck(hole, slab) ? DECK : 0),
    y1: Math.max(slab.low, slab.high),
    ground: true,
    draw: (pen) => {
      for (const { ax, az, bx, bz, nx, nz, floor } of sides) {
        if (!pen.cam.faces([ax, 0, az], [nx, 0, nz])) continue;
        const [ya, yb] = [slabHeight(slab, ax, az), slabHeight(slab, bx, bz)];
        pen.face([[ax, ya, az], [bx, yb, bz], [bx, Math.min(floor, yb), bz], [ax, Math.min(floor, ya), az]], shade(fill, sideTone(nx, nz)));
      }
    },
  };
};

const patch = (sheet: Sheet, area: Patch, layers: readonly { grow: number; fill: string; dx?: number; dz?: number; round?: number }[]) => {
  for (const { grow, fill, dx = 0, dz = 0, round = Math.max(0, 0.1 + grow) } of layers) {
    const [x, z] = [(area.x0 + area.x1) / 2 + dx, (area.z0 + area.z1) / 2 + dz];
    const [rx, rz] = [(area.x1 - area.x0) / 2 + grow, (area.z1 - area.z0) / 2 + grow];
    if (rx <= 0 || rz <= 0) continue;
    if (area.round) sheet.add({ kind: "disc", x, z, rx, rz, fill });
    else sheet.add({ kind: "rect", x0: x - rx, x1: x + rx, z0: z - rz, z1: z + rz, fill, round });
  }
};

const PLANK = 0.36;
const WIDEST_CROSSING = 2.6;
const crossing = (left: Patch, right: Patch): boolean =>
  !left.round && !right.round && right.x0 > left.x1 && right.x0 - left.x1 < WIDEST_CROSSING && Math.min(left.z1, right.z1) - Math.max(left.z0, right.z0) > PLANK;

const planks = (sheet: Sheet, left: Patch, right: Patch) => {
  const [z0, z1] = [Math.max(left.z0, right.z0), Math.min(left.z1, right.z1)];
  const count = Math.max(1, Math.round((z1 - z0) / PLANK));
  const deep = (z1 - z0) / count;
  const [x0, x1] = [left.x1 - 0.04, right.x0 + 0.04];
  sheet.add({ kind: "rect", x0: x0 - 0.08, x1: x1 - 0.02, z0: z0 - 0.02, z1: z1 + 0.02, fill: c.shade });
  for (let i = 0; i < count; i++) {
    const z = z0 + i * deep;
    sheet.add({ kind: "rect", x0, x1, z0: z, z1: z + deep, fill: i % 2 ? c.plank : c.plankAlt });
    sheet.add({ kind: "rect", x0, x1, z0: z + deep - 0.035, z1: z + deep, fill: c.plankEdge });
  }
};

const chevrons = (sheet: Sheet, slab: Slab, fill: string) => {
  const rise = slab.high - slab.low;
  const alongZ = slab.axis === "z";
  const [long, wide] = alongZ ? [slab.z1 - slab.z0, slab.x1 - slab.x0] : [slab.x1 - slab.x0, slab.z1 - slab.z0];
  const [midX, midZ] = [(slab.x0 + slab.x1) / 2, (slab.z0 + slab.z1) / 2];
  const down = rise > 0 ? -1 : 1;
  const at = (across: number, along: number): Spot => (alongZ ? [midX + across, midZ + along] : [midX + along, midZ + across]);
  const rows = long > 1.6 ? [-0.3, 0.3] : [0];
  const lanes = wide > 3 ? [-wide / 4, 0, wide / 4] : [0];
  for (const lane of lanes) {
    for (const row of rows) {
      const tip = row + down * 0.15;
      const back = row - down * 0.15;
      for (const side of [-0.3, 0.3]) sheet.add({ kind: "quad", pts: [at(lane, tip), at(lane + side, back), at(lane + side, back - down * 0.14), at(lane, tip - down * 0.14)], fill });
    }
  }
};

const tunnelColour = (i: number) => c.tunnels[i % c.tunnels.length];

const dressSlab = (hole: Hole, slab: Slab, i: number, scene: GolfScene, inPlay: InPlay): Plane => {
  const sheet = new Sheet(`s${i}-`);
  const tone = slab.low > slab.high ? 0.1 : slab.high > slab.low ? -0.08 : Math.min(0.1, slab.low * 0.09);
  const colours = [shade(scene.turf, tone), shade(scene.turfAlt, tone)] as const;
  mown(sheet, hole, slab, inPlay, MOW, colours);
  const turf = sheet.flats.length;
  const meets = (area: { x0: number; x1: number; z0: number; z1: number }) => area.x0 < slab.x1 && area.x1 > slab.x0 && area.z0 < slab.z1 && area.z1 > slab.z0;
  const holds = (x: number, z: number) => x >= slab.x0 && x <= slab.x1 && z >= slab.z0 && z <= slab.z1 && Math.abs(heightAt(hole, x, z) - slabHeight(slab, x, z)) < 0.05;
  const next = rolling(seedOf(hole) + i * 97);
  const tufts = Math.round((slab.x1 - slab.x0) * (slab.z1 - slab.z0) * 0.75);
  for (let n = 0; n < tufts; n++) {
    const x = slab.x0 + next() * (slab.x1 - slab.x0);
    const z = slab.z0 + next() * (slab.z1 - slab.z0);
    const long = 0.05 + next() * 0.05;
    const light = next() > 0.5;
    if (inPlay(x, z) && inPlay(x + 0.15, z)) sheet.add({ kind: "rect", x0: x, x1: x + 0.028, z0: z, z1: z + long, round: 0.012, fill: shade(colours[0], light ? 0.17 : -0.11) });
  }
  if (slab.low !== slab.high) chevrons(sheet, slab, shade(scene.turf, 0.42));
  hole.sands.filter(meets).forEach((sand) => {
    patch(sheet, sand, [{ grow: 0.1, fill: shade(scene.turf, -0.2) }, { grow: 0.03, fill: c.sandDark }, { grow: -0.06, fill: c.sand, dx: -0.02, dz: 0.05 }]);
    const [x, z, rx, rz] = [(sand.x0 + sand.x1) / 2, (sand.z0 + sand.z1) / 2, (sand.x1 - sand.x0) / 2, (sand.z1 - sand.z0) / 2];
    for (let n = 0; n < 12; n++) {
      const [turn, out] = [next() * 6.28, Math.sqrt(next()) * 0.75];
      sheet.add({ kind: "disc", x: x + Math.cos(turn) * rx * out, z: z + Math.sin(turn) * rz * out, rx: 0.03, rz: 0.03, fill: c.sandDark });
    }
  });
  hole.ponds.filter(meets).forEach((pond) => {
    const [x, z, rx, rz] = [(pond.x0 + pond.x1) / 2, (pond.z0 + pond.z1) / 2, (pond.x1 - pond.x0) / 2, (pond.z1 - pond.z0) / 2];
    patch(sheet, pond, [
      { grow: pond.round ? 0.14 : 0, fill: c.waterEdge },
      { grow: -0.02, fill: c.waterDeep },
      { grow: -0.08, fill: c.water, dz: 0.06 },
      { grow: -0.3, fill: shade(c.water, -0.07), dz: 0.05, round: 0.35 },
      { grow: -0.62, fill: shade(c.water, -0.14), dz: 0.05, round: 0.3 },
    ]);
    if (!pond.round) return;
    for (const [px, pz, size] of [[-0.36, -0.36, 0.27], [0.34, -0.1, 0.22], [-0.15, 0.42, 0.25]]) {
      sheet.add({ kind: "disc", x: x + px * rx - 0.05, z: z + pz * rz - 0.04, rx: size, rz: size, fill: c.shade });
      sheet.add({ kind: "disc", x: x + px * rx, z: z + pz * rz, rx: size, rz: size, fill: c.lily });
      sheet.add({ kind: "disc", x: x + px * rx + 0.03, z: z + pz * rz, rx: size * 0.36, rz: size * 0.36, fill: c.lilyBloom });
    }
  });
  for (const left of hole.ponds) {
    for (const right of hole.ponds) if (crossing(left, right) && meets(left)) planks(sheet, left, right);
  }
  for (const gate of hole.gates) if (hole.blocks.some((block) => flanks(block, gate))) sheet.add({ kind: "rect", x0: gate.x0, x1: gate.x1, z0: gate.z1 - MILL_DEEP, z1: gate.z1, fill: c.dark });
  for (const { x, z, reach, thick } of hole.spinners) {
    if (!holds(x, z)) continue;
    sheet.add({ kind: "disc", x, z, rx: reach + thick + 0.05, rz: reach + thick + 0.05, fill: c.contact });
    sheet.add({ kind: "disc", x, z, rx: reach + thick - 0.05, rz: reach + thick - 0.05, fill: shade(colours[0], 0.03) });
  }
  for (const slider of hole.sliders) {
    const [x, z] = [(slider.x0 + slider.x1) / 2, (slider.z0 + slider.z1) / 2];
    if (!holds(x, z)) continue;
    const [rx, rz] = slider.axis === "x" ? [Math.abs(slider.travel), 0] : [0, Math.abs(slider.travel)];
    const track = (grow: number, fill: string) => sheet.add({ kind: "rect", x0: slider.x0 - rx - grow, x1: slider.x1 + rx + grow, z0: slider.z0 - rz - grow, z1: slider.z1 + rz + grow, round: 0.05 + grow, fill });
    track(0.05, c.contact);
    track(0, shade(colours[0], 0.03));
  }
  if (holds(hole.tee.x, hole.tee.z)) {
    const mat = (w: number, d: number, fill: string) => sheet.add({ kind: "rect", x0: hole.tee.x - w, x1: hole.tee.x + w, z0: hole.tee.z - d, z1: hole.tee.z + d, round: 0.08, fill });
    mat(0.58, 0.44, shade(scene.turf, -0.3));
    mat(0.52, 0.38, shade(scene.turf, -0.17));
    for (const side of [-0.4, 0.4]) sheet.add({ kind: "disc", x: hole.tee.x + side, z: hole.tee.z, rx: 0.06, rz: 0.06, fill: c.cupLip });
  }
  if (holds(hole.cup.x, hole.cup.z)) sheet.add({ kind: "disc", x: hole.cup.x, z: hole.cup.z, rx: 0.62, rz: 0.62, fill: shade(scene.turfAlt, 0.07 + tone) });
  hole.tunnels.forEach((tunnel, n) => {
    for (const spot of [tunnel.from, tunnel.to]) if (holds(spot.x, spot.z)) sheet.add({ kind: "disc", x: spot.x, z: spot.z, rx: tunnel.r + 0.16, rz: tunnel.r + 0.16, fill: tunnelColour(n) });
  });
  return { ...planeOf(slab, `slab${i}`, sheet.flats), turf };
};

type Glint = { a: Vec3; b: Vec3; alpha: number };
export const glintsOf = (hole: Hole, key: string, tick: number): Glint[] => {
  if (hole.ponds.length === 0) return [];
  const slab = hole.slabs.find((_, i) => `slab${i}` === key);
  if (!slab) return [];
  return hole.ponds.flatMap((pond, n) => {
    const [x, z, rx, rz] = [(pond.x0 + pond.x1) / 2, (pond.z0 + pond.z1) / 2, (pond.x1 - pond.x0) / 2, (pond.z1 - pond.z0) / 2];
    if (x < slab.x0 || x > slab.x1 || z < slab.z0 || z > slab.z1 || Math.abs(heightAt(hole, x, z) - slabHeight(slab, x, z)) > 0.05) return [];
    return [[-0.35, -0.55, 0.4], [0.3, 0.5, 0.32], [0.1, -0.1, 0.24], [-0.2, 0.3, 0.3], [0.4, -0.35, 0.28]].map(([px, pz, wide], i): Glint => {
      const beat = tick / 50 + i * 1.9 + n;
      const half = Math.min(wide, rx * 0.5) * (0.35 + 0.15 * Math.sin(beat * 1.3));
      const at = x + (px + 0.08 * Math.sin(beat * 0.6)) * rx;
      const [y, line] = [slabHeight(slab, x, z), z + pz * rz * 0.9];
      return { a: [at - half, y, line], b: [at + half, y, line], alpha: 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(beat)) };
    });
  });
};

type Plant = { x: number; z: number; size: number; kind: "tree" | "pine" | "bush" | "rock" | "flowers" };

const RING = 26;
const plantingFor = (hole: Hole, inPlay: InPlay): Plant[] => {
  const next = rolling(seedOf(hole));
  const plants: Plant[] = [];
  const b = boundsOf(hole);
  const clear = (x: number, z: number, room: number) =>
    !inPlay(x, z) && Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).every((way) => [0.5, 1].every((share) => !inPlay(x + Math.cos(way) * room * share, z + Math.sin(way) * room * share)));
  const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  for (let tries = 0; tries < 400 && plants.length < 38; tries++) {
    const [turn, out] = [next() * Math.PI * 2, Math.sqrt(next())];
    const [x, z] = [mx + Math.cos(turn) * out * 11, mz + Math.sin(turn) * out * 14];
    const pick = next();
    const kind = pick < 0.26 ? "tree" : pick < 0.44 ? "pine" : pick < 0.66 ? "bush" : pick < 0.8 ? "rock" : "flowers";
    const size = 0.75 + next() * 0.55;
    const room = kind === "tree" || kind === "pine" ? 1.25 : 0.65;
    if (!clear(x, z, room) || plants.some((p) => Math.hypot(p.x - x, p.z - z) < 1.25)) continue;
    plants.push({ x, z, size, kind });
  }
  for (let i = 0; i < RING; i++) {
    const turn = ((i + next() * 0.7) / RING) * Math.PI * 2;
    const out = 14.2 + next() * 2;
    plants.push({ x: mx + Math.cos(turn) * out, z: mz + Math.sin(turn) * out, size: 1 + next() * 0.6, kind: next() < 0.5 ? "pine" : "tree" });
  }
  return plants;
};

const crownsOf = ({ x, z, size, kind }: Plant): Caster[] => {
  const crown = (y: number, r: number, dx = 0, dz = 0) => ringAt(x + dx * size, SKIRT + y, z + dz * size, r * size, 26);
  if (kind === "tree") return [[...crown(0, 0.1), ...crown(size, 0.1)], crown(1.15 * size, 0.62), crown(1.65 * size, 0.42, 0.12, 0.16)];
  if (kind === "pine") return [[...crown(0, 0.09), ...crown(0.75 * size, 0.56), ...crown(1.2 * size, 0.42), ...crown(1.75 * size, 0.2)]];
  if (kind === "bush") return [[...crown(0, 0.28), ...crown(0.3, 0.28)], crown(0.14, 0.21, 0.3, 0.1)];
  if (kind === "rock") return [[...crown(0, 0.25), ...crown(0.2, 0.21)], crown(0.05, 0.15, 0.26, 0.12)];
  return [];
};

const plantSolid = ({ x, z, size, kind }: Plant, key: string, scene: GolfScene): Solid => {
  const hue = (((size * 97) % 1) - 0.5) * 0.14;
  const [leaf, light] = [shade(scene.tree, hue), shade(scene.treeLight, hue)];
  const wide = kind === "tree" ? 0.7 * size : kind === "pine" ? 0.6 * size : 0.32;
  const tall = kind === "tree" ? 2.1 * size : kind === "pine" ? 2.4 * size : 0.5;
  const draw = (pen: Pen) => {
    if (kind === "tree") {
      pen.line([x, SKIRT, z], [x, SKIRT + 0.8 * size, z], 0.2 * size, scene.trunk);
      pen.orb([x, SKIRT + 1.15 * size, z], 0.68 * size, leaf);
      pen.orb([x + 0.12 * size, SKIRT + 1.65 * size, z + 0.16 * size], 0.46 * size, light);
    } else if (kind === "pine") {
      pen.line([x, SKIRT, z], [x, SKIRT + 0.5 * size, z], 0.18 * size, scene.trunk);
      for (const [y, r] of [[0.75, 0.6], [1.2, 0.46], [1.6, 0.31]]) pen.orb([x, SKIRT + y * size, z], r * size, shade(leaf, y * 0.16 - 0.14));
    } else if (kind === "bush") {
      pen.orb([x, SKIRT + 0.2, z], 0.32 * size, light);
      pen.orb([x + 0.3 * size, SKIRT + 0.14, z + 0.1], 0.22 * size, shade(light, -0.12));
    } else if (kind === "rock") {
      pen.orb([x, SKIRT + 0.1, z], 0.26 * size, c.rock);
      pen.orb([x + 0.26 * size, SKIRT + 0.05, z + 0.12], 0.15 * size, shade(c.rock, -0.08));
    } else {
      for (const [dx, dz] of [[0, 0], [0.22, 0.12], [-0.18, 0.2], [0.06, -0.22]]) {
        pen.dot([x + dx, SKIRT + 0.12, z + dz], 0.09, scene.bloom);
        pen.dot([x + dx, SKIRT + 0.13, z + dz], 0.035, c.cupLip);
      }
    }
  };
  return { key, foot: square(x, z, wide * 0.5), y0: SKIRT, y1: SKIRT + tall, draw, leafy: kind === "tree" || kind === "pine" };
};

const whole = ({ x0, x1, z0, z1 }: Slab, inPlay: InPlay): boolean =>
  [0.04, 0.35, 0.65, 0.96].every((u) => [0.04, 0.35, 0.65, 0.96].every((v) => inPlay(x0 + (x1 - x0) * u, z0 + (z1 - z0) * v)));

const lawnPlane = (hole: Hole, scene: GolfScene): Plane => {
  const b = boundsOf(hole);
  const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  const sheet = new Sheet("lawn");
  for (let row = -LAWN + 1; row < LAWN; row += 3) {
    const reach = Math.sqrt(LAWN * LAWN - row * row);
    sheet.add({ kind: "rect", x0: mx - reach, x1: mx + reach, z0: mz + row, z1: mz + row + 1.5, round: 0.7, fill: scene.stripe });
  }
  const next = rolling(seedOf(hole) + 5);
  for (let n = 0; n < 46; n++) {
    const [turn, out] = [next() * 6.283, Math.sqrt(next())];
    const [x, z] = [mx + Math.cos(turn) * out * 11, mz + Math.sin(turn) * out * 13];
    sheet.add(n % 3 ? { kind: "rect", x0: x, x1: x + 0.06, z0: z, z1: z + 0.2, round: 0.03, fill: shade(scene.lawn, -0.09) } : { kind: "disc", x, z, rx: 0.07, rz: 0.07, fill: shade(scene.lawn, 0.5) });
  }
  const reach = LAWN + 0.5;
  return { key: "lawn", x0: mx - reach, x1: mx + reach, z0: mz - reach, z1: mz + reach, origin: [mx - reach, SKIRT, mz - reach], across: [1, 0, 0], down: [0, 0, 1], flats: sheet.flats, turf: 0 };
};

const cupSolid = (hole: Hole): Solid => {
  const { x, z } = hole.cup;
  const y = heightAt(hole, x, z);
  return {
    key: "cup",
    foot: square(x, z, 0.2),
    y0: y,
    y1: y,
    draw: (pen) => {
      const [bx, bz] = [Math.sin((pen.cam.turn * Math.PI) / 180), Math.cos((pen.cam.turn * Math.PI) / 180)];
      const lean = 0.115 * Math.cos((pen.cam.tilt * Math.PI) / 180);
      pen.disc([x, y, z], 0.37, c.cupLip);
      pen.disc([x, y, z], 0.31, c.cupWall);
      pen.disc([x + bx * lean, y, z + bz * lean], 0.225, c.cup);
    },
  };
};

const flagSolid = (hole: Hole, wave = 0.6, rise = 0): Solid => {
  const { x, z } = hole.cup;
  const y = heightAt(hole, x, z) + rise;
  const lift = Math.sin(wave) * 0.07;
  return {
    key: "flag",
    foot: [[x, z - 0.06]],
    y0: y + 0.3,
    y1: y + 1.9,
    draw: (pen) => {
      const [rx, rz] = [Math.cos((pen.cam.turn * Math.PI) / 180), -Math.sin((pen.cam.turn * Math.PI) / 180)];
      const out = (reach: number, high: number): Vec3 => [x + rx * reach, y + high, z + rz * reach];
      pen.line([x, y - (rise > 0 ? 0 : 0.12), z], [x, y + 1.85, z], 0.065, c.pole, 2);
      pen.face([out(0, 1.83), out(0.42, 1.72 + lift), out(0.42, 1.32 + lift), out(0, 1.23)], c.flag);
      pen.face([out(0.42, 1.72 + lift), out(0.8, 1.56 - lift), out(0.8, 1.5 - lift), out(0.42, 1.32 + lift)], shade(c.flag, -0.13));
      pen.dot([x, y + 1.87, z], 0.07, c.postCap);
    },
  };
};

const tunnelSolids = (hole: Hole, { from, to, r, dx, dz }: Tunnel, i: number): Solid[] => {
  const colour = tunnelColour(i);
  const long = Math.hypot(dx, dz) || 1;
  const [ux, uz] = [dx / long, dz / long];
  const [y, out] = [heightAt(hole, from.x, from.z), heightAt(hole, to.x, to.z)];
  const wide = r + 0.17;
  const at = (along: number, across: number): Spot => [to.x + ux * along - uz * across, to.z + uz * along + ux * across];
  const hood: Spot[] = [at(-r - 0.42, -wide), at(-r - 0.05, -wide), at(-r - 0.05, wide), at(-r - 0.42, wide)];
  const top = out + r * 2 + 0.24;
  const mouth: Standing = { key: `tunnel${i}`, foot: square(from.x, from.z, r * 0.7), y0: y, y1: y };
  return [
    {
      ...mouth,
      draw: (pen) => {
        const [bx, bz] = [Math.sin((pen.cam.turn * Math.PI) / 180), Math.cos((pen.cam.turn * Math.PI) / 180)];
        const lean = 0.35 * r * Math.cos((pen.cam.tilt * Math.PI) / 180);
        pen.disc([from.x, y, from.z], r + 0.03, shade(colour, -0.45));
        pen.disc([from.x + bx * lean, y, from.z + bz * lean], r * 0.72, c.dark);
      },
    },
    {
      key: `tunnelout${i}`,
      foot: hood,
      casts: between(hood, out, top),
      y0: out,
      y1: top,
      draw: (pen) => {
        const down = [out, out] as const;
        pen.prism(hood, [top, top, top, top], [down, down, down, down], colour, 0.05);
        const [mouthX, mouthZ] = at(-r - 0.05, 0);
        if (!pen.cam.faces([mouthX, out, mouthZ], [ux, 0, uz])) return;
        const door = (across: number, high: number): Vec3 => {
          const [x, z] = at(-r - 0.04, across);
          return [x, out + high, z];
        };
        pen.face([door(-r * 0.95, r * 1.55), door(r * 0.95, r * 1.55), door(r * 0.95, 0), door(-r * 0.95, 0)], c.dark);
        pen.face([door(-r * 0.6, r * 1.95), door(r * 0.6, r * 1.95), door(r * 0.95, r * 1.5), door(-r * 0.95, r * 1.5)], c.dark);
      },
    },
  ];
};

const flanks = (block: Block, gate: Block): boolean =>
  (Math.abs(block.x1 - gate.x0) < 0.05 || Math.abs(block.x0 - gate.x1) < 0.05) && block.z0 <= gate.z0 && block.z1 >= gate.z1 - 0.01;

const millSolids = (hole: Hole): Solid[] =>
  hole.gates.flatMap((gate, i): Solid[] => {
    const beside = hole.blocks.filter((block) => flanks(block, gate));
    if (beside.length < 2) return [];
    const { z0, z1, top } = beside[0];
    const deck = { x0: Math.min(...beside.map((block) => block.x0)), x1: Math.max(...beside.map((block) => block.x1)), z0, z1 };
    const x = (gate.x0 + gate.x1) / 2;
    const z = (z0 + z1) / 2;
    const base = gate.base;
    const tower: Caster = [...ringAt(x, top, z, 0.85), ...ringAt(x, base + HUB_Y + 0.15, z, 0.82), [x, base + HUB_Y + 0.95, z]];
    const onDeck = cutTo(deck, shadowOn(tower, () => top) ?? []);
    return [
      { key: `roof${i}`, casts: between(rectFoot({ ...gate, z0, z1 }), base + ROOF_FROM, top), foot: [[gate.x0, z0], [gate.x1, z0], [gate.x1, z1], [gate.x0, z1]], y0: base + ROOF_FROM, y1: top, draw: (pen) => pen.box(gate.x0, gate.x1, z0, z1, base + ROOF_FROM, top, c.millBase, 0) },
      {
        key: `tower${i}`,
        foot: square(x, z, 0.82),
        casts: tower,
        y0: top,
        y1: base + 3.1,
        draw: (pen) => {
          pen.face(onDeck.map(([sx, sz]): Vec3 => [sx, top, sz]), c.shadow);
          pen.cone([x, 0, z], top, base + HUB_Y + 0.15, 0.85, 0.6, c.millWall, false);
          if (pen.cam.faces([x, 0, z + 0.7], [0, 0, 1])) {
            pen.face([[x - 0.16, base + 1.55, z + 0.76], [x + 0.16, base + 1.55, z + 0.76], [x + 0.17, base + 1.18, z + 0.8], [x - 0.17, base + 1.18, z + 0.8]], c.millDoor);
          }
          pen.cone([x, 0, z], base + HUB_Y + 0.15, base + HUB_Y + 0.95, 0.82, 0.05, c.millRoof, false);
          pen.dot([x, base + HUB_Y + 1, z], 0.08, c.postCap);
        },
      },
    ];
  });

const sailTurn = (hole: Hole, tick: number): number => {
  const gate = hole.gates.at(0);
  return gate ? ((tick - gate.shut / 2) / gate.period) * (Math.PI / 2) : 0;
};

const sailSolid = (hole: Hole, tick: number): Solid | null => {
  const gate = hole.gates.at(0);
  if (!gate) return null;
  const [x, z, hub] = [(gate.x0 + gate.x1) / 2, gate.z1 + (MILL_FRONT + 0.6), gate.base + HUB_Y];
  const turn = sailTurn(hole, tick);
  return {
    key: "sails",
    foot: [[x - SAIL, z - 0.06], [x + SAIL, z - 0.06], [x + SAIL, z + 0.06], [x - SAIL, z + 0.06]],
    y0: hub - SAIL,
    y1: hub + SAIL,
    draw: (pen) => {
      const behind = !pen.cam.faces([x, hub, z], [0, 0, 1]);
      for (let i = 0; i < 4; i++) {
        const angle = turn + (i * Math.PI) / 2;
        const [ux, uy] = [Math.sin(angle), -Math.cos(angle)];
        const at = (along: number, side: number): Vec3 => [x + ux * along - uy * side, hub + uy * along + ux * side, z];
        pen.face([at(0.35, -0.03), at(SAIL, -0.03), at(SAIL, 0.4), at(0.35, 0.3)], shade(c.sail, (i % 2 ? 0 : -0.06) - (behind ? 0.12 : 0)));
        for (const along of [0.8, 1.27]) pen.line(at(along, -0.03), at(along, 0.36), 0.035, c.sailArm);
        pen.line(at(0, 0), at(SAIL, 0), 0.075, c.sailArm);
      }
      pen.dot([x, hub, z + 0.06], 0.16, shade(c.millRoof, -0.2));
      pen.dot([x + 0.02, hub + 0.02, z + 0.07], 0.11, c.millRoof);
    },
  };
};

const spinnerSolid = (spinner: Spinner, i: number, tick: number): Solid => {
  const way = spinnerWay(spinner, tick);
  const { x, z, reach, thick, base, top } = spinner;
  const at = (along: number, side: number): Spot => [x + way.x * along - way.z * side, z + way.z * along + way.x * side];
  const foot = [at(-reach, -thick), at(reach, -thick), at(reach, thick), at(-reach, thick)];
  const low = base + 0.06;
  return {
    key: `spinner${i}`,
    foot,
    casts: [-reach, reach].flatMap((along) => ringAt(at(along, 0)[0], top, at(along, 0)[1], thick)).concat(between(foot, base, top)),
    y0: base,
    y1: top,
    draw: (pen) => {
      const ends = [-reach, reach].map((along) => at(along, 0)).sort((a, b) => pen.cam.project([b[0], low, b[1]]).depth - pen.cam.project([a[0], low, a[1]]).depth);
      const tip = ([tx, tz]: Spot) => pen.cone([tx, 0, tz], low, top, thick, thick, c.sail);
      tip(ends[0]);
      pen.prism(foot, [top, top, top, top], [[low, low], [low, low], [low, low], [low, low]], c.slider, 0.05);
      tip(ends[1]);
      pen.cone([x, 0, z], top, top + 0.14, thick + 0.07, thick + 0.03, c.postCap);
    },
  };
};

type Laid = { plane: Plane; shadows: readonly (readonly Vec3[])[]; falls: (caster: Caster, lasting: boolean) => readonly Vec3[] | null };
type Standings = { scene: GolfScene; laid: Laid[]; solids: Solid[]; flag: Solid };
const still = new WeakMap<Hole, Standings>();

const standingIn = (hole: Hole, scene: GolfScene): Standings => {
  const known = still.get(hole);
  if (known?.scene === scene) return known;
  const inPlay = inPlayOf(hole);
  const plants = plantingFor(hole, inPlay);
  const walls = spansOf(hole.rails).map((rail) => wallOf(inPlay, rail));
  const solids: Solid[] = [
    ...hole.slabs.map((slab, i) => slabSides(hole, slab, inPlay, `side${i}`, scene.rail)),
    cupSolid(hole),
    ...hole.tunnels.flatMap((tunnel, i) => tunnelSolids(hole, tunnel, i)),
    ...walls.flatMap((wall, i) => wallSolid(hole, walls, wall, `wall${i}`, scene.rail)),
    ...hole.blocks.map((block, i) => blockSolid(evenedWithWalls(hole, block), `block${i}`, hole.gates.some((gate) => flanks(block, gate)) ? c.millBase : scene.rail)),
    ...millSolids(hole),
    ...hole.posts.map(
      ({ x, z, r, base }, i): Solid => ({
        key: `post${i}`,
        foot: square(x, z, r * 0.8),
        casts: [...ringAt(x, base, z, r), ...ringAt(x, base + 0.44, z, r)],
        y0: base,
        y1: base + 0.46,
        draw: (pen) => {
          pen.cone([x, 0, z], base, base + 0.44, r, r * 0.94, c.post);
          pen.disc([x, base + 0.44, z], r * 0.62, c.postCap);
          pen.disc([x, base + 0.45, z], r * 0.26, c.post);
        },
      })
    ),
    ...plants.map((plant, i) => plantSolid(plant, `plant${i}`, scene)),
  ];
  const slabs = hole.slabs.map((slab, i) => ({ slab, plane: dressSlab(hole, slab, i, scene, inPlay) }));
  const raised = slabs.map(({ slab, plane }) => {
    const [y0, areas] = [isDeck(hole, slab) ? slab.low - DECK : SKIRT, whole(slab, inPlay) ? [rectFoot(slab)] : plane.flats.slice(0, plane.turf).map((flat) => cutTo(slab, outlineOf(flat)))];
    return { slab, casts: areas.map((area) => area.flatMap(([x, z]): Vec3[] => [[x, slabHeight(slab, x, z), z], [x, y0, z]])) };
  });
  const casts = solids.flatMap((solid) => (solid.casts ? [solid.casts] : []));
  const lay = (plane: Plane, ground: (x: number, z: number) => number, others: readonly Caster[], own?: Slab): Laid => {
    const reaches = reachesOf(plane);
    const lifted = ([x, z]: Spot): Vec3 => [x, plane.origin[1] + plane.across[1] * (x - plane.x0) + plane.down[1] * (z - plane.z0), z];
    const shadows: Vec3[][] = [];
    for (const caster of [...raised.filter(({ slab }) => slab !== own).flatMap((higher) => higher.casts), ...casts, ...others]) {
      const shape = shadowOn(caster, ground, plane);
      if (shape && reaches(shape)) shadows.push(shape.map(lifted));
    }
    const hulls = new WeakMap<Caster, readonly Vec3[] | null>();
    const falls = (caster: Caster, lasting: boolean) => {
      const known = lasting ? hulls.get(caster) : undefined;
      if (known !== undefined) return known;
      const shape = shadowOn(caster, ground, plane);
      const made = shape && reaches(shape) ? shape.map(lifted) : null;
      if (lasting) hulls.set(caster, made);
      return made;
    };
    return { plane, shadows, falls };
  };
  const laid = [lay(lawnPlane(hole, scene), () => SKIRT, plants.flatMap(crownsOf)), ...slabs.map(({ slab, plane }) => lay(plane, (x, z) => slabHeight(slab, Math.min(slab.x1, Math.max(slab.x0, x)), Math.min(slab.z1, Math.max(slab.z0, z))), [], slab)).sort((a, b) => a.plane.origin[1] - b.plane.origin[1])];
  const made = { scene, laid, solids, flag: flagSolid(hole) };
  still.set(hole, made);
  return made;
};

const blocksView = (cam: GolfCamera, hole: Hole, plant: Solid): boolean => {
  if (!plant.leafy) return false;
  const [x, z] = plant.foot[0];
  const b = boundsOf(hole);
  const [midX, midZ] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  const toward = (x - midX) * (cam.eye[0] - midX) + (z - midZ) * (cam.eye[2] - midZ);
  if (toward <= 0) return false;
  return [0.35, 0.6, 0.85].some((share) => {
    const crown = cam.project([x, plant.y0 + (plant.y1 - plant.y0) * share, z]);
    const spot = cam.ground(crown.x, crown.y);
    return spot !== null && hole.slabs.some((s) => spot.x > s.x0 - 0.7 && spot.x < s.x1 + 0.7 && spot.z > s.z0 - 0.7 && spot.z < s.z1 + 0.7);
  });
};

const pieceOf = (cam: GolfCamera, solid: Solid, faint = false, box?: Placed): Piece => {
  let prims: readonly Drawn[] | null = null;
  const drawn = () => {
    const pen = new Pen(cam);
    solid.draw(pen);
    return pen.take();
  };
  return {
    key: solid.key,
    faint,
    box,
    get prims() {
      return (prims ??= drawn());
    },
  };
};

const reachesOf =
  ({ x0, x1, z0, z1 }: Plane) =>
  (area: readonly Spot[]) =>
    area.some(([x]) => x > x0) && area.some(([x]) => x < x1) && area.some(([, z]) => z > z0) && area.some(([, z]) => z < z1);

const planePiece = (cam: GolfCamera, { plane, shadows, falls }: Laid): Piece => {
  const pen = new Pen(cam);
  const { turf, flats } = plane;
  for (const flat of flats.slice(0, turf || undefined)) pen.flat(plane, flat);
  const prims = pen.take();
  if (turf) for (const flat of flats.slice(turf)) pen.flat(plane, flat);
  const region = turf ? prims.flatMap((prim) => (prim.kind === "quad" ? [prim.pts] : [])) : [];
  const fall = (caster: Caster, lasting: boolean) => {
    const area = turf ? falls(caster, lasting) : null;
    return area ? area.map(cam.project) : null;
  };
  return { key: plane.key, prims, under: plane.key.replace("slab", "side"), turf: { region, marks: turf ? pen.take() : [], shadows: shadows.map((area) => area.map(cam.project)), fall } };
};

const near = ({ width, height }: GolfCamera, { left, right, top, bottom }: Stack["items"][number]): boolean =>
  right > -width * SPARE && left < width * (1 + SPARE) && bottom > -height * SPARE && top < height * (1 + SPARE);

type Built = GolfPicture & { hole: Hole; scene: GolfScene };
const built = new WeakMap<GolfCamera, Built>();

export const buildGolfScene = (cam: GolfCamera, hole: Hole, scene: GolfScene): GolfPicture => {
  const known = built.get(cam);
  if (known?.hole === hole && known.scene === scene) return known;
  const { laid, solids, flag } = standingIn(hole, scene);
  const stack = stackOf(cam, [...solids, flag], (item) => near(cam, item));
  const boxes = new Map(stack.items.map((item) => [item.key, item]));
  const standing = [...solids, flag].flatMap((solid) => {
    const box = boxes.get(solid.key);
    return box ? [pieceOf(cam, solid, blocksView(cam, hole, solid), box)] : [];
  });
  const pieces = [...laid.map((ground) => planePiece(cam, ground)), ...standing];
  const made = { pieces, stack, hole, scene };
  built.set(cam, made);
  return made;
};

const sliderSolid = (slider: Block, i: number, shiftX: number, shiftZ: number): Solid => blockSolid(slider, `slider${i}`, c.slider, shiftX, shiftZ);

export const movingSolids = (hole: Hole, tick: number): readonly Solid[] => {
  const sails = sailSolid(hole, tick);
  return [
    ...(sails ? [sails] : []),
    ...hole.sliders.map((slider, i) => {
      const shift = sliderShift(slider, tick);
      return slider.axis === "x" ? sliderSolid(slider, i, shift, 0) : sliderSolid(slider, i, 0, shift);
    }),
    ...hole.spinners.map((spinner, i) => spinnerSolid(spinner, i, tick)),
  ];
};

export const drawFlag = (cam: GolfCamera, hole: Hole, wave: number, rise: number): Piece => pieceOf(cam, flagSolid(hole, wave, rise));

export const flagCasts = (hole: Hole, rise: number): Caster[] => {
  const { x, z } = hole.cup;
  const y = heightAt(hole, x, z) + rise;
  return [
    [...ringAt(x, y, z, 0.03, 6), ...ringAt(x, y + 1.85, z, 0.03, 6)],
    [[x, y + 1.83, z], [x + 0.42, y + 1.72, z], [x + 0.8, y + 1.53, z], [x + 0.42, y + 1.32, z], [x, y + 1.23, z]],
  ];
};

const CUP_ROOM = 0.3;
const HALF_BALL = BALL_R * 0.7;

const ballStanding = (hole: Hole, { x, y, z }: { x: number; y: number; z: number }): Standing => {
  const low = Math.hypot(x - hole.cup.x, z - hole.cup.z) < CUP_ROOM ? Math.max(y, heightAt(hole, hole.cup.x, hole.cup.z)) : y;
  return { key: BALL, foot: square(x, z, HALF_BALL), y0: low, y1: low + BALL_R * 2 };
};

type Depths = (key: string) => number;
const settled = new WeakMap<Stack, { hole: Hole; ball: object; at: Depths }>();

export const depthsFor = (cam: GolfCamera, stack: Stack, hole: Hole, ball: { x: number; y: number; z: number }, moving: readonly Standing[]): Depths => {
  const known = moving.length === 0 ? settled.get(stack) : undefined;
  if (known && known.ball === ball && known.hole === hole) return known.at;
  const order = orderOf(cam, stack, [...moving, ballStanding(hole, ball)]);
  const at = (key: string) => (order.get(key) ?? 0) + 1;
  if (moving.length === 0) settled.set(stack, { hole, ball, at });
  return at;
};

export const ballDepth = (cam: GolfCamera, hole: Hole, scene: GolfScene, ball: { x: number; y: number; z: number }, tick: number): number =>
  depthsFor(cam.drawn, buildGolfScene(cam.drawn, hole, scene).stack, hole, ball, movingSolids(hole, tick))(BALL);

export const isHidden = (cam: GolfCamera, hole: Hole, { x, y, z }: { x: number; y: number; z: number }): boolean => {
  const from = y + BALL_R;
  const under = (area: { x0: number; x1: number; z0: number; z1: number }, top: number) => {
    if (top < from + 0.05) return false;
    const share = (top - from) / (cam.eye[1] - from);
    const [sx, sz] = [x + (cam.eye[0] - x) * share, z + (cam.eye[2] - z) * share];
    return sx > area.x0 && sx < area.x1 && sz > area.z0 && sz < area.z1;
  };
  return hole.slabs.some((slab) => slab.low === slab.high && under(slab, slab.low)) || hole.blocks.some((block) => under(block, block.top)) || hole.gates.some((gate) => under({ ...gate, z0: gate.z1 - MILL_DEEP }, gate.top));
};

export const drawSolid = (cam: GolfCamera, solid: Solid): Piece => pieceOf(cam, solid);
