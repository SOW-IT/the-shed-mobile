#!/usr/bin/env node
// Draws the dark's pictures (docs/plains/plans/caverns.md, "How the dark is drawn"):
//   light-edge.png      the soft edge of every light, from litShare in src/world/plains/caveLight.ts. Run this again if that changes.
//   dark-*.{jpg,png}    flat stand-ins for the test map only: a cave's ground, a stalagmite and a crystal, unlit and lit.
//   field-caverns-*.jpg The Caverns' fields, stand-ins drawn from their layouts in shared/plains.ts: rock where the
//                       room has blocks, so the two can't disagree. Run this again if a layout changes.
//   mole*.png, pale-newt*.png, crystal-crab*.png, boulder-bug*.png and their spoils: stand-ins for The Caverns 2's and
//                       3's monsters until their painted art comes.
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

/**
 * Stand-ins for The Caverns 2's and 3's monsters and spoils until their painted art comes (listed in the PR): flat
 * shapes in the game's outline, facing left, on a 256 square (spoils 160 by 139).
 */
const sprite = (body, w = 256, h = 256) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
const shut = (x, y) => `<path d="M${x - 7} ${y - 7} l14 14 M${x + 7} ${y - 7} l-14 14" stroke-width="5"/>`;
const mole = (beaten) =>
  sprite(
    beaten
      ? `<ellipse cx="128" cy="170" rx="92" ry="58" fill="#6d5a4e"/><ellipse cx="128" cy="160" rx="56" ry="32" fill="#9a8577" stroke="none"/><path d="M62 118 l-14 -40 M86 108 l-4 -42 M170 108 l4 -42 M194 118 l14 -40" stroke="#efe0cf" stroke-width="12"/><circle cx="40" cy="170" r="16" fill="#f08aa4"/>${shut(80, 160)}${shut(108, 152)}`
      : `<ellipse cx="136" cy="150" rx="96" ry="74" fill="#6d5a4e"/><ellipse cx="146" cy="168" rx="58" ry="40" fill="#9a8577" stroke="none"/><path d="M40 206 q-10 26 14 30 q16 -12 30 -2 M86 214 q-6 26 18 26 q14 -12 26 0" fill="#efe0cf"/><circle cx="46" cy="138" r="20" fill="#f08aa4"/><path d="M78 116 q8 -6 16 0" fill="none" stroke-width="6"/>`,
  );
const mound = sprite(`<path d="M24 214 Q60 120 128 108 Q196 120 232 214 Z" fill="#6b5442"/><circle cx="92" cy="170" r="11" fill="#8b735f"/><circle cx="150" cy="150" r="9" fill="#8b735f"/><circle cx="176" cy="190" r="12" fill="#8b735f"/><path d="M70 120 l-10 -16 M188 124 l12 -14" stroke-width="6"/>`);
const newt = (beaten) =>
  sprite(
    beaten
      ? `<path d="M30 190 Q120 150 230 196 Q120 216 30 190 Z" fill="#f2dfe0"/><path d="M42 174 l-14 -12 M42 190 l-18 4" stroke="#e89aac" stroke-width="8"/>${shut(64, 182)}`
      : `<path d="M240 176 Q190 120 120 150 Q60 130 30 160 Q50 196 120 186 Q190 196 240 176 Z" fill="#f2dfe0"/><path d="M48 140 l-18 -18 M46 150 l-24 -6 M52 160 l-22 8" stroke="#e89aac" stroke-width="8"/><path d="M90 186 l-8 26 M160 188 l8 24" stroke-width="8"/><circle cx="58" cy="150" r="7" fill="#dfe6ee"/>`,
  );
const crab = (beaten) =>
  sprite(
    beaten
      ? `<path d="M40 150 Q128 250 216 150 Z" fill="#7fb6d6"/><path d="M70 150 l-14 -40 M110 150 l-6 -46 M150 150 l6 -46 M190 150 l14 -40" stroke-width="9"/>${shut(104, 176)}${shut(152, 176)}`
      : `<path d="M50 176 L72 104 L104 128 L128 84 L154 128 L188 100 L208 176 Z" fill="#9fd4ef"/><path d="M72 104 L104 128 L128 84" fill="none" stroke="#e8f8ff" stroke-width="5"/><path d="M60 176 l-20 34 M96 180 l-8 36 M162 180 l8 36 M198 176 l20 34" stroke-width="8"/><circle cx="30" cy="132" r="26" fill="#7fb6d6"/><circle cx="226" cy="140" r="18" fill="#7fb6d6"/><path d="M104 104 v-30 M150 104 v-30" stroke-width="6"/><circle cx="104" cy="70" r="8" fill="#fff"/><circle cx="150" cy="70" r="8" fill="#fff"/>`,
  );
const bug = (state) =>
  sprite(
    state === "curled"
      ? `<circle cx="128" cy="150" r="92" fill="#8f8577"/><path d="M50 108 Q128 64 206 108 M40 150 Q128 104 216 150 M50 194 Q128 148 206 194" fill="none" stroke-width="6"/>`
      : state === "beaten"
        ? `<path d="M30 140 Q128 250 226 140 Z" fill="#8f8577"/><path d="M60 140 l-10 -30 M96 140 l-4 -34 M160 140 l4 -34 M196 140 l10 -30" stroke-width="8"/>${shut(80, 170)}`
        : `<path d="M22 196 Q34 92 128 84 Q222 92 234 196 Z" fill="#8f8577"/><path d="M72 196 Q76 110 92 92 M128 196 V86 M184 196 Q180 110 164 92" fill="none" stroke-width="6"/><path d="M40 200 l-6 20 M90 200 l-2 22 M166 200 l2 22 M216 200 l6 20" stroke-width="8"/><path d="M30 120 q-20 -30 -10 -50 M40 112 q-6 -36 12 -48" fill="none" stroke-width="5"/>`,
  );
const spoil = (body) => sprite(body, 160, 139);
const SPOILS = {
  "mole-claw": spoil(`<path d="M40 112 Q50 40 120 26 Q86 66 84 116 Z" fill="#efe0cf"/>`),
  "newt-tail": spoil(`<path d="M30 100 Q60 30 120 50 Q140 70 110 90 Q90 70 70 90 Q60 110 30 100 Z" fill="#f2dfe0"/>`),
  "crystal-shard": spoil(`<path d="M60 120 L48 60 L80 14 L112 60 L100 120 Z" fill="#9fd4ef"/><path d="M68 60 L80 26 L84 112" fill="none" stroke="#e8f8ff" stroke-width="5"/>`),
  "bug-plate": spoil(`<path d="M20 100 Q80 20 140 100 Q80 70 20 100 Z" fill="#8f8577"/>`),
};

const PICTURES = [
  { name: "light-edge.png", svg: edge(), width: 256, height: 256 },
  { name: "dark-ground.jpg", svg: field(), width: 1376, height: 768 },
  { name: "dark-stalagmite.png", svg: stalagmite, width: 300, height: 384 },
  { name: "dark-crystal.png", svg: crystal({ side: "#56749a", front: "#6c8db3", shine: "#8fb0d0", ink: INK, rays: false }), width: 300, height: 384 },
  { name: "dark-crystal-lit.png", svg: crystal({ side: "#6fdfee", front: "#9bf3fb", shine: "#f2ffff", ink: "#ffffff", rays: true }), width: 300, height: 384 },
  { name: "field-caverns-1.jpg", ...caveField("caverns1") },
  { name: "field-caverns-2.jpg", ...caveField("caverns2") },
  { name: "field-caverns-3.jpg", ...caveField("caverns3") },
  ...[
    ["mole.png", mole(false)],
    ["mole-dying.png", mole(true)],
    ["mole-mound.png", mound],
    ["pale-newt.png", newt(false)],
    ["pale-newt-dying.png", newt(true)],
    ["crystal-crab.png", crab(false)],
    ["crystal-crab-dying.png", crab(true)],
    ["boulder-bug.png", bug("standing")],
    ["boulder-bug-curled.png", bug("curled")],
    ["boulder-bug-dying.png", bug("beaten")],
  ].map(([name, svg]) => ({ name, svg, width: 256, height: 256 })),
  ...Object.entries(SPOILS).map(([id, svg]) => ({ name: `${id}.png`, svg, width: 160, height: 139 })),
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
