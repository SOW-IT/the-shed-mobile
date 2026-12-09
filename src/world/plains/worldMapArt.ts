import { PLAINS } from "../../../shared/plains";
import { mapArt as c } from "../palette";
import { HEIGHT, LOCKED_SPOTS, type MapPlace, REGION_TITLE_DROP, REGIONS, regionTitleX, ROADS, SPOTS, WIDTH } from "./worldMapLayout";
import { type Box, regionTitleBox, spotBoxes } from "./worldMapView";

type P = { x: number; y: number };
type Region = (typeof REGIONS)[number];
type Ground = "plains" | "forest" | "beach" | "highlands" | "ruins" | "mountains" | "desert";
type Decor = { at: P; r: number; svg: string };

const SEED = 20261207;
const COAST = 10;
const OUTSIDE = 24;
const KEEP_CLEAR = 3;
const ROAD_CLEAR = 6;
const EDGE_CLEAR = 7;
const TRIES = 40;
const SWELL = 110;

export const random = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const n = (value: number) => String(Math.round(value * 10) / 10);
const pt = (p: P) => `${n(p.x)} ${n(p.y)}`;

const smoothClosed = (points: readonly P[]) => {
  const at = (i: number) => points[(i + points.length) % points.length];
  let d = `M${pt(at(0))}`;
  for (let i = 0; i < points.length; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${pt({ x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 })} ${pt({ x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 })} ${pt(p2)}`;
  }
  return `${d}Z`;
};

const wobble = (from: P, to: P, step: number, amp: number, rand: () => number): P[] => {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const count = Math.max(1, Math.round(length / step));
  const nx = -(to.y - from.y) / (length || 1);
  const ny = (to.x - from.x) / (length || 1);
  const raw = Array.from({ length: count + 1 }, () => rand() * 2 - 1);
  const swells = Math.max(1, Math.round(length / SWELL));
  const phase = rand() * Math.PI * 2;
  const soft = raw.map((v, i) => (i === 0 || i === count ? 0 : (raw[i - 1] + 2 * v + raw[i + 1]) / 4 + Math.sin((i / count) * Math.PI) * Math.sin((i / count) * Math.PI * swells + phase) * 0.9));
  return soft.slice(0, count).map((v, i) => ({ x: from.x + ((to.x - from.x) * i) / count + nx * v * amp, y: from.y + ((to.y - from.y) * i) / count + ny * v * amp }));
};

const outline = (corners: readonly P[], amps: readonly number[], step: number, rand: () => number) =>
  corners.flatMap((corner, i) => (amps[i] > 0 ? wobble(corner, corners[(i + 1) % corners.length], step, amps[i], rand) : [corner]));

const beach = REGIONS.find((region) => region.ground === "beach");
export const BAY = { right: (beach?.from ?? WIDTH) - 4, top: (beach?.top ?? HEIGHT) + 18 };

export const onLand = (p: P, margin = 0) => p.x >= COAST + margin && p.x <= WIDTH - COAST - margin && p.y >= COAST + margin && p.y <= HEIGHT - COAST - margin && !(p.x <= BAY.right + margin && p.y >= BAY.top - margin);

const groundOf = (region: Region): Ground => region.ground ?? "plains";

export const regionAt = (p: P): Region => {
  const inside = REGIONS.filter((region) => p.x >= region.from && p.x <= region.to && p.y >= (region.top ?? 0));
  return inside[inside.length - 1] ?? REGIONS[0];
};

const edgeGap = (p: P, region: Region) => {
  const gaps = [region.from > 0 ? p.x - region.from : Infinity, region.to < WIDTH ? region.to - p.x : Infinity, region.top !== undefined ? p.y - region.top : Infinity];
  for (const later of REGIONS.slice(REGIONS.indexOf(region) + 1)) {
    const top = later.top ?? 0;
    if (p.x >= later.from - EDGE_CLEAR * 2 && p.x <= later.to + EDGE_CLEAR * 2) gaps.push(top - p.y);
  }
  return Math.min(...gaps.filter((gap) => gap > -1e9));
};

const titleOf = (place: MapPlace) => (place === "garden" ? "The Garden" : PLAINS[place].title);

const shift = (box: Box, by: P, grow: number): Box => ({ left: box.left + by.x - grow, right: box.right + by.x + grow, top: box.top + by.y - grow, bottom: box.bottom + by.y + grow });

export const keepOut = (): Box[] => [
  ...(Object.keys(SPOTS) as MapPlace[]).flatMap((place) => {
    const boxes = spotBoxes(1, titleOf(place));
    return [boxes.dot, boxes.badge, boxes.here, ...boxes.labels].map((box) => shift(box, SPOTS[place], KEEP_CLEAR));
  }),
  ...LOCKED_SPOTS.flatMap((spot) => {
    const boxes = spotBoxes(1, spot.title);
    return [boxes.dot, ...boxes.labels].map((box) => shift(box, spot, KEEP_CLEAR));
  }),
  ...REGIONS.map((region) => shift(regionTitleBox(1, region.title), { x: regionTitleX(region), y: (region.top ?? 0) + REGION_TITLE_DROP }, KEEP_CLEAR)),
];

const hits = (box: Box, p: P, r: number) => p.x + r > box.left && p.x - r < box.right && p.y + r > box.top && p.y - r < box.bottom;

type Road = { d: string; points: P[]; shut: boolean };

const roadsOf = (rand: () => number): Road[] =>
  [...ROADS.map(([a, b]) => ({ from: SPOTS[a], to: SPOTS[b], shut: false })), ...LOCKED_SPOTS.map((spot) => ({ from: SPOTS[spot.from], to: { x: spot.x, y: spot.y }, shut: true }))].map(({ from, to, shut }) => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const bend = length * (0.08 + rand() * 0.06) * (rand() < 0.5 ? -1 : 1);
    const nx = -dy / length;
    const ny = dx / length;
    const c1 = { x: from.x + dx / 3 + nx * bend, y: from.y + dy / 3 + ny * bend };
    const c2 = { x: from.x + (2 * dx) / 3 - nx * bend, y: from.y + (2 * dy) / 3 - ny * bend };
    const points = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24;
      const u = 1 - t;
      return { x: u * u * u * from.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * to.x, y: u * u * u * from.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * to.y };
    });
    return { d: `M${pt(from)}C${pt(c1)} ${pt(c2)} ${pt(to)}`, points, shut };
  });

const roadGap = (p: P, roads: readonly Road[]) => Math.min(...roads.flatMap((road) => road.points.map((q) => Math.hypot(p.x - q.x, p.y - q.y))));

const circle = (x: number, y: number, r: number, fill: string, extra = "") => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${extra}/>`;
const blob = (parts: readonly [number, number, number][], fill: string, light: string | null) =>
  parts.map(([x, y, r]) => circle(x, y, r + 0.8, c.ink)).join("") + parts.map(([x, y, r]) => circle(x, y, r, fill)).join("") + (light ? circle(parts[0][0] - parts[0][2] * 0.3, parts[0][1] - parts[0][2] * 0.35, parts[0][2] * 0.45, light) : "");
const shadow = (x: number, y: number, w: number) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(w)}" ry="${n(w * 0.32)}" fill="${c.cloudShade}"/>`;

const tuft = ({ x, y }: P, s: number, light: boolean) =>
  `<path d="M${n(x - 2 * s)} ${n(y)}q${n(0.4 * s)} ${n(-2.6 * s)} ${n(-1.2 * s)} ${n(-4.4 * s)}M${n(x)} ${n(y)}q${n(-0.2 * s)} ${n(-3.4 * s)} ${n(0.4 * s)} ${n(-5.6 * s)}M${n(x + 2 * s)} ${n(y)}q${n(-0.2 * s)} ${n(-2.6 * s)} ${n(1.4 * s)} ${n(-4.2 * s)}" stroke="${light ? c.tuftLight : c.tuft}" stroke-width="${n(0.9 * s)}" fill="none" stroke-linecap="round"/>`;

const flower = ({ x, y }: P, petal: string) => [0, 1, 2, 3, 4].map((i) => circle(x + Math.cos((i * 2 * Math.PI) / 5) * 1.2, y + Math.sin((i * 2 * Math.PI) / 5) * 1.2, 0.9, petal)).join("") + circle(x, y, 0.7, c.flowerHeart);

const bush = ({ x, y }: P, s: number) => shadow(x, y, 6 * s) + blob([[x - 0.5 * s, y - 4.2 * s, 3.6 * s], [x - 3.2 * s, y - 2.4 * s, 3 * s], [x + 2.8 * s, y - 2.4 * s, 3 * s]], c.leaf, c.leafLight);

const roundTree = ({ x, y }: P, s: number) =>
  shadow(x, y, 6 * s) +
  `<rect x="${n(x - 1.2 * s)}" y="${n(y - 7 * s)}" width="${n(2.4 * s)}" height="${n(7 * s)}" fill="${c.trunk}" stroke="${c.ink}" stroke-width="0.8"/>` +
  blob([[x, y - 12.5 * s, 5.2 * s], [x - 3.8 * s, y - 9.6 * s, 3.8 * s], [x + 3.8 * s, y - 9.6 * s, 3.8 * s]], c.leaf, c.leafLight);

const pine = ({ x, y }: P, s: number) => {
  const tri = (base: number, top: number, half: number) => `<path d="M${n(x - half)} ${n(base)}L${n(x)} ${n(top)}L${n(x + half)} ${n(base)}Z" fill="${c.pine}" stroke="${c.ink}" stroke-width="0.9" stroke-linejoin="round"/>`;
  return (
    shadow(x, y, 5 * s) +
    `<rect x="${n(x - 1 * s)}" y="${n(y - 4 * s)}" width="${n(2 * s)}" height="${n(4 * s)}" fill="${c.trunk}" stroke="${c.ink}" stroke-width="0.7"/>` +
    tri(y - 3.5 * s, y - 13 * s, 5.5 * s) +
    tri(y - 8.5 * s, y - 17.5 * s, 4.2 * s) +
    `<path d="M${n(x - 1 * s)} ${n(y - 12 * s)}L${n(x)} ${n(y - 16 * s)}" stroke="${c.pineLight}" stroke-width="${n(1.1 * s)}" stroke-linecap="round"/>`
  );
};

const mushroom = ({ x, y }: P, s: number) =>
  `<rect x="${n(x - 0.9 * s)}" y="${n(y - 3 * s)}" width="${n(1.8 * s)}" height="${n(3 * s)}" fill="${c.stem}" stroke="${c.ink}" stroke-width="0.6"/>` +
  `<path d="M${n(x - 3 * s)} ${n(y - 2.6 * s)}Q${n(x)} ${n(y - 8 * s)} ${n(x + 3 * s)} ${n(y - 2.6 * s)}Z" fill="${c.cap}" stroke="${c.ink}" stroke-width="0.7"/>` +
  circle(x - 0.9 * s, y - 4.2 * s, 0.55 * s, c.capSpot) +
  circle(x + 1.1 * s, y - 3.6 * s, 0.45 * s, c.capSpot);

const palm = ({ x, y }: P, s: number, lean: number) => {
  const top = { x: x + lean * 4 * s, y: y - 15 * s };
  const trunk = `M${n(x)} ${n(y)}Q${n(x + lean * 0.5 * s)} ${n(y - 8 * s)} ${pt(top)}`;
  const leaves = [-150, -110, -70, -30, 10].map((deg) => {
    const a = (deg * Math.PI) / 180;
    const tip = { x: top.x + Math.cos(a) * 8 * s, y: top.y + Math.sin(a) * 5 * s + 3.5 * s };
    const mid = { x: top.x + Math.cos(a) * 4.5 * s, y: top.y + Math.sin(a) * 5 * s - 1.5 * s };
    return `M${pt(top)}Q${pt(mid)} ${pt(tip)}`;
  });
  return (
    shadow(x, y, 4 * s) +
    `<path d="${trunk}" stroke="${c.ink}" stroke-width="${n(2.9 * s)}" fill="none" stroke-linecap="round"/><path d="${trunk}" stroke="${c.palmTrunk}" stroke-width="${n(1.9 * s)}" fill="none" stroke-linecap="round"/>` +
    `<path d="${leaves.join("")}" stroke="${c.ink}" stroke-width="${n(3.3 * s)}" fill="none" stroke-linecap="round"/><path d="${leaves.join("")}" stroke="${c.palmLeaf}" stroke-width="${n(2.2 * s)}" fill="none" stroke-linecap="round"/>` +
    circle(top.x, top.y + 0.8 * s, 1.1 * s, c.trunk)
  );
};

const star = ({ x, y }: P, s: number, rays: number, inner: number, fill: string, turn = 0) => {
  const points = Array.from({ length: rays * 2 }, (_, i) => {
    const a = turn + (i * Math.PI) / rays - Math.PI / 2;
    const r = i % 2 === 0 ? s : s * inner;
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
  });
  return `<path d="M${points.map(pt).join("L")}Z" fill="${fill}" stroke="${c.ink}" stroke-width="0.6" stroke-linejoin="round"/>`;
};

const sand = ({ x, y }: P, rand: () => number) => Array.from({ length: 5 }, () => circle(x + (rand() - 0.5) * 9, y + (rand() - 0.5) * 6, 0.45 + rand() * 0.3, c.sandDot)).join("");

const hill = ({ x, y }: P, s: number) =>
  `<path d="M${n(x - 13 * s)} ${n(y)}Q${n(x - 7 * s)} ${n(y - 12 * s)} ${n(x)} ${n(y - 12.5 * s)}Q${n(x + 8 * s)} ${n(y - 12 * s)} ${n(x + 14 * s)} ${n(y)}Z" fill="${c.hill}" stroke="${c.ink}" stroke-width="0.9" stroke-linejoin="round"/>` +
  `<path d="M${n(x + 1 * s)} ${n(y - 12.4 * s)}Q${n(x + 8 * s)} ${n(y - 11.5 * s)} ${n(x + 13.4 * s)} ${n(y - 0.5 * s)}L${n(x + 4 * s)} ${n(y - 0.5 * s)}Q${n(x + 5 * s)} ${n(y - 7 * s)} ${n(x + 1 * s)} ${n(y - 12.4 * s)}Z" fill="${c.hillShade}"/>` +
  `<path d="M${n(x - 6 * s)} ${n(y - 7 * s)}q${n(2 * s)} ${n(-2.5 * s)} ${n(4.5 * s)} ${n(-3 * s)}" stroke="${c.highlands}" stroke-width="${n(1.1 * s)}" fill="none" stroke-linecap="round"/>`;

const rock = ({ x, y }: P, s: number, rand: () => number) => {
  const points = Array.from({ length: 7 }, (_, i) => {
    const a = Math.PI + (i * Math.PI) / 6;
    const r = (3 + rand() * 1.4) * s;
    return { x: x + Math.cos(a) * r * 1.3, y: y + Math.min(0, Math.sin(a) * r) };
  });
  return shadow(x, y, 4.5 * s) + `<path d="M${points.map(pt).join("L")}Z" fill="${c.rock}" stroke="${c.ink}" stroke-width="0.8" stroke-linejoin="round"/>` + `<path d="M${pt(points[4])}L${pt(points[6])}L${n(x + 1 * s)} ${n(y)}Z" fill="${c.rockShade}"/>`;
};

const column = ({ x, y }: P, s: number, tall: number) =>
  shadow(x, y, 4 * s) +
  `<path d="M${n(x - 2.4 * s)} ${n(y)}L${n(x - 2.4 * s)} ${n(y - tall * s)}L${n(x - 0.8 * s)} ${n(y - (tall + 1.5) * s)}L${n(x + 0.6 * s)} ${n(y - (tall - 0.5) * s)}L${n(x + 2.4 * s)} ${n(y - (tall + 0.8) * s)}L${n(x + 2.4 * s)} ${n(y)}Z" fill="${c.stone}" stroke="${c.ink}" stroke-width="0.8" stroke-linejoin="round"/>` +
  `<path d="M${n(x)} ${n(y - 0.5 * s)}L${n(x)} ${n(y - (tall - 1) * s)}" stroke="${c.rockShade}" stroke-width="0.7"/>` +
  `<rect x="${n(x - 3.2 * s)}" y="${n(y - 1.4 * s)}" width="${n(6.4 * s)}" height="${n(1.4 * s)}" fill="${c.rock}" stroke="${c.ink}" stroke-width="0.7"/>`;

const block = ({ x, y }: P, s: number, turn: number) =>
  `<rect x="${n(x - 3 * s)}" y="${n(y - 2.4 * s)}" width="${n(6 * s)}" height="${n(2.4 * s)}" fill="${c.stone}" stroke="${c.ink}" stroke-width="0.7" transform="rotate(${n(turn)} ${n(x)} ${n(y)})"/>`;

const peak = ({ x, y }: P, s: number) =>
  shadow(x, y, 9 * s) +
  `<path d="M${n(x - 11 * s)} ${n(y)}L${n(x - 1 * s)} ${n(y - 16 * s)}L${n(x + 11 * s)} ${n(y)}Z" fill="${c.peak}" stroke="${c.ink}" stroke-width="0.9" stroke-linejoin="round"/>` +
  `<path d="M${n(x - 1 * s)} ${n(y - 16 * s)}L${n(x + 11 * s)} ${n(y)}L${n(x + 2 * s)} ${n(y)}Z" fill="${c.peakShade}"/>` +
  `<path d="M${n(x - 4.4 * s)} ${n(y - 10.6 * s)}L${n(x - 1 * s)} ${n(y - 16 * s)}L${n(x + 2.6 * s)} ${n(y - 11 * s)}L${n(x + 0.6 * s)} ${n(y - 12.2 * s)}L${n(x - 1.4 * s)} ${n(y - 10.4 * s)}L${n(x - 2.8 * s)} ${n(y - 11.8 * s)}Z" fill="${c.snow}" stroke="${c.ink}" stroke-width="0.7" stroke-linejoin="round"/>`;

const dune = ({ x, y }: P, s: number) =>
  `<path d="M${n(x - 15 * s)} ${n(y)}Q${n(x - 4 * s)} ${n(y - 10 * s)} ${n(x + 2 * s)} ${n(y - 9 * s)}Q${n(x + 9 * s)} ${n(y - 7 * s)} ${n(x + 15 * s)} ${n(y)}Z" fill="${c.dune}" stroke="${c.ink}" stroke-width="0.9" stroke-linejoin="round"/>` +
  `<path d="M${n(x + 2 * s)} ${n(y - 9 * s)}Q${n(x + 9 * s)} ${n(y - 7 * s)} ${n(x + 14.4 * s)} ${n(y - 0.5 * s)}L${n(x + 3 * s)} ${n(y - 0.5 * s)}Q${n(x + 5 * s)} ${n(y - 5 * s)} ${n(x + 2 * s)} ${n(y - 9 * s)}Z" fill="${c.duneShade}"/>`;

const cactus = ({ x, y }: P, s: number, side: number) => {
  const arm = `M${n(x)} ${n(y - 6 * s)}h${n(side * 3.4 * s)}v${n(-4 * s)}`;
  const other = `M${n(x)} ${n(y - 8.5 * s)}h${n(-side * 2.8 * s)}v${n(-3 * s)}`;
  const trunk = `M${n(x)} ${n(y)}V${n(y - 13 * s)}`;
  const strokes = (w: number, colour: string) => `<path d="${trunk}${arm}${other}" stroke="${colour}" stroke-width="${n(w * s)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  return shadow(x, y, 4 * s) + strokes(4.6, c.ink) + strokes(3, c.cactus);
};

const wave = ({ x, y }: P, s: number) => `<path d="M${n(x - 4 * s)} ${n(y)}q${n(2 * s)} ${n(-2.4 * s)} ${n(4 * s)} 0q${n(2 * s)} ${n(-2.4 * s)} ${n(4 * s)} 0" stroke="${c.wave}" stroke-width="1.1" fill="none" stroke-linecap="round" opacity="0.85"/>`;

const cloud = ({ x, y }: P, s: number) => {
  const parts: [number, number, number][] = [[x, y - 2 * s, 4.5 * s], [x - 5 * s, y, 3.4 * s], [x + 5 * s, y, 3.6 * s], [x + 1 * s, y + 1 * s, 3.8 * s]];
  return parts.map(([px, py, r]) => circle(px + 1.5, py + 2, r, c.cloudShade)).join("") + parts.map(([px, py, r]) => circle(px, py, r + 0.7, c.border)).join("") + parts.map(([px, py, r]) => circle(px, py, r, c.cloud)).join("");
};

const compass = ({ x, y }: P, r: number) =>
  circle(x, y, r, c.compass, ` stroke="${c.ink}" stroke-width="1"`) +
  circle(x, y, r * 0.78, "none", ` stroke="${c.ink}" stroke-width="0.5" stroke-dasharray="1.5 1.5"`) +
  star({ x, y }, r * 0.62, 4, 0.28, c.compass, Math.PI / 4) +
  star({ x, y }, r * 0.95, 4, 0.22, c.wave) +
  `<path d="M${n(x)} ${n(y - r * 0.95)}L${n(x + r * 0.21)} ${n(y)}L${n(x - r * 0.21)} ${n(y)}Z" fill="${c.compassNorth}" stroke="${c.ink}" stroke-width="0.6" stroke-linejoin="round"/>` +
  circle(x, y, r * 0.12, c.ink);

const DENSITY: Record<Ground, { kind: string; per10k: number; r: number }[]> = {
  plains: [
    { kind: "bush", per10k: 2.2, r: 6 },
    { kind: "tuft", per10k: 9, r: 3 },
    { kind: "flower", per10k: 3.5, r: 2 },
  ],
  forest: [
    { kind: "tree", per10k: 4.2, r: 7 },
    { kind: "pine", per10k: 4.8, r: 6 },
    { kind: "bush", per10k: 1.6, r: 6 },
    { kind: "mushroom", per10k: 2, r: 3 },
    { kind: "tuft", per10k: 3, r: 3 },
  ],
  beach: [
    { kind: "palm", per10k: 2.6, r: 7 },
    { kind: "sand", per10k: 9, r: 4 },
    { kind: "shell", per10k: 2.4, r: 2.5 },
  ],
  highlands: [
    { kind: "hill", per10k: 3.4, r: 12 },
    { kind: "rock", per10k: 3, r: 5 },
    { kind: "pine", per10k: 1.4, r: 6 },
    { kind: "tuft", per10k: 4, r: 3 },
  ],
  ruins: [
    { kind: "column", per10k: 3.4, r: 5 },
    { kind: "block", per10k: 3.2, r: 4 },
    { kind: "rock", per10k: 2, r: 5 },
  ],
  desert: [
    { kind: "dune", per10k: 3, r: 12 },
    { kind: "cactus", per10k: 2.6, r: 5 },
    { kind: "sand", per10k: 6, r: 4 },
  ],
  mountains: [
    { kind: "peak", per10k: 3.2, r: 12 },
    { kind: "rock", per10k: 2.4, r: 5 },
    { kind: "pine", per10k: 1.2, r: 6 },
  ],
};

const draw = (kind: string, at: P, rand: () => number): string => {
  const s = 0.85 + rand() * 0.35;
  switch (kind) {
    case "bush":
      return bush(at, s);
    case "tuft":
      return tuft(at, s, rand() < 0.4);
    case "flower":
      return flower(at, c.petals[Math.floor(rand() * c.petals.length)]);
    case "tree":
      return roundTree(at, s);
    case "pine":
      return pine(at, s);
    case "mushroom":
      return mushroom(at, s);
    case "palm":
      return palm(at, s, rand() < 0.5 ? -1 : 1);
    case "sand":
      return sand(at, rand);
    case "shell":
      return rand() < 0.5 ? star(at, 2.2 * s, 5, 0.45, c.shell, rand()) : `<path d="M${n(at.x - 2.2)} ${n(at.y)}Q${n(at.x)} ${n(at.y - 4)} ${n(at.x + 2.2)} ${n(at.y)}Z" fill="${c.shell}" stroke="${c.ink}" stroke-width="0.6"/>`;
    case "hill":
      return hill(at, s);
    case "rock":
      return rock(at, s, rand);
    case "peak":
      return peak(at, s);
    case "column":
      return column(at, s, 6 + rand() * 6);
    case "dune":
      return dune(at, s);
    case "cactus":
      return cactus(at, s, rand() < 0.5 ? -1 : 1);
    default:
      return block(at, s, (rand() - 0.5) * 50);
  }
};

const regionPath = (region: Region, rand: () => number) => {
  const shared = (edge: number) => REGIONS.slice(REGIONS.indexOf(region) + 1).some((later) => later.from === edge && (later.top ?? 0) <= (region.top ?? 0));
  const left = region.from <= 0 ? -OUTSIDE : region.from;
  const right = region.to >= WIDTH ? WIDTH + OUTSIDE : shared(region.to) ? region.to + 12 : region.to;
  const top = region.top ?? -OUTSIDE;
  const corners = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: HEIGHT + OUTSIDE }, { x: left, y: HEIGHT + OUTSIDE }];
  const amps = [region.top !== undefined ? 4 : 0, right === region.to ? 5 : 0, 0, left === region.from ? 5 : 0];
  return smoothClosed(outline(corners, amps, 10, rand));
};

export const placeDecor = (rand: () => number, roads: readonly Road[]): Decor[] => {
  const blocked = keepOut();
  const placed: Decor[] = [];
  for (const region of REGIONS) {
    const ground = groundOf(region);
    const top = region.top ?? 0;
    const area = (region.to - region.from) * (HEIGHT - top);
    for (const { kind, per10k, r } of DENSITY[ground]) {
      const want = Math.round((area / 10_000) * per10k);
      let got = 0;
      for (let tries = 0; tries < want * TRIES && got < want; tries++) {
        const at = { x: region.from + rand() * (region.to - region.from), y: top + rand() * (HEIGHT - top) };
        const spread = kind === "tuft" || kind === "flower" || kind === "sand" || kind === "shell" ? 1 : 2;
        if (regionAt(at) !== region || !onLand(at, r + 4) || edgeGap(at, region) < r + EDGE_CLEAR) continue;
        if (roadGap(at, roads) < r + ROAD_CLEAR || blocked.some((box) => hits(box, at, r)) || placed.some((other) => Math.hypot(other.at.x - at.x, other.at.y - at.y) < (other.r + r) * (spread === 1 ? 0.8 : 1.1))) continue;
        placed.push({ at, r, svg: draw(kind, at, rand) });
        got++;
      }
    }
  }
  return placed.sort((a, b) => a.at.y - b.at.y);
};

const seaDecor = (rand: () => number): string => {
  const waves: P[] = [];
  for (let tries = 0; tries < 400 && waves.length < 14; tries++) {
    const at = { x: COAST + rand() * BAY.right, y: BAY.top + 6 + rand() * (HEIGHT - BAY.top - 12) };
    if (onLand(at, -10) || Math.hypot(at.x - COMPASS.x, at.y - COMPASS.y) < 26 || waves.some((w) => Math.hypot(w.x - at.x, w.y - at.y) < 18)) continue;
    waves.push(at);
  }
  const edge: P[] = [];
  for (let x = BAY.right + 30; x < WIDTH - 20; x += 46 + rand() * 30) edge.push({ x, y: HEIGHT - 3.5 });
  return [...waves.map((at) => wave(at, 0.9)), ...edge.map((at) => wave(at, 0.7))].join("");
};

export const COMPASS = { x: COAST + 32, y: (BAY.top + HEIGHT) / 2 + 2, r: 17 };
export const CLOUDS: readonly P[] = [{ x: COAST + 18, y: 14 }, { x: BAY.right - 52, y: HEIGHT - 16 }, { x: WIDTH - 30, y: 10 }];

const gardenPlot = (rand: () => number) => {
  const { x, y } = SPOTS.garden;
  const ring = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * 2 * Math.PI;
    const r = 23 + (rand() - 0.5) * 4;
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.8 };
  });
  const flowers = ring.filter((_, i) => i % 2 === 0).map((p, i) => flower(p, c.petals[i % c.petals.length]));
  return `<path d="${smoothClosed(ring)}" fill="${c.plot}" stroke="${c.hedge}" stroke-width="3.2"/>` + `<path d="${smoothClosed(ring)}" fill="none" stroke="${c.ink}" stroke-width="0.6" stroke-dasharray="2 3"/>` + flowers.join("");
};

export const worldMapSvg = (): string => {
  const rand = random(SEED);
  const coast = smoothClosed(
    outline(
      [{ x: COAST, y: COAST + 2 }, { x: WIDTH - COAST, y: COAST }, { x: WIDTH - COAST, y: HEIGHT - COAST }, { x: BAY.right, y: HEIGHT - COAST }, { x: BAY.right, y: BAY.top }, { x: COAST, y: BAY.top - 6 }],
      [4, 5, 6, 4, 5, 4],
      12,
      rand,
    ),
  );
  const grounds = REGIONS.filter((region) => region.ground).map((region) => ({ region, d: regionPath(region, rand) }));
  const roads = roadsOf(rand);
  const decor = placeDecor(rand, roads);
  const shades: Record<Ground, string> = { plains: c.plainsShade, forest: c.forestShade, beach: c.beachShade, highlands: c.highlandsShade, ruins: c.ruinsShade, mountains: c.mountainsShade, desert: c.desertShade };
  const meadows = Array.from({ length: Math.round(WIDTH / 40) }, () => ({ x: COAST + rand() * (WIDTH - 2 * COAST), y: COAST + rand() * (HEIGHT - 2 * COAST), w: 14 + rand() * 20 }))
    .filter((p) => onLand(p, 12) && edgeGap(p, regionAt(p)) > p.w + 4)
    .map((p) => ({ region: regionAt(p), svg: `<ellipse cx="${n(p.x)}" cy="${n(p.y)}" rx="${n(p.w)}" ry="${n(p.w * 0.45)}" fill="${shades[groundOf(regionAt(p))]}" opacity="0.7"/>` }));
  const meadowsIn = (region: Region) => meadows.filter((meadow) => meadow.region === region).map((meadow) => meadow.svg);
  const fills: Record<Ground, string> = { plains: c.plains, forest: c.forest, beach: c.beach, highlands: c.highlands, ruins: c.ruins, mountains: c.mountains, desert: c.desert };
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">`,
    `<defs><clipPath id="land"><path d="${coast}"/></clipPath></defs>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${c.sea}"/>`,
    `<path d="${coast}" fill="none" stroke="${c.seaDeep}" stroke-width="16" opacity="0.5" transform="translate(0 2)"/>`,
    seaDecor(rand),
    `<path d="${coast}" fill="none" stroke="${c.foam}" stroke-width="7"/>`,
    `<path d="${coast}" fill="${c.plains}"/>`,
    `<g clip-path="url(#land)">`,
    ...meadowsIn(REGIONS[0]),
    ...grounds.flatMap(({ region, d }) => [`<path d="${d}" fill="${fills[groundOf(region)]}" stroke="${c.border}" stroke-width="1.4" stroke-dasharray="5 3" stroke-linecap="round"/>`, ...meadowsIn(region)]),
    gardenPlot(rand),
    ...roads.filter((road) => !road.shut).map((road) => `<path d="${road.d}" fill="none" stroke="${c.roadEdge}" stroke-width="7" stroke-linecap="round"/>`),
    ...roads.filter((road) => !road.shut).map((road) => `<path d="${road.d}" fill="none" stroke="${c.road}" stroke-width="4.6" stroke-linecap="round"/>`),
    ...roads.filter((road) => road.shut).map((road) => `<path d="${road.d}" fill="none" stroke="${c.roadEdge}" stroke-width="3.4" stroke-dasharray="5 5" stroke-linecap="round"/>`),
    ...decor.map((item) => item.svg),
    `</g>`,
    `<path d="${coast}" fill="none" stroke="${c.ink}" stroke-width="1.6" stroke-linejoin="round"/>`,
    compass(COMPASS, COMPASS.r),
    ...CLOUDS.map((at, i) => cloud(at, i === 1 ? 1.1 : 0.9)),
    `</svg>`,
  ].join("\n");
};
