#!/usr/bin/env node
// Draws metro-maps.png from layouts.mjs: the four maps from straight above, in the marks of the map layout plan's
// pictures (purple gates, a yellow signpost, a red boss), plus the tracks, drains and levers. Also metro-train-mock.png:
// flat shapes showing a train's warning at a phone's landscape size, not the game's art.
//   node docs/plains/plans/metro/draw.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { METRO, TRACK, walkable } from "./layouts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const INK = "#1d1a2b";
const WALL = "#4a4458";
const FLOOR = "#b9b4a6";
const PATH = "#d8d3c4";
const BALLAST = "#7d7468";
const RAIL = "#3b3631";
const CARRIAGE = "#5a7d6e";
const GATE = "#7a4fd6";
const BOSS = "#d6453d";
const SIGN = "#f2b632";
const DRAIN = "#2f4a57";
const LEVER = "#e07a2f";
const PAPER = "#fffdf5";
const FONT = "-apple-system, 'Helvetica Neue', Arial, sans-serif";
const WIDTH = 1240;
const TODAY_GROUND = 22.8 * 17.3;
const OUT = { W: [-1, 0], E: [1, 0], N: [0, -1], S: [0, 1] };

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const n = (value) => Math.round(value * 10) / 10;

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

const label = (x, y, text, size, anchor, fill, halo = PAPER) =>
  `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-size="${size}" font-weight="700" fill="${fill}" stroke="${halo}" stroke-width="${size * 0.28}" paint-order="stroke" stroke-linejoin="round">${esc(text)}</text>`;

const wrap = (text, chars) => {
  const lines = [""];
  for (const word of text.split(" ")) {
    if ((lines.at(-1) + " " + word).trim().length > chars) lines.push(word);
    else lines[lines.length - 1] = (lines.at(-1) + " " + word).trim();
  }
  return lines;
};

/** A straight run of track: ballast, sleepers every unit, two rails. */
const track = (dir, at, from, to, s) => {
  const parts = [];
  const [x, z, w, d] = dir === "x" ? [from, at, to - from, TRACK] : [at, from, TRACK, to - from];
  parts.push(`<rect x="${x * s}" y="${z * s}" width="${w * s}" height="${d * s}" fill="${BALLAST}"/>`);
  const long = dir === "x" ? w : d;
  for (let i = 0.5; i < long; i += 1) {
    if (dir === "x") parts.push(`<rect x="${(x + i - 0.15) * s}" y="${(z + 0.25) * s}" width="${0.3 * s}" height="${(TRACK - 0.5) * s}" fill="#9a8a72"/>`);
    else parts.push(`<rect x="${(x + 0.25) * s}" y="${(z + i - 0.15) * s}" width="${(TRACK - 0.5) * s}" height="${0.3 * s}" fill="#9a8a72"/>`);
  }
  for (const off of [0.7, TRACK - 0.7]) {
    if (dir === "x") parts.push(`<line x1="${x * s}" y1="${(z + off) * s}" x2="${(x + w) * s}" y2="${(z + off) * s}" stroke="${RAIL}" stroke-width="3"/>`);
    else parts.push(`<line x1="${(x + off) * s}" y1="${z * s}" x2="${(x + off) * s}" y2="${(z + d) * s}" stroke="${RAIL}" stroke-width="3"/>`);
  }
  return parts.join("");
};

/** A signal lamp beside a track's end: green now, red when a train is 2.5 s off. */
const signal = (x, z, s) => `<rect x="${x * s - 0.35 * s}" y="${z * s - 0.7 * s}" width="${0.7 * s}" height="${1.4 * s}" rx="${0.2 * s}" fill="${INK}"/><circle cx="${x * s}" cy="${z * s - 0.3 * s}" r="${0.22 * s}" fill="#e2483d" opacity="0.35"/><circle cx="${x * s}" cy="${z * s + 0.3 * s}" r="${0.22 * s}" fill="#5fd36a"/>`;

const mapSvg = (map, s, id) => {
  const W = map.w * s;
  const D = map.d * s;
  const text = 21;
  const parts = [];
  parts.push(`<clipPath id="${id}"><rect x="0" y="0" width="${W}" height="${D}"/></clipPath>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="${FLOOR}"/>`);
  for (let gx = 2; gx < map.w; gx += 2) parts.push(`<line x1="${gx * s}" y1="0" x2="${gx * s}" y2="${D}" stroke="#aaa597" stroke-width="1"/>`);
  for (let gz = 2; gz < map.d; gz += 2) parts.push(`<line x1="0" y1="${gz * s}" x2="${W}" y2="${gz * s}" stroke="#aaa597" stroke-width="1"/>`);
  for (const path of map.paths) parts.push(`<path d="${curve(path, s)}" fill="none" stroke="${PATH}" stroke-width="${1.5 * s}" stroke-linecap="round" stroke-linejoin="round"/>`);
  parts.push(`<g clip-path="url(#${id})">`);
  for (const t of map.tracks) parts.push(track(t.dir, t.at, t.from, t.to, s));
  if (map.loop) {
    const { x, z, w, d } = map.loop;
    parts.push(track("x", z, x, x + w, s), track("x", z + d - TRACK, x, x + w, s), track("z", x, z, z + d, s), track("z", x + w - TRACK, z, z + d, s));
  }
  for (const spur of map.spurs ?? []) {
    parts.push(track(spur.dir, spur.at, spur.from, spur.to, s));
    const b = spur.buffer;
    parts.push(`<rect x="${(b.x - 0.6) * s}" y="${(b.z - 0.6) * s}" width="${1.2 * s}" height="${1.2 * s}" fill="${BOSS}" stroke="${INK}" stroke-width="2"/>`);
  }
  parts.push(`</g>`);
  for (const t of map.tracks) {
    if (t.dir === "x") parts.push(signal(0.9, t.at - 0.9, s), signal(map.w - 0.9, t.at + TRACK + 0.9, s));
    else parts.push(signal(t.at - 0.9, 0.9, s), signal(t.at + TRACK + 0.9, map.d - 0.9, s));
  }
  for (const b of map.blocks) {
    if (map.carriages) {
      parts.push(`<rect x="${b.x * s}" y="${b.z * s}" width="${b.w * s}" height="${b.d * s}" rx="${0.4 * s}" fill="${CARRIAGE}" stroke="${INK}" stroke-width="2"/>`);
      for (let wx = b.x + 1; wx < b.x + b.w - 0.8; wx += 1.6) parts.push(`<rect x="${wx * s}" y="${(b.z + 0.6) * s}" width="${0.9 * s}" height="${(b.d - 1.2) * s}" rx="3" fill="#cfe3da" opacity="0.7"/>`);
    } else parts.push(`<rect x="${b.x * s}" y="${b.z * s}" width="${b.w * s}" height="${b.d * s}" fill="${WALL}" stroke="${INK}" stroke-width="2"/>`);
  }
  parts.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="none" stroke="${INK}" stroke-width="4"/>`);
  for (const t of map.tracks) {
    // The tunnel mouths the trains come out of and go into.
    if (t.dir === "x") for (const x of [0, W]) parts.push(`<rect x="${x - 0.35 * s}" y="${(t.at - 0.2) * s}" width="${0.7 * s}" height="${(TRACK + 0.4) * s}" fill="${INK}"/>`);
    else for (const y of [0, D]) parts.push(`<rect x="${(t.at - 0.2) * s}" y="${y - 0.35 * s}" width="${(TRACK + 0.4) * s}" height="${0.7 * s}" fill="${INK}"/>`);
  }
  for (const g of map.drains) {
    parts.push(`<rect x="${(g.x - 0.6) * s}" y="${(g.z - 0.45) * s}" width="${1.2 * s}" height="${0.9 * s}" rx="3" fill="${DRAIN}" stroke="${INK}" stroke-width="2"/>`);
    for (let i = 1; i < 4; i++) parts.push(`<line x1="${(g.x - 0.6 + i * 0.3) * s}" y1="${(g.z - 0.4) * s}" x2="${(g.x - 0.6 + i * 0.3) * s}" y2="${(g.z + 0.4) * s}" stroke="#8fb3c2" stroke-width="2"/>`);
  }
  for (const l of map.levers ?? []) {
    parts.push(`<circle cx="${l.x * s}" cy="${l.z * s}" r="${0.55 * s}" fill="${LEVER}" stroke="${INK}" stroke-width="2"/><line x1="${l.x * s}" y1="${l.z * s}" x2="${(l.x + 0.5) * s}" y2="${(l.z - 0.9) * s}" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`);
    parts.push(label(l.x * s, (l.z + 1.5) * s, "lever", text, "middle", LEVER));
  }
  if (map.boss) {
    parts.push(`<circle cx="${map.boss.x * s}" cy="${map.boss.z * s}" r="${1.15 * s}" fill="${BOSS}" stroke="#fff" stroke-width="3"/>`);
    parts.push(`<text x="${map.boss.x * s}" y="${map.boss.z * s + 0.42 * s}" text-anchor="middle" font-size="${1.2 * s}" font-weight="800" fill="#fff">B</text>`);
    parts.push(label(map.boss.x * s, (map.boss.z - 1.6) * s, map.boss.name, text, "middle", BOSS));
  }
  const size = 1.3 * s;
  parts.push(`<rect x="${map.signpost.x * s - size / 2}" y="${map.signpost.z * s - size / 2}" width="${size}" height="${size}" rx="${0.2 * s}" fill="${SIGN}" stroke="${INK}" stroke-width="2"/>`);
  parts.push(`<text x="${map.signpost.x * s}" y="${map.signpost.z * s + 0.38 * s}" text-anchor="middle" font-size="${1.05 * s}" font-weight="800" fill="${INK}">!</text>`);
  for (const mark of map.labels ?? []) parts.push(label(mark.x * s, mark.z * s + text * 0.35, mark.text, text, "middle", "#fff", INK));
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
    const name = `to ${gate.to}`;
    if (gate.side === "E") parts.push(label(cx - r - 8, cy + text * 0.35, name, text, "end", GATE));
    else if (gate.side === "S") parts.push(label(cx + r + 8, cy - text * 0.4, name, text, "start", GATE));
    else parts.push(label(cx + r + 8, cy + text * 0.35, name, text, "start", GATE));
  }
  return parts.join("\n");
};

const legend = (x, y, size) => {
  const items = [
    [`<circle cx="0" cy="0" r="${size * 0.55}" fill="${GATE}" stroke="#fff" stroke-width="2"/>`, "gate"],
    [`<rect x="${-size * 0.45}" y="${-size * 0.45}" width="${size * 0.9}" height="${size * 0.9}" rx="3" fill="${SIGN}" stroke="${INK}" stroke-width="2"/>`, "quest signpost"],
    [`<circle cx="0" cy="0" r="${size * 0.55}" fill="${BOSS}" stroke="#fff" stroke-width="2"/>`, "boss"],
    [`<rect x="${-size * 0.6}" y="${-size * 0.4}" width="${size * 1.2}" height="${size * 0.8}" fill="${WALL}" stroke="${INK}" stroke-width="2"/>`, "wall (solid)"],
    [`<rect x="${-size * 0.7}" y="${-size * 0.4}" width="${size * 1.4}" height="${size * 0.8}" rx="4" fill="${CARRIAGE}" stroke="${INK}" stroke-width="2"/>`, "parked carriage (solid)"],
    [`<rect x="${-size * 0.8}" y="${-size * 0.4}" width="${size * 1.6}" height="${size * 0.8}" fill="${BALLAST}"/><line x1="${-size * 0.8}" y1="${-size * 0.18}" x2="${size * 0.8}" y2="${-size * 0.18}" stroke="${RAIL}" stroke-width="2"/><line x1="${-size * 0.8}" y1="${size * 0.18}" x2="${size * 0.8}" y2="${size * 0.18}" stroke="${RAIL}" stroke-width="2"/>`, "track (walkable; trains run here)"],
    [`<rect x="${-size * 0.3}" y="${-size * 0.6}" width="${size * 0.6}" height="${size * 1.2}" rx="3" fill="${INK}"/><circle cx="0" cy="${size * 0.25}" r="${size * 0.18}" fill="#5fd36a"/>`, "signal"],
    [`<rect x="${-size * 0.5}" y="${-size * 0.38}" width="${size}" height="${size * 0.76}" rx="3" fill="${DRAIN}" stroke="${INK}" stroke-width="2"/>`, "drain (an eel's)"],
    [`<circle cx="0" cy="0" r="${size * 0.5}" fill="${LEVER}" stroke="${INK}" stroke-width="2"/>`, "lever"],
    [`<rect x="${-size * 0.45}" y="${-size * 0.45}" width="${size * 0.9}" height="${size * 0.9}" fill="${BOSS}" stroke="${INK}" stroke-width="2"/>`, "buffer stop"],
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

const picture = () => {
  const s = Math.min(32, (WIDTH - 60) / Math.max(...METRO.map((map) => map.w)));
  const out = [];
  let y = 64;
  out.push(`<text x="30" y="${y}" font-size="46" font-weight="800" fill="${INK}">The Metro: four maps, a draft</text>`);
  y += 42;
  for (const line of ["Seen from straight above. Down from The Desert 3 into the first map, then east, map by map,", "to the Runaway Engine at the end of the line. Trains run along every track but the last map's."]) {
    out.push(`<text x="30" y="${y}" font-size="24" fill="${INK}">${esc(line)}</text>`);
    y += 31;
  }
  y += 16;
  const key = legend(30, y, 23);
  out.push(key.svg);
  y = key.bottom + 30;
  METRO.forEach((map, i) => {
    y += 50;
    out.push(`<rect x="0" y="${y - 44}" width="${WIDTH}" height="62" fill="${INK}"/><text x="30" y="${y}" font-size="34" font-weight="800" fill="#fff">${esc(`${map.title}: ${map.nick}`)}</text><text x="${WIDTH - 30}" y="${y}" text-anchor="end" font-size="30" font-weight="700" fill="${SIGN}">${esc(map.levels)}</text>`);
    y += 54;
    out.push(`<text x="30" y="${y}" font-size="26" fill="${INK}">${esc(`${n(map.w)} × ${n(map.d)} units, ${Math.round((walkable(map) / TODAY_GROUND) * 100)}% of the ground The Plains 1 has`)}</text>`);
    y += 24;
    const left = (WIDTH - map.w * s) / 2;
    out.push(`<g transform="translate(${left} ${y})">${mapSvg(map, s, `clip-${i}`)}</g>`);
    y += map.d * s + 44;
    for (const line of wrap(map.plays, 78)) {
      out.push(`<text x="30" y="${y}" font-size="28" fill="${INK}">${esc(line)}</text>`);
      y += 37;
    }
    y += 10;
  });
  const height = Math.ceil(y + 20);
  return { height, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" font-family="${FONT}"><rect width="100%" height="100%" fill="${PAPER}"/>\n${out.join("\n")}\n</svg>` };
};

/** A train's warning on a 667 x 375 phone, drawn at 2x: 58 pixels a unit and the field's 0.62 tilt, as `plainsCamera.ts`. */
const mock = () => {
  const [W, H, k, tilt] = [1334, 750, 116, 0.62];
  const at = (x, z) => [W / 2 + x * k, H / 2 + z * k * tilt];
  const tag = (x, y, text, anchor = "middle") => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="24" font-weight="700" fill="#fff" stroke="#12101f" stroke-width="6" paint-order="stroke" stroke-linejoin="round">${esc(text)}</text>`;
  const [, top] = at(0, -0.9);
  const [, bottom] = at(0, -0.9 + TRACK);
  const body = [`<rect width="${W}" height="${H}" fill="#a9a395"/>`];
  // Back wall with tiles and a lamp, then the north platform's edge.
  body.push(`<rect width="${W}" height="150" fill="#6f6a7d"/>`);
  for (let x = 0; x < W; x += 58) body.push(`<line x1="${x}" y1="0" x2="${x}" y2="150" stroke="#625d70" stroke-width="3"/>`);
  for (const lx of [560, 1080]) body.push(`<rect x="${lx - 8}" y="40" width="16" height="70" fill="#2b2733"/><circle cx="${lx}" cy="40" r="22" fill="#ffe7a1"/><circle cx="${lx}" cy="40" r="60" fill="#ffe7a1" opacity="0.18"/>`);
  for (let x = 0; x < W; x += 36) body.push(`<line x1="${x}" y1="160" x2="${x + 18}" y2="${top - 10}" stroke="#9c9688" stroke-width="2"/>`);
  body.push(`<rect x="0" y="${top - 14}" width="${W}" height="14" fill="#e9c94a"/>`);
  // The track: ballast, sleepers, rails, then the red lane of the coming train over it.
  body.push(`<rect x="0" y="${top}" width="${W}" height="${bottom - top}" fill="#7d7468"/>`);
  for (let x = 10; x < W; x += 52) body.push(`<rect x="${x}" y="${top + 12}" width="22" height="${bottom - top - 24}" fill="#9a8a72"/>`);
  for (const f of [0.28, 0.72]) body.push(`<rect x="0" y="${top + (bottom - top) * f - 4}" width="${W}" height="8" fill="#3b3631"/>`);
  body.push(`<rect x="0" y="${top}" width="${W}" height="${bottom - top}" fill="#e2483d" fill-opacity="0.28" stroke="#ff6a5e" stroke-width="6"/>`);
  body.push(`<rect x="0" y="${bottom}" width="${W}" height="14" fill="#e9c94a"/>`);
  // The train's nose and headlights coming out of the tunnel on the left.
  body.push(`<path d="M-40 ${top - 70} H70 Q120 ${top - 70} 130 ${top} V${bottom - 10} H-40 Z" fill="#3d6b8f" stroke="#12101f" stroke-width="5"/><circle cx="110" cy="${bottom - 40}" r="14" fill="#fff6c8"/><path d="M124 ${bottom - 40} L420 ${bottom - 90} L420 ${bottom + 10} Z" fill="#fff6c8" opacity="0.35"/>`);
  // The signal, red.
  const [sx, sy] = at(-4.6, -1.6);
  body.push(`<rect x="${sx - 16}" y="${sy - 120}" width="32" height="70" rx="10" fill="#12101f"/><circle cx="${sx}" cy="${sy - 101}" r="11" fill="#ff4b3e"/><circle cx="${sx}" cy="${sy - 101}" r="26" fill="#ff4b3e" opacity="0.3"/><circle cx="${sx}" cy="${sy - 69}" r="11" fill="#2d5a33"/><rect x="${sx - 4}" y="${sy - 50}" width="8" height="50" fill="#12101f"/>`);
  // You, on the south platform, and a friend on the track who must step off; a tunnel rat caught in the lane.
  const person = (x, z, colour) => {
    const [cx, cy] = at(x, z);
    return `<ellipse cx="${cx}" cy="${cy}" rx="30" ry="11" fill="#000" opacity="0.3"/><rect x="${cx - 20}" y="${cy - 74}" width="40" height="54" rx="14" fill="${colour}" stroke="#12101f" stroke-width="4"/><circle cx="${cx}" cy="${cy - 96}" r="26" fill="#f6d3ae" stroke="#12101f" stroke-width="4"/>`;
  };
  const rat = (x, z) => {
    const [cx, cy] = at(x, z);
    return `<ellipse cx="${cx}" cy="${cy - 18}" rx="36" ry="20" fill="#7b6f69" stroke="#12101f" stroke-width="4"/><circle cx="${cx + 34}" cy="${cy - 24}" r="14" fill="#7b6f69" stroke="#12101f" stroke-width="4"/><circle cx="${cx + 40}" cy="${cy - 28}" r="3.5" fill="#12101f"/><path d="M${cx - 34} ${cy - 14} q-30 6 -40 -16" fill="none" stroke="#c9a3a0" stroke-width="5" stroke-linecap="round"/>`;
  };
  body.push(rat(2.6, 0.35), rat(4.4, 0.1));
  body.push(person(0, 2.4, "#4f8fd9"), person(-1.8, 0.4, "#d98a4f"));
  const [mx, my] = at(-1.8, 0.4);
  body.push(`<path d="M${mx} ${my + 18} L${mx} ${my + 90}" stroke="#fff" stroke-width="6" stroke-dasharray="10 8"/><path d="M${mx - 12} ${my + 80} L${mx} ${my + 98} L${mx + 12} ${my + 80}" fill="none" stroke="#fff" stroke-width="6"/>`);
  body.push(tag(sx, sy - 134, "the signal turns red"));
  body.push(tag(W / 2 + 120, top + 40, "2.5 s: the lane shows where the train will run"));
  body.push(tag(at(3.5, 0.2)[0], at(3.5, 0.2)[1] + 34, "monsters caught in it take a big hit"));
  body.push(tag(at(0, 2.4)[0] + 60, at(0, 2.4)[1] + 36, "safe on the platform"));
  body.push(tag(mx - 150, my + 70, "step off the track", "middle"));
  body.push(`<rect x="24" y="24" width="300" height="26" rx="13" fill="#12101f" opacity="0.7"/><rect x="28" y="28" width="210" height="18" rx="9" fill="#e2483d"/><rect x="24" y="58" width="300" height="18" rx="9" fill="#12101f" opacity="0.7"/><rect x="28" y="61" width="120" height="12" rx="6" fill="#f2b632"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}">${body.join("\n")}</svg>`;
};

const { height, svg } = picture();
const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  // Sydney and en-AU as everywhere else a page is opened here (scripts/lib/pinnedBrowser.mjs).
  const tab = await browser.newPage({ timezoneId: "Australia/Sydney", locale: "en-AU", viewport: { width: WIDTH, height }, deviceScaleFactor: 1 });
  await tab.setContent(`<!doctype html><html><body style="margin:0">${svg}</body></html>`);
  await tab.locator("svg").screenshot({ path: join(HERE, "metro-maps.png") });
  console.log(`${join(HERE, "metro-maps.png")} (${WIDTH}x${height})`);
  await tab.close();
  const phone = await browser.newPage({ timezoneId: "Australia/Sydney", locale: "en-AU", viewport: { width: 1334, height: 750 }, deviceScaleFactor: 1 });
  await phone.setContent(`<!doctype html><html><body style="margin:0">${mock()}</body></html>`);
  await phone.locator("svg").screenshot({ path: join(HERE, "metro-train-mock.png") });
  console.log(`${join(HERE, "metro-train-mock.png")} (1334x750)`);
} finally {
  await browser.close();
}
