// Run node scripts/arcade-art.mjs to repaint the scenery at source resolution.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { PINNED } from "./lib/pinnedBrowser.mjs";
import { arcadeHashes } from "./lib/arcadeHashes.mjs";

function paint() {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d");
  const art = {};
  const save = (name) => { art[name] = canvas.toDataURL().split(",")[1]; };
  const size = (w, h) => {
    canvas.width = w;
    canvas.height = h;
  };
  const fill = (colour, path) => {
    c.fillStyle = colour;
    c.fill(new Path2D(path));
  };
  const wash = (height, ...colours) => {
    const gradient = c.createLinearGradient(0, 0, 0, height);
    colours.forEach((colour, i) => gradient.addColorStop(i / (colours.length - 1), colour));
    return gradient;
  };
  let seed = 793;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const at = (x, y, w, h, draw) => {
    c.save();
    c.translate(x, y);
    c.scale(w, h);
    draw();
    c.restore();
  };

  // Warm horizon light shines through the thin parts of the two tinted masks.
  size(960, 270);
  c.fillStyle = wash(270, "#35578645", "#fff7da00", "#ffe9b9af", "#fff0cbdb", "#fff0cb00");
  c.fillRect(0, 0, 960, 270);
  for (const [x, y, w, h] of [[62, 85, 1.3, 0.8], [705, 52, 0.72, 0.5], [526, 133, 1.08, 0.9], [276, 113, 0.6, 0.45]]) {
    at(x, y, w, h, () => {
      fill("#fff8df83", "M0 0 Q39 -2 49 -10 Q58 -17 70 -14 Q89 -34 122 -20 Q139 -14 183 -19 Q158 -11 121 -9 L143 -5Z");
      fill("#fffcec87", "M25 -5 Q60 -11 72 -21 Q95 -35 125 -22 L170 -20 Q126 -18 111 -20 Q85 -23 77 -13Z");
      fill("#fff8dca1", "M62 5 L188 -6 156 0Z M-24 1 L37 -6 13 -2Z");
    });
  }
  save("swoop-sky");

  size(1536, 360);
  // Each face meets its neighbour on the same skyline. Keep the ends level.
  const ridge = [[0, 138], [103, 87], [153, 103], [276, 29], [318, 66], [362, 56], [512, 149], [670, 81],
    [709, 84], [834, 13], [902, 69], [946, 48], [1065, 130], [1111, 121], [1260, 44], [1390, 118], [1450, 104], [1536, 138]];
  fill(wash(360, "#ffffff82", "#ffffff36", "#ffffff1a"), "M0 105 Q164 17 306 45 T632 88 Q714 97 769 59 T1096 75 Q1280 -18 1536 105 V360 H0Z");
  fill(wash(360, "#ffffffae", "#ffffff61", "#ffffff22"), "M" + ridge.map(([x, y]) => x + " " + y).join(" L") + " V360 H0Z");
  for (const [x, y, scale] of [[276, 29, 1], [834, 13, 1.08], [1260, 44, 0.93]]) {
    at(x, y, scale, scale, () => {
      fill("#ffffff56", "M0 0 L39 36 24 34 56 78 31 67 92 130 8 85 18 92 -23 91 -4 40 -21 51Z");
      fill("#ffffff39", "M-15 22 L-57 70 -43 68 -110 131 -57 101 -32 65Z M63 64 L106 89 132 123 95 101Z");
      c.globalCompositeOperation = "destination-out";
      fill("#ffffff99", "M0 0 L-62 39 -39 30 -43 41 -5 16 0 32 10 21 29 31Z");
    });
  }
  save("swoop-peaks");

  size(1536, 280);
  fill(wash(280, "#ffffffd4", "#ffffff8f", "#ffffff33"), "M0 85 C140 85 134 14 270 43 S455 168 628 76 S790 39 927 84 S1183 18 1291 36 S1455 85 1536 85 V280 H0Z");
  fill("#ffffff66", "M0 135 Q164 177 380 108 T753 97 Q839 153 1015 145 Q1407 65 1536 135 V280 H0Z");
  for (const [x, y, w, h] of [[232, 111, 212, 61], [529, 153, 137, 38], [762, 96, 282, 52], [1248, 109, 236, 58]]) {
    at(x, y, w / 200, 1, () => {
      fill(wash(66, "#ffffff85", "#ffffff00"), "M-120 12 Q-32 -42 118 12 Q23 33 -110 65Z");
    });
    for (let i = 0; i < w; i += 5 + random() * 10) {
      const rise = Math.sin(i / w * Math.PI);
      at(x - w / 2 + i, y - rise * 18 + random() * 14, 0.45 + random() * 0.7, (0.12 + random() * rise) * h / 60, () => {
        fill("#ffffffad", "M-3 7 L-12 2 -6 -11 -9 -9 -3 -29 -6 -26 0 -62 6 -29 4 -31 10 -12 6 -15 12 3 3 5Z");
      });
    }
  }
  save("swoop-woods");
  return art;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ ...PINNED });
  const art = await page.evaluate(paint);
  for (const [name, data] of Object.entries(art)) {
    writeFileSync(new URL("../assets/images/arcade/" + name + ".png", import.meta.url), Buffer.from(data, "base64"));
  }
  writeFileSync(new URL("./lib/arcadeHashes.json", import.meta.url), JSON.stringify(arcadeHashes(), null, 2) + "\n");
} finally {
  await browser.close();
}
