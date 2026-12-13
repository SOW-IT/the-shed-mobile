#!/usr/bin/env node
// Draws the dark's pictures (docs/plains/plans/caverns.md, "How the dark is drawn"):
//   light-edge.png      the soft edge of every light, from litShare in src/world/plains/caveLight.ts. Run this again if that changes.
//   dark-*.{jpg,png}    flat stand-ins for the test map only: a cave's ground, a stalagmite and a crystal, unlit and lit.
//   field-caverns-1.jpg The Caverns 1's field, a stand-in drawn from its layout in shared/plains.ts: its rock where the
//                       room has blocks, so the two can't disagree. Run this again if the layout changes.
//   glow-worm*.png, glow-sac.png  stand-ins for the glow-worm, beaten, and its spoil, until they are painted.
//   node scripts/plains-cave-art.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PINNED } from "./lib/pinnedBrowser.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "assets/images/plains");
const { runnerImport } = await import("vite");
const { litShare } = (await runnerImport(join(ROOT, "src/world/plains/caveLight.ts"), { configFile: false, logLevel: "silent" })).module;
const { PLAINS } = (await runnerImport(join(ROOT, "shared/plains.ts"), { configFile: false, logLevel: "silent" })).module;
const { PICTURE_SCALE } = (await runnerImport(join(ROOT, "shared/plainsLayout.ts"), { configFile: false, logLevel: "silent" })).module;

const INK = "#2b2740";
const NAVY = "#0d1026";
const STOPS = 40;

const edge = () => {
  const stops = Array.from({ length: STOPS + 1 }, (_, n) => `<stop offset="${n / STOPS}" stop-color="${NAVY}" stop-opacity="${(1 - litShare(n / STOPS)).toFixed(4)}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><defs><radialGradient id="g" cx="0.5" cy="0.5" r="0.5">${stops}</radialGradient></defs><rect width="256" height="256" fill="url(#g)"/></svg>`;
};

const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const field = () => {
  const random = seeded(48);
  const W = 1376;
  const H = 768;
  const path = "M-20 372 C160 340 230 360 320 470 S560 640 760 610 S1010 470 1090 330 S1260 240 1400 246";
  const bands = Array.from({ length: 6 }, (_, n) => `<rect x="0" y="${150 + n * 110}" width="${W}" height="55" fill="#8078a0" opacity="0.5"/>`).join("");
  const cracks = Array.from({ length: 46 }, () => {
    const x = random() * W;
    const y = 160 + random() * 590;
    const a = 14 + random() * 22;
    return `<path d="M${x} ${y} l${a} ${-4 + random() * 8} l${a * 0.5} ${4 + random() * 6}" fill="none" stroke="#5f587c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join("");
  const stones = Array.from({ length: 30 }, () => {
    const x = random() * W;
    const y = 170 + random() * 570;
    const r = 7 + random() * 9;
    return `<ellipse cx="${x}" cy="${y + r * 0.5}" rx="${r * 1.25}" ry="${r * 0.4}" fill="${INK}" opacity="0.25"/><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.68}" fill="#a49cc0" stroke="${INK}" stroke-width="2.5"/><ellipse cx="${x - r * 0.25}" cy="${y - r * 0.22}" rx="${r * 0.42}" ry="${r * 0.22}" fill="#c8c1de"/>`;
  }).join("");
  const wall = `M0 0 H${W} V118 ${Array.from({ length: 17 }, (_, n) => `Q${W - n * 86 - 43} ${118 + (n % 2 ? 26 : 10) + random() * 10} ${W - (n + 1) * 86} ${112 + random() * 14}`).join(" ")} Z`;
  const facets = Array.from({ length: 26 }, () => {
    const x = random() * W;
    const y = 8 + random() * 76;
    return `<path d="M${x} ${y} l26 10 l-8 24 l-28 -6 Z" fill="${random() > 0.5 ? "#5d567a" : "#443e5e"}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#8e86ac"/>${bands}${cracks}<path d="${path}" fill="none" stroke="${INK}" stroke-width="82"/><path d="${path}" fill="none" stroke="#c9bfd6" stroke-width="75"/><path d="${path}" fill="none" stroke="#d8cfe2" stroke-width="44" stroke-dasharray="70 26"/>${stones}<path d="${wall}" fill="#4f486b" stroke="${INK}" stroke-width="4"/>${facets}</svg>`;
};

const stalagmite = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="384"><g stroke="${INK}" stroke-width="7" stroke-linejoin="round"><path d="M28 372 Q52 270 78 196 Q104 280 128 372 Z" fill="#8a82a6"/><path d="M176 372 Q206 250 226 232 Q250 290 276 372 Z" fill="#8a82a6"/><path d="M76 376 Q112 190 148 14 Q188 200 226 376 Z" fill="#a59dbf"/></g><path d="M148 44 Q122 200 100 364 L136 364 Q146 200 148 44 Z" fill="#c6bfda"/><path d="M168 170 l12 70 M176 280 l10 60" stroke="#7d7599" stroke-width="7" stroke-linecap="round"/></svg>`;

const crystal = ({ side, front, shine, ink, rays }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="384">${rays ? `<g stroke="#e9ffff" stroke-width="11" stroke-linecap="round"><path d="M150 46 V14 M88 64 L70 36 M212 64 L230 36 M42 128 L14 112 M258 128 L286 112"/></g>` : ""}<g stroke="${ink}" stroke-width="${rays ? 11 : 7}" stroke-linejoin="round"><path d="M36 360 L48 214 L80 168 L116 214 L122 360 Z" fill="${side}"/><path d="M178 360 L186 236 L222 192 L254 240 L264 360 Z" fill="${side}"/><path d="M84 370 L98 138 L150 72 L202 138 L216 370 Z" fill="${front}"/></g><path d="M112 150 L148 100 L140 356 L98 356 Z" fill="${shine}"/></svg>`;

/** A map of The Caverns from its layout: rock all round, its ground cut out, a path between its gates, daylight at its mouth. */
const caveField = (map) => {
  const spec = PLAINS[map];
  const { art, edges, blocks } = spec.layout;
  const W = Math.round((art.maxX - art.minX) * PICTURE_SCALE.across);
  const H = Math.round((art.maxZ - art.minZ) * PICTURE_SCALE.down);
  const px = (x) => (x - art.minX) * PICTURE_SCALE.across;
  const pz = (z) => (z - art.minZ) * PICTURE_SCALE.down;
  const random = seeded(map.length * 97 + 11);
  const ground = `<rect x="${px(edges.minX)}" y="${pz(edges.minZ) - 18}" width="${px(edges.maxX) - px(edges.minX)}" height="${pz(edges.maxZ) - pz(edges.minZ) + 18}" rx="26" fill="#8e86ac"/>`;
  const sun = spec.cave?.daylight;
  const daylight = sun
    ? `<defs><radialGradient id="sun"><stop offset="0" stop-color="#f3dfa2" stop-opacity="0.95"/><stop offset="0.7" stop-color="#d9c39a" stop-opacity="0.5"/><stop offset="1" stop-color="#8e86ac" stop-opacity="0"/></radialGradient></defs><ellipse cx="${px(sun.x)}" cy="${pz(sun.z)}" rx="${sun.reach * PICTURE_SCALE.across}" ry="${sun.reach * PICTURE_SCALE.down}" fill="url(#sun)"/>`
    : "";
  const cracks = Array.from({ length: 60 }, () => {
    const x = px(edges.minX) + random() * (px(edges.maxX) - px(edges.minX));
    const y = pz(edges.minZ) + random() * (pz(edges.maxZ) - pz(edges.minZ));
    const a = 14 + random() * 22;
    return `<path d="M${x} ${y} l${a} ${-4 + random() * 8} l${a * 0.5} ${4 + random() * 6}" fill="none" stroke="#5f587c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join("");
  const gates = spec.portals.filter((portal) => portal.side === "E" || portal.side === "W");
  const pathZ = gates.length > 0 ? gates[0].z : (edges.minZ + edges.maxZ) / 2;
  const path = `M${px(art.minX)} ${pz(pathZ)} C${px(edges.minX / 2)} ${pz(pathZ) + 22} ${px(edges.maxX / 2)} ${pz(pathZ) - 22} ${px(art.maxX)} ${pz(pathZ)}`;
  const rock = blocks
    .filter((block) => block.shape === "box")
    .map((block) => {
      const left = px(Math.max(block.minX, art.minX - 1));
      const right = px(Math.min(block.maxX, art.maxX + 1));
      const top = pz(Math.max(block.minZ, art.minZ - 1));
      const bottom = pz(Math.min(block.maxZ, art.maxZ + 1));
      const facets = Array.from({ length: Math.round((right - left) / 40) }, () => {
        const x = left + random() * (right - left - 30);
        const y = top + 10 + random() * Math.max(10, bottom - top - 40);
        return `<path d="M${x} ${y} l26 10 l-8 24 l-28 -6 Z" fill="${random() > 0.5 ? "#5d567a" : "#443e5e"}"/>`;
      }).join("");
      return `<rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" rx="18" fill="#4f486b" stroke="${INK}" stroke-width="5"/>${facets}`;
    })
    .join("");
  const stones = Array.from({ length: 34 }, () => {
    const x = px(edges.minX + 0.6) + random() * (px(edges.maxX - 0.6) - px(edges.minX + 0.6));
    const y = pz(edges.minZ + 0.6) + random() * (pz(edges.maxZ - 0.6) - pz(edges.minZ + 0.6));
    const r = 6 + random() * 8;
    return `<ellipse cx="${x}" cy="${y + r * 0.5}" rx="${r * 1.25}" ry="${r * 0.4}" fill="${INK}" opacity="0.25"/><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.68}" fill="#a49cc0" stroke="${INK}" stroke-width="2.5"/>`;
  }).join("");
  const roof = `M0 0 H${W} V${pz(edges.minZ) - 6} ${Array.from({ length: 21 }, (_, n) => `Q${W - n * (W / 21) - W / 42} ${pz(edges.minZ) + (n % 2 ? 18 : 2) + random() * 8} ${W - (n + 1) * (W / 21)} ${pz(edges.minZ) - 10 + random() * 12}`).join(" ")} Z`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#3e3856"/>${ground}${daylight}${cracks}<path d="${path}" fill="none" stroke="${INK}" stroke-width="64"/><path d="${path}" fill="none" stroke="#c9bfd6" stroke-width="57"/><path d="${path}" fill="none" stroke="#d8cfe2" stroke-width="32" stroke-dasharray="60 24"/>${stones}${rock}<path d="${roof}" fill="#4f486b" stroke="${INK}" stroke-width="4"/></svg>`;
  return { svg, width: W, height: H };
};

const worm = (beaten) => {
  const body = [0, 1, 2, 3, 4].map((n) => `<ellipse cx="${70 + n * 30}" cy="${beaten ? 176 : 160 - (n === 2 ? 8 : 0)}" rx="26" ry="${beaten ? 16 : 24}" fill="${n === 4 ? "#7ff0d8" : "#cbbfe0"}" stroke="${INK}" stroke-width="6"/>`).join("");
  const glow = `<circle cx="190" cy="${beaten ? 176 : 160}" r="40" fill="#7ff0d8" opacity="${beaten ? 0.15 : 0.35}"/>`;
  const face = beaten
    ? `<path d="M52 166 l10 10 M62 166 l-10 10 M70 166 l10 10 M80 166 l-10 10" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`
    : `<circle cx="56" cy="150" r="5" fill="${INK}"/><circle cx="74" cy="150" r="5" fill="${INK}"/><path d="M56 166 q9 7 18 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">${glow}${body}${face}</svg>`;
};

const sac = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="139"><circle cx="80" cy="74" r="56" fill="#7ff0d8" opacity="0.3"/><path d="M80 18 C120 40 128 112 80 122 C32 112 40 40 80 18 Z" fill="#7ff0d8" stroke="${INK}" stroke-width="6"/><path d="M68 44 C58 60 58 84 66 98" fill="none" stroke="#e6fffa" stroke-width="9" stroke-linecap="round"/></svg>`;

const PICTURES = [
  { name: "light-edge.png", svg: edge(), width: 256, height: 256 },
  { name: "dark-ground.jpg", svg: field(), width: 1376, height: 768 },
  { name: "dark-stalagmite.png", svg: stalagmite, width: 300, height: 384 },
  { name: "dark-crystal.png", svg: crystal({ side: "#56749a", front: "#6c8db3", shine: "#8fb0d0", ink: INK, rays: false }), width: 300, height: 384 },
  { name: "dark-crystal-lit.png", svg: crystal({ side: "#6fdfee", front: "#9bf3fb", shine: "#f2ffff", ink: "#ffffff", rays: true }), width: 300, height: 384 },
  { name: "field-caverns-1.jpg", ...caveField("caverns1") },
  { name: "glow-worm.png", svg: worm(false), width: 256, height: 256 },
  { name: "glow-worm-dying.png", svg: worm(true), width: 256, height: 256 },
  { name: "glow-sac.png", svg: sac, width: 160, height: 139 },
];

const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  for (const { name, svg, width, height } of PICTURES) {
    const page = await browser.newPage({ ...PINNED, viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`);
    const jpg = name.endsWith(".jpg");
    writeFileSync(join(OUT, name), await page.locator("svg").screenshot(jpg ? { type: "jpeg", quality: 82 } : { omitBackground: true }));
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`Drew ${PICTURES.map((picture) => picture.name).join(", ")} in ${OUT}`);
