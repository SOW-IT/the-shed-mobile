import { PLAINS } from "../../../shared/plains";
import { mapArt as c } from "../palette";
import { HEIGHT, ISLAND_RIGHT, isAloft, isUnderground, LOCKED_SPOTS, type MapPlace, METRO_PANEL, regionOf, REGIONS, ROADS, SPOTS, UNDERGROUND, WIDTH } from "./worldMapLayout";
import { type Box, MIN_SCALE, regionTitleBox, spotBoxes } from "./worldMapView";

type P = { x: number; y: number };
type Region = (typeof REGIONS)[number];
type Ground = Region["ground"];
type Decor = { at: P; r: number; tall: number; svg: string };

const SEED = 20261213;
/** How far the island reaches from its nearest spot or road, and the least sea kept between it and the board's edge. */
const COAST = 84;
const TERRACES_COAST = 60;
const SEA_EDGE = 12;
/** The sandy rim all round the coast. */
const RIM = 9;
/** The grid the outlines are traced on. Small enough to keep the bays, large enough that the wobble reads as drawn. */
const CELL = 6;
const KEEP_CLEAR = 3;
const ROAD_CLEAR = 6;
const EDGE_CLEAR = 7;
const TRIES = 40;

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

/** Soft seeded noise, -1 to 1: one of these bends every outline, so a border and the coast it meets bend alike. */
const WAVES = (() => {
  const rand = random(SEED + 1);
  return [150, 92, 58, 34, 23].map((length, i) => {
    const turn = rand() * Math.PI * 2;
    const k = (Math.PI * 2) / length;
    return { kx: Math.cos(turn) * k, ky: Math.sin(turn) * k, phase: rand() * Math.PI * 2, amp: [3.2, 3.4, 2.4, 1.6, 0.9][i] };
  });
})();

/** A spot on the board nudged by the noise, so that what is measured from there comes out wobbly. */
const bent = (p: P): P => {
  let x = p.x;
  let y = p.y;
  const across = p.x - ISLAND_RIGHT;
  for (const { kx, ky, phase, amp } of WAVES) {
    x += amp * Math.sin(kx * across + ky * p.y + phase);
    y += amp * Math.sin(ky * across - kx * p.y + phase * 2);
  }
  return { x, y };
};

const toRoad = (p: P, a: P, b: P) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const along = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - along * dx, p.y - a.y - along * dy);
};

/** The island's areas and roads: The Caverns and The Metro, in their panels, make no land. */
const ISLAND = REGIONS.filter((region) => region.ground !== "caverns" && region.ground !== "metro" && region.ground !== "sky");
const onTerraces = (place: MapPlace) => regionOf(place)?.ground === "terraces";
const overTheSea = (a: MapPlace, b: MapPlace) => a === "terraces4" && b === "mountains2";
const ISLAND_ROADS = ROADS.filter(([a, b]) => !overTheSea(a, b) && [a, b].every((place) => !isUnderground(place) && !isAloft(place)));
const coastOf = (a: MapPlace, b: MapPlace) => (onTerraces(a) || onTerraces(b) ? TERRACES_COAST : COAST);

const ROADS_IN = new Map(ISLAND.map((region) => [region, ROADS.filter(([a, b]) => region.places.includes(a) && region.places.includes(b))]));

/** How far a spot is from a region's own places and the roads between them. */
const reach = (p: P, region: Region) => Math.min(...region.places.map((place) => Math.hypot(p.x - SPOTS[place].x, p.y - SPOTS[place].y)), ...(ROADS_IN.get(region) ?? []).map(([a, b]) => toRoad(p, SPOTS[a], SPOTS[b])));

/** How far out to sea a spot is: below 0 on the island, and more so the further inland. */
const offshore = (p: P) => {
  const q = bent(p);
  const near = Math.min(...ISLAND_ROADS.map(([a, b]) => toRoad(q, SPOTS[a], SPOTS[b]) - coastOf(a, b)), ...LOCKED_SPOTS.map((spot) => toRoad(q, SPOTS[spot.from], spot) - COAST));
  const swing = (q.x - p.x + q.y - p.y) / 2;
  const edge = SEA_EDGE + swing / 2 - Math.min(p.x, p.y, WIDTH - p.x, HEIGHT - p.y);
  // Both limits eased into one, so the coast turns along the board's edge without a corner.
  const ease = 24;
  const mix = Math.max(0, ease - Math.abs(near - edge)) / ease;
  return Math.max(near, edge) + (mix * mix * ease) / 4;
};

export const onLand = (p: P, margin = 0) => offshore(p) <= -margin;

const nearest = (p: P): { region: Region; gap: number } => {
  const q = bent(p);
  const sorted = ISLAND.map((region) => ({ region, far: reach(q, region) })).sort((a, b) => a.far - b.far);
  return { region: sorted[0].region, gap: (sorted[1].far - sorted[0].far) / 2 };
};

export const regionAt = (p: P): Region => nearest(p).region;

/** The outline of everywhere `inside` is at or below 0, traced on a grid: one closed loop for each piece or hole. */
const trace = (inside: (p: P) => number): P[][] => {
  const across = Math.ceil(WIDTH / CELL) + 2;
  const down = Math.ceil(HEIGHT / CELL) + 2;
  const at = (i: number, j: number): P => ({ x: (i - 1) * CELL, y: (j - 1) * CELL });
  const value = Array.from({ length: down + 1 }, (_, j) => Array.from({ length: across + 1 }, (_, i) => (i === 0 || j === 0 || i === across || j === down ? 1 : inside(at(i, j)))));
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
  const next = new Map<string, { to: string; p: P }>();
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const cell = corners.map(([dx, dy]) => ({ i: i + dx, j: j + dy, v: value[j + dy][i + dx] }));
      const crossings = cell.flatMap((a, k) => {
        const b = cell[(k + 1) % 4];
        if (a.v <= 0 === b.v <= 0) return [];
        const [from, to] = [at(a.i, a.j), at(b.i, b.j)];
        const t = a.v / (a.v - b.v);
        return [{ key: [`${a.i},${a.j}`, `${b.i},${b.j}`].sort().join("|"), p: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }, leaves: a.v <= 0 }];
      });
      // Going round a cell, the outline runs from where the ground is left to where it is next entered.
      crossings.forEach((c, k) => {
        if (c.leaves) next.set(c.key, { to: crossings[(k + 1) % crossings.length].key, p: c.p });
      });
    }
  }
  const loops: P[][] = [];
  while (next.size > 0) {
    const loop: P[] = [];
    let key = next.keys().next().value;
    for (let step = key === undefined ? undefined : next.get(key); key !== undefined && step; step = next.get(key)) {
      loop.push(step.p);
      next.delete(key);
      key = step.to;
    }
    loops.push(loop);
  }
  return loops;
};

/** Each point drawn to the middle of itself and its neighbours: the grid's small steps go, the bays stay. */
const eased = (loop: readonly P[]) =>
  loop.map((p, i) => {
    const before = loop[(i + loop.length - 1) % loop.length];
    const after = loop[(i + 1) % loop.length];
    return { x: (before.x + 2 * p.x + after.x) / 4, y: (before.y + 2 * p.y + after.y) / 4 };
  });

/** A traced outline as a smooth path, every other point kept. */
const tracedPath = (inside: (p: P) => number) =>
  trace(inside)
    .filter((loop) => loop.length > 8)
    .map((loop) => smoothClosed(eased(eased(eased(loop))).filter((_, i) => i % 2 === 0)))
    .join("");

/**
 * A region's ground. It runs on under the regions drawn after it, which cover it up to the border they share, so
 * that border is drawn once; and on into the sea, where the coast cuts it off.
 */
const regionPath = (region: Region) => {
  const before = ISLAND.slice(0, ISLAND.indexOf(region));
  return tracedPath((p) => {
    const q = bent(p);
    const mine = reach(q, region);
    return Math.max(mine - COAST - 30, ...before.map((other) => (mine - reach(q, other)) / 2));
  });
};

const titleOf = (place: MapPlace) => (place === "garden" ? "The Garden" : PLAINS[place].title);

const shift = (box: Box, by: P, grow: number): Box => ({ left: box.left + by.x - grow, right: box.right + by.x + grow, top: box.top + by.y - grow, bottom: box.bottom + by.y + grow });

const onBoard = (box: Box, scale: number): Box => ({ left: box.left / scale, right: box.right / scale, top: box.top / scale, bottom: box.bottom / scale });

export const keepOut = (): Box[] => [
  ...(Object.keys(SPOTS) as MapPlace[]).flatMap((place) => {
    const boxes = spotBoxes(1, titleOf(place));
    return [boxes.dot, boxes.badge, boxes.here, ...boxes.labels].map((box) => shift(box, SPOTS[place], KEEP_CLEAR));
  }),
  ...LOCKED_SPOTS.flatMap((spot) => {
    const boxes = spotBoxes(1, spot.title);
    return [boxes.dot, ...boxes.labels].map((box) => shift(box, spot, KEEP_CLEAR));
  }),
  ...REGIONS.flatMap((region) => (region.titleAt ? [shift(regionTitleBox(1, region.title), region.titleAt, KEEP_CLEAR)] : [])),
  // Zoomed far out the name is a plain word with no paper behind it, so nothing drawn may show through it. Its box is
  // in screen points: on the board it is largest at the least zoom.
  ...REGIONS.flatMap((region) => (region.farTitleAt ? [shift(onBoard(regionTitleBox(MIN_SCALE, region.title), MIN_SCALE), region.farTitleAt, KEEP_CLEAR)] : [])),
];

/** Whether something standing at `p`, `r` each way and `tall` high, covers any of a box. */
const hits = (box: Box, p: P, r: number, tall: number) => p.x + r > box.left && p.x - r < box.right && p.y + r > box.top && p.y - Math.max(r, tall) < box.bottom;

type Road = { d: string; points: P[]; shut: boolean };

const roadsOf = (rand: () => number): Road[] => {
  const terracesRand = random(SEED + 2);
  return [...ISLAND_ROADS.map(([a, b]) => ({ from: SPOTS[a], to: SPOTS[b], shut: false, draw: onTerraces(b) ? terracesRand : rand })), ...LOCKED_SPOTS.map((spot) => ({ from: SPOTS[spot.from], to: { x: spot.x, y: spot.y }, shut: true, draw: rand }))].map(({ from, to, shut, draw }) => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const bend = length * (0.08 + draw() * 0.06) * (draw() < 0.5 ? -1 : 1);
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
};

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

const blossomTree = ({ x, y }: P, s: number) =>
  shadow(x, y, 6 * s) +
  `<path d="M${n(x)} ${n(y)}V${n(y - 7 * s)}M${n(x)} ${n(y - 4 * s)}L${n(x - 2.6 * s)} ${n(y - 7.4 * s)}M${n(x)} ${n(y - 4.6 * s)}L${n(x + 2.6 * s)} ${n(y - 7.8 * s)}" stroke="${c.trunk}" stroke-width="${n(1.9 * s)}" fill="none" stroke-linecap="round"/>` +
  blob([[x - 0.4 * s, y - 14 * s, 4.8 * s], [x - 4.6 * s, y - 10.6 * s, 4 * s], [x + 4.6 * s, y - 10.8 * s, 4 * s], [x, y - 9.4 * s, 3.8 * s]], c.blossom, c.blossomLight);

const petalsFallen = ({ x, y }: P, rand: () => number) => Array.from({ length: 5 }, () => circle(x + (rand() - 0.5) * 10, y + (rand() - 0.5) * 6, 0.8 + rand() * 0.4, rand() < 0.5 ? c.blossom : c.blossomLight)).join("");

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

const tent = ({ x, y }: P, s: number) =>
  shadow(x, y, 9 * s) +
  `<path d="M${n(x - 8 * s)} ${n(y)}L${n(x)} ${n(y - 12 * s)}L${n(x + 8 * s)} ${n(y)}Z" fill="${c.canvas}" stroke="${c.ink}" stroke-width="0.9" stroke-linejoin="round"/>` +
  `<path d="M${n(x)} ${n(y - 12 * s)}L${n(x + 8 * s)} ${n(y)}L${n(x + 3 * s)} ${n(y)}Z" fill="${c.canvasShade}"/>` +
  `<path d="M${n(x - 2.6 * s)} ${n(y)}L${n(x)} ${n(y - 7.5 * s)}L${n(x + 2.6 * s)} ${n(y)}Z" fill="${c.trunk}" stroke="${c.ink}" stroke-width="0.7" stroke-linejoin="round"/>`;

const campfire = ({ x, y }: P) =>
  `<path d="M${n(x - 4)} ${n(y)}L${n(x + 4)} ${n(y - 2)}M${n(x - 4)} ${n(y - 2)}L${n(x + 4)} ${n(y)}" stroke="${c.trunk}" stroke-width="1.8" stroke-linecap="round"/>` +
  `<path d="M${n(x - 2.6)} ${n(y - 2)}Q${n(x - 3)} ${n(y - 5)} ${n(x)} ${n(y - 8)}Q${n(x + 3)} ${n(y - 5)} ${n(x + 2.6)} ${n(y - 2)}Z" fill="${c.cap}" stroke="${c.ink}" stroke-width="0.6" stroke-linejoin="round"/>` +
  circle(x, y - 3.3, 1.2, c.flowerHeart);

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
  caverns: [],
  metro: [],
  sky: [],
  garden: [
    { kind: "bush", per10k: 2.4, r: 6 },
    { kind: "flower", per10k: 9, r: 2 },
    { kind: "tuft", per10k: 5, r: 3 },
  ],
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
  outpost: [
    { kind: "tent", per10k: 1.8, r: 8 },
    { kind: "campfire", per10k: 0.5, r: 4 },
    { kind: "rock", per10k: 2, r: 5 },
    { kind: "pine", per10k: 1.6, r: 6 },
    { kind: "tuft", per10k: 4, r: 3 },
  ],
  desert: [
    { kind: "dune", per10k: 3, r: 12 },
    { kind: "cactus", per10k: 3.2, r: 5 },
    { kind: "sand", per10k: 6, r: 4 },
  ],
  terraces: [
    { kind: "blossom", per10k: 5, r: 8 },
    { kind: "petals", per10k: 5, r: 4 },
    { kind: "tuft", per10k: 2.5, r: 3 },
  ],
  mountains: [
    { kind: "peak", per10k: 3.8, r: 12 },
    { kind: "rock", per10k: 2.4, r: 5 },
    { kind: "pine", per10k: 1.2, r: 6 },
  ],
};

/** How high each stands above its foot, so none is put where its top would cover a name. */
const TALL: Partial<Record<string, number>> = { tree: 20, blossom: 21, pine: 19, palm: 19, bush: 9, hill: 14, rock: 5, peak: 18, column: 14, dune: 11, cactus: 15, tent: 15, campfire: 8, tuft: 6, mushroom: 7 };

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
    case "blossom":
      return blossomTree(at, s);
    case "petals":
      return petalsFallen(at, rand);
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
    case "tent":
      return tent(at, s);
    case "campfire":
      return campfire(at);
    case "cactus":
      return cactus(at, s, rand() < 0.5 ? -1 : 1);
    default:
      return block(at, s, (rand() - 0.5) * 50);
  }
};

/** The middle of every grid square of the board that is on the island, by region. */
const landOf = () => {
  const cells = new Map<Region, P[]>(ISLAND.map((region) => [region, []]));
  for (let x = CELL / 2; x < WIDTH; x += CELL) for (let y = CELL / 2; y < HEIGHT; y += CELL) if (onLand({ x, y }, RIM)) cells.get(regionAt({ x, y }))?.push({ x, y });
  return cells;
};

export const placeDecor = (rand: () => number, roads: readonly Road[]): Decor[] => {
  const blocked = keepOut();
  const placed: Decor[] = [];
  for (const [region, cells] of landOf()) {
    const area = cells.length * CELL * CELL;
    for (const { kind, per10k, r } of DENSITY[region.ground]) {
      const want = Math.round((area / 10_000) * per10k);
      const tall = TALL[kind] ?? r;
      let got = 0;
      for (let tries = 0; tries < want * TRIES && got < want; tries++) {
        const cell = cells[Math.floor(rand() * cells.length)];
        const at = { x: cell.x + (rand() - 0.5) * CELL, y: cell.y + (rand() - 0.5) * CELL };
        const spread = kind === "tuft" || kind === "flower" || kind === "sand" || kind === "shell" || kind === "petals" ? 0.8 : 1.1;
        const ground = nearest(at);
        if (ground.region !== region || ground.gap < r + EDGE_CLEAR / 2 || !onLand(at, RIM + r) || !onLand({ x: at.x, y: at.y - tall }, 3)) continue;
        if ([0, 0.5, 1].some((up) => roadGap({ x: at.x, y: at.y - tall * up }, roads) < (up === 0 ? r : r * 0.6) + ROAD_CLEAR)) continue;
        if (blocked.some((box) => hits(box, at, r, tall)) || placed.some((other) => Math.hypot(other.at.x - at.x, other.at.y - at.y) < (other.r + r) * spread)) continue;
        placed.push({ at, r, tall: Math.max(r, tall), svg: draw(kind, at, rand) });
        got++;
      }
    }
  }
  return placed.sort((a, b) => a.at.y - b.at.y);
};

/** In the open sea below the inset, which The Caverns 4 took the compass's old spot for. */
export const COMPASS = { x: 66 + ISLAND_RIGHT, y: 205, r: 30 };
export const CLOUDS: readonly (P & { size: number })[] = [
  { x: 46, y: 176, size: 1.2 },
  { x: 74, y: 690, size: 1.1 },
  { x: 745 + ISLAND_RIGHT, y: 430, size: 1.4 },
  { x: 440 + ISLAND_RIGHT, y: 858, size: 1.2 },
];

/** A bezier from `from` to `to` with set controls, as a road. */
const curve = (from: P, c1: P, c2: P, to: P): Road => {
  const points = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const u = 1 - t;
    return { x: u * u * u * from.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * to.x, y: u * u * u * from.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * to.y };
  });
  return { d: `M${pt(from)}C${pt(c1)} ${pt(c2)} ${pt(to)}`, points, shut: false };
};

/**
 * The ways down, dashed tunnels to the panels: from The Mountains 3's cave mouth to The Caverns 1, from The Desert 2's
 * sinkhole to The Caverns 2, along the north coast, and The Desert 3's stairway to The Metro 1. Bent by set amounts and not by a draw of the
 * island's numbers, so nothing else on the map moves for them.
 */
/** The middle of the gap between The Caverns' panel and The Metro's, where The Desert 2's tunnel climbs. */
const GAP_X = (UNDERGROUND.right + METRO_PANEL.left) / 2;
/** Where The Desert 3's stairway climbs The Metro's panel: east of The Metro 1's name (37 either side), short of its frame. */
const STAIR_X = METRO_PANEL.right - 6;

export const tunnelsOf = (): Road[] => {
  const mountains = SPOTS.mountains3;
  const first = SPOTS.caverns1;
  const desert = SPOTS.desert2;
  const second = SPOTS.caverns2;
  const festival = SPOTS.terraces4;
  const shelf = SPOTS.mountains2;
  // The Desert 3's stairway down to The Metro 1, up into The Metro's panel.
  const sink = SPOTS.desert3;
  const metro = SPOTS.metro1;
  return [
    // Up from below, west of the gap between the panels, where The Desert 2's tunnel climbs (16 Dec 2026).
    curve(mountains, { x: mountains.x - 70, y: mountains.y - 20 }, { x: first.x + 10, y: first.y + 150 }, first),
    // Up the gap between the two panels and along The Caverns' top into The Caverns 2, under no place's name: up through
    // the panel it ran under The Lantern Camp's name, or The Caverns 2's own (Fable on #980). Over The Caverns 1's top, it
    // no longer crosses The Mountains 3's tunnel.
    curve(desert, { x: desert.x - 120, y: desert.y - 30 }, { x: GAP_X, y: UNDERGROUND.bottom + 80 }, { x: GAP_X, y: UNDERGROUND.bottom }),
    curve({ x: GAP_X, y: UNDERGROUND.bottom }, { x: GAP_X, y: 100 }, { x: GAP_X, y: 40 }, { x: GAP_X, y: 12 }),
    curve({ x: GAP_X, y: 12 }, { x: GAP_X - 60, y: 4 }, { x: second.x + 53, y: 4 }, second),
    // Up the east edge of The Metro's panel and in to The Metro 1 from above its name, not through it (Fable on #980).
    curve(sink, { x: sink.x + 50, y: sink.y - 70 }, { x: STAIR_X, y: METRO_PANEL.bottom + 60 }, { x: STAIR_X, y: METRO_PANEL.bottom }),
    curve({ x: STAIR_X, y: METRO_PANEL.bottom }, { x: STAIR_X, y: 80 }, { x: STAIR_X, y: 36 }, metro),
    curve(festival, { x: 230, y: 220 }, { x: 300, y: 470 }, shelf),
  ];
};

const inMetro = (place: MapPlace) => REGIONS.some((region) => region.ground === "metro" && region.places.includes(place));

/** The paths between The Caverns' own maps, inside the inset: set, like the tunnels. */
const caveRoadsOf = (): Road[] =>
  ROADS.filter(([a, b]) => isUnderground(a) && isUnderground(b) && !inMetro(a)).map(([a, b]) => {
    const from = SPOTS[a];
    const to = SPOTS[b];
    const third = { x: (to.x - from.x) / 3, y: (to.y - from.y) / 3 };
    return curve(from, { x: from.x + third.x, y: from.y + third.y - 8 }, { x: from.x + 2 * third.x, y: from.y + 2 * third.y + 8 }, to);
  });

const crystal = ({ x, y }: P, s: number, lean: number) =>
  `<path d="M${n(x - 2.2 * s)} ${n(y)}L${n(x - 1.6 * s + lean)} ${n(y - 6 * s)}L${n(x + lean)} ${n(y - 8.5 * s)}L${n(x + 1.6 * s + lean)} ${n(y - 6 * s)}L${n(x + 2.2 * s)} ${n(y)}Z" fill="${c.crystal}" stroke="${c.ink}" stroke-width="0.8" stroke-linejoin="round"/>`;

/** The Caverns' framed panel: a cave seen in section, rock along its roof and floor, crystals on the floor. */
const underground = () => {
  const { left, top, right, bottom } = UNDERGROUND;
  const w = right - left;
  const roof = Array.from({ length: 9 }, (_, i) => {
    const x = left + 10 + (i * (w - 20)) / 8;
    return `<path d="M${n(x - 8)} ${n(top + 4)}L${n(x)} ${n(top + 13 + (i % 3) * 4)}L${n(x + 8)} ${n(top + 4)}Z" fill="${c.cavernsRock}"/>`;
  });
  const floor = `<path d="M${n(left + 4)} ${n(bottom - 4)}C${n(left + 40)} ${n(bottom - 20)} ${n(left + 80)} ${n(bottom - 8)} ${n(left + w / 2)} ${n(bottom - 16)}C${n(right - 70)} ${n(bottom - 24)} ${n(right - 30)} ${n(bottom - 10)} ${n(right - 4)} ${n(bottom - 14)}L${n(right - 4)} ${n(bottom - 4)}Z" fill="${c.cavernsRock}"/>`;
  return [
    `<rect x="${n(left + 2)}" y="${n(top + 4)}" width="${n(w)}" height="${n(bottom - top)}" rx="12" fill="${c.seaDeep}" opacity="0.8"/>`,
    `<rect x="${n(left)}" y="${n(top)}" width="${n(w)}" height="${n(bottom - top)}" rx="12" fill="${c.caverns}" stroke="${c.ink}" stroke-width="1.6"/>`,
    ...roof,
    floor,
    crystal({ x: left + 30, y: bottom - 14 }, 1.1, -1),
    crystal({ x: left + 42, y: bottom - 12 }, 0.8, 1),
    crystal({ x: right - 26, y: bottom - 14 }, 1, 0.5),
    `<rect x="${n(left + 5)}" y="${n(top + 5)}" width="${n(w - 10)}" height="${n(bottom - top - 10)}" rx="8" fill="none" stroke="${c.canvas}" stroke-width="1" stroke-dasharray="3 3" opacity="0.6"/>`,
  ].join("");
};

/** The Metro's framed panel: a tunnel seen in section, its tiled wall under an arched roof, and the railway its stations sit on. */
const metroPanel = () => {
  const { left, top, right, bottom } = METRO_PANEL;
  const w = right - left;
  const tiles = Array.from({ length: 14 }, (_, i) => `<rect x="${n(left + 12 + i * ((w - 24) / 14))}" y="${n(top + 24)}" width="${n((w - 24) / 14 - 3)}" height="10" rx="2" fill="${c.metroTile}"/>`);
  const arch = `<path d="M${n(left + 6)} ${n(top + 20)}Q${n(left + w / 2)} ${n(top - 8)} ${n(right - 6)} ${n(top + 20)}" fill="none" stroke="${c.metroShade}" stroke-width="6"/>`;
  return [
    `<rect x="${n(left + 2)}" y="${n(top + 4)}" width="${n(w)}" height="${n(bottom - top)}" rx="12" fill="${c.seaDeep}" opacity="0.8"/>`,
    `<rect x="${n(left)}" y="${n(top)}" width="${n(w)}" height="${n(bottom - top)}" rx="12" fill="${c.metro}" stroke="${c.ink}" stroke-width="1.6"/>`,
    arch,
    ...tiles,
    `<rect x="${n(left + 5)}" y="${n(top + 5)}" width="${n(w - 10)}" height="${n(bottom - top - 10)}" rx="8" fill="none" stroke="${c.canvas}" stroke-width="1" stroke-dasharray="3 3" opacity="0.6"/>`,
  ].join("");
};

export const cloudStairOf = (): Road => {
  const [from, to] = [SPOTS.metro3, SPOTS.cloudtop];
  return curve({ x: from.x, y: from.y + 54 }, { x: from.x - 10, y: METRO_PANEL.bottom - 4 }, { x: METRO_PANEL.left + 20, y: METRO_PANEL.bottom - 8 }, { x: to.x + 52, y: to.y - 2 });
};

const CLOUD_PUFFS: readonly (readonly [number, number, number])[] = [[-40, 8, 17], [-22, -12, 21], [4, -20, 23], [28, -9, 20], [42, 9, 16], [20, 20, 19], [-6, 23, 20], [-28, 19, 17], [0, 2, 30]];

const cloudIsland = () => {
  const aloft = REGIONS.filter((region) => region.ground === "sky").flatMap((region) => region.places.map((place) => SPOTS[place]));
  const bridges = aloft.slice(1).flatMap((at, i) => {
    const before = aloft[i];
    return [0.35, 0.65].map((t): [number, number, number] => [before.x + (at.x - before.x) * t, before.y + (at.y - before.y) * t + 6, 22]);
  });
  const puffs = [...aloft.flatMap(({ x, y }) => CLOUD_PUFFS.map(([dx, dz, r]): [number, number, number] => [x + dx, y + dz, r])), ...bridges];
  const drawn = (grow: number, colour: string, dy = 0) => puffs.map(([x, y, r]) => circle(x, y + dy, r + grow, colour)).join("");
  return drawn(1, c.seaDeep, 6) + drawn(1.6, c.ink) + drawn(0, c.skyShade) + drawn(-3, c.sky, -2);
};

/** The railway between The Metro's stations: two rails on sleepers, straight along the panel. */
const railwayOf = () =>
  ROADS.filter(([a, b]) => inMetro(a) && inMetro(b)).map(([a, b]) => {
    const [from, to] = [SPOTS[a], SPOTS[b]].sort((p, q) => p.x - q.x);
    const sleepers = Array.from({ length: Math.floor((to.x - from.x) / 8) }, (_, i) => `<rect x="${n(from.x + 2 + i * 8)}" y="${n(from.y - 5)}" width="3" height="10" fill="${c.sleeper}"/>`);
    return [...sleepers, ...[-2.5, 2.5].map((dy) => `<path d="M${n(from.x)} ${n(from.y + dy)}H${n(to.x)}" stroke="${c.rail}" stroke-width="1.6"/>`)].join("");
  });

const seaDecor = (rand: () => number): string => {
  const waves: P[] = [];
  for (let tries = 0; tries < 4000 && waves.length < 90; tries++) {
    const at = { x: 8 + rand() * (WIDTH - 16), y: 8 + rand() * (HEIGHT - 16) };
    if (onLand(at, -16) || Math.hypot(at.x - COMPASS.x, at.y - COMPASS.y) < COMPASS.r + 12 || waves.some((w) => Math.hypot(w.x - at.x, w.y - at.y) < 30)) continue;
    waves.push(at);
  }
  return waves.map((at) => wave(at, 0.8 + rand() * 0.5)).join("");
};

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
  const coast = tracedPath(offshore);
  const roads = roadsOf(rand);
  const tunnels = tunnelsOf();
  const caveRoads = caveRoadsOf();
  // Placed as before the tunnel, then cleared off it: placing round it would take other draws and move everything.
  const decor = placeDecor(rand, roads).filter((item) => [0, 0.5, 1].every((up) => roadGap({ x: item.at.x, y: item.at.y - item.tall * up }, tunnels) >= item.r + ROAD_CLEAR / 2));
  const fills: Record<Ground, string> = { garden: c.garden, plains: c.plains, forest: c.forest, beach: c.beach, highlands: c.highlands, ruins: c.ruins, outpost: c.outpost, mountains: c.mountains, desert: c.desert, caverns: c.caverns, metro: c.metro, sky: c.sky, terraces: c.terraces };
  const shades: Record<Ground, string> = { garden: c.gardenShade, plains: c.plainsShade, forest: c.forestShade, beach: c.beachShade, highlands: c.highlandsShade, ruins: c.ruinsShade, outpost: c.outpostShade, mountains: c.mountainsShade, desert: c.desertShade, caverns: c.cavernsShade, metro: c.metroShade, sky: c.skyShade, terraces: c.terracesShade };
  const meadows = Array.from({ length: 90 }, () => ({ x: rand() * WIDTH, y: rand() * HEIGHT, w: 14 + rand() * 20 }))
    .map((p) => ({ ...p, ...nearest(p) }))
    .filter((p) => onLand(p, p.w + RIM) && p.gap > p.w)
    .map((p) => `<ellipse cx="${n(p.x)}" cy="${n(p.y)}" rx="${n(p.w)}" ry="${n(p.w * 0.45)}" fill="${shades[p.region.ground]}" opacity="0.7"/>`);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">`,
    `<defs><clipPath id="land"><path d="${coast}"/></clipPath></defs>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${c.sea}"/>`,
    `<path d="${coast}" fill="none" stroke="${c.seaDeep}" stroke-width="22" opacity="0.5" stroke-linejoin="round" transform="translate(0 2)"/>`,
    seaDecor(rand),
    `<path d="${coast}" fill="none" stroke="${c.foam}" stroke-width="8" stroke-linejoin="round"/>`,
    `<g clip-path="url(#land)">`,
    ...ISLAND.map((region) => `<path d="${regionPath(region)}" fill="${fills[region.ground]}" stroke="${c.border}" stroke-width="1.4" stroke-dasharray="5 3" stroke-linecap="round"/>`),
    ...meadows,
    `<path d="${coast}" fill="none" stroke="${c.border}" stroke-width="${RIM * 2 + 1.6}" stroke-linejoin="round"/>`,
    `<path d="${coast}" fill="none" stroke="${c.sand}" stroke-width="${RIM * 2}" stroke-linejoin="round"/>`,
    gardenPlot(rand),
    ...roads.filter((road) => !road.shut).map((road) => `<path d="${road.d}" fill="none" stroke="${c.roadEdge}" stroke-width="7" stroke-linecap="round"/>`),
    ...roads.filter((road) => !road.shut).map((road) => `<path d="${road.d}" fill="none" stroke="${c.road}" stroke-width="4.6" stroke-linecap="round"/>`),
    ...roads.filter((road) => road.shut).map((road) => `<path d="${road.d}" fill="none" stroke="${c.roadEdge}" stroke-width="3.4" stroke-dasharray="5 5" stroke-linecap="round"/>`),
    ...decor.map((item) => item.svg),
    `</g>`,
    `<path d="${coast}" fill="none" stroke="${c.ink}" stroke-width="1.6" stroke-linejoin="round"/>`,
    underground(),
    metroPanel(),
    ...railwayOf(),
    ...caveRoads.map((road) => `<path d="${road.d}" fill="none" stroke="${c.ink}" stroke-width="5.4" stroke-linecap="round" opacity="0.35"/>`),
    ...caveRoads.map((road) => `<path d="${road.d}" fill="none" stroke="${c.tunnel}" stroke-width="3.6" stroke-linecap="round"/>`),
    ...tunnels.map((tunnel) => `<path d="${tunnel.d}" fill="none" stroke="${c.ink}" stroke-width="4.6" stroke-dasharray="2.5 5.5" stroke-linecap="round" opacity="0.35"/>`),
    ...tunnels.map((tunnel) => `<path d="${tunnel.d}" fill="none" stroke="${c.tunnel}" stroke-width="3" stroke-dasharray="2.5 5.5" stroke-linecap="round"/>`),
    `<path d="${cloudStairOf().d}" fill="none" stroke="${c.ink}" stroke-width="7.4" stroke-dasharray="0.1 9" stroke-linecap="round" opacity="0.5"/>`,
    `<path d="${cloudStairOf().d}" fill="none" stroke="${c.cloud}" stroke-width="5.6" stroke-dasharray="0.1 9" stroke-linecap="round"/>`,
    cloudIsland(),
    compass(COMPASS, COMPASS.r),
    ...CLOUDS.map((at) => cloud(at, at.size)),
    `</svg>`,
  ].join("\n");
};
