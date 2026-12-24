// A stand-in painted field for a redrawn map, until agy can paint it (Daniel, 14 Dec: "Ship stand-ins now"): drawn
// from the same plan as its guide (`fieldPlan`), so every thicket, tree base, pool and inlet is exactly where the
// room's block is, in the flat banded style of the fields it replaces. Repaint it over the guide with agy
// (docs/plains/art/guides/README.md) and the stand-in goes.
import { fieldPlan, PATH_WIDE, PICTURE_SCALE } from "./plainsFieldGuide.mjs";

const n = (value) => Math.round(value * 10) / 10;

const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

/**
 * Each map's colours, from the field it replaces (docs/plains/art/field-*.jpg): its ground's two bands, its road and
 * the road's edge, its sky and what stands behind the horizon, what lies about on the ground, and its blocks' paint.
 */
export const STAND_IN_LOOKS = {
  forest1: { sky: ["#f3ead2", "#cfe3e4"], far: "pines", ground: ["#7aa577", "#6a956a"], road: "#e0aa63", edge: "#9a6a36", ink: "#2f4030", bits: "forest" },
  forest2: { sky: ["#f3ead2", "#cfe3e4"], far: "pines", ground: ["#76a274", "#668f66"], road: "#dca461", edge: "#966634", ink: "#2f4030", bits: "forest" },
  forest3: { sky: ["#eef0d8", "#c8dfd6"], far: "palms", ground: ["#79a879", "#689768"], road: "#e3b06a", edge: "#9a6a36", ink: "#2f4030", bits: "jungle" },
  beach1: { sky: ["#9fd3ef", "#cfeaf6"], far: "sea", sea: "#5aa6d6", ground: ["#f7e2a6", "#efcf8c"], road: "#c9a477", edge: "#8a6a44", ink: "#3a3a40", bits: "shore" },
  beach2: { sky: ["#f49a86", "#fbc9a0"], far: "sea", sea: "#4f9bc8", ground: ["#f6ab9b", "#e98f80"], road: "#c98176", edge: "#8e4f4a", ink: "#463238", bits: "shore" },
  highlands1: { sky: ["#dbe9f2", "#eef3f2"], far: "hills", hills: ["#8fbf6a", "#6fa457"], ground: ["#a9c867", "#93b558"], road: "#e2b47c", edge: "#9a7047", ink: "#33402f", bits: "heath" },
  highlands2: { sky: ["#dfe6ea", "#eef1ef"], far: "hills", hills: ["#8ea3ad", "#71899a"], ground: ["#a6c965", "#90b456"], road: "#a8a6a0", edge: "#6d6b66", ink: "#33402f", bits: "heath" },
  highlands3: { sky: ["#e3e8ea", "#f0efe8"], far: "peaks", hills: ["#90a1b2", "#71839a"], ground: ["#d7aa63", "#c4954f"], road: "#e8bf88", edge: "#9a7047", ink: "#3d3a32", bits: "dry" },
  ruins1: { sky: ["#e9eeea", "#cbd8da"], far: "ruins", ground: ["#a8bd7a", "#9bb26f"], road: "#d2cdbf", edge: "#7c776a", ink: "#3c3f36", bits: "ruins" },
  ruins2: { sky: ["#e6ebe6", "#c7d3d2"], far: "ruins", ground: ["#a4b976", "#97ad6b"], road: "#cfc9ba", edge: "#7a7466", ink: "#3c3f36", bits: "ruins" },
  ruins3: { sky: ["#e2e3dc", "#c4c9c4"], far: "ruins", ground: ["#9fb170", "#92a565"], road: "#ccc5b4", edge: "#767062", ink: "#3c3f36", bits: "ruins" },
  outpost: { sky: ["#e3f0f5", "#c4e0ec"], far: "hills", hills: ["#86b864", "#6ea154"], ground: ["#9fcd68", "#8fbf5b"], road: "#e2b36d", edge: "#8d6838", ink: "#3d3a2c", bits: "meadow" },
  mountains1: { sky: ["#e2e8ee", "#f3f5f7"], far: "peaks", hills: ["#a9b7a6", "#93a493"], ground: ["#c5d0bb", "#b8c5ae"], road: "#dacdc7", edge: "#8a8f88", ink: "#3c4046", bits: "alpine" },
  mountains2: { sky: ["#e2e7ee", "#f2f4f7"], far: "peaks", hills: ["#aab4bd", "#8f9ba8"], ground: ["#d0d8cc", "#c3ccbf"], road: "#e3dcd8", edge: "#949aa0", ink: "#3c4046", bits: "alpine" },
  mountains3: { sky: ["#e1e7ef", "#f2f4f7"], far: "peaks", hills: ["#b4bccb", "#9ba5b6"], ground: ["#dfe3e8", "#d2d7de"], road: "#eef0f3", edge: "#a3abb6", ink: "#3d424a", bits: "snowy" },
  desert1: { sky: ["#cfe6ef", "#f4ead2"], far: "hills", hills: ["#ecd29c", "#e4bf7a"], ground: ["#f3d898", "#eccb84"], road: "#e3ad6a", edge: "#a47a45", ink: "#4a3a2a", bits: "dry" },
  desert2: { sky: ["#d6e2df", "#f2e6cc"], far: "hills", hills: ["#e9c98e", "#e0b673"], ground: ["#f0cf8c", "#e8c27a"], road: "#e0a663", edge: "#9e7342", ink: "#4a3a2a", bits: "dry" },
  terraces1: { sky: ["#cfe2f0", "#cfe2f0"], far: "hills", hills: ["#9ccb8a", "#86b878"], ground: ["#b7d885", "#a6ca75"], road: "#ead8b2", edge: "#a88d62", ink: "#3b4a3a", bits: "meadow" },
  terraces2: { sky: ["#f3dfb8", "#f3dfb8"], far: "hills", hills: ["#9ccb8a", "#86b878"], ground: ["#bcd47e", "#abc56e"], road: "#ecd5a4", edge: "#a88a58", ink: "#3b4a3a", bits: "meadow" },
  terraces3: { sky: ["#f2b49a", "#f2b49a"], far: "hills", hills: ["#9ccb8a", "#86b878"], ground: ["#a9c27c", "#99b36e"], road: "#e2c69c", edge: "#94754f", ink: "#3b4a3a", bits: "meadow" },
  terraces4: { sky: ["#2a2f62", "#2a2f62"], far: "hills", hills: ["#9ccb8a", "#86b878"], ground: ["#9dbd8c", "#8eaf80"], road: "#d6cdb8", edge: "#7f7a72", ink: "#3b4a3a", bits: "meadow" },
  desert3: { sky: ["#c8b3ad", "#ecc9a6"], far: "hills", hills: ["#e9ae6c", "#df9a58"], ground: ["#efb675", "#e6a663"], road: "#d98d4e", edge: "#8e5a32", ink: "#4a3328", bits: "dry" },
};

const BAND = 56;

const farRow = (look, width, horizon, random) => {
  if (look.far === "sea") {
    const sea = `<rect x="0" y="${n(horizon - 26)}" width="${width}" height="26" fill="${look.sea}"/><path d="M0 ${n(horizon - 26)} H${width}" stroke="#ffffff" stroke-width="2" opacity="0.6"/>`;
    const clouds = Array.from({ length: Math.round(width / 260) }, (_, i) => {
      const x = i * 260 + random() * 120;
      const y = 22 + random() * (horizon - 80);
      return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="46" ry="10" fill="#fffaf0"/><ellipse cx="${n(x + 18)}" cy="${n(y - 7)}" rx="24" ry="9" fill="#fffaf0"/>`;
    }).join("");
    return clouds + sea;
  }
  if (look.far === "hills" || look.far === "peaks") {
    const shapes = [];
    for (let x = -120; x < width + 120; x += 220 + random() * 160) {
      const wide = 320 + random() * 220;
      const tall = Math.min(horizon - 20, 50 + random() * 60);
      const [back, front] = look.hills;
      if (look.far === "peaks") {
        const top = horizon - tall - 20;
        shapes.push(`<path d="M${n(x)} ${n(horizon)} L${n(x + wide / 2)} ${n(top)} L${n(x + wide)} ${n(horizon)} Z" fill="${random() < 0.5 ? back : front}" stroke="${look.ink}" stroke-width="2"/><path d="M${n(x + wide / 2 - 34)} ${n(top + 30)} L${n(x + wide / 2)} ${n(top)} L${n(x + wide / 2 + 34)} ${n(top + 30)} L${n(x + wide / 2 + 12)} ${n(top + 22)} L${n(x + wide / 2 - 8)} ${n(top + 32)} Z" fill="#f4f7fa"/>`);
      } else {
        shapes.push(`<path d="M${n(x)} ${n(horizon)} Q${n(x + wide / 2)} ${n(horizon - tall * 2)} ${n(x + wide)} ${n(horizon)} Z" fill="${random() < 0.5 ? back : front}" stroke="${look.ink}" stroke-width="2"/>`);
      }
    }
    return shapes.join("");
  }
  if (look.far === "ruins") {
    const hills = `<path d="M0 ${n(horizon - 18)} Q${n(width * 0.25)} ${n(horizon - 46)} ${n(width * 0.5)} ${n(horizon - 22)} T${width} ${n(horizon - 28)} V${n(horizon)} H0 Z" fill="#8fa3a6"/>`;
    const columns = [];
    for (let x = 30 + random() * 40; x < width - 30; x += 120 + random() * 160) {
      const tall = 18 + random() * Math.min(40, horizon - 40);
      columns.push(random() < 0.3
        ? `<path d="M${n(x)} ${n(horizon)} V${n(horizon - tall)} Q${n(x + 14)} ${n(horizon - tall - 16)} ${n(x + 28)} ${n(horizon - tall)} V${n(horizon)}" fill="none" stroke="#c9c5b8" stroke-width="7"/>`
        : `<rect x="${n(x)}" y="${n(horizon - tall)}" width="9" height="${n(tall)}" fill="#d5d1c4" stroke="#3c3f36" stroke-width="1.5"/>`);
    }
    return hills + columns.join("");
  }
  const shapes = [];
  for (let x = -20; x < width + 40; x += 34 + random() * 30) {
    const tall = 40 + random() * Math.min(60, horizon - 30);
    if (look.far === "pines") shapes.push(`<path d="M${n(x)} ${n(horizon)} L${n(x + 17)} ${n(horizon - tall)} L${n(x + 34)} ${n(horizon)} Z" fill="#9db7a6" opacity="0.75"/>`);
    else shapes.push(`<path d="M${n(x + 14)} ${n(horizon)} Q${n(x + 10)} ${n(horizon - tall / 2)} ${n(x + 16)} ${n(horizon - tall)}" stroke="#9ab59f" stroke-width="5" fill="none" opacity="0.8"/><ellipse cx="${n(x + 16)}" cy="${n(horizon - tall)}" rx="18" ry="7" fill="#9ab59f" opacity="0.8"/>`);
  }
  return shapes.join("");
};

const bit = (kind, x, y, random, ink) => {
  if (kind === "forest" && random() < 0.25) return `<path d="M${n(x - 5)} ${n(y)} h10" stroke="${ink}" stroke-width="2"/><rect x="${n(x - 1.5)}" y="${n(y - 7)}" width="3" height="7" fill="#f2ead8" stroke="${ink}" stroke-width="1.5"/><path d="M${n(x - 7)} ${n(y - 6)} Q${n(x)} ${n(y - 15)} ${n(x + 7)} ${n(y - 6)} Z" fill="#d9534a" stroke="${ink}" stroke-width="1.5"/>`;
  if (kind === "shore") {
    const r = random();
    if (r < 0.2) return `<path d="M${n(x)} ${n(y - 7)} l2 5 6 1 -5 3 2 6 -5 -4 -5 4 2 -6 -5 -3 6 -1 Z" fill="#ef7a55" stroke="${ink}" stroke-width="1.2"/>`;
    if (r < 0.45) return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="6" ry="4.5" fill="#f4efe6" stroke="${ink}" stroke-width="1.5"/>`;
    return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="4" ry="2.5" fill="#bdb3a4" stroke="${ink}" stroke-width="1.2"/>`;
  }
  if (kind === "ruins") {
    const r = random();
    if (r < 0.18) return `<path d="M${n(x - 22)} ${n(y)} l6 -9 h30 l-6 9 Z" fill="#cdc8ba" stroke="${ink}" stroke-width="1.5"/>`;
    if (r < 0.45) return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="4" ry="2.5" fill="#9c988e" stroke="${ink}" stroke-width="1"/>`;
  }
  if (kind === "alpine" || kind === "snowy") {
    const r = random();
    if (r < 0.3) return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="7" ry="4" fill="#a3a8ad" stroke="${ink}" stroke-width="1.2"/><ellipse cx="${n(x - 1.5)}" cy="${n(y - 1.5)}" rx="3.5" ry="1.6" fill="#f4f6f8"/>`;
    if (kind === "alpine" && r < 0.42) return `<circle cx="${n(x)}" cy="${n(y)}" r="3" fill="${random() < 0.5 ? "#f7f4ee" : "#b7a6d6"}" stroke="${ink}" stroke-width="1"/>`;
    return `<path d="M${n(x - 5)} ${n(y)} l3 -8 M${n(x)} ${n(y)} l0 -10 M${n(x + 5)} ${n(y)} l-3 -8" stroke="${kind === "snowy" ? "#aab3bd" : "#7d9278"}" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (kind === "meadow" && random() < 0.3) return `<circle cx="${n(x)}" cy="${n(y)}" r="3" fill="${random() < 0.5 ? "#fff7e8" : "#f3a0b8"}" stroke="${ink}" stroke-width="1"/>`;
  if (kind === "heath" || kind === "dry") {
    const r = random();
    if (kind === "heath" && r < 0.25) return `<circle cx="${n(x)}" cy="${n(y - 6)}" r="4" fill="${random() < 0.5 ? "#f6d04d" : "#f7f1ea"}" stroke="${ink}" stroke-width="1"/><path d="M${n(x)} ${n(y - 2)} v6" stroke="#4f7a4f" stroke-width="2"/>`;
    if (r < 0.45) return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="7" ry="4" fill="#a7a39b" stroke="${ink}" stroke-width="1.2"/>`;
    if (kind === "heath" && r < 0.6) return `<path d="M${n(x - 8)} ${n(y)} l4 -8 2 6 2 -9 2 9 2 -6 4 8 Z" fill="#9a5f86" stroke="${ink}" stroke-width="1"/>`;
    return `<path d="M${n(x - 5)} ${n(y)} l3 -9 M${n(x)} ${n(y)} l0 -11 M${n(x + 5)} ${n(y)} l-3 -9" stroke="${kind === "dry" ? "#a7763d" : "#5f8a45"}" stroke-width="2" stroke-linecap="round"/>`;
  }
  return `<path d="M${n(x - 5)} ${n(y)} l3 -9 M${n(x)} ${n(y)} l0 -11 M${n(x + 5)} ${n(y)} l-3 -9" stroke="#4f7a4f" stroke-width="2" stroke-linecap="round"/>`;
};

/** A stone wall: its footprint flagged with grey blocks in courses, a moss line along its top. */
const wall = (b, px, py, look) => {
  const x0 = px(b.minX);
  const y0 = py(b.minZ);
  const w = (b.maxX - b.minX) * PICTURE_SCALE.across;
  const h = (b.maxZ - b.minZ) * PICTURE_SCALE.down;
  const id = `w${Math.round(x0)}x${Math.round(y0)}`;
  const courses = [];
  for (let y = y0, row = 0; y < y0 + h; y += 18, row++) {
    courses.push(`<path d="M${n(x0)} ${n(y)} H${n(x0 + w)}" stroke="#77736a" stroke-width="2"/>`);
    for (let x = x0 + (row % 2 ? 14 : 0); x < x0 + w; x += 28) courses.push(`<path d="M${n(x)} ${n(y)} V${n(y + 18)}" stroke="#77736a" stroke-width="2"/>`);
  }
  return `<clipPath id="${id}"><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}"/></clipPath><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" fill="#aaa598"/><g clip-path="url(#${id})">${courses.join("")}</g><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" fill="none" stroke="${look.ink}" stroke-width="3"/><path d="M${n(x0)} ${n(y0 + 2)} H${n(x0 + w)}" stroke="#6f8f55" stroke-width="4" opacity="0.8"/>`;
};

/** The Outpost's shop: a tent behind where its keeper stands. */
const shopTent = (at, px, py, look) => {
  const x = px(at.x);
  const y = py(at.z) - 30;
  return `<path d="M${n(x - 80)} ${n(y)} L${n(x - 20)} ${n(y - 90)} L${n(x + 60)} ${n(y - 90)} L${n(x + 90)} ${n(y)} Z" fill="#eadcc0" stroke="${look.ink}" stroke-width="3"/><path d="M${n(x - 84)} ${n(y - 40)} H${n(x + 88)}" stroke="#b5533c" stroke-width="10"/><rect x="${n(x - 30)}" y="${n(y - 40)}" width="44" height="40" fill="#7d5434" stroke="${look.ink}" stroke-width="2"/><rect x="${n(x + 44)}" y="${n(y - 24)}" width="24" height="24" fill="#b8875a" stroke="${look.ink}" stroke-width="2"/>`;
};

/** The Outpost's bonfire: a ring of stones round a fire, where the room heals you (shared/plainsFountain.ts, BONFIRE). */
const bonfire = (at, px, py, look) => {
  const x = px(at.x);
  const y = py(at.z);
  const stones = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    return `<ellipse cx="${n(x + Math.cos(a) * 30)}" cy="${n(y + Math.sin(a) * 17)}" rx="9" ry="6" fill="#a59d92" stroke="${look.ink}" stroke-width="1.5"/>`;
  }).join("");
  return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="30" ry="17" fill="#5a4636"/>${stones}<path d="M${n(x - 10)} ${n(y)} Q${n(x - 12)} ${n(y - 24)} ${n(x)} ${n(y - 34)} Q${n(x + 12)} ${n(y - 24)} ${n(x + 10)} ${n(y)} Z" fill="#f29a3a" stroke="${look.ink}" stroke-width="1.5"/><path d="M${n(x - 4)} ${n(y)} Q${n(x - 5)} ${n(y - 12)} ${n(x)} ${n(y - 18)} Q${n(x + 5)} ${n(y - 12)} ${n(x + 4)} ${n(y)} Z" fill="#ffd36b"/>`;
};

const thicket = (b, px, py, look, random) => {
  const x0 = px(b.minX);
  const y0 = py(b.minZ);
  const w = (b.maxX - b.minX) * PICTURE_SCALE.across;
  const h = (b.maxZ - b.minZ) * PICTURE_SCALE.down;
  const id = `t${Math.round(x0)}x${Math.round(y0)}`;
  const blobs = [];
  for (let y = y0 + 10; y < y0 + h + 30; y += 26) for (let x = x0 - 10; x < x0 + w + 30; x += 30) {
    const r = 20 + random() * 10;
    const cx = x + random() * 12;
    const cy = y + random() * 10;
    blobs.push(`<ellipse cx="${n(cx)}" cy="${n(cy + 4)}" rx="${n(r)}" ry="${n(r * 0.8)}" fill="#2f5a32"/><ellipse cx="${n(cx - 3)}" cy="${n(cy)}" rx="${n(r * 0.9)}" ry="${n(r * 0.7)}" fill="${random() < 0.5 ? "#3f7440" : "#467d45"}" stroke="${look.ink}" stroke-width="1.5"/><ellipse cx="${n(cx - 8)}" cy="${n(cy - 5)}" rx="${n(r * 0.35)}" ry="${n(r * 0.2)}" fill="#5f9a58"/>`);
  }
  return `<clipPath id="${id}"><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}"/></clipPath><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" fill="#284d2b"/><g clip-path="url(#${id})">${blobs.join("")}</g><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" fill="none" stroke="${look.ink}" stroke-width="3"/>`;
};

const greatTree = (b, px, py, look, random) => {
  const cx = px(b.x);
  const cy = py(b.z);
  const rx = b.rx * PICTURE_SCALE.across;
  const ry = b.rz * PICTURE_SCALE.down;
  const roots = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2 + random() * 0.2;
    return `<path d="M${n(cx + Math.cos(a) * rx * 0.35)} ${n(cy + Math.sin(a) * ry * 0.35)} Q${n(cx + Math.cos(a + 0.3) * rx * 0.7)} ${n(cy + Math.sin(a + 0.3) * ry * 0.7)} ${n(cx + Math.cos(a) * rx * 0.95)} ${n(cy + Math.sin(a) * ry * 0.95)}" stroke="#6b4a2c" stroke-width="${n(12 + random() * 8)}" stroke-linecap="round" fill="none"/>`;
  }).join("");
  return `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="#4f6b44" stroke="${look.ink}" stroke-width="3"/>${roots}<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx * 0.45)}" ry="${n(ry * 0.5)}" fill="#7a5532" stroke="${look.ink}" stroke-width="3"/><ellipse cx="${n(cx)}" cy="${n(cy - ry * 0.08)}" rx="${n(rx * 0.32)}" ry="${n(ry * 0.3)}" fill="#a37a4c"/>`;
};

const water = (b, px, py, look) => {
  const ripples = (cx, cy, w) => `<path d="M${n(cx - w * 0.25)} ${n(cy)} q${n(w * 0.06)} -5 ${n(w * 0.12)} 0 M${n(cx + w * 0.05)} ${n(cy + 14)} q${n(w * 0.06)} -5 ${n(w * 0.12)} 0" stroke="#e8f6ff" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
  if (b.shape === "box") {
    const x0 = px(b.minX);
    const y0 = py(b.minZ);
    const w = (b.maxX - b.minX) * PICTURE_SCALE.across;
    const h = (b.maxZ - b.minZ) * PICTURE_SCALE.down;
    return `<rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" fill="#59a9d8" stroke="${look.ink}" stroke-width="3"/><rect x="${n(x0 + 6)}" y="${n(y0)}" width="${n(w - 12)}" height="${n(h)}" fill="#6dbbe3"/>${ripples(x0 + w / 2, y0 + h / 2, w)}`;
  }
  const cx = px(b.x);
  const cy = py(b.z);
  const rx = b.rx * PICTURE_SCALE.across;
  const ry = b.rz * PICTURE_SCALE.down;
  const rocks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<ellipse cx="${n(cx + Math.cos(a) * rx)}" cy="${n(cy + Math.sin(a) * ry)}" rx="13" ry="8" fill="#a59d92" stroke="${look.ink}" stroke-width="1.5"/>`;
  }).join("");
  return `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="#5eb0dc" stroke="${look.ink}" stroke-width="3"/>${ripples(cx, cy - 6, rx * 2)}${rocks}`;
};

/**
 * A cliff, seen from above at the game's tilt: grey rock in ledges, a lighter top face, a dark foot along its front
 * edge and a few cracks. Clipped to the block, so the rock ends exactly where the room's wall does.
 */
const CLIFF_PAINT = { face: "#8b9186", ledge: "#6b7068", lit: "#a9aea4", crack: "#5c6159", boulder: "#9a9f95", shine: "#b9bdb3", foot: "#5f645c" };
const ROCK_PAINT = { face: "#7d8790", ledge: "#5f6972", lit: "#a3adb6", crack: "#4f5861", boulder: "#929ca5", shine: "#c3cad1", foot: "#535c65" };
const cliff = (b, px, py, look, random, paint = CLIFF_PAINT) => {
  const x0 = px(b.minX);
  const y0 = py(b.minZ);
  const w = (b.maxX - b.minX) * PICTURE_SCALE.across;
  const h = (b.maxZ - b.minZ) * PICTURE_SCALE.down;
  const id = `c${Math.round(x0)}x${Math.round(y0)}`;
  const ledges = [];
  for (let y = y0 + 18; y < y0 + h; y += 34 + random() * 16) {
    const points = [];
    for (let x = x0 - 10; x <= x0 + w + 20; x += 40) points.push(`${n(x)} ${n(y + random() * 10 - 5)}`);
    ledges.push(`<path d="M${points.join(" L")}" fill="none" stroke="${paint.ledge}" stroke-width="3"/><path d="M${points.join(" L")}" transform="translate(0 4)" fill="none" stroke="${paint.lit}" stroke-width="2"/>`);
  }
  const cracks = Array.from({ length: Math.round((w * h) / 9000) }, () => {
    const x = x0 + random() * w;
    const y = y0 + random() * h;
    return `<path d="M${n(x)} ${n(y)} l${n(random() * 10 - 5)} 9 l${n(random() * 10 - 5)} 8" stroke="${paint.crack}" stroke-width="1.6" fill="none"/>`;
  }).join("");
  const boulders = Array.from({ length: Math.round(w / 70) }, () => {
    const x = x0 + random() * w;
    const y = y0 + 12 + random() * (h - 24);
    const r = 9 + random() * 8;
    return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r)}" ry="${n(r * 0.7)}" fill="${paint.boulder}" stroke="${look.ink}" stroke-width="1.5"/><ellipse cx="${n(x - r * 0.25)}" cy="${n(y - r * 0.2)}" rx="${n(r * 0.45)}" ry="${n(r * 0.25)}" fill="${paint.shine}"/>`;
  }).join("");
  const foot = Math.min(16, h * 0.15);
  return `<clipPath id="${id}"><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}"/></clipPath><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" fill="${paint.face}"/><g clip-path="url(#${id})">${ledges.join("")}${cracks}${boulders}<rect x="${n(x0)}" y="${n(y0 + h - foot)}" width="${n(w)}" height="${n(foot)}" fill="${paint.foot}"/></g><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" fill="none" stroke="${look.ink}" stroke-width="3"/>`;
};

/** A band of mountain rock: a cliff in blue-grey, with snow lying along its top. */
const rock = (b, px, py, look, random) => {
  const x0 = px(b.minX);
  const y0 = py(b.minZ);
  const w = (b.maxX - b.minX) * PICTURE_SCALE.across;
  const drifts = [];
  for (let x = x0; x < x0 + w; x += 36) drifts.push(`<ellipse cx="${n(Math.min(x + 18, x0 + w - 18))}" cy="${n(y0 + 7)}" rx="22" ry="${n(6 + random() * 4)}" fill="#f4f7fa"/>`);
  return `${cliff(b, px, py, look, random, ROCK_PAINT)}<g clip-path="url(#c${Math.round(x0)}x${Math.round(y0)})">${drifts.join("")}</g>`;
};

/** A desert mesa: a cliff of banded sandstone, its flat top lit along the upper edge. */
const MESA_PAINT = { face: "#c47a4a", ledge: "#9f5b34", lit: "#dc9a68", crack: "#8a4d2c", boulder: "#cf8a5a", shine: "#e8b48a", foot: "#8f5232" };
const mesa = (b, px, py, look, random) => {
  const x0 = px(b.minX);
  const y0 = py(b.minZ);
  const w = (b.maxX - b.minX) * PICTURE_SCALE.across;
  return `${cliff(b, px, py, look, random, MESA_PAINT)}<g clip-path="url(#c${Math.round(x0)}x${Math.round(y0)})"><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="10" fill="#e9b27c"/></g>`;
};

/**
 * The stand-in for `spec` (a PLAINS map) drawn from `drawing` (its plan drawing) in `look`, as an SVG. `bonfire`: where
 * the room heals you on this map, if it does, drawn as the ring of stones it heals round; a keeper gets a shop tent.
 */
export const standInSvg = (spec, drawing, look, { bonfire: fire } = {}) => {
  const { width, height, px, py, horizon, roads, blocks, kinds, edges } = fieldPlan(spec, drawing);
  const random = seeded(drawing.w * 100 + drawing.d);
  const parts = [`<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${look.sky[0]}"/><stop offset="1" stop-color="${look.sky[1]}"/></linearGradient></defs>`];
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${look.ground[0]}"/>`);
  for (let y = horizon + BAND / 2; y < height; y += BAND * 2) parts.push(`<rect x="0" y="${n(y)}" width="${width}" height="${BAND}" fill="${look.ground[1]}"/>`);
  parts.push(`<rect x="0" y="0" width="${width}" height="${n(horizon)}" fill="url(#sky)"/>`, farRow(look, width, horizon, random), `<path d="M0 ${n(horizon)} H${width}" stroke="${look.ink}" stroke-width="2"/>`);
  for (let i = 0; i < Math.round((width * (height - horizon)) / 9000); i++) parts.push(bit(look.bits, random() * width, horizon + 14 + random() * (height - horizon - 14), random, look.ink));
  // The sea's edge along The Beach's bottom edge: the shore the plan draws, below the rock pool.
  if (look.far === "sea") parts.push(`<rect x="0" y="${n(py(edges.maxZ) - 4)}" width="${width}" height="${n(height - py(edges.maxZ) + 4)}" fill="#e9f5fb" opacity="0.85"/>`);
  for (const d of roads) parts.push(`<path d="${d}" fill="none" stroke="${look.edge}" stroke-width="${n((PATH_WIDE + 0.15) * PICTURE_SCALE.down)}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const d of roads) parts.push(`<path d="${d}" fill="none" stroke="${look.road}" stroke-width="${n(PATH_WIDE * PICTURE_SCALE.down)}" stroke-linecap="round" stroke-linejoin="round"/>`);
  blocks.forEach((b, i) => {
    if (kinds[i] === "thicket") parts.push(thicket(b, px, py, look, random));
    else if (kinds[i] === "greattree") parts.push(greatTree(b, px, py, look, random));
    else if (kinds[i] === "water") parts.push(water(b, px, py, look));
    else if (kinds[i] === "wall") parts.push(wall(b, px, py, look));
    else if (kinds[i] === "cliff") parts.push(cliff(b, px, py, look, random));
    else if (kinds[i] === "rock") parts.push(rock(b, px, py, look, random));
    else if (kinds[i] === "mesa") parts.push(mesa(b, px, py, look, random));
    else if (["terrace", "bank", "oldtree"].includes(kinds[i])) return;
    else throw new Error(`${drawing.id}: no stand-in for a ${kinds[i]} block`);
  });
  // The Beach 2's plank bridge: the gap between its two inlet blocks, carrying the track across.
  if (kinds.filter((k) => k === "water").length === 2 && blocks.every((b) => b.shape === "box")) {
    const [top, bottom] = blocks;
    const x0 = px(top.minX);
    const w = (top.maxX - top.minX) * PICTURE_SCALE.across;
    const y0 = py(top.maxZ);
    const h = py(bottom.minZ) - y0;
    // The whole gap is ground the room lets you walk, so it is all bridge: what looks solid is solid, and no more.
    const bridgeTop = y0;
    const bridgeH = h;
    parts.push(`<rect x="${n(x0 - 8)}" y="${n(bridgeTop)}" width="${n(w + 16)}" height="${n(bridgeH)}" fill="#b8875a" stroke="${look.ink}" stroke-width="3"/>`);
    for (let x = x0 - 8 + 16; x < x0 + w + 8; x += 16) parts.push(`<path d="M${n(x)} ${n(bridgeTop)} V${n(bridgeTop + bridgeH)}" stroke="#7d5434" stroke-width="2"/>`);
  }
  if (spec.keeper) parts.push(shopTent(spec.keeper, px, py, look));
  if (fire) parts.push(bonfire(fire, px, py, look));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("")}</svg>`;
  return { svg, width, height };
};
