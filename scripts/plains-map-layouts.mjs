#!/usr/bin/env node
// Draws the map layout plan's pictures from layouts.mjs: overview.png (today's map beside all 21 proposed, one scale)
// and one larger picture per area. Top-down and flat, not the game's tilted view.
//   node scripts/plains-map-layouts.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PINNED } from "./lib/pinnedBrowser.mjs";
import { curveShape } from "./lib/curveShape.mjs";
import { isCurvedDrawing, kindsOf, layoutOf, outlineFirst } from "./lib/drawnMap.mjs";
import { AREAS, BLOCK_KINDS, LAYOUTS, LEVELS, ROADS, TODAY, walkable, WORLD, WORLD_TODAY } from "../docs/plains/plans/map-layouts/layouts.mjs";

const HERE = join(dirname(fileURLToPath(import.meta.url)), "../docs/plains/plans/map-layouts");
const INK = "#2b3a2e";
const GATE = "#7a4fd6";
const BOSS = "#d6453d";
const SIGN = "#f2b632";
const FONT = "-apple-system, 'Helvetica Neue', Arial, sans-serif";
const TODAY_AREA = walkable(TODAY);
const { runnerImport } = await import("vite");
const shared = async (file) => (await runnerImport(join(HERE, "../../../..", file), { configFile: false, logLevel: "silent" })).module;
const { drawnLayout } = await shared("shared/plainsLayout.ts");
const { groundShare } = await shared("shared/plainsGround.ts");
const curves = curveShape();
const curvesIn = (map) => {
  if (!isCurvedDrawing(map)) return [];
  const { layout } = layoutOf(map, drawnLayout);
  const kinds = kindsOf(map);
  return outlineFirst(layout.blocks, kinds).flatMap(({ block, kind }) => (curves.isCurve(block) ? [{ block, kind, fromLeft: layout.edges.minX, fromTop: layout.edges.minZ }] : []));
};

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const n = (value) => Math.round(value * 10) / 10;
const areaOf = (map) => AREAS.find((area) => area.id === map.area);

/** A smooth line through the points (Catmull-Rom as cubic Béziers), in pixels. */
const curve = (points, s) => {
  const p = points.map(([x, z]) => [x * s, z * s]);
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)];
    const b = p[i];
    const c = p[i + 1];
    const e = p[Math.min(p.length - 1, i + 2)];
    d += ` C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d;
};

const seeded = (text) => {
  let seed = 0x811c9dc5;
  for (const ch of text) seed = Math.imul(seed ^ ch.charCodeAt(0), 0x01000193);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const toSegment = (p, a, b) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a[0] - t * dx, p.z - a[1] - t * dz);
};
const toBlock = (p, b) => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.z - p.z, 0, p.z - b.z - b.d));

/**
 * Where the plan's trunks could stand, by today's rules (shared/plains.ts, TREE_EDGE_CLEAR): 3 units of open ground to
 * every edge and block, clear of gates, the signpost, the boss and the path, and apart from each other.
 */
const treesOf = (map) => {
  const placed = map.crystals ?? map.trees;
  if (placed) return placed.map(([x, z]) => ({ x, z }));
  const random = seeded(map.id);
  const want = map.id === "outpost" ? 4 : 6;
  const keepOff = [...map.gates, ...(map.signpost ? [map.signpost] : [])];
  const trees = [];
  const curved = curvesIn(map);
  for (let i = 0; i < 600 && trees.length < want; i++) {
    const p = { x: 3 + random() * (map.w - 6), z: 3 + random() * (map.d - 6) };
    if (map.blocks.some((b) => toBlock(p, b) < 3)) continue;
    if (map.ovals.some((o) => ((p.x - o.x) / (o.rx + (o.kind === "snow" ? 0.6 : 3))) ** 2 + ((p.z - o.z) / (o.rz + (o.kind === "snow" ? 0.6 : 3))) ** 2 < 1)) continue;
    if (curved.some(({ block, fromLeft, fromTop }) => curves.inside(block, p.x + fromLeft, p.z + fromTop, 3))) continue;
    if (keepOff.some((spot) => Math.hypot(spot.x - p.x, spot.z - p.z) < 2.4)) continue;
    if (map.boss && Math.hypot(map.boss.x - p.x, map.boss.z - p.z) < 4.5) continue;
    if ((map.labels ?? []).some((label) => Math.hypot(label.x - p.x, label.z - p.z) < 2.4)) continue;
    if (map.paths.some((path) => path.some((at, j) => j > 0 && toSegment(p, path[j - 1], at) < 1.9))) continue;
    if (trees.some((tree) => Math.hypot(tree.x - p.x, tree.z - p.z) < 3.2)) continue;
    trees.push(p);
  }
  return trees;
};

const TREE_FILL = { plains: "#4f9a48", forest: "#2f6b33", beach: "#3f9a5a", highlands: "#3d7d46", ruins: "#4a8050", outpost: "#3d7d46", mountains: "#2f5f4a", desert: "#5a9a4e", terraces: "#e79ab8", caverns: "#7fe3f2", metro: "#c9912f" };

const OUT = { W: [-1, 0], E: [1, 0], N: [0, -1], S: [0, 1] };

/** One map, top-down, `s` pixels a unit, its top left corner at (0, 0). `detail` adds the names of gates and places. */
const mapSvg = (map, s, { detail, ghost }) => {
  const area = areaOf(map);
  const W = map.w * s;
  const D = map.d * s;
  const text = detail ? 21 : 15;
  const parts = [];
  if (isCurvedDrawing(map)) parts.push(`<clipPath id="map-${map.id}"><rect x="0" y="0" width="${W}" height="${D}"/></clipPath>`);
  parts.push(`<rect x="0" y="${-1.1 * s}" width="${W}" height="${1.1 * s}" fill="#cfe9f5"/>`);
  if (map.sea) parts.push(`<rect x="0" y="${D}" width="${W}" height="${1.3 * s}" fill="#6bb7e0"/><path d="M0 ${D + 0.35 * s} H${W}" stroke="#fff" stroke-width="${0.16 * s}" stroke-dasharray="${0.9 * s} ${0.5 * s}" opacity="0.8"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="${area.ground}"/>`);
  for (const path of map.paths) parts.push(`<path d="${curve(path, s)}" fill="none" stroke="rgba(0,0,0,0.28)" stroke-width="${1.75 * s}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const path of map.paths) parts.push(`<path d="${curve(path, s)}" fill="none" stroke="${area.path}" stroke-width="${1.5 * s}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const [x, z, w, d] of map.rails ?? []) parts.push(`<rect x="${n(x * s)}" y="${n(z * s)}" width="${n(w * s)}" height="${n(d * s)}" fill="#6f6558"/>`);
  for (const o of map.ovals.filter((oval) => oval.kind === "snow")) parts.push(`<ellipse cx="${o.x * s}" cy="${o.z * s}" rx="${o.rx * s}" ry="${o.rz * s}" fill="#fff" stroke="#9fb4c2" stroke-width="2" stroke-dasharray="6 5"/>`);
  for (const b of map.blocks) parts.push(`<rect x="${b.x * s}" y="${b.z * s}" width="${b.w * s}" height="${b.d * s}" fill="${BLOCK_KINDS[b.kind].fill}" stroke="${INK}" stroke-width="2"/>`);
  for (const o of map.ovals.filter((oval) => oval.kind !== "snow")) parts.push(`<ellipse cx="${o.x * s}" cy="${o.z * s}" rx="${o.rx * s}" ry="${o.rz * s}" fill="${BLOCK_KINDS[o.kind].fill}" stroke="${INK}" stroke-width="2"/>`);
  for (const { block, kind, fromLeft, fromTop } of curvesIn(map)) parts.push(`<path d="${curves.path(block, (x) => (x - fromLeft) * s, (z) => (z - fromTop) * s, -1)}" fill="${BLOCK_KINDS[kind].fill}" stroke="${INK}" stroke-width="2" clip-path="url(#map-${map.id})"/>`);
  for (const tree of treesOf(map)) parts.push(`<circle cx="${n(tree.x * s)}" cy="${n(tree.z * s)}" r="${0.55 * s}" fill="${TREE_FILL[map.area]}" stroke="${INK}" stroke-width="1.5"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="none" stroke="${INK}" stroke-width="3"/>`);
  parts.push(`<path d="M0 0 H${W}" stroke="#8a5a2b" stroke-width="5" stroke-dasharray="3 9"/>`);
  if (ghost) {
    const gw = TODAY.w * s;
    const gd = TODAY.d * s;
    parts.push(`<rect x="${(W - gw) / 2}" y="${(D - gd) / 2}" width="${gw}" height="${gd}" fill="none" stroke="#000" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="9 7"/>`);
  }
  if (map.boss) {
    parts.push(`<circle cx="${map.boss.x * s}" cy="${map.boss.z * s}" r="${1.15 * s}" fill="${BOSS}" stroke="#fff" stroke-width="3"/>`);
    parts.push(`<text x="${map.boss.x * s}" y="${map.boss.z * s + 0.42 * s}" text-anchor="middle" font-size="${1.2 * s}" font-weight="800" fill="#fff">B</text>`);
    if (detail) parts.push(label(map.boss.x * s, (map.boss.z + 2.1) * s, map.boss.name, text, "middle", BOSS));
  }
  if (map.signpost) {
    const size = 1.3 * s;
    parts.push(`<rect x="${map.signpost.x * s - size / 2}" y="${map.signpost.z * s - size / 2}" width="${size}" height="${size}" rx="${0.2 * s}" fill="${SIGN}" stroke="${INK}" stroke-width="2"/>`);
    parts.push(`<text x="${map.signpost.x * s}" y="${map.signpost.z * s + 0.38 * s}" text-anchor="middle" font-size="${1.05 * s}" font-weight="800" fill="${INK}">!</text>`);
  }
  for (const o of map.ovals) if (detail && o.label) parts.push(label(o.x * s, o.z * s + text * 0.35, o.label, text, "middle", "#fff", INK));
  for (const mark of map.labels ?? []) if (detail) parts.push(label(mark.x * s, mark.z * s + text * 0.35, mark.text, text, "middle", INK));
  for (const gate of map.gates) {
    const [ox, oz] = OUT[gate.side];
    const cx = gate.x * s;
    const cy = gate.z * s;
    const r = 0.95 * s;
    const tip = [cx + ox * r * 0.62, cy + oz * r * 0.62];
    const back = [cx - ox * r * 0.38, cy - oz * r * 0.38];
    const wing = r * 0.5;
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${GATE}" stroke="#fff" stroke-width="3"/>`);
    parts.push(`<path d="M${n(tip[0])} ${n(tip[1])} L${n(back[0] - oz * wing)} ${n(back[1] + ox * wing)} L${n(back[0] + oz * wing)} ${n(back[1] - ox * wing)} Z" fill="#fff"/>`);
    if (!detail) continue;
    const name = `to ${gate.to}`;
    if (gate.side === "W") parts.push(label(cx + r + 8, cy + text * 0.35, name, text, "start", GATE));
    else if (gate.side === "E") parts.push(label(cx - r - 8, cy + text * 0.35, name, text, "end", GATE));
    else if (gate.x > map.w * 0.7) parts.push(label(cx - r - 8, cy + text * 0.35, name, text, "end", GATE));
    else if (gate.side === "N") parts.push(label(Math.max(cx, 4 * s) + r + 8, cy + text * 0.35, name, text, "start", GATE));
    else parts.push(label(cx + r + 8, cy + text * 0.2, name, text, "start", GATE));
  }
  return parts.join("\n");
};

/** Text with a pale halo, so it reads on the ground, a path or a block alike. */
const label = (x, y, text, size, anchor, fill, halo = "#fffdf5") =>
  `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-size="${size}" font-weight="700" fill="${fill}" stroke="${halo}" stroke-width="${size * 0.28}" paint-order="stroke" stroke-linejoin="round">${esc(text)}</text>`;

const wrap = (text, chars) => {
  const lines = [""];
  for (const word of text.split(" ")) {
    if ((lines.at(-1) + " " + word).trim().length > chars) lines.push(word);
    else lines[lines.length - 1] = (lines.at(-1) + " " + word).trim();
  }
  return lines;
};

const sizeLine = (map) => {
  const share = Math.round((isCurvedDrawing(map) ? groundShare(layoutOf(map, drawnLayout).layout) : walkable(map) / TODAY_AREA) * 100);
  return `${n(map.w)} × ${n(map.d)} units, ${share}% of today's ground`;
};

const legend = (x, y, size, kinds, withGhost) => {
  const items = [
    [`<circle cx="0" cy="0" r="${size * 0.55}" fill="${GATE}" stroke="#fff" stroke-width="2"/>`, "gate"],
    [`<rect x="${-size * 0.45}" y="${-size * 0.45}" width="${size * 0.9}" height="${size * 0.9}" rx="3" fill="${SIGN}" stroke="${INK}" stroke-width="2"/>`, "quest signpost"],
    [`<circle cx="0" cy="0" r="${size * 0.55}" fill="${BOSS}" stroke="#fff" stroke-width="2"/>`, "boss"],
    [`<circle cx="0" cy="0" r="${size * 0.4}" fill="#3d7d46" stroke="${INK}" stroke-width="1.5"/>`, "tree (solid)"],
    ...kinds.map((kind) => [
      kind === "snow"
        ? `<ellipse cx="0" cy="0" rx="${size * 0.7}" ry="${size * 0.4}" fill="#fff" stroke="#9fb4c2" stroke-width="2" stroke-dasharray="5 4"/>`
        : `<rect x="${-size * 0.6}" y="${-size * 0.4}" width="${size * 1.2}" height="${size * 0.8}" fill="${BLOCK_KINDS[kind].fill}" stroke="${INK}" stroke-width="2"/>`,
      BLOCK_KINDS[kind].name,
    ]),
    ...(withGhost ? [[`<rect x="${-size * 0.7}" y="${-size * 0.45}" width="${size * 1.4}" height="${size * 0.9}" fill="none" stroke="#000" stroke-opacity="0.5" stroke-width="2" stroke-dasharray="6 5"/>`, "today's size"]] : []),
  ];
  const parts = [];
  let cx = x;
  let cy = y;
  for (const [mark, name] of items) {
    const wide = size * 2.1 + name.length * size * 0.56;
    if (cx + wide > WIDTH - 30) {
      cx = x;
      cy += size * 1.7;
    }
    parts.push(`<g transform="translate(${cx + size * 0.7} ${cy})">${mark}</g><text x="${cx + size * 1.7}" y="${cy + size * 0.35}" font-size="${size}" fill="${INK}">${esc(name)}</text>`);
    cx += wide;
  }
  return { svg: parts.join("\n"), bottom: cy + size };
};

const kindsIn = (maps) => Object.keys(BLOCK_KINDS).filter((kind) => maps.some((map) => [...map.blocks, ...map.ovals, ...(map.curves ?? []), ...(map.outline ? [map.outline] : [])].some((shape) => shape.kind === kind)));

const WIDTH = 1240;
const page = (height, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${Math.ceil(height)}" viewBox="0 0 ${WIDTH} ${Math.ceil(height)}" font-family="${FONT}"><rect width="100%" height="100%" fill="#fffdf5"/>\n${body}\n</svg>`;

const overview = () => {
  const s = 15;
  const out = [];
  let y = 64;
  out.push(`<text x="30" y="${y}" font-size="44" font-weight="800" fill="${INK}">The Plains maps: today and proposed</text>`);
  y += 44;
  out.push(`<text x="30" y="${y}" font-size="24" fill="${INK}">Seen from straight above, all to one scale. The top edge is the fence.</text>`);
  y += 44;
  const key = legend(30, y, 22, kindsIn(LAYOUTS), true);
  out.push(key.svg);
  y = key.bottom + 50;

  out.push(`<rect x="0" y="${y - 36}" width="${WIDTH}" height="54" fill="${INK}"/><text x="30" y="${y}" font-size="30" font-weight="800" fill="#fff">TODAY</text>`);
  y += 56;
  out.push(`<g transform="translate(30 ${y})">${mapSvg(TODAY, s, { detail: false, ghost: false })}</g>`);
  const tx = 30 + TODAY.w * s + 34;
  const lines = ["Every one of the 21 maps is this:", "• the same size, 22.8 × 17.3", "• the same plain rectangle", "• gates in the same three spots", "• the signpost in the same spot", "• 18 of the 21 share this path", "", "Only the picture, the trees and", "the monsters change."];
  lines.forEach((line, i) => out.push(`<text x="${tx}" y="${y + 34 + i * 34}" font-size="${i === 0 ? 28 : 25}" font-weight="${i === 0 ? 800 : 400}" fill="${INK}">${esc(line)}</text>`));
  y += Math.max(TODAY.d * s, lines.length * 34) + 60;

  out.push(`<rect x="0" y="${y - 36}" width="${WIDTH}" height="54" fill="${INK}"/><text x="30" y="${y}" font-size="30" font-weight="800" fill="#fff">PROPOSED</text>`);
  y += 30;
  for (const area of AREAS) {
    const maps = LAYOUTS.filter((map) => map.area === area.id);
    y += 46;
    out.push(`<text x="30" y="${y}" font-size="32" font-weight="800" fill="${INK}">${esc(area.title)}</text>`);
    y += 30;
    wrap(area.line, 86).forEach((line) => {
      out.push(`<text x="30" y="${y}" font-size="23" fill="${INK}">${esc(line)}</text>`);
      y += 29;
    });
    y += 8;
    let x = 30;
    let rowDeep = 0;
    for (const map of maps) {
      const wide = Math.max(map.w * s, 330);
      if (x + wide > WIDTH - 20) {
        x = 30;
        y += rowDeep + 26;
        rowDeep = 0;
      }
      out.push(`<text x="${x}" y="${y + 26}" font-size="25" font-weight="800" fill="${INK}">${esc(map.title)}</text>`);
      out.push(`<text x="${x}" y="${y + 54}" font-size="21" fill="${INK}">${esc(map.nick === map.title ? `${n(map.w)} × ${n(map.d)}` : `${map.nick}, ${n(map.w)} × ${n(map.d)}`)}</text>`);
      out.push(`<g transform="translate(${x} ${y + 68 + 1.1 * s})">${mapSvg(map, s, { detail: false, ghost: true })}</g>`);
      rowDeep = Math.max(rowDeep, 68 + 1.1 * s + map.d * s + (map.sea ? 1.3 * s : 0));
      x += wide + 30;
    }
    y += rowDeep + 20;
  }
  return page(y + 20, out.join("\n"));
};

const areaPage = (area) => {
  const maps = LAYOUTS.filter((map) => map.area === area.id);
  const s = Math.min(32, (WIDTH - 60) / Math.max(...maps.map((map) => map.w)));
  const out = [];
  let y = 64;
  out.push(`<text x="30" y="${y}" font-size="46" font-weight="800" fill="${INK}">${esc(area.title)}: proposed layout${maps.length > 1 ? "s" : ""}</text>`);
  y += 46;
  const key = legend(30, y, 23, kindsIn(maps), false);
  out.push(key.svg);
  y = key.bottom + 30;
  for (const map of maps) {
    y += 50;
    out.push(`<rect x="0" y="${y - 44}" width="${WIDTH}" height="62" fill="${INK}"/><text x="30" y="${y}" font-size="34" font-weight="800" fill="#fff">${esc(map.nick === map.title ? map.title : `${map.title}: ${map.nick}`)}</text>`);
    y += 54;
    out.push(`<text x="30" y="${y}" font-size="26" fill="${INK}">${esc(sizeLine(map))}</text>`);
    y += 22 + 1.1 * s;
    out.push(`<g transform="translate(${(WIDTH - map.w * s) / 2} ${y})">${mapSvg(map, s, { detail: true, ghost: false })}</g>`);
    y += map.d * s + (map.sea ? 1.3 * s : 0) + 44;
    for (const line of wrap(map.plays, 78)) {
      out.push(`<text x="30" y="${y}" font-size="28" fill="${INK}">${esc(line)}</text>`);
      y += 37;
    }
    y += 10;
  }
  return page(y + 20, out.join("\n"));
};

const titleOf = (id) => (id === "garden" ? "The Garden" : LAYOUTS.find((map) => map.id === id).title);
const areaIdOf = (id) => (id === "garden" ? "garden" : LAYOUTS.find((map) => map.id === id).area);
const WORLD_GROUND = { ...Object.fromEntries(AREAS.map((area) => [area.id, area.ground])), garden: "#7fbf6a" };

/**
 * Every gate against the World map: a road must leave each map within 60 degrees of the side its gate is on.
 * Returns what doesn't, as text.
 */
const gatesOffTheMap = () => {
  const wrong = [];
  for (const [a, b] of ROADS) {
    for (const [from, to] of [[a, b], [b, a]]) {
      if (from === "garden") continue;
      const gate = LAYOUTS.find((map) => map.id === from).gates.find((g) => g.to === titleOf(to));
      if (!gate) {
        wrong.push(`${from} has no gate to ${titleOf(to)}`);
        continue;
      }
      const [fx, fy] = WORLD.spots[from];
      const [tx, ty] = WORLD.spots[to];
      const [ox, oz] = OUT[gate.side];
      const along = ((tx - fx) * ox + (ty - fy) * oz) / Math.hypot(tx - fx, ty - fy);
      if (along < 0.5) wrong.push(`${from}'s ${gate.side} gate to ${titleOf(to)} points ${Math.round((Math.acos(along) * 180) / Math.PI)} degrees off`);
    }
  }
  return wrong;
};

/** A world map board, `k` pixels a board unit: sea, one island, a blob of ground per area, roads and spots. */
const worldSvg = (world, k, { names }) => {
  const at = (id) => world.spots[id].map((v) => v * k);
  const ids = Object.keys(world.spots);
  const clip = `board-${world.width}`;
  const out = [`<clipPath id="${clip}"><rect width="${world.width * k}" height="${world.height * k}"/></clipPath><g clip-path="url(#${clip})"><rect width="${world.width * k}" height="${world.height * k}" fill="#a9d8ee"/>`];
  const blob = (members, r, fill) => {
    const parts = members.map((id) => `<circle cx="${at(id)[0]}" cy="${at(id)[1]}" r="${r * k}" fill="${fill}"/>`);
    for (const [a, b] of ROADS) if (members.includes(a) && members.includes(b)) parts.push(`<path d="M${at(a)} L${at(b)}" stroke="${fill}" stroke-width="${r * 1.7 * k}" stroke-linecap="round"/>`);
    return parts.join("");
  };
  out.push(blob(ids, 96, "#ffffff"), blob(ids, 90, "#f1e4bd"));
  for (const area of ["garden", ...AREAS.map((a) => a.id)]) {
    const members = ids.filter((id) => areaIdOf(id) === area);
    out.push(blob(members, 62, "rgba(43,58,46,0.35)"), blob(members, 59, WORLD_GROUND[area]));
  }
  ROADS.forEach(([a, b], i) => {
    const [ax, ay] = at(a);
    const [bx, by] = at(b);
    const bend = (i % 2 ? 1 : -1) * 0.12;
    out.push(`<path d="M${ax} ${ay} Q${(ax + bx) / 2 - (by - ay) * bend} ${(ay + by) / 2 + (bx - ax) * bend} ${bx} ${by}" fill="none" stroke="#8a5a2b" stroke-width="${4 * k}" stroke-dasharray="${9 * k} ${6 * k}" stroke-linecap="round"/>`);
  });
  for (const [x, y] of world.mouths ?? []) out.push(`<path d="M${(x - 9) * k} ${(y + 8) * k} V${y * k} a${9 * k} ${9 * k} 0 0 1 ${18 * k} 0 V${(y + 8) * k} Z" fill="#2b2b33" stroke="#fff" stroke-width="2"/>`);
  for (const room of world.rooms ?? []) {
    out.push(`<rect x="${room.x * k}" y="${room.y * k}" width="${room.w * k}" height="${room.h * k}" rx="${10 * k}" fill="rgba(255,255,255,0.35)" stroke="${INK}" stroke-width="2" stroke-dasharray="10 8"/>`);
    wrap(room.text, Math.floor(room.w / 7.4)).forEach((line, i) => out.push(`<text x="${(room.x + room.w / 2) * k}" y="${(room.y + 24 + i * 19) * k}" text-anchor="middle" font-size="${13.5 * k}" font-style="italic" fill="${INK}">${esc(line)}</text>`));
  }
  for (const id of ids) {
    const [x, y] = at(id);
    const boss = id !== "garden" && LAYOUTS.find((map) => map.id === id).boss;
    out.push(`<circle cx="${x}" cy="${y}" r="${15 * k}" fill="${id === "outpost" ? SIGN : "#fff"}" stroke="${boss ? BOSS : INK}" stroke-width="${(boss ? 4 : 2.5) * k}"/>`);
    const short = id === "garden" ? "G" : id === "outpost" ? "O" : id.slice(-1);
    out.push(`<text x="${x}" y="${y + 5.5 * k}" text-anchor="middle" font-size="${16 * k}" font-weight="800" fill="${INK}">${short}</text>`);
    if (!names) continue;
    out.push(label(x, y + 31 * k, titleOf(id), 13.5 * k, "middle", INK));
    if (LEVELS[id]) out.push(label(x, y + 45 * k, `Lv. ${LEVELS[id]}`, 11.5 * k, "middle", "#4a5a4e"));
  }
  return `${out.join("\n")}</g>`;
};

const worldPage = () => {
  const out = [];
  let y = 64;
  out.push(`<text x="30" y="${y}" font-size="44" font-weight="800" fill="${INK}">The World map: today and proposed</text>`);
  y += 60;
  out.push(`<rect x="0" y="${y - 36}" width="${WIDTH}" height="54" fill="${INK}"/><text x="30" y="${y}" font-size="30" font-weight="800" fill="#fff">TODAY: a strip, 1,230 by 308</text>`);
  y += 34;
  const small = (WIDTH - 60) / WORLD_TODAY.width;
  out.push(`<g transform="translate(30 ${y})">${worldSvg(WORLD_TODAY, small, { names: false })}</g>`);
  y += WORLD_TODAY.height * small + 30;
  out.push(`<text x="30" y="${y}" font-size="24" fill="${INK}">The same 22 places and roads, drawn the new way so only the shape differs. G is the Garden, O the Outpost.</text>`);
  y += 70;
  out.push(`<rect x="0" y="${y - 36}" width="${WIDTH}" height="54" fill="${INK}"/><text x="30" y="${y}" font-size="30" font-weight="800" fill="#fff">PROPOSED: one island, 810 by 765</text>`);
  y += 34;
  const big = (WIDTH - 60) / WORLD.width;
  const phone = { w: 640, h: 300, on: WORLD.spots.highlands2 };
  const px = Math.max(0, Math.min(WORLD.width - phone.w, phone.on[0] - phone.w / 2));
  const py = Math.max(0, Math.min(WORLD.height - phone.h, phone.on[1] - phone.h / 2));
  out.push(`<g transform="translate(30 ${y})">${worldSvg(WORLD, big, { names: true })}
<rect x="${px * big}" y="${py * big}" width="${phone.w * big}" height="${phone.h * big}" rx="18" fill="none" stroke="${GATE}" stroke-width="5" stroke-dasharray="18 10"/>
${label((px + 12) * big, (py + 20) * big, "What a phone shows when the map opens in The Highlands 2", 21, "start", GATE)}</g>`);
  y += WORLD.height * big + 44;
  const notes = [
    "A red ring is a map with a boss. Each road leaves a map on the side its gate is on.",
    "The Beach is on the south coast, the Mountains in the north with the Desert beyond them,",
    "and the road winds from the Garden in the south-west round to the Desert in the north-east.",
    "The two dashed boxes are kept empty and aren't drawn in the app until those areas exist.",
    "The dark arches are where the Caverns' two mouths will open.",
  ];
  for (const line of notes) {
    out.push(`<text x="30" y="${y}" font-size="25" fill="${INK}">${esc(line)}</text>`);
    y += 34;
  }
  return page(y + 10, out.join("\n"));
};

const offTheMap = gatesOffTheMap();
if (offTheMap.length > 0) throw new Error(`Gates that don't agree with the World map:\n${offTheMap.join("\n")}`);

const pictures = [["overview", overview()], ...AREAS.map((area) => [area.id, areaPage(area)]), ["world-map", worldPage()]];

const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  for (const [name, svg] of pictures) {
    const height = Number(/height="(\d+)"/.exec(svg)[1]);
    const tab = await browser.newPage({ ...PINNED, viewport: { width: WIDTH, height }, deviceScaleFactor: 1 });
    await tab.setContent(`<!doctype html><html><body style="margin:0">${svg}</body></html>`);
    await tab.locator("svg").screenshot({ path: join(HERE, `${name}.png`) });
    await tab.close();
    console.log(`${join(HERE, `${name}.png`)} (${WIDTH}x${height})`);
  }
} finally {
  await browser.close();
}
