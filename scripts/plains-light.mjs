#!/usr/bin/env node
// node scripts/plains-light.mjs. Rebuild the masks, then composite from the original
// field and sprite paintings into assets/images/plains/lit. Run after changing a layout or replacing art.
import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { chromium } from "playwright";
import { PINNED } from "./lib/pinnedBrowser.mjs";
import { bake } from "./lib/plainsBake.mjs";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ ...PINNED });
  const draw = async (name, colours) => {
    const data = await page.evaluate((palette) => {
      const canvas = document.createElement("canvas");
      const outdoor = Array.isArray(palette);
      const halo = palette === "halo";
      const sunny = palette === "sun";
      const indoor = palette === "station" || palette === "junction" || palette === "depot" || palette === "terminus";
      canvas.width = outdoor ? 384 : indoor ? 768 : sunny ? 192 : 128;
      canvas.height = outdoor ? 215 : palette === "station" ? 429 : palette === "junction" || palette === "depot" || palette === "terminus" ? 452 : sunny ? 72 : 48;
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
      } else if (palette === "station") {
        // Two rows of overhead lights leave the track and its signals clear.
        c.fillStyle = "#14385338";
        c.fillRect(0, 0, canvas.width, canvas.height);
        for (let x = 64; x < canvas.width; x += 128) {
          wash(x, 150, 86, 98, "#CDFAFF", 0.52);
          wash(x, 336, 86, 68, "#FFEBAB", 0.43);
        }
      } else if (palette === "junction") {
        // The Metro 2 (34 by 20, 22.6 px a unit): a row of lights on each of its four platforms, clear of the line across
        // (y 198 to 254) and the line down (x 356 to 412).
        c.fillStyle = "#14385338";
        c.fillRect(0, 0, canvas.width, canvas.height);
        for (const x of [72, 182, 292, 476, 586, 696]) {
          wash(x, 100, 58, 78, "#CDFAFF", 0.52);
          wash(x, 352, 58, 72, "#FFEBAB", 0.43);
        }
      } else if (palette === "depot") {
        // The Metro 3: a row of lights over each wide platform, behind each row of carriages, clear of the sidings and the
        // live line (measured on field-metro-3.jpg, whose back wall takes its top: the line is at y 233 to 286 of this
        // picture, the north platform 74 to 166 and the south one 355 to 448).
        c.fillStyle = "#14385338";
        c.fillRect(0, 0, canvas.width, canvas.height);
        for (const x of [72, 196, 320, 448, 572, 696]) {
          wash(x, 120, 62, 40, "#CDFAFF", 0.5);
          wash(x, 402, 62, 40, "#FFEBAB", 0.43);
        }
      } else if (palette === "terminus") {
        // The Metro 4: lamps over the platforms round the engine's loop, clear of its rails and spurs, and a warm row over
        // the concourse east of the barrier (measured on field-metro-4.jpg: the loop is x 155 to 548 and y 139 to 381 of
        // this picture, the north spur x 335 to 389, the west spur y 237 to 283, the barrier x 602 to 646).
        c.fillStyle = "#14385338";
        c.fillRect(0, 0, canvas.width, canvas.height);
        for (const [x, y] of [[70, 130], [70, 380], [230, 100], [480, 100], [260, 420], [450, 420]]) wash(x, y, 56, 36, "#CDFAFF", 0.5);
        // The strip between the loop and the barrier is narrow: a smaller lamp, so it doesn't light the rails.
        wash(575, 260, 30, 44, "#CDFAFF", 0.5);
        for (const y of [110, 250, 390]) wash(710, y, 56, 40, "#FFEBAB", 0.45);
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
        const step = i % 4 === 3 ? 6 : 20;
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
  await draw("station-light", "station");
  await draw("junction-light", "junction");
  await draw("depot-light", "depot");
  await draw("terminus-light", "terminus");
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
