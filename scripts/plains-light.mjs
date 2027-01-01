#!/usr/bin/env node
// node scripts/plains-light.mjs. Rebuild the masks, then composite from the original
// field and sprite paintings into assets/images/plains/lit. Run after changing a layout or replacing art.
import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { chromium } from "playwright";
import { runnerImport } from "vite";
import { PINNED } from "./lib/pinnedBrowser.mjs";
import { bake } from "./lib/plainsBake.mjs";
import { PICTURE_SCALE } from "./lib/plainsFieldGuide.mjs";

const { PLAINS } = (await runnerImport(new URL("../shared/plains.ts", import.meta.url).pathname, { configFile: false, logLevel: "silent" })).module;
const STATION_LAMPS = {
  metro1: { cool: [[3.4, 3.4], [7.2, 4.6], [21.6, 3.2], [25.6, 2.6], [29, 4.4]], warm: [[4.2, 13], [9.6, 13.4], [15.4, 13.2], [27.4, 12.8, 0.8]] },
  metro3: { cool: [[4.4, 2.6], [11.6, 2.4, 0.8], [23.4, 2.4, 0.8], [29.4, 3]], warm: [[2.3, 16.2, 0.55], [15.6, 17.4], [21.4, 18], [29, 17.8]] },
  metro4: { cool: [[3.6, 3.2], [8.4, 2.4, 0.7], [13.4, 2.6, 0.7], [21.6, 2.2, 0.7], [26.6, 7.2, 0.7]], warm: [[4.6, 17.8], [10.4, 19, 0.7], [23.2, 18.8, 0.7], [26.8, 14, 0.7], [32.6, 5.4, 0.9], [32.6, 10.5], [32.6, 15.6, 0.9]] },
};
const PICTURE_WIDE = 768;
const lampsOn = (map) => {
  const { art, edges } = PLAINS[map].layout;
  const unit = PICTURE_WIDE / (art.maxX - art.minX);
  const tall = ((art.maxZ - art.minZ) * PICTURE_SCALE.down) / ((art.maxX - art.minX) * PICTURE_SCALE.across);
  const deep = (PICTURE_WIDE * tall) / (art.maxZ - art.minZ);
  const on = ([x, z, wide]) => [(x + edges.minX - art.minX) * unit, (z + edges.minZ - art.minZ) * deep, wide];
  const middle = (edges.maxZ - edges.minZ) / 2;
  const lamps = (PLAINS[map].lamps ?? []).map((lamp) => [lamp.x - edges.minX, lamp.z - edges.minZ]);
  const { cool, warm } = STATION_LAMPS[map] ?? { cool: lamps.filter(([, z]) => z < middle), warm: lamps.filter(([, z]) => z >= middle) };
  return { unit, deep, tall, cool: cool.map(on), warm: warm.map(on) };
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ ...PINNED });
  const draw = async (name, colours) => {
    const data = await page.evaluate((palette) => {
      const canvas = document.createElement("canvas");
      const outdoor = Array.isArray(palette);
      const halo = palette === "halo";
      const sunny = palette === "sun";
      const indoor = !outdoor && Boolean(palette?.cool);
      canvas.width = outdoor ? 384 : indoor ? 768 : sunny ? 192 : 128;
      canvas.height = outdoor ? 215 : indoor ? Math.round(768 * palette.tall) : sunny ? 72 : 48;
      const c = canvas.getContext("2d");
      let seed = 385;
      const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
      const wash = (x, y, w, h, colour, alpha) => {
        c.save();
        c.translate(x, y);
        c.scale(w, h);
        c.globalAlpha = alpha;
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, colour);
        g.addColorStop(0.55, colour + "8c");
        g.addColorStop(1, colour + "00");
        c.fillStyle = g;
        c.fillRect(-1, -1, 2, 2);
        c.restore();
      };
      if (halo) {
        wash(64, 24, 64, 24, "#7FF0D8", 0.38);
        wash(64, 24, 40, 13, "#7FF0D8", 0.4);
      } else if (sunny) {
        c.filter = "blur(2.5px)";
        wash(106, 38, 78, 25, "#1B3350", 0.46);
        c.filter = "none";
        wash(74, 24, 56, 18, "#122A3C", 0.4);
        wash(74, 23, 44, 12, "#0C202E", 0.6);
      } else if (!palette) {
        wash(64, 24, 64, 24, "#0B3541", 0.38);
        wash(64, 24, 40, 13, "#112C37", 0.4);
      } else if (indoor) {
        c.fillStyle = "#14385320";
        c.fillRect(0, 0, canvas.width, canvas.height);
        const { unit, deep } = palette;
        for (const [x, y, wide = 1] of palette.cool) wash(x, y, unit * 2.7 * wide, deep * 2.6 * wide, "#CDFAFF", 0.5);
        for (const [x, y, wide = 1] of palette.warm) wash(x, y, unit * 2.7 * wide, deep * 2.6 * wide, "#FFDF98", 0.5);
      } else {
        c.scale(canvas.width / 1024, canvas.height / 572);
        const [cool, warm, fleck, strength] = palette;
        seed += parseInt(cool.slice(1), 16);
        c.fillStyle = cool;
        c.globalAlpha = strength;
        c.fillRect(0, 0, 1024, 572);
        wash(0, 40, 620, 520, cool, 0.4);
        wash(990, 510, 470, 470, cool, 0.36);
        // Slanting bands, broken up into pools where the light reaches the ground.
        c.save();
        c.transform(1, 0, -0.57, 1, 0, 0);
        for (const x of [320, 685, 840, 1260]) {
          wash(x, 240, 178, 710, warm, 0.36);
          wash(x - 54, 290, 24, 630, warm, 0.18);
          wash(x - 88, 290, 6, 610, warm, 0.14);
        }
        c.restore();
        for (let i = 0; i < 85; i++) {
          const x = random() * 1024;
          const y = random() * 572;
          const tint = i % 3 ? warm : cool;
          wash(x, y, 48 + random() * 76, 24 + random() * 36, tint, 0.19);
          for (let j = 0; j < 13; j++) {
            const px = x + random() * 128 - 64;
            const py = y + random() * 58 - 29;
            const r = 2 + random() * 9;
            wash(px, py, r, r * 0.56, tint, 0.26);
          }
        }
        for (let i = 0; i < 560; i++) {
          const x = random() * 1024;
          const y = random() * 572;
          c.globalAlpha = 0.24 + random() * 0.42;
          c.fillStyle = i % 3 ? fleck : cool;
          c.beginPath();
          c.ellipse(x, y, 0.6 + random() * 2, 0.8, -random() * 0.6, 0, 2 * Math.PI);
          c.fill();
          if (i % 11 === 0) wash(x, y, 7, 6, fleck, 0.48);
        }
      }
      // A wide or tall window can show the background beyond any edge.
      if (outdoor || indoor) {
        c.resetTransform();
        c.globalAlpha = 1;
        c.globalCompositeOperation = "destination-in";
        for (const [x, y, inset] of [[canvas.width, 0, 0.06], [0, canvas.height, 0.1]]) {
          const fade = c.createLinearGradient(0, 0, x, y);
          for (const at of [0, inset, 1 - inset, 1]) fade.addColorStop(at, at === 0 || at === 1 ? "transparent" : "black");
          c.fillStyle = fade;
          c.fillRect(0, 0, canvas.width, canvas.height);
        }
      }
      // Keep the translucent pictures small enough for over-the-air updates.
      const pixels = c.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < pixels.data.length; i++) {
        const step = i % 4 === 3 ? (indoor ? 2 : 6) : indoor ? 5 : 20;
        pixels.data[i] = Math.round(pixels.data[i] / step) * step;
      }
      c.putImageData(pixels, 0, 0);
      return canvas.toDataURL();
    }, colours);
    // Keep repeated RGBA values intact for deflate instead of filtering neighbouring pixels.
    const png = PNG.sync.read(Buffer.from(data.split(",")[1], "base64"));
    writeFileSync(new URL(`../assets/images/plains/${name}.png`, import.meta.url), PNG.sync.write(png, { filterType: 0, deflateStrategy: 0 }));
  };
  await draw("crystal-halo", "halo");
  for (const [map, name] of [["metro1", "station"], ["metro2", "junction"], ["metro3", "depot"], ["metro4", "terminus"]]) await draw(`${name}-light`, lampsOn(map));
  await draw("foot-shade", null);
  await draw("sun-shade", "sun");
  await draw("meadow-light", ["#006C68", "#FFEB87", "#FFFFD8", 0.21]);
  await draw("forest-light", ["#063E56", "#CCF883", "#F4FFAC", 0.25]);
  await draw("frost-light", ["#4458A2", "#D8FFFF", "#FFFFFF", 0.13]);
  await draw("sand-light", ["#704D82", "#FFE1A0", "#FFFAD9", 0.14]);
  await bake(page);
} finally {
  await browser.close();
}
