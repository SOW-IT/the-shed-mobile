#!/usr/bin/env node
// Draws caverns-maps.png from layouts.mjs: the four maps from straight above, in the marks of the map layout plan's
// pictures (purple gates, a yellow signpost, a red boss), plus each crystal and how far its light reaches. Also
// caverns-dark-mock.png: flat shapes showing the dark's layers at a phone's landscape size, not the game's art.
//   node docs/plains/plans/caverns/draw.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CAVERNS, LIGHT, walkable } from "./layouts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const INK = "#1d1a2b";
const ROCK = "#2a2438";
const FLOOR = "#6a6480";
const PATH = "#8d87a3";
const GATE = "#7a4fd6";
const BOSS = "#d6453d";
const SIGN = "#f2b632";
const CRYSTAL = "#7fe9f2";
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

const mapSvg = (map, s, id) => {
  const W = map.w * s;
  const D = map.d * s;
  const text = 21;
  const parts = [];
  parts.push(`<clipPath id="${id}"><rect x="0" y="0" width="${W}" height="${D}"/></clipPath>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="${FLOOR}"/>`);
  for (const path of map.paths) parts.push(`<path d="${curve(path, s)}" fill="none" stroke="${PATH}" stroke-width="${1.5 * s}" stroke-linecap="round" stroke-linejoin="round"/>`);
  parts.push(`<g clip-path="url(#${id})">`);
  if (map.daylight) parts.push(`<circle cx="${map.daylight.x * s}" cy="${map.daylight.z * s}" r="${map.daylight.r * s}" fill="#ffe9a8" fill-opacity="0.5" stroke="#ffe9a8" stroke-width="2" stroke-dasharray="7 6"/>`);
  for (const c of map.crystals) parts.push(`<circle cx="${c.x * s}" cy="${c.z * s}" r="${LIGHT.crystal * s}" fill="${CRYSTAL}" fill-opacity="0.16" stroke="${CRYSTAL}" stroke-opacity="0.9" stroke-width="2" stroke-dasharray="7 6"/>`);
  parts.push(`</g>`);
  for (const b of map.blocks) parts.push(`<rect x="${b.x * s}" y="${b.z * s}" width="${b.w * s}" height="${b.d * s}" fill="${ROCK}" stroke="${INK}" stroke-width="2"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="none" stroke="${INK}" stroke-width="4"/>`);
  for (const c of map.crystals) {
    const r = 0.62 * s;
    parts.push(`<path d="M${c.x * s} ${c.z * s - r * 1.25} L${c.x * s + r * 0.8} ${c.z * s} L${c.x * s} ${c.z * s + r * 1.25} L${c.x * s - r * 0.8} ${c.z * s} Z" fill="${CRYSTAL}" stroke="${INK}" stroke-width="2"/>`);
  }
  if (map.boss) {
    parts.push(`<circle cx="${map.boss.x * s}" cy="${map.boss.z * s}" r="${1.15 * s}" fill="${BOSS}" stroke="#fff" stroke-width="3"/>`);
    parts.push(`<text x="${map.boss.x * s}" y="${map.boss.z * s + 0.42 * s}" text-anchor="middle" font-size="${1.2 * s}" font-weight="800" fill="#fff">B</text>`);
    parts.push(label(map.boss.x * s, (map.boss.z + 2.1) * s, map.boss.name, text, "middle", BOSS));
  }
  const size = 1.3 * s;
  parts.push(`<rect x="${map.signpost.x * s - size / 2}" y="${map.signpost.z * s - size / 2}" width="${size}" height="${size}" rx="${0.2 * s}" fill="${SIGN}" stroke="${INK}" stroke-width="2"/>`);
  parts.push(`<text x="${map.signpost.x * s}" y="${map.signpost.z * s + 0.38 * s}" text-anchor="middle" font-size="${1.05 * s}" font-weight="800" fill="${INK}">!</text>`);
  for (const mark of map.labels ?? []) parts.push(label(mark.x * s, mark.z * s + text * 0.35, mark.text, text, "middle", "#fff", INK));
  if (map.daylight) parts.push(label((map.daylight.x - 2.2) * s, (map.daylight.z + 3) * s, "daylight", text, "middle", "#fff", INK));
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
    else parts.push(label(cx + r + 8, cy + text * (gate.side === "S" ? 0.2 : 0.35), name, text, "start", GATE));
  }
  return parts.join("\n");
};

const legend = (x, y, size) => {
  const items = [
    [`<circle cx="0" cy="0" r="${size * 0.55}" fill="${GATE}" stroke="#fff" stroke-width="2"/>`, "gate"],
    [`<rect x="${-size * 0.45}" y="${-size * 0.45}" width="${size * 0.9}" height="${size * 0.9}" rx="3" fill="${SIGN}" stroke="${INK}" stroke-width="2"/>`, "quest signpost"],
    [`<circle cx="0" cy="0" r="${size * 0.55}" fill="${BOSS}" stroke="#fff" stroke-width="2"/>`, "boss"],
    [`<rect x="${-size * 0.6}" y="${-size * 0.4}" width="${size * 1.2}" height="${size * 0.8}" fill="${ROCK}" stroke="${INK}" stroke-width="2"/>`, "rock (solid)"],
    [`<path d="M0 ${-size * 0.6} L${size * 0.4} 0 L0 ${size * 0.6} L${-size * 0.4} 0 Z" fill="${CRYSTAL}" stroke="${INK}" stroke-width="2"/>`, "crystal"],
    [`<circle cx="0" cy="0" r="${size * 0.55}" fill="${CRYSTAL}" fill-opacity="0.25" stroke="#29b8c4" stroke-width="2" stroke-dasharray="5 4"/>`, "what a lit crystal lights"],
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
  const s = Math.min(32, (WIDTH - 60) / Math.max(...CAVERNS.map((map) => map.w)));
  const out = [];
  let y = 64;
  out.push(`<text x="30" y="${y}" font-size="46" font-weight="800" fill="${INK}">The Caverns: four maps, a draft</text>`);
  y += 42;
  for (const line of ["Seen from straight above. In from The Mountains 3 on the east, west and down to the Crystal Spider,", "and up to The Desert 2 from the second map. All dark until a crystal is hit."]) {
    out.push(`<text x="30" y="${y}" font-size="24" fill="${INK}">${esc(line)}</text>`);
    y += 31;
  }
  y += 16;
  const key = legend(30, y, 23);
  out.push(key.svg);
  y = key.bottom + 30;
  CAVERNS.forEach((map, i) => {
    y += 50;
    out.push(`<rect x="0" y="${y - 44}" width="${WIDTH}" height="62" fill="${INK}"/><text x="30" y="${y}" font-size="34" font-weight="800" fill="#fff">${esc(`${map.title}: ${map.nick}`)}</text><text x="${WIDTH - 30}" y="${y}" text-anchor="end" font-size="30" font-weight="700" fill="${CRYSTAL}">${esc(map.levels)}</text>`);
    y += 54;
    out.push(`<text x="30" y="${y}" font-size="26" fill="${INK}">${esc(`${n(map.w)} × ${n(map.d)} units, ${Math.round((walkable(map) / TODAY_GROUND) * 100)}% of the ground a map has today`)}</text>`);
    y += 24;
    const left = (WIDTH - map.w * s) / 2;
    out.push(`<g transform="translate(${left} ${y})">${mapSvg(map, s, `clip-${i}`)}</g>`);
    if (i === 0) {
      const cx = left + 15 * s;
      const cy = y + 8 * s;
      out.push(`<circle cx="${cx}" cy="${cy}" r="${LIGHT.you * s}" fill="#fff3c4" fill-opacity="0.35" stroke="#fff3c4" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${0.4 * s}" fill="#fff" stroke="${INK}" stroke-width="2"/>`);
      out.push(label(cx, cy - 0.8 * s, "your own light", 21, "middle", "#fff", INK));
    }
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


/** The dark on a 667 x 375 phone, drawn at 2x: 58 pixels a unit and the field's 0.62 tilt, as `plainsCamera.ts`. */
const mock = () => {
  const [W, H, k, tilt] = [1334, 750, 116, 0.62];
  const at = (x, z) => [W / 2 + x * k, H / 2 + z * k * tilt];
  const oval = (x, z, r, fill, extra = "") => {
    const [cx, cy] = at(x, z);
    return `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(r * k)}" ry="${n(r * k * tilt)}" fill="${fill}" ${extra}/>`;
  };
  const floor = (lit) => {
    const [ground, path, crack] = lit ? ["#8f89a8", "#b9b3cc", "#6f6988"] : ["#2b2940", "#38364f", "#222034"];
    const parts = [`<rect width="${W}" height="${H}" fill="${ground}"/>`];
    parts.push(`<path d="M-20 470 C260 430 420 520 667 400 S1050 300 1360 330" fill="none" stroke="${path}" stroke-width="92" stroke-linecap="round"/>`);
    for (let i = 0; i < 46; i++) {
      const x = (i * 211) % W;
      const y = 150 + ((i * 137) % (H - 150));
      parts.push(`<path d="M${x} ${y} l${14 + (i % 5) * 4} ${(i % 3) - 1} l${6} ${5}" fill="none" stroke="${crack}" stroke-width="3" stroke-linecap="round"/>`);
    }
    parts.push(`<path d="M0 0 H${W} V120 C1100 150 1000 96 860 128 S560 150 420 110 S140 150 0 126 Z" fill="${lit ? "#4b4560" : "#17152a"}"/>`);
    return parts.join("");
  };
  const crystal = (x, z, lit) => {
    const [cx, cy] = at(x, z);
    const fill = lit ? "#9af4fb" : "#4a5670";
    const edge = lit ? "#e9feff" : "#232a3d";
    const shard = (dx, h, w) => `<path d="M${cx + dx - w} ${cy} L${cx + dx} ${cy - h} L${cx + dx + w} ${cy} Z" fill="${fill}" stroke="${edge}" stroke-width="4" stroke-linejoin="round"/>`;
    const rays = lit ? [-70, -35, 0, 35, 70].map((deg) => `<path d="M${cx} ${cy - 150} l${Math.sin((deg * Math.PI) / 180) * 46} ${-Math.cos((deg * Math.PI) / 180) * 46}" stroke="#e9feff" stroke-width="5" stroke-linecap="round"/>`).join("") : "";
    return shard(-30, 78, 22) + shard(26, 92, 24) + shard(0, 130, 30) + rays;
  };
  const eyes = (x, z, colour = "#fff7b0", gap = 13, r = 5.5) => {
    const [cx, cy] = at(x, z);
    return `<circle cx="${cx - gap}" cy="${cy - 26}" r="${r}" fill="${colour}"/><circle cx="${cx + gap}" cy="${cy - 26}" r="${r}" fill="${colour}"/>`;
  };
  const blob = (x, z, colour, opacity, w = 34, h = 26) => {
    const [cx, cy] = at(x, z);
    return `<ellipse cx="${cx}" cy="${cy - h}" rx="${w}" ry="${h}" fill="${colour}" opacity="${opacity}" stroke="#12101f" stroke-width="4"/>`;
  };
  const worm = (x, z) => {
    const [cx, cy] = at(x, z);
    return oval(x, z, 0.9, "#d9f58a", 'opacity="0.22"') + `<path d="M${cx - 34} ${cy - 10} q17 -30 34 0 q17 -30 34 0" fill="none" stroke="#7fae5a" stroke-width="20" stroke-linecap="round"/><circle cx="${cx + 36}" cy="${cy - 12}" r="13" fill="#eaff8a"/>`;
  };
  const me = () => {
    const [cx, cy] = at(0, 0.25);
    return `<ellipse cx="${cx}" cy="${cy}" rx="30" ry="11" fill="#000" opacity="0.3"/><rect x="${cx - 20}" y="${cy - 74}" width="40" height="54" rx="14" fill="#4f8fd9" stroke="#12101f" stroke-width="4"/><circle cx="${cx}" cy="${cy - 96}" r="26" fill="#f6d3ae" stroke="#12101f" stroke-width="4"/><path d="M${cx + 24} ${cy - 50} l44 -44" stroke="#dfe6ee" stroke-width="9" stroke-linecap="round"/>`;
  };
  const light = (id, x, z, r) => {
    const [cx, cy] = at(x, z);
    return `<clipPath id="${id}"><ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(r * k)}" ry="${n(r * k * tilt)}"/></clipPath><g clip-path="url(#${id})">${floor(true)}</g>${oval(x, z, r, `url(#${id}-edge)`)}`;
  };
  const edge = (id) => `<radialGradient id="${id}-edge"><stop offset="0.55" stop-color="#17152a" stop-opacity="0"/><stop offset="1" stop-color="#211f36" stop-opacity="0.92"/></radialGradient>`;
  const tag = (x, y, text, anchor = "start") => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="24" font-weight="700" fill="#fff" stroke="#12101f" stroke-width="6" paint-order="stroke" stroke-linejoin="round">${esc(text)}</text>`;
  const body = [
    `<defs>${edge("mine")}${edge("lit")}</defs>`,
    floor(false),
    light("lit", 3.9, -0.9, LIGHT.crystal * 0.62),
    light("mine", 0, 0.25, LIGHT.you * 0.62),
    crystal(3.9, -0.9, true),
    crystal(-4.3, -1.6, false),
    worm(-2.9, 1.9),
    worm(-4.6, 0.4),
    blob(1.5, 0.9, "#8d7a66", 1),
    eyes(1.5, 0.9, "#fff7b0"),
    blob(3.4, 0.5, "#6fb8c9", 1, 40, 24),
    eyes(3.4, 0.5, "#fff"),
    blob(-1.9, -2.1, "#55506e", 0.28),
    eyes(-1.9, -2.1),
    blob(-0.8, 3.1, "#55506e", 0.28),
    eyes(-0.8, 3.1),
    eyes(4.9, 2.5, "#ff5b4d", 9, 4),
    eyes(5.15, 2.42, "#ff5b4d", 22, 3.5),
    me(),
    `<ellipse cx="${at(1.5, 0.9)[0]}" cy="${at(1.5, 0.9)[1]}" rx="${1.1 * k}" ry="${1.1 * k * tilt}" fill="#e2483d" fill-opacity="0.25" stroke="#ff6a5e" stroke-width="5"/>`,
    tag(at(0, 0.25)[0], at(0, 0.25)[1] + 46, "your own light", "middle"),
    tag(at(3.9, -0.9)[0], at(3.9, -0.9)[1] + 40, "a lit crystal lights its chamber", "middle"),
    tag(at(-4.3, -1.6)[0], at(-4.3, -1.6)[1] + 36, "an unlit crystal", "middle"),
    tag(at(-3.7, 1.2)[0], at(-3.7, 1.2)[1] + 86, "glow-worms show anywhere", "middle"),
    tag(at(-1.9, -2.1)[0], at(-1.9, -2.1)[1] + 30, "in the dark: a shape and its eyes", "middle"),
    tag(at(1.5, 0.9)[0] + 16, at(1.5, 0.9)[1] + 96, "a move's red ring is never dimmed", "middle"),
    `<rect x="24" y="24" width="300" height="26" rx="13" fill="#12101f" opacity="0.7"/><rect x="28" y="28" width="210" height="18" rx="9" fill="#e2483d"/><rect x="24" y="58" width="300" height="18" rx="9" fill="#12101f" opacity="0.7"/><rect x="28" y="61" width="120" height="12" rx="6" fill="#f2b632"/>`,
    tag(336, 46, "the HUD stays as it is"),
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}">${body.join("\n")}</svg>`;
};

const { height, svg } = picture();
const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  // Sydney and en-AU as everywhere else a page is opened here (scripts/lib/pinnedBrowser.mjs).
  const tab = await browser.newPage({ timezoneId: "Australia/Sydney", locale: "en-AU", viewport: { width: WIDTH, height }, deviceScaleFactor: 1 });
  await tab.setContent(`<!doctype html><html><body style="margin:0">${svg}</body></html>`);
  await tab.locator("svg").screenshot({ path: join(HERE, "caverns-maps.png") });
  console.log(`${join(HERE, "caverns-maps.png")} (${WIDTH}x${height})`);
  await tab.close();
  const phone = await browser.newPage({ timezoneId: "Australia/Sydney", locale: "en-AU", viewport: { width: 1334, height: 750 }, deviceScaleFactor: 1 });
  await phone.setContent(`<!doctype html><html><body style="margin:0">${mock()}</body></html>`);
  await phone.locator("svg").screenshot({ path: join(HERE, "caverns-dark-mock.png") });
  console.log(`${join(HERE, "caverns-dark-mock.png")} (1334x750)`);
} finally {
  await browser.close();
}
