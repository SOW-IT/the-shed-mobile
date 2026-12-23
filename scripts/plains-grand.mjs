#!/usr/bin/env node
// node scripts/plains-grand.mjs [--out dir] [--sheet file.png]
// Paints the pictures the skills' grand effects are made of into assets/images/plains/grand: rings, cracks, pillars of
// light, the classes' sigils and the bits that fly off. Each is painted here from nothing, already in its colour (the web
// draws `tintColor` as a slow filter). `--sheet` also saves them all on one page, to look at.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PINNED } from "./lib/pinnedBrowser.mjs";

const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const out = resolve(option("out", fileURLToPath(new URL("../assets/images/plains/grand", import.meta.url))));

// Each tint, darkest first, from the palette: `fire: ["#…", "#…", "#…", "#…"]`.
const palette = readFileSync(fileURLToPath(new URL("../src/world/palette.ts", import.meta.url)), "utf8");
const TINTS = Object.fromEntries([...(/export const grandTints = \{([\s\S]*?)\n\}/.exec(palette)?.[1] ?? "").matchAll(/(\w+): \[([^\]]*)\]/g)].map(([, name, list]) => [name, [...list.matchAll(/#[0-9A-Fa-f]{6}/g)].map(([hex]) => hex)]));
if (Object.keys(TINTS).length === 0) throw new Error("no grandTints in src/world/palette.ts");

/** Every painter, run in the browser. Each takes a canvas's context, its size and its tint's four colours. */
const painters = () => {
  const TAU = Math.PI * 2;
  /** The same numbers for the same seed, with no pattern from one to the next: mulberry32. */
  const random = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const clear = (hex, alpha) => `${hex}${Math.round(255 * Math.max(0, Math.min(1, alpha))).toString(16).padStart(2, "0")}`;
  const glowing = (c, colour, blur, draw) => {
    c.save();
    c.shadowColor = colour;
    c.shadowBlur = blur;
    draw();
    c.restore();
  };
  const radial = (c, x, y, r, stops) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    for (const [at, colour] of stops) g.addColorStop(at, colour);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  };

  const mixed = (a, b, t) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("")}`;
  const glow = (c, w, h, [, mid, hot]) => {
    const stops = Array.from({ length: 17 }, (_, n) => [n / 16, clear(mixed(hot, mid, Math.min(1, n / 7)), 0.95 * (1 - n / 16) ** 1.9)]);
    radial(c, w / 2, h / 2, w / 2, stops);
  };

  /** A shock ring: a hard bright lip just inside the edge, light trailing in behind it, tongues licking outwards. */
  const ring = (c, w, h, [deep, mid, hot, white], seed = 5) => {
    const next = random(seed);
    const [x, y, r] = [w / 2, h / 2, w * 0.46];
    const g = c.createRadialGradient(x, y, r * 0.5, x, y, r);
    g.addColorStop(0, clear(deep, 0));
    g.addColorStop(0.7, clear(mid, 0.22));
    g.addColorStop(1, clear(hot, 0.62));
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    for (let n = 0; n < 90; n++) {
      const a = next() * TAU;
      const long = r * (0.06 + 0.2 * next() ** 2);
      c.strokeStyle = clear(next() < 0.5 ? hot : mid, 0.35 + 0.4 * next());
      c.lineWidth = 1 + 3 * next();
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      c.lineTo(x + Math.cos(a + 0.05) * (r - long), y + Math.sin(a + 0.05) * (r - long));
      c.stroke();
    }
    glowing(c, mid, w * 0.05, () => {
      for (const [colour, wide] of [[mid, 0.03], [hot, 0.017], [white, 0.007]]) {
        c.strokeStyle = colour;
        c.lineWidth = w * wide;
        c.beginPath();
        c.arc(x, y, r, 0, TAU);
        c.stroke();
      }
    });
  };

  const crackLines = (w, h, seed, arms) => {
    const next = random(seed);
    const lines = [];
    const grow = (x, y, a, left, wide) => {
      const points = [[x, y]];
      while (left > 0) {
        const step = w * (0.022 + 0.03 * next());
        a += (next() - 0.5) * 0.8;
        x += Math.cos(a) * step;
        y += Math.sin(a) * step;
        left -= step;
        if (Math.hypot(x - w / 2, y - h / 2) > w * 0.47) break;
        points.push([x, y]);
        if (wide > 0.45 && next() < 0.24) grow(x, y, a + (next() < 0.5 ? -1 : 1) * (0.5 + 0.5 * next()), left * 0.55, wide * 0.55);
      }
      lines.push({ points, wide });
    };
    for (let n = 0; n < arms; n++) grow(w / 2, h / 2, ((n + 0.35 * next()) / arms) * TAU, w * (0.4 + 0.16 * next()), 1);
    return lines;
  };
  /** Tapered: a crack is widest where it starts. */
  const strokeCracks = (c, lines, colour, width) => {
    c.fillStyle = colour;
    for (const { points, wide } of lines) {
      const left = [];
      const right = [];
      points.forEach(([x, y], n) => {
        const [ax, ay] = points[Math.max(0, n - 1)];
        const [bx, by] = points[Math.min(points.length - 1, n + 1)];
        const long = Math.hypot(bx - ax, by - ay) || 1;
        const half = (width * wide * (1 - n / points.length)) / 2 + 0.3;
        left.push([x - ((by - ay) / long) * half, y + ((bx - ax) / long) * half]);
        right.unshift([x + ((by - ay) / long) * half, y - ((bx - ax) / long) * half]);
      });
      c.beginPath();
      [...left, ...right].forEach(([x, y], n) => (n === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
      c.closePath();
      c.fill();
    }
  };
  /** Ground split open: a dark lip, light welling up out of it. */
  const cracks = (c, w, h, [deep, mid, hot, white]) => {
    const lines = crackLines(w, h, 91, 10);
    radial(c, w / 2, h / 2, w * 0.4, [[0, clear(mid, 0.5)], [0.5, clear(mid, 0.18)], [1, clear(mid, 0)]]);
    strokeCracks(c, lines, clear(deep, 0.92), w * 0.062);
    glowing(c, mid, w * 0.035, () => strokeCracks(c, lines, mid, w * 0.036));
    strokeCracks(c, lines, hot, w * 0.022);
    strokeCracks(c, lines, white, w * 0.009);
  };
  /** Scorched ground, burnt darkest in the middle, molten veins through it. */
  const crater = (c, w, h, [deep, mid, hot]) => {
    const next = random(17);
    for (let n = 0; n < 26; n++) {
      const a = next() * TAU;
      const far = w * 0.2 * Math.sqrt(next());
      radial(c, w / 2 + Math.cos(a) * far, h / 2 + Math.sin(a) * far, w * (0.13 + 0.13 * next()), [[0, clear("#160806", 0.3)], [0.6, clear("#1c0a06", 0.2)], [1, clear("#1c0a06", 0)]]);
    }
    const lines = crackLines(w, h, 23, 7).map((line) => ({ ...line, points: line.points.map(([x, y]) => [w / 2 + (x - w / 2) * 0.8, h / 2 + (y - h / 2) * 0.8]) }));
    glowing(c, mid, w * 0.04, () => strokeCracks(c, lines, clear(mid, 0.9), w * 0.024));
    strokeCracks(c, lines, hot, w * 0.011);
    radial(c, w / 2, h / 2, w * 0.17, [[0, clear(hot, 0.95)], [0.4, clear(mid, 0.6)], [1, clear(deep, 0)]]);
  };

  /** Light standing on the ground: brightest at its foot, streaked, gone at its top. */
  const pillar = (c, w, h, [, mid, hot, white]) => {
    const next = random(33);
    const column = (x, half, colour, strength) => {
      for (let y = 0; y < h; y += 2) {
        const up = 1 - y / h;
        const fade = strength * (1 - up) ** 1.4 * Math.min(1, (h - y) / (h * 0.05));
        const reach = half * (0.7 + 0.5 * (1 - up) ** 3);
        const g = c.createLinearGradient(x - reach, 0, x + reach, 0);
        g.addColorStop(0, clear(colour, 0));
        g.addColorStop(0.5, clear(colour, fade));
        g.addColorStop(1, clear(colour, 0));
        c.fillStyle = g;
        c.fillRect(x - reach, y, 2 * reach, 2);
      }
    };
    column(w / 2, w * 0.4, mid, 0.75);
    for (let n = 0; n < 6; n++) column(w * (0.28 + 0.44 * next()), w * (0.04 + 0.05 * next()), hot, 0.5);
    column(w / 2, w * 0.15, white, 0.9);
  };

  const circle = (c, x, y, r) => {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.stroke();
  };
  const sigil = (c, w, h, [deep, mid, hot, white], draw) => {
    radial(c, w / 2, h / 2, w * 0.48, [[0, clear(mid, 0.4)], [0.7, clear(mid, 0.16)], [1, clear(deep, 0)]]);
    c.lineJoin = "round";
    c.lineCap = "round";
    glowing(c, mid, w * 0.04, () => {
      for (const [colour, wide] of [[mid, 0.024], [hot, 0.012], [white, 0.004]]) {
        c.strokeStyle = colour;
        c.fillStyle = colour;
        c.lineWidth = w * wide;
        draw(w / 2, h / 2, w);
      }
    });
  };
  /** One mark of an element, drawn round (0, 0) and about `r` tall. Made up here: no letter, rune or emblem of anyone's. */
  const MARKS = {
    /** A tongue of flame with a smaller one curling inside it. */
    fire: (c, r) => {
      c.beginPath();
      c.moveTo(-0.1 * r, 0.9 * r);
      c.bezierCurveTo(-1.1 * r, 0.5 * r, -0.3 * r, -0.2 * r, 0.1 * r, -r);
      c.bezierCurveTo(0.2 * r, -0.3 * r, 1 * r, 0.3 * r, 0.3 * r, 0.9 * r);
      c.stroke();
      c.beginPath();
      c.moveTo(0.05 * r, 0.75 * r);
      c.bezierCurveTo(-0.35 * r, 0.4 * r, 0.1 * r, 0.25 * r, 0.1 * r, -0.1 * r);
      c.stroke();
    },
    /** A leaning crystal, a chip come off its corner. */
    arcane: (c, r) => {
      const gem = (x, y, size) => {
        c.beginPath();
        for (const [px, py] of [[0.15, -1], [0.62, -0.1], [-0.1, 0.9], [-0.55, 0]]) c.lineTo(x + px * size, y + py * size);
        c.closePath();
        c.stroke();
      };
      gem(-0.15 * r, 0.05 * r, 0.95 * r);
      gem(0.72 * r, -0.62 * r, 0.3 * r);
    },
    /** Three gusts bearing down, each narrower than the last. */
    storm: (c, r) => {
      for (const [y, half] of [[-0.75, 0.85], [-0.1, 0.58], [0.5, 0.3]]) {
        c.beginPath();
        for (const [px, py] of [[-half, y], [0, y + 0.45 * half + 0.12], [half, y]]) c.lineTo(px * r, py * r);
        c.stroke();
      }
    },
  };
  /** The Mage's: marks of the element stood in a ring, and nothing but short strokes of light to join them. */
  const runes = (kind) => (c, w, h, tint) =>
    sigil(c, w, h, tint, (x, y) => {
      for (let n = 0; n < 6; n++) {
        const a = (n * TAU) / 6;
        c.save();
        c.translate(x + Math.cos(a) * w * 0.35, y + Math.sin(a) * w * 0.35);
        c.rotate(a + Math.PI / 2);
        MARKS[kind](c, w * 0.082);
        c.restore();
        for (const [far, from, to] of [[0.45, 0.32, 0.73], [0.22, 0.12, 0.62]]) {
          c.beginPath();
          c.arc(x, y, w * far, a + from, a + to);
          c.stroke();
        }
      }
    });
  /** One of them by itself, standing in the air. */
  const glyph = (kind) => (c, w, h, [deep, mid, hot, white]) => {
    radial(c, w / 2, h / 2, w / 2, [[0, clear(mid, 0.55)], [1, clear(deep, 0)]]);
    c.lineJoin = c.lineCap = "round";
    c.translate(w / 2, h / 2);
    glowing(c, mid, w * 0.14, () => {
      for (const [colour, wide] of [[deep, 0.15], [mid, 0.1], [white, 0.045]]) {
        c.strokeStyle = c.fillStyle = colour;
        c.lineWidth = w * wide;
        MARKS[kind](c, w * 0.3);
      }
    });
    void hot;
  };
  /** The Archer's: a compass of arrowheads, gusts curling round it. */
  const sigilArcher = (c, w, h, tint) =>
    sigil(c, w, h, tint, (x, y) => {
      circle(c, x, y, w * 0.24);
      for (let n = 0; n < 8; n++) {
        const a = (n * TAU) / 8;
        const far = n % 2 === 0 ? 0.45 : 0.34;
        c.beginPath();
        c.moveTo(x + Math.cos(a - 0.13) * w * 0.25, y + Math.sin(a - 0.13) * w * 0.25);
        c.lineTo(x + Math.cos(a) * w * far, y + Math.sin(a) * w * far);
        c.lineTo(x + Math.cos(a + 0.13) * w * 0.25, y + Math.sin(a + 0.13) * w * 0.25);
        c.stroke();
      }
      for (let n = 0; n < 4; n++) {
        const a = (n * TAU) / 4 + 0.25;
        c.beginPath();
        c.arc(x, y, w * 0.4, a, a + 0.95);
        c.stroke();
      }
    });
  /** The Rogue's: five thin knives laid on the ground, points in, no two as long or as far off. */
  const knives = (c, w, h, [deep, mid, hot, white]) => {
    radial(c, w / 2, h / 2, w * 0.48, [[0, clear(deep, 0.75)], [0.6, clear(deep, 0.35)], [1, clear(deep, 0)]]);
    [[0.2, 0.1, 0.34], [1.35, 0.14, 0.27], [2.75, 0.09, 0.36], [3.9, 0.13, 0.3], [5.2, 0.11, 0.33]].forEach(([a, from, long]) => {
      c.save();
      c.translate(w / 2, h / 2);
      c.rotate(a);
      const blade = (wide) => {
        c.beginPath();
        c.moveTo(from * w, 0);
        c.quadraticCurveTo((from + 0.5 * long) * w, -wide * w, (from + 0.72 * long) * w, -0.6 * wide * w);
        c.lineTo((from + 0.72 * long) * w, 0.6 * wide * w);
        c.quadraticCurveTo((from + 0.4 * long) * w, 0.5 * wide * w, from * w, 0);
        c.fill();
        c.fillRect((from + 0.72 * long) * w, -1.4 * wide * w, 0.025 * w, 2.8 * wide * w);
        c.fillRect((from + 0.74 * long) * w, -0.35 * wide * w, 0.26 * long * w, 0.7 * wide * w);
      };
      c.fillStyle = mid;
      glowing(c, mid, w * 0.05, () => blade(0.042));
      c.fillStyle = hot;
      blade(0.028);
      c.fillStyle = white;
      blade(0.011);
      c.restore();
    });
  };

  /** The healer's: a flower of light, eight petals in a ring of beads. */
  const sigilHoly = (c, w, h, tint) =>
    sigil(c, w, h, tint, (x, y) => {
      circle(c, x, y, w * 0.46);
      circle(c, x, y, w * 0.1);
      for (let n = 0; n < 8; n++) {
        const a = (n * TAU) / 8;
        const to = (far, off) => [x + Math.cos(a + off) * w * far, y + Math.sin(a + off) * w * far];
        c.beginPath();
        c.moveTo(...to(0.1, 0));
        c.quadraticCurveTo(...to(0.28, -0.42), ...to(0.4, 0));
        c.quadraticCurveTo(...to(0.28, 0.42), ...to(0.1, 0));
        c.stroke();
        c.beginPath();
        c.arc(...to(0.41, TAU / 16), w * 0.014, 0, TAU);
        c.fill();
      }
    });

  /** What a blade swept or a fan crossed, pointing up from the middle: `half` radians to each side, brightest at its rim. */
  const sweep = (half, lines) => (c, w, h, [deep, mid, hot, white]) => {
    const next = random(61);
    const [x, y, r] = [w / 2, h / 2, w * 0.46];
    const [from, to] = [-Math.PI / 2 - half, -Math.PI / 2 + half];
    const g = c.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, clear(deep, 0));
    g.addColorStop(0.6, clear(mid, 0.3));
    g.addColorStop(1, clear(hot, 0.8));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x, y);
    c.arc(x, y, r, from, to);
    c.closePath();
    c.fill();
    c.lineCap = "round";
    for (let n = 0; n < 46; n++) {
      const a = from + (to - from) * next();
      const far = r * (0.45 + 0.5 * next());
      c.strokeStyle = clear(next() < 0.5 ? hot : white, 0.25 + 0.4 * next());
      c.lineWidth = w * (0.003 + 0.006 * next());
      c.beginPath();
      if (lines) {
        c.moveTo(x + Math.cos(a) * far * 0.6, y + Math.sin(a) * far * 0.6);
        c.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
      } else c.arc(x, y, far, a, Math.min(to, a + 0.2 + 0.35 * next()));
      c.stroke();
    }
    glowing(c, mid, w * 0.04, () => {
      for (const [colour, wide] of [[mid, 0.034], [hot, 0.019], [white, 0.008]]) {
        c.strokeStyle = colour;
        c.lineWidth = w * wide;
        c.beginPath();
        c.arc(x, y, r - w * 0.008, from, to);
        c.stroke();
      }
    });
  };
  /** HEAVY_ARC's reach either side, and a volley's `halfAngle` (shared/plains.ts, plainsJobs.ts). */
  const slash = sweep(Math.acos(-0.25), false);
  const fan = sweep(0.6, true);

  /** The light a rush or a blink leaves along its way: faint where it began (the bottom), bright where it ended. */
  const trail = (c, w, h, [, mid, hot, white]) => {
    const next = random(12);
    const band = (x, half, colour, strength, from) => {
      for (let y = from; y < h; y += 2) {
        const left = 1 - (y - from) / (h - from);
        const g = c.createLinearGradient(x - half, 0, x + half, 0);
        const fade = strength * left ** 1.2 * Math.min(1, (y - from) / (w * 0.4));
        g.addColorStop(0, clear(colour, 0));
        g.addColorStop(0.5, clear(colour, fade));
        g.addColorStop(1, clear(colour, 0));
        c.fillStyle = g;
        c.fillRect(x - half, y, 2 * half, 2);
      }
    };
    band(w / 2, w * 0.48, mid, 0.8, 0);
    for (let n = 0; n < 7; n++) band(w * (0.2 + 0.6 * next()), w * 0.05, hot, 0.8, h * 0.3 * next());
    band(w / 2, w * 0.12, white, 0.9, 0);
  };

  /** A burning rock coming straight down, its flames streaming up behind it. */
  const meteor = (c, w, h, [deep, mid, hot, white]) => {
    const next = random(8);
    const [x, y, r] = [w / 2, h - w * 0.36, w * 0.24];
    for (const [colour, wide, tall, alpha] of [[mid, 1.45, 1, 0.55], [hot, 1.05, 0.8, 0.65], [white, 0.55, 0.52, 0.8]]) {
      const top = y - (y - 6) * tall;
      const g = c.createLinearGradient(0, y + r, 0, top);
      g.addColorStop(0, clear(colour, alpha));
      g.addColorStop(1, clear(colour, 0));
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r * wide, 0.12, Math.PI - 0.12);
      c.bezierCurveTo(x - r * wide, y - r * 1.5, x - r * wide * 0.4, (y + top) / 2, x - r * 0.1, top);
      c.bezierCurveTo(x + r * wide * 0.5, (y + top) / 2, x + r * wide, y - r * 1.5, x + r * wide * 0.99, y + r * 0.1);
      c.fill();
    }
    for (let n = 0; n < 16; n++) radial(c, x + (next() - 0.5) * r * 2, y - next() * h * 0.55, 2 + 5 * next(), [[0, white], [0.4, clear(hot, 0.8)], [1, clear(mid, 0)]]);
    c.fillStyle = "#2b1210";
    c.beginPath();
    for (let n = 0; n < 11; n++) {
      const a = (n / 11) * TAU;
      const far = r * (0.86 + 0.24 * next());
      c.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
    }
    c.closePath();
    glowing(c, hot, r * 0.8, () => c.fill());
    c.save();
    c.clip();
    radial(c, x + r * 0.1, y + r * 0.6, r * 1.3, [[0, white], [0.25, hot], [0.6, clear(mid, 0.85)], [1, clear(deep, 0)]]);
    c.restore();
  };
  /** An arrow made of light, point down, its flight open like a tail. */
  const lightArrow = (c, w, h, [, mid, hot, white]) => {
    const x = w / 2;
    const beam = c.createLinearGradient(0, h, 0, 0);
    beam.addColorStop(0, clear(mid, 0.75));
    beam.addColorStop(1, clear(mid, 0));
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(x, h - 6);
    c.lineTo(x + w * 0.3, h * 0.72);
    c.lineTo(x + w * 0.06, 0);
    c.lineTo(x - w * 0.06, 0);
    c.lineTo(x - w * 0.3, h * 0.72);
    c.fill();
    glowing(c, hot, w * 0.16, () => {
      c.fillStyle = white;
      c.beginPath();
      c.moveTo(x, h - 10);
      c.lineTo(x + w * 0.15, h * 0.78);
      c.lineTo(x + w * 0.035, h * 0.81);
      c.lineTo(x + w * 0.022, h * 0.26);
      c.lineTo(x - w * 0.022, h * 0.26);
      c.lineTo(x - w * 0.035, h * 0.81);
      c.lineTo(x - w * 0.15, h * 0.78);
      c.fill();
      c.strokeStyle = hot;
      c.lineWidth = w * 0.035;
      c.lineCap = "round";
      for (let n = 0; n < 4; n++)
        for (const side of [-1, 1]) {
          c.beginPath();
          c.moveTo(x, h * (0.44 - 0.05 * n));
          c.lineTo(x + side * w * 0.17, h * (0.37 - 0.05 * n));
          c.stroke();
        }
    });
  };

  const ember = (c, w, h, [, mid, hot, white]) => radial(c, w / 2, h / 2, w / 2, [[0, white], [0.22, hot], [0.45, clear(mid, 0.75)], [1, clear(mid, 0)]]);
  const gleam = (c, w, h, [, mid, hot, white]) => {
    radial(c, w / 2, h / 2, w * 0.3, [[0, clear(hot, 0.9)], [1, clear(mid, 0)]]);
    c.fillStyle = white;
    for (const turn of [0, Math.PI / 2]) {
      c.save();
      c.translate(w / 2, h / 2);
      c.rotate(turn);
      c.beginPath();
      c.moveTo(0, -h * 0.48);
      c.quadraticCurveTo(w * 0.035, -h * 0.035, w * 0.09, 0);
      c.quadraticCurveTo(w * 0.035, h * 0.035, 0, h * 0.48);
      c.quadraticCurveTo(-w * 0.035, h * 0.035, -w * 0.09, 0);
      c.quadraticCurveTo(-w * 0.035, -h * 0.035, 0, -h * 0.48);
      c.fill();
      c.restore();
    }
  };
  /** A chip of ground, lit along one side. */
  const shard = (c, w, h, [deep, mid, hot]) => {
    const points = [[0.5, 0.08], [0.86, 0.42], [0.68, 0.9], [0.26, 0.84], [0.14, 0.38]];
    const path = (list) => {
      c.beginPath();
      list.forEach(([x, y], n) => (n === 0 ? c.moveTo(x * w, y * h) : c.lineTo(x * w, y * h)));
      c.closePath();
      c.fill();
    };
    c.fillStyle = "#4a3226";
    glowing(c, mid, w * 0.12, () => path(points));
    c.fillStyle = "#7c5a43";
    path([points[0], points[1], [0.5, 0.5], points[4]]);
    c.fillStyle = clear(deep, 0.6);
    path([points[2], points[3], [0.5, 0.5]]);
    c.strokeStyle = hot;
    c.lineWidth = w * 0.05;
    c.beginPath();
    c.moveTo(points[3][0] * w, points[3][1] * h);
    c.lineTo(points[2][0] * w, points[2][1] * h);
    c.lineTo(points[1][0] * w, points[1][1] * h);
    c.stroke();
  };
  /** Curved and split near its tip, darker down one side of its quill. */
  const feather = (c, w, h, [deep, mid, hot, white]) => {
    const quill = (u) => [w * (0.3 + 0.42 * u - 0.3 * u * u), h * (0.95 - 0.9 * u)];
    const vane = (side, colour, wide) => {
      c.fillStyle = colour;
      c.beginPath();
      c.moveTo(...quill(0.2));
      for (let n = 0; n <= 20; n++) {
        const u = 0.2 + (0.8 * n) / 20;
        const split = n === 9 || n === 14 ? 0.45 : 1;
        const [x, y] = quill(u);
        c.lineTo(x + side * w * wide * Math.sin(Math.PI * ((u - 0.2) / 0.8) ** 0.75) * split, y - h * 0.05);
      }
      for (let n = 20; n >= 0; n--) c.lineTo(...quill(0.2 + (0.8 * n) / 20));
      c.fill();
    };
    glowing(c, mid, w * 0.12, () => {
      vane(-1, hot, 0.2);
      vane(1, white, 0.26);
    });
    c.strokeStyle = clear(deep, 0.75);
    c.lineWidth = w * 0.028;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(...quill(0));
    for (let n = 1; n <= 12; n++) c.lineTo(...quill((0.92 * n) / 12));
    c.stroke();
  };
  const puff = (c, w, h, [deep, mid], strength) => {
    const next = random(61);
    for (let n = 0; n < 34; n++) {
      const a = next() * TAU;
      const far = w * 0.27 * Math.sqrt(next());
      const r = w * (0.1 + 0.12 * next());
      radial(c, w / 2 + Math.cos(a) * far, h / 2 + Math.sin(a) * far, r, [[0, clear(n % 3 === 0 ? mid : deep, strength)], [1, clear(deep, 0)]]);
    }
  };
  /** Smoke wound into a wheel, for a pool of shadow on the ground. */
  const swirl = (c, w, h, [deep, mid, hot]) => {
    radial(c, w / 2, h / 2, w * 0.46, [[0, clear(deep, 0.95)], [0.55, clear(deep, 0.7)], [1, clear(deep, 0)]]);
    c.lineCap = "round";
    for (let arm = 0; arm < 5; arm++)
      for (let n = 0; n < 26; n++) {
        const u = n / 26;
        const a = (arm / 5) * TAU + u * 2.5;
        const far = w * (0.07 + 0.38 * u);
        radial(c, w / 2 + Math.cos(a) * far, h / 2 + Math.sin(a) * far, w * (0.018 + 0.035 * Math.sin(Math.PI * u)), [[0, clear(u > 0.5 ? mid : hot, 0.55 * (1 - u * 0.7))], [1, clear(mid, 0)]]);
      }
  };
  /** One of a gust's arcs, open at its end, laid on the ground round a spot. */
  const gust = (c, w, h, [, mid, hot, white]) => {
    c.lineCap = "round";
    glowing(c, mid, w * 0.03, () => {
      for (let n = 0; n < 7; n++) {
        const from = (n / 7) * TAU;
        const r = w * (0.24 + 0.035 * n);
        for (let step = 0; step < 24; step++) {
          c.strokeStyle = clear(step > 16 ? white : hot, (step / 24) ** 1.5);
          c.lineWidth = 0.6 + (w * 0.014 * step) / 24;
          c.beginPath();
          c.arc(w / 2, h / 2, r, from + step * 0.055, from + (step + 1.2) * 0.055);
          c.stroke();
        }
      }
    });
  };

  /** Wind wound in towards the middle in torn streaks. */
  const spiral = (c, w, h, [deep, mid, hot, white]) => {
    const next = random(44);
    c.lineCap = "round";
    const arms = Array.from({ length: 20 }, (_, n) => ({ a: (n / 20) * TAU + 0.3 * next(), r: 0.2 + 0.26 * next(), sweep: 1.1 + 1.1 * next(), wide: 0.5 + next() }));
    for (const [colour, wide, alpha] of [[deep, 0.03, 0.5], [mid, 0.02, 0.9], [white, 0.008, 1]])
      for (const arm of arms)
        for (let step = 0; step < 22; step++) {
          const at = (u) => [w / 2 + Math.cos(arm.a + arm.sweep * u) * w * (arm.r - 0.15 * u), h / 2 + Math.sin(arm.a + arm.sweep * u) * w * (arm.r - 0.15 * u)];
          const u = step / 22;
          c.strokeStyle = clear(step > 15 && colour === mid ? hot : colour, alpha * Math.sin(Math.PI * u) ** 0.8);
          c.lineWidth = w * wide * arm.wide * (0.3 + 0.7 * u);
          c.beginPath();
          c.moveTo(...at(u));
          c.lineTo(...at(u + 0.05));
          c.stroke();
        }
  };
  /** One long split in the ground, widest at the bottom of the picture. */
  const fissure = (c, w, h, [deep, mid, hot, white]) => {
    const next = random(77);
    const points = Array.from({ length: 15 }, (_, n) => [w * (0.5 + (n === 0 ? 0 : 0.2 * (next() - 0.5))), h * (0.96 - 0.92 * (n / 14))]);
    const lines = [{ points, wide: 1 }];
    for (const n of [2, 4, 5, 7, 9, 11]) {
      const side = n % 2 ? 1 : -1;
      lines.push({ wide: 0.45, points: Array.from({ length: 5 }, (_, i) => [points[n][0] + side * w * 0.085 * i * (0.8 + 0.4 * next()), points[n][1] - h * 0.024 * i]) });
    }
    strokeCracks(c, lines, clear(deep, 0.95), w * 0.3);
    glowing(c, mid, w * 0.12, () => strokeCracks(c, lines, mid, w * 0.19));
    strokeCracks(c, lines, hot, w * 0.11);
    strokeCracks(c, lines, white, w * 0.045);
  };
  const shaped = (c, points, w, h) => {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x * w, y * h);
    c.closePath();
  };
  /** A slab of ground heaved up on its end, lit from below. */
  const slab = (c, w, h, [, mid, hot]) => {
    const face = [[0.2, 1], [0.12, 0.42], [0.36, 0.06], [0.7, 0.2], [0.78, 1]];
    c.fillStyle = "#5b4030";
    shaped(c, face, w, h);
    glowing(c, clear(mid, 0.9), w * 0.12, () => c.fill());
    c.fillStyle = "#8a6a4f";
    shaped(c, [[0.12, 0.42], [0.36, 0.06], [0.7, 0.2], [0.46, 0.5]], w, h);
    c.fill();
    c.fillStyle = "#3f2b20";
    shaped(c, [[0.7, 0.2], [0.78, 1], [0.93, 1], [0.84, 0.36]], w, h);
    c.fill();
    const lit = c.createLinearGradient(0, h, 0, h * 0.45);
    lit.addColorStop(0, clear(hot, 0.95));
    lit.addColorStop(0.35, clear(mid, 0.6));
    lit.addColorStop(1, clear(mid, 0));
    c.fillStyle = lit;
    shaped(c, face, w, h);
    c.fill();
  };
  /** A plate of light, tall and pointed at the foot, one bar across it bent like a brow. */
  const shield = (c, w, h, [deep, mid, hot, white]) => {
    const outline = () => {
      c.beginPath();
      c.moveTo(w * 0.14, h * 0.16);
      c.quadraticCurveTo(w * 0.5, h * 0.04, w * 0.86, h * 0.16);
      c.quadraticCurveTo(w * 0.9, h * 0.66, w * 0.5, h * 0.96);
      c.quadraticCurveTo(w * 0.1, h * 0.66, w * 0.14, h * 0.16);
    };
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, clear(hot, 0.75));
    g.addColorStop(1, clear(mid, 0.3));
    c.fillStyle = g;
    outline();
    c.fill();
    c.lineJoin = c.lineCap = "round";
    glowing(c, mid, w * 0.1, () => {
      for (const [colour, wide] of [[deep, 0.1], [mid, 0.07], [white, 0.03]]) {
        c.strokeStyle = colour;
        c.lineWidth = w * wide;
        outline();
        c.stroke();
        c.beginPath();
        c.moveTo(w * 0.28, h * 0.38);
        c.lineTo(w * 0.5, h * 0.5);
        c.lineTo(w * 0.72, h * 0.38);
        c.stroke();
      }
    });
  };
  /** Bent spikes out of the ground, their tips alight. */
  const thorn = (c, w, h, [deep, mid, hot]) => {
    for (const [foot, tip, top, wide] of [[0.28, 0.1, 0.4, 0.09], [0.74, 0.92, 0.32, 0.09], [0.5, 0.58, 0.05, 0.13]]) {
      const g = c.createLinearGradient(0, h, 0, top * h);
      g.addColorStop(0, "#3a1d16");
      g.addColorStop(0.55, deep);
      g.addColorStop(0.85, mid);
      g.addColorStop(1, hot);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo((foot - wide) * w, h);
      c.quadraticCurveTo((foot - 0.6 * wide) * w, (0.5 + 0.5 * top) * h, tip * w, top * h);
      c.quadraticCurveTo((foot + 0.9 * wide) * w, (0.5 + 0.5 * top) * h, (foot + wide) * w, h);
      glowing(c, mid, w * 0.07, () => c.fill());
    }
  };
  /** A war banner of light on its pole, cut to two tails. */
  const banner = (c, w, h, [deep, mid, hot, white]) => {
    c.fillStyle = deep;
    c.fillRect(w * 0.17, h * 0.03, w * 0.07, h * 0.97);
    c.fillStyle = hot;
    c.fillRect(w * 0.185, h * 0.03, w * 0.03, h * 0.97);
    const cloth = c.createLinearGradient(w * 0.2, 0, w, 0);
    cloth.addColorStop(0, hot);
    cloth.addColorStop(0.5, mid);
    cloth.addColorStop(1, hot);
    c.beginPath();
    c.moveTo(w * 0.23, h * 0.07);
    c.bezierCurveTo(w * 0.5, h * 0.02, w * 0.65, h * 0.14, w * 0.96, h * 0.08);
    c.lineTo(w * 0.76, h * 0.25);
    c.lineTo(w * 0.94, h * 0.43);
    c.bezierCurveTo(w * 0.65, h * 0.49, w * 0.5, h * 0.37, w * 0.23, h * 0.43);
    c.closePath();
    c.fillStyle = cloth;
    glowing(c, mid, w * 0.14, () => c.fill());
    c.strokeStyle = white;
    c.lineWidth = w * 0.025;
    c.stroke();
  };
  /** A great sword of light, point down. */
  const sword = (c, w, h, [deep, mid, hot, white]) => {
    const blade = [[0.5, 1], [0.34, 0.86], [0.34, 0.27], [0.66, 0.27], [0.66, 0.86]];
    const hilt = [[0.06, 0.2], [0.94, 0.2], [0.84, 0.27], [0.16, 0.27]];
    for (const [colour, grow, blur] of [[deep, 1, 0], [mid, 0.86, 0.2], [hot, 0.66, 0.1], [white, 0.3, 0.05]]) {
      c.fillStyle = colour;
      glowing(c, mid, w * blur, () => {
        for (const part of [blade, hilt, [[0.44, 0.02], [0.56, 0.02], [0.56, 0.2], [0.44, 0.2]]]) {
          shaped(c, part.map(([x, y]) => [0.5 + (x - 0.5) * grow, y]), w, h);
          c.fill();
        }
      });
    }
  };
  /** A fire standing on the ground, three tongues of it. */
  const flame = (c, w, h, [deep, mid, hot, white]) => {
    const tongue = (x, foot, wide, top, colour, alpha) => {
      const g = c.createLinearGradient(0, foot * h, 0, top * h);
      g.addColorStop(0, clear(colour, 0));
      g.addColorStop(0.18, clear(colour, alpha));
      g.addColorStop(1, clear(colour, alpha * 0.55));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo((x - wide) * w, foot * h);
      c.bezierCurveTo((x - 1.5 * wide) * w, 0.62 * h, (x + 0.2 * wide) * w, (0.5 * top + 0.32) * h, (x - 0.1 * wide) * w, top * h);
      c.bezierCurveTo((x + 0.9 * wide) * w, (0.5 * top + 0.25) * h, (x + 1.5 * wide) * w, 0.66 * h, (x + wide) * w, foot * h);
      c.fill();
    };
    glowing(c, mid, w * 0.12, () => {
      for (const [x, wide, top] of [[0.27, 0.13, 0.42], [0.74, 0.13, 0.34], [0.5, 0.21, 0.04]]) tongue(x, 1, wide, top, mid, 0.9);
    });
    for (const [x, wide, top] of [[0.28, 0.08, 0.56], [0.73, 0.08, 0.5], [0.5, 0.14, 0.24]]) tongue(x, 1, wide, top, hot, 0.95);
    tongue(0.5, 1, 0.07, 0.48, white, 0.95);
    void deep;
  };
  /** Lightning from the top of the picture to its foot. */
  const bolt = (c, w, h, [deep, mid, hot, white]) => {
    const next = random(19);
    const main = Array.from({ length: 9 }, (_, n) => [w * (0.5 + (n === 8 ? 0 : 0.4 * (next() - 0.55))), (h * n) / 8]);
    const fork = [main[4], [main[4][0] + w * 0.12, main[4][1] + h * 0.09], [main[4][0] + w * 0.08, main[4][1] + h * 0.17], [main[4][0] + w * 0.17, main[4][1] + h * 0.25]];
    c.lineJoin = c.lineCap = "round";
    glowing(c, mid, w * 0.16, () => {
      for (const [colour, wide] of [[deep, 0.17], [mid, 0.11], [hot, 0.07], [white, 0.035]])
        for (const [points, share] of [[main, 1], [fork, 0.55]]) {
          c.strokeStyle = colour;
          c.lineWidth = w * wide * share;
          c.beginPath();
          for (const [x, y] of points) c.lineTo(x, y);
          c.stroke();
        }
    });
  };
  /** Sunlight thrown out along the ground, long rays and short. */
  const rays = (c, w, h, [, mid, hot, white]) => {
    for (let n = 0; n < 24; n++) {
      const a = (n * TAU) / 24;
      const far = w * [0.46, 0.27, 0.36, 0.27][n % 4];
      const half = [0.055, 0.03, 0.045, 0.03][n % 4];
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, far);
      g.addColorStop(0.15, clear(white, 0.95));
      g.addColorStop(0.5, clear(hot, 0.8));
      g.addColorStop(1, clear(mid, 0.25));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(w / 2 + Math.cos(a - 0.09) * w * 0.12, h / 2 + Math.sin(a - 0.09) * w * 0.12);
      c.lineTo(w / 2 + Math.cos(a - half) * far, h / 2 + Math.sin(a - half) * far);
      c.lineTo(w / 2 + Math.cos(a + half) * far, h / 2 + Math.sin(a + half) * far);
      c.lineTo(w / 2 + Math.cos(a + 0.09) * w * 0.12, h / 2 + Math.sin(a + 0.09) * w * 0.12);
      c.fill();
    }
  };
  /** A wreath of leaves of light, two and two all the way round. */
  const wreath = (c, w, h, [deep, mid, hot, white]) => {
    c.lineCap = "round";
    glowing(c, mid, w * 0.03, () => {
      for (const [colour, wide] of [[mid, 0.018], [white, 0.006]]) {
        c.strokeStyle = colour;
        c.lineWidth = w * wide;
        circle(c, w / 2, h / 2, w * 0.4);
      }
      for (let n = 0; n < 22; n++)
        for (const side of [-1, 1]) {
          const a = (n * TAU) / 22 + side * 0.03;
          c.save();
          c.translate(w / 2 + Math.cos(a) * w * 0.4, h / 2 + Math.sin(a) * w * 0.4);
          c.rotate(a + Math.PI / 2 + side * 0.75);
          c.fillStyle = side > 0 ? hot : mid;
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(w * 0.035, -w * 0.03, w * 0.085, 0);
          c.quadraticCurveTo(w * 0.035, w * 0.03, 0, 0);
          c.fill();
          c.restore();
        }
    });
    void deep;
  };
  /** Two great wings of light, spread. */
  const wings = (c, w, h, [deep, mid, hot, white]) => {
    for (const [colour, wide, blur] of [[deep, 1.25, 0], [mid, 1, 0.05], [hot, 0.62, 0], [white, 0.2, 0]]) {
      c.fillStyle = clear(colour, colour === deep ? 0.6 : 0.95);
      glowing(c, mid, w * blur, () => {
        for (const side of [-1, 1]) {
          const along = (u) => [w / 2 + side * w * (0.03 + 0.27 * u), h * (0.6 - 0.42 * Math.sin(1.75 * u))];
          for (let n = 0; n < 13; n++) {
            const u = n / 12;
            const long = w * (0.1 + 0.1 * u);
            c.save();
            c.translate(...along(u));
            c.scale(side, 1);
            c.rotate(1.15 - 1.25 * u);
            c.beginPath();
            c.moveTo(-long * 0.1, 0);
            c.quadraticCurveTo(long * 0.5, -w * 0.036 * wide, long, 0);
            c.quadraticCurveTo(long * 0.5, w * 0.03 * wide, -long * 0.1, 0);
            c.fill();
            c.restore();
          }
          c.strokeStyle = c.fillStyle;
          c.lineCap = "round";
          c.lineWidth = w * 0.03 * wide;
          c.beginPath();
          for (let n = 0; n <= 10; n++) c.lineTo(...along(n / 10));
          c.stroke();
        }
      });
    }
  };
  /** A bird's foot coming down, its talons spread: three in front and a short one behind, each ending in a hook. */
  const talon = (c, w, h, [deep, mid, hot, white]) => {
    const TOES = [[-0.36, 0.86, -0.5], [0, 0.97, -0.12], [0.36, 0.86, 0.5], [-0.15, 0.66, -0.2]];
    for (const [colour, thick] of [[deep, 1.35], [mid, 1], [hot, 0.55], [white, 0.18]]) {
      c.fillStyle = clear(colour, colour === deep ? 0.75 : 1);
      glowing(c, mid, colour === mid ? w * 0.06 : 0, () => {
        const blob = (x, y, r) => { c.beginPath(); c.arc(x * w, y * h, r * w * thick, 0, TAU); c.fill(); };
        // The leg, down to the palm.
        for (let n = 0; n <= 20; n++) blob(0.5, 0.03 + 0.016 * n, 0.045 + 0.0012 * n);
        for (const [out, down, bow] of TOES)
          for (let n = 0; n <= 160; n++) {
            const u = n / 160;
            // Out from the palm over a knuckle, then the hook, thinning to a point and bent back in.
            const x = 0.5 + out * Math.sin(Math.min(1, u * 1.25) * (Math.PI / 2)) - 0.35 * bow * Math.max(0, u - 0.68);
            const y = 0.35 + (down - 0.35) * u ** 1.35;
            blob(x, y, u < 0.62 ? 0.052 - 0.012 * u : 0.05 * (1 - (u - 0.62) / 0.4) + 0.002);
          }
      });
    }
    // The leg comes out of nothing.
    const fade = c.createLinearGradient(0, 0, 0, h * 0.32);
    fade.addColorStop(0, "#000");
    fade.addColorStop(1, "#0000");
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = fade;
    c.fillRect(0, 0, w, h * 0.32);
    c.globalCompositeOperation = "source-over";
  };
  /** A hawk of light diving, seen from in front of where it lands: beak down, wings swept up behind it. */
  const stoop = (c, w, h, [deep, mid, hot, white]) => {
    for (const [colour, wide] of [[deep, 1.35], [mid, 1], [hot, 0.6], [white, 0.2]]) {
      c.fillStyle = clear(colour, colour === deep ? 0.65 : 0.96);
      glowing(c, mid, colour === mid ? w * 0.06 : 0, () => {
        const feather = (x, y, long, thick, lean) => {
          c.save();
          c.translate(x, y);
          c.rotate(lean);
          c.beginPath();
          c.moveTo(0, long * 0.08);
          c.quadraticCurveTo(-thick * wide, -long * 0.45, 0, -long);
          c.quadraticCurveTo(thick * wide, -long * 0.45, 0, long * 0.08);
          c.fill();
          c.restore();
        };
        for (const side of [-1, 1]) for (let n = 0; n < 9; n++) {
          const u = n / 8;
          feather(w * (0.5 + side * (0.06 + 0.2 * u)), h * (0.66 - 0.24 * Math.sin(1.9 * u)), h * (0.2 + 0.2 * u), w * 0.055, side * (0.12 + 0.3 * u));
        }
        for (const n of [-1, 0, 1]) feather(w * (0.5 + 0.03 * n), h * 0.5, h * 0.27, w * 0.05, 0.2 * n);
        // The body, to its beak.
        c.beginPath();
        c.moveTo(w * 0.5, h * 0.97);
        c.bezierCurveTo(w * (0.5 - 0.15 * wide), h * 0.8, w * (0.5 - 0.1 * wide), h * 0.56, w * 0.5, h * 0.42);
        c.bezierCurveTo(w * (0.5 + 0.1 * wide), h * 0.56, w * (0.5 + 0.15 * wide), h * 0.8, w * 0.5, h * 0.97);
        c.fill();
      });
    }
  };
  /** One cut: a thin crescent, thickest in the middle, from the lower left up to the right. */
  const crescent = (c, w, h, off, colours) => {
    for (const [colour, thick] of colours) {
      c.fillStyle = colour;
      c.beginPath();
      c.moveTo(w * (0.1 + off), h * (0.86 + off * 0.5));
      c.quadraticCurveTo(w * (0.4 - 0.9 * thick + off), h * (0.38 - thick + off * 0.5), w * (0.88 + off), h * (0.1 + off * 0.5));
      c.quadraticCurveTo(w * (0.44 + 0.9 * thick + off), h * (0.46 + thick + off * 0.5), w * (0.1 + off), h * (0.86 + off * 0.5));
      c.fill();
    }
  };
  const cut = (c, w, h, [deep, mid, hot, white]) => glowing(c, mid, w * 0.06, () => crescent(c, w, h, 0, [[clear(deep, 0.8), 0.11], [mid, 0.08], [hot, 0.045], [white, 0.018]]));
  /** Three cuts side by side, as a claw rakes. */
  const claw = (c, w, h, [deep, mid, hot, white]) => glowing(c, mid, w * 0.05, () => { for (const off of [-0.15, 0, 0.14]) crescent(c, w, h, off, [[clear(deep, 0.75), 0.055], [mid, 0.038], [hot, 0.02], [white, 0.004]]); });
  /** Sparks thrown out from a blow, all in one picture: it is made bigger as they fly. */
  const burst = (c, w, h, [deep, mid, hot, white]) => {
    const next = random(29);
    c.lineCap = "round";
    const sparks = Array.from({ length: 26 }, (_, n) => ({ a: ((n + 0.7 * next()) / 26) * TAU, far: 0.24 + 0.22 * next(), long: 0.05 + 0.12 * next(), wide: 0.5 + next() }));
    for (const [colour, wide, alpha] of [[deep, 0.024, 0.55], [mid, 0.017, 1], [hot, 0.01, 1], [white, 0.004, 1]])
      for (const spark of sparks) {
        const at = (far) => [w / 2 + Math.cos(spark.a) * w * far, h / 2 + Math.sin(spark.a) * w * far];
        const [from, to] = [at(spark.far - spark.long), at(spark.far)];
        const g = c.createLinearGradient(...from, ...to);
        g.addColorStop(0, clear(colour, 0));
        g.addColorStop(1, clear(colour, alpha));
        c.strokeStyle = g;
        c.lineWidth = w * wide * spark.wide;
        c.beginPath();
        c.moveTo(...from);
        c.lineTo(...to);
        c.stroke();
      }
    for (const spark of sparks) radial(c, w / 2 + Math.cos(spark.a) * w * spark.far, h / 2 + Math.sin(spark.a) * w * spark.far, w * 0.02 * spark.wide, [[0, white], [0.5, clear(hot, 0.8)], [1, clear(mid, 0)]]);
  };
  /** The way something fast and sharp went, bottom to top: a hard white line in its colour, in a dark one so it shows on grass. */
  const streak = (c, w, h, [deep, mid, hot, white]) => {
    for (const [colour, half, alpha] of [[deep, 0.3, 0.6], [mid, 0.22, 1], [hot, 0.13, 1], [white, 0.06, 1]]) {
      const g = c.createLinearGradient(0, h, 0, 0);
      g.addColorStop(0, clear(colour, 0));
      g.addColorStop(0.7, clear(colour, alpha));
      g.addColorStop(1, clear(colour, alpha));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(w / 2, 0);
      c.quadraticCurveTo(w * (0.5 + half), h * 0.14, w * (0.5 + half * 0.55), h * 0.4);
      c.lineTo(w / 2, h);
      c.lineTo(w * (0.5 - half * 0.55), h * 0.4);
      c.quadraticCurveTo(w * (0.5 - half), h * 0.14, w / 2, 0);
      c.fill();
    }
  };
  /** One rolling head of smoke, lit from above. */
  /** One soft head of smoke, lit from above: a few big lobes run together, so a cloud of them is a cloud and not a heap of balls. */
  const billow = (c, w, h) => {
    const lobes = [[0.5, 0.52, 0.27], [0.33, 0.56, 0.17], [0.67, 0.57, 0.17], [0.4, 0.38, 0.17], [0.61, 0.37, 0.16], [0.5, 0.68, 0.17]];
    c.filter = `blur(${w * 0.035}px)`;
    c.fillStyle = "#B9B2CC";
    for (const [x, y, r] of lobes) {
      c.beginPath();
      c.arc(x * w, y * h, r * w, 0, TAU);
      c.fill();
    }
    c.filter = "none";
    c.globalCompositeOperation = "source-atop";
    const light = c.createLinearGradient(0, h * 0.15, 0, h * 0.9);
    light.addColorStop(0, "#F3F0FA");
    light.addColorStop(0.45, "#CBC5DB00");
    light.addColorStop(1, "#7F7799");
    c.fillStyle = light;
    c.fillRect(0, 0, w, h);
    c.filter = `blur(${w * 0.04}px)`;
    c.fillStyle = "#FFFFFF66";
    for (const [x, y, r] of lobes.slice(1, 5)) {
      c.beginPath();
      c.arc((x - 0.02) * w, (y - 0.05) * h, r * w * 0.5, 0, TAU);
      c.fill();
    }
    c.filter = "none";
    c.globalCompositeOperation = "source-over";
  };

  const PAINT = { glow, ring, cracks, crater, pillar, runesFire: runes("fire"), runesArcane: runes("arcane"), runesStorm: runes("storm"), glyphFire: glyph("fire"), glyphArcane: glyph("arcane"), glyphStorm: glyph("storm"), knives, spiral, fissure, slab, shield, thorn, banner, sword, flame, bolt, rays, wreath, wings, talon, stoop, cut, claw, burst, streak, billow, sigilArcher, sigilHoly, slash, fan, trail, meteor, lightArrow, ember, gleam, shard, feather, swirl, gust, smoke: (c, w, h, tint) => puff(c, w, h, tint, 0.34), dust: (c, w, h, tint) => puff(c, w, h, tint, 0.26) };
  globalThis.paint = (name, w, h, tint) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    PAINT[name](canvas.getContext("2d"), w, h, tint);
    return canvas.toDataURL("image/webp", 0.86);
  };
};

/** file name: painter, width, height, tint. */
const PICTURES = JSON.parse(readFileSync(fileURLToPath(new URL("./plains-grand.json", import.meta.url)), "utf8"));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ ...PINNED });
  await page.evaluate(painters);
  mkdirSync(out, { recursive: true });
  let bytes = 0;
  const shown = [];
  for (const [file, [painter, w, h, tint]] of Object.entries(PICTURES)) {
    const url = await page.evaluate(([name, wide, high, colours]) => globalThis.paint(name, wide, high, colours), [painter, w, h, TINTS[tint]]);
    const data = Buffer.from(url.split(",")[1], "base64");
    writeFileSync(join(out, `${file}.webp`), data);
    bytes += data.length;
    shown.push(`<figure><img src="${url}"><figcaption>${file}</figcaption></figure>`);
  }
  console.log(`${shown.length} pictures, ${Math.round(bytes / 1024)} KB, in ${out}`);
  const sheet = option("sheet", null);
  if (sheet) {
    await page.setContent(`<style>body{background:#5d8a4c;margin:8px;display:flex;flex-wrap:wrap;gap:8px;font:12px sans-serif;color:#fff}figure{margin:0}img{height:190px;display:block}</style>${shown.join("")}`);
    await page.screenshot({ path: resolve(sheet), fullPage: true });
  }
} finally {
  await browser.close();
}
