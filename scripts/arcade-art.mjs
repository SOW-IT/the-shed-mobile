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
  save("swoop-sky");

  // One continuous image, even across a fractional native transform. Copy
  // pixels verbatim so the two ends of a scroll cycle are identical.
  const range = (name) => {
    const tile = c.getImageData(0, 0, canvas.width, canvas.height);
    size(tile.width * 2, tile.height);
    c.putImageData(tile, 0, 0);
    c.putImageData(tile, tile.width, 0);
    save(name);
  };
  size(1536, 360);
  // Each face meets its neighbour on the same skyline. Keep the ends level.
  const ridge = [[0, 138], [103, 87], [153, 103], [276, 29], [318, 66], [362, 56], [512, 149], [670, 81],
    [709, 84], [779, 61], [834, 13], [854, 42], [902, 69], [946, 48], [1065, 130], [1111, 121], [1224, 51], [1260, 44], [1284, 64], [1320, 73], [1390, 118], [1450, 104], [1536, 138]];
  fill(wash(360, "#ffffff82", "#ffffff36", "#ffffff1a"), "M0 105 Q164 17 306 45 T632 88 Q714 97 769 59 T1096 75 Q1280 -18 1536 105 V360 H0Z");
  fill(wash(360, "#ffffffae", "#ffffff61", "#ffffff22"), "M" + ridge.map(([x, y]) => x + " " + y).join(" L") + " V360 H0Z");
  const summits = [
    [276, 29, 1, "M0 0 L-62 39 -39 30 -43 41 -5 16 0 32 10 21 29 31Z"],
    [834, 13, 1.08, "M0 0 L-51 45 -23 30 -30 44 -5 21 5 48 10 27 32 37 17 25Z"],
    [1260, 44, 0.93, "M0 0 L-39 8 -78 40 -34 20 -25 31 -1 13 14 26 12 16 60 31 26 21Z"],
  ];
  for (const [x, y, scale, snow] of summits) {
    at(x, y, scale, scale, () => {
      fill("#ffffff56", "M0 0 L39 36 24 34 56 78 31 67 92 130 8 85 18 92 -23 91 -4 40 -21 51Z");
      fill("#ffffff39", "M-15 22 L-57 70 -43 68 -110 131 -57 101 -32 65Z M63 64 L106 89 132 123 95 101Z");
      c.globalCompositeOperation = "destination-out";
      fill("#ffffff99", snow);
    });
  }
  range("swoop-peaks");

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
  range("swoop-woods");
  // Dash's sky and distant landscape turn at different speeds. Keep the
  // washes transparent so the run's sunset still colours the whole sky.
  size(8, 500);
  c.fillStyle = wash(500, "#468bccac", "#79cbe057", "#ffebbd9a", "#ffce97e6");
  c.fillRect(0, 0, 8, 500);
  save("dash-light");
  size(1200, 500);
  for (const [x, y, w, h] of [[120, 109, 1, 1], [468, 365, 1.37, 0.85], [816, 278, 1.53, 1.42], [1164, 193, 1.13, 1.06]]) {
    for (const wrap of [-1200, 0, 1200]) {
      at(x + wrap, y, w, h, () => {
        fill("#fff7ecdf", "M-93 11 Q-75 1 -57 2 Q-50 -17 -31 -11 Q-12 -44 23 -34 Q45 -35 52 -9 Q70 -14 80 1 L116 9 Q40 21 -93 11");
        fill("#ffffffdf", "M-64 4 Q-54 -13 -31 -11 Q-6 -47 23 -34 Q-14 -28 -18 -2 Q-43 -6 -64 4");
        fill("#caa7b535", "M-52 11 Q-26 6 17 3 L-7 -1 Q17 -17 43 -8 L32 -25 Q48 -18 52 -8 Q74 -11 84 5Z");
        fill("#fff9eac4", "M-107 22 L-17 16 -28 21Z M33 25 L90 18 142 20Z");
      });
    }
  }
  save("dash-clouds");

  const barn = (x, y, k) => at(x, y, k, k, () => {
    fill("#923f40", "M-48 0 V-42 L-16 -70 18 -41 V0Z");
    fill("#b65941", "M16 -41 H58 V0 H16Z");
    fill("#604553", "M-55 -39 L-16 -77 28 -77 66 -39 15 -39 -16 -65 -46 -39Z");
    fill("#f1c17d", "M-55 -39 L-17 -77 29 -77 39 -68 -15 -69 -48 -39Z");
    fill("#ffdc9e", "M-32 0 V-33 H0 V0Z M-21 -52 H-10 V-42 H-21Z");
    fill("#703e45", "M-28 0 V-29 H-4 V0Z M25 -30 H36 V-14 H25Z M43 -30 H52 V-14 H43Z");
  });
  const grove = (x, y, scale, pine) => at(x, y, scale, scale, () => {
    if (pine) {
      fill("#255663", "M-21 1 L-10 -21 -17 -17 -6 -40 -13 -36 0 -81 13 -37 8 -39 17 -17 12 -21 24 1Z");
      fill("#539478", "M-21 1 L-10 -21 -17 -17 -6 -40 -13 -36 0 -81 4 -44 -2 -50 2 -30 -5 -34 3 -11 -6 -16Z");
    } else {
      fill("#366c5b", "M-4 0 V-18 C-38 -18 -36 -53 -20 -56 C-16 -88 28 -77 25 -46 C46 -33 29 -12 3 -17 V0Z");
      fill("#81ad61", "M-23 -27 Q-41 -41 -20 -56 Q-8 -88 18 -65 Q27 -47 10 -38 L5 -45 Q-3 -27 -23 -27");
      fill("#bbce71", "M-30 -45 Q-28 -55 -18 -56 Q-13 -78 8 -70 Q-8 -63 -4 -54Z");
    }
  });
  for (const world of ["garden", "forest", "farm"]) {
    size(1280, 288);
    const forest = world === "forest";
    const farm = world === "farm";
    fill(wash(288, "#7898ad", "#92b4b8", "#ffdfa6"), "M0 101 Q105 101 172 60 T396 77 T684 62 T894 95 T1136 75 Q1202 101 1280 101 V288 H0Z");
    fill(forest ? "#508689" : "#75a495", "M0 136 Q88 136 178 123 T436 139 Q638 39 821 120 T1100 123 Q1192 136 1280 136 V288 H0Z");
    for (let x = 0; x < 1280; x += 6 + random() * 19) {
      const y = 148 + 24 * Math.sin(x * Math.PI / 320);
      const k = (0.28 + random() * 0.58) * (forest ? 1.6 : 1);
      for (const px of [x, x - 1280, x + 1280]) grove(px, y, k, forest || x < 235 || x > 1060);
    }
    fill(wash(288, "#dddc9700", "#c9ddb244", "#fff5e2bf"), "M0 0 H1280 V288 H0Z");
    fill(farm ? "#dfbf66" : forest ? "#518577" : "#a1c875", "M0 138 C200 138 183 201 418 144 S712 199 850 144 S1060 138 1280 138 V288 H0Z");
    fill(farm ? "#b69a50" : forest ? "#396d69" : "#78a66e", "M0 187 Q116 187 277 174 T568 188 T879 162 T1108 198 Q1209 187 1280 187 V288 H0Z");
    if (farm) {
      for (let i = 0; i < 11; i++) {
        fill("#fff1a389", `M${826 + i * 11} 145 l${-130 + i * 19} 40 h12Z`);
      }
    }
    for (const [x, y, k] of [[221, 194, 0.8], [679, 212, 1.04], [1136, 191, 0.72]]) {
      barn(x, y, farm ? k * 1.25 : k);
      grove(x - k * 55, y, k * 1.25, forest);
    }
    fill(forest ? "#2e6960" : farm ? "#b5c96b" : "#659b61", "M0 191 C175 191 213 178 429 215 S763 144 983 178 S1100 191 1280 191 V288 H0Z");
    for (let x = 0; x < 1280; x += 13 + random() * 40) {
      const k = 0.42 + random() * (forest ? 1.48 : 0.75);
      const y = 246 + Math.sin(x * Math.PI / 160) * 16;
      for (const px of [x, x - 1280, x + 1280]) grove(px, y, k, forest || (farm && x < 510));
    }
    fill(forest ? "#2b5950" : farm ? "#99ae54" : "#488453", "M0 234 Q180 234 289 256 T649 226 T1002 247 Q1119 234 1280 234 V288 H0Z");
    save("dash-" + world);
  }
  // Flap. Leave the sky transparent for the live sunset and the moving sun.
  size(192, 192);
  const gleam = c.createRadialGradient(96, 96, 18, 96, 96, 96);
  gleam.addColorStop(0, "#fff6bb97");
  gleam.addColorStop(1, "#fff6bb00");
  c.fillStyle = gleam;
  c.fillRect(0, 0, 192, 192);
  save("flap-glow");

  size(624, 1190);
  fill(wash(1000, "#3468be00", "#3468be33", "#9be4ff00", "#fff3c29c"), "M0 0H624V994H0Z");
  const cumulus = (x, y, scale) => at(x, y, scale, scale, () => {
    fill("#fffdf0e6", "M0 66Q8 52 27 54Q35 30 62 38C74 -6 143 -16 154 42Q178 35 185 55Q203 54 224 69Q115 79 0 66");
    fill("#d5edf5", "M7 66Q23 56 42 60Q53 45 74 51Q89 31 109 50Q127 24 148 52Q172 45 180 61L214 69Q103 77 7 66");
    fill("#fff9eaaa", "M-16 79Q22 76 60 80Q4 84 -16 79M172 80Q227 74 252 79Q198 83 172 80");
  });
  cumulus(35, 118, 0.93);
  cumulus(352, 236, 1.16);
  cumulus(167, 449, 0.59);
  cumulus(-110, 682, 1.38);
  cumulus(391, 736, 0.76);

  fill("#b4cfd6", "M0 887Q85 848 171 900T364 919Q522 809 624 853V1010H0");
  fill("#83b3c4", "M0 880Q90 884 142 928T312 983Q407 948 464 956L624 879V1010H0");
  at(0, 980, 1, 1, () => {
    fill(wash(210, "#ffe9bf", "#83d5d7", "#469cb6"), "M0 0H624V210H0Z");
    for (let i = 0; i < 135; i++) {
      const x = random() * 624;
      const y = random() * 210;
      c.fillStyle = Math.abs(x - 285) < 34 + y * 0.23 ? "#fff7cbaa" : "#f4fffa55";
      c.fillRect(x, y, random() * 54 + 4, 1 + random() * 3);
    }
  });
  // Terracotta roofs and cypresses on the far headland.
  fill("#679ba1", "M624 910Q540 898 511 937T390 991L361 1011H624Z");
  for (const [x, y, k] of [[569, 915, 1], [499, 947, 0.76], [531, 938, 1.15], [459, 965, 0.65], [590, 941, 1.3]]) {
    at(x, y, k, k, () => {
      fill("#517e80", "M-9 8Q-15 -8 -8 -39Q1 -14 -4 8Z");
      fill("#ffedcc", "M0 3V-14L9 -22L29 -12V3Z");
      fill("#dea28b", "M15 3V-14H29V3ZM5 -8H9V0H5Z");
      fill("#c8705a", "M-3 -12L8 -24H25L33 -12H16L8 -20Z");
    });
  }
  fill("#568c89", "M624 947Q551 932 506 982T406 1002L368 1011H624Z");
  fill("#fffde0ac", "M0 1093L202 1089L249 1094L168 1101H0ZM343 1015L624 1009V1018Z");
  fill("#548b90", "M0 947L124 993L213 1040L195 1086L0 1098Z");
  fill("#81aea1", "M60 976L134 1003L137 1042L116 1085L110 1029ZM162 1019L211 1043L185 1073L188 1048Z");
  fill("#78af87", "M0 929Q87 936 119 982T224 1038Q146 1031 104 1004T0 997Z");
  fill("#b7cf8a", "M0 930Q85 930 124 983Q153 1016 224 1038Q150 1026 115 989Q71 943 0 945");
  save("flap-coast");

  // A strip of sod, seamless over one 480-point scroll cycle.
  size(960, 112);
  fill("#59392855", "M0 23H960V35Q495 46 0 35Z");
  fill("#fff4a683", "M0 0H960V6H0Z");
  for (let i = 0; i < 95; i++) {
    at(random() * 930, 28, 0.4 + random(), 0.5 + random() * 0.9, () => {
      fill("#19483d60", "M0 0L3 -9L8 -3L14 -11L12 0Z");
      if (random() < 0.51) fill("#84432036", "M1 46L9 39L16 43L13 48H3Z");
    });
  }
  range("flap-sod");

  size(112, 8);
  const enamel = c.createLinearGradient(0, 0, 112, 0);
  for (const [x, colour] of [[0, "#102b3333"], [0.18, "#ffffb969"], [0.36, "#ffffc324"], [0.6, "#effffd00"], [0.93, "#13313864"], [1, "#132b3c22"]]) {
    enamel.addColorStop(x, colour);
  }
  c.fillStyle = enamel;
  c.fillRect(0, 0, 112, 8);
  c.fillStyle = "#fffecb56";
  c.fillRect(14, 0, 5, 8);
  save("flap-enamel");

  // Hop. Loose coloured-pencil contours, with the hatching clipped to the wash.
  const pencil = (path, colour, weight = 2) => {
    c.lineWidth = weight;
    c.strokeStyle = colour;
    c.stroke(new Path2D(path));
  };
  const hatch = (path, colour, w, h) => {
    c.save();
    c.clip(new Path2D(path));
    for (let x = 0; x < w + h; x += 3 + random() * 6) {
      pencil(`M${x} 0l${-h + random() * 28} ${h}`, colour, 1 + random() * 3);
    }
    c.restore();
  };
  size(480, 540);
  c.scale(0.75, 0.75);
  const sun = "M178 216a71 71 0 1 1 -142 0a71 71 0 1 1 142 0";
  fill("#ffc85470", sun);
  hatch(sun, "#f4a54872", 190, 300);
  pencil(sun, "#d7934466", 3);
  for (let i = 0; i < 12; i++) {
    at(107, 216, 1, 1, () => {
      c.rotate((i + 0.24) * Math.PI / 6);
      pencil("M84 0L" + (95 + random() * 18) + " 2", "#e59c4777", 4);
    });
  }
  const peak = "M-8 406L108 294L171 338L308 174L368 248L404 219L498 326L587 254L651 307";
  fill("#a4c7d281", peak + "V720H-8Z");
  const shade = "M308 174L281 287L311 275L235 415L268 320L214 339ZM404 219L370 315L328 346ZM587 254L527 393L480 345Z";
  hatch(shade, "#588cb577", 640, 420);
  fill("#ffffffbb", "M259 235L308 174L365 244L330 232L318 250L295 225L284 242Z");
  pencil(peak, "#557ea28c", 4);
  at(1, 6, 1, 1, () => pencil(peak, "#557ea266"));
  const hill = "M-9 344Q82 326 217 425Q345 508 652 318V730H-9Z";
  fill("#8abb969c", hill);
  hatch(hill, "#5c938e64", 640, 720);
  pencil(hill, "#47877788", 4);
  for (const [x, y, k] of [[31, 451, 1.6], [92, 482, 0.9], [531, 418, 0.92], [617, 422, 1.72], [572, 433, 0.78]]) {
    at(x, y, k, k, () => {
      pencil("M0 8L2 -123M-17 -78L1 -110L19 -75M-26 -47L0 -87L32 -45M-38 -13L0 -59L40 -12", "#39777294", 5);
    });
  }
  fill("#7daf8366", "M-8 426Q125 470 217 501T393 463Q500 401 652 393V721H-8Z");
  save("hop-hills");

  size(256, 110);
  const sketch = "M21 81Q3 47 56 48C55 18 83 9 111 25C134 -8 186 10 188 49Q240 33 237 74Q228 96 166 89Q71 104 21 81Z";
  fill("#fffdf3cd", sketch);
  hatch("M11 68L68 80Q121 82 159 60L183 73L238 55Q251 95 163 89Q52 104 11 68", "#70a2bb60", 256, 110);
  pencil(sketch, "#557e9c93", 3);
  pencil("M29 85Q7 70 22 58M59 56Q58 23 84 22M103 39Q116 9 148 14M172 94Q234 101 242 72", "#47739877");
  save("hop-cloud");

  // Two curtains of chalk. Vary the height of individual strokes on the fold.
  for (const [name, colour, phase] of [["mint", "#7fddb5", 0], ["lilac", "#b79bea", 2.1]]) {
    size(320, 122);
    c.scale(0.5, 0.5);
    for (let x = 0; x < 640; x += 2) {
      const t = x / 640;
      const y = 161 + 49 * Math.sin(t * 6.8 + phase) + 19 * Math.sin(t * 15 + phase);
      const h = 66 + 40 * random();
      const chalk = c.createLinearGradient(0, y - h, 0, y + 13);
      chalk.addColorStop(0, colour + "00");
      chalk.addColorStop(0.78, colour + "66");
      chalk.addColorStop(0.88, colour + "ba");
      chalk.addColorStop(1, colour + "00");
      c.globalAlpha = Math.min(1, t * 9, (1 - t) * 9) * (0.38 + random() * 0.3);
      c.fillStyle = chalk;
      c.fillRect(x, y - h, 2, h + 13);
    }
    save("hop-" + name);
  }

  // A soft trail of chalk dust behind the linked stars, fading at all edges.
  size(336, 302);
  for (let x = 0; x < 336; x++) {
    const y = 232 - 0.51 * x + 18 * Math.sin(x / 39);
    const dust = c.createLinearGradient(0, y - 66, 0, y + 66);
    dust.addColorStop(0, "#a5bcff00");
    dust.addColorStop(0.42, "#9db4ff26");
    dust.addColorStop(0.64, "#c2a0ec20");
    dust.addColorStop(1, "#8ea7ef00");
    c.globalAlpha = Math.sin(Math.PI * x / 336);
    c.fillStyle = dust;
    c.fillRect(x, y - 66, 1, 132);
    c.fillStyle = random() > 0.83 ? "#ffebbcaa" : "#c2e2ff75";
    const r = 0.3 + random() ** 5 * 1.3;
    c.fillRect(x, y + (random() - random()) * 65, r, r);
  }
  save("hop-dust");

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
