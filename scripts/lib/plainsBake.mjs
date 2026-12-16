// Rebuild from the original paintings each time. Never re-encode the previous bake.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const root = new URL("../../", import.meta.url);
const asset = (name) => new URL("assets/images/plains/" + name, root);
const load = async (file) => (await runnerImport(fileURLToPath(new URL(file, root)), { configFile: false, logLevel: "silent" })).module;
const url = (name) => "data:image/" + (name.endsWith(".jpg") ? "jpeg" : "png") + ";base64," + readFileSync(asset(name)).toString("base64");
const save = (name, data) => writeFileSync(asset(name), Buffer.from(data.split(",")[1], "base64"));

// Light mask, shade, sunlight. Keep the midtones quiet for the actors.
const grades = {
  plains: ["meadow", "#407970", "#ffe481"],
  forest: ["forest", "#064d56", "#c1ef79"],
  beach: ["sand", "#028e9e", "#ffedb8"],
  highlands: ["meadow", "#466890", "#edeb95"],
  ruins: ["sand", "#574371", "#ffc078"],
  mountains: ["frost", "#6860ae", "#fff3ea"],
  outpost: ["frost", "#477199", "#ffedbc"],
  desert: ["sand", "#994b54", "#ffc25c"],
};

export async function bake(page) {
  const { PLAINS, hasMeadow } = await load("shared/plains.ts");
  const { isBlocked } = await load("shared/plainsGround.ts");
  const { plantsOn } = await load("src/world/plains/meadow.ts");
  mkdirSync(asset("lit"), { recursive: true });
  for (const [map, field] of Object.entries(PLAINS)) {
    const region = map.replace(/\d+$/, "");
    const name = "field-" + (map === "cavecamp" ? "cave-camp" : map.replace(/(\d+)$/, "-$1")) + ".jpg";
    const grade = grades[region];
    const mask = grade?.[0] ?? ({ metro1: "station", metro2: "junction", metro3: "depot" })[map];
    const art = field.layout.art;
    const plants = grade && hasMeadow(map) ? plantsOn(art).filter((p, i) => i % 4 && !isBlocked(field.layout, p)) : [];
    const input = { map, region, grade, art, plants, base: url(name), light: mask && url(mask + "-light.png") };
    save("lit/" + name, await page.evaluate(paint, input));
  }
  for (let count = 0; count <= 4; count++) save("lit/fence-" + count + ".png", await page.evaluate(fence, count));
}

async function paint({ map, region, grade, art, plants, base, light }) {
  const image = async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  };
  const ground = await image(base);
  const canvas = document.createElement("canvas");
  const w = canvas.width = ground.width;
  const h = canvas.height = ground.height;
  const c = canvas.getContext("2d");
  c.drawImage(ground, 0, 0);
  if (light) c.drawImage(await image(light), 0, 0, w, h);
  const x = (v) => (v - art.minX) * w / (art.maxX - art.minX);
  const y = (v) => (v - art.minZ) * h / (art.maxZ - art.minZ);
  let seed = map.length * 7919 + map.charCodeAt(map.length - 1);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const oval = (a, b, rx, ry, fill, angle = 0) => {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(a, b, rx, ry, angle, 0, Math.PI * 2);
    c.fill();
  };
  if (grade) {
    const [, cool, warm] = grade;
    const pixels = c.getImageData(0, 0, w, h);
    const data = pixels.data;
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const low = rgb(cool);
    const high = rgb(warm);
    for (let i = 0; i < data.length; i += 4) {
      const t = (data[i] + 2 * data[i + 1] + data[i + 2]) / 1020;
      const shade = Math.min(1, (1 - t) ** 2 * 1.65);
      const mix = region === "forest" ? 0.38 : 0.25;
      for (let j = 0; j < 3; j++) {
        const pigment = low[j] * shade + high[j] * (1 - shade);
        data[i + j] = data[i + j] * (1 - mix) + pigment * mix + (t - 0.64) * 66;
      }
    }
    c.putImageData(pixels, 0, 0);
    const frost = region === "mountains" || region === "outpost";
    const petals = ["#fff7dd", "#ffc458", "#ff9686", "#dbc4ff"];
    for (const p of plants) {
      c.save();
      c.translate(x(p.x), y(p.z));
      const scale = p.size * w / 1376;
      c.scale(scale, scale);
      oval(3, 1, 15, 4, cool + "45");
      for (let i = 0; i < 15; i++) {
        const a = random() * 29 - 14;
        const b = random() * 7 - 3;
        const len = 2 + random() * 5;
        oval(a, b - len * 0.7, 1.6, len, i % 3 ? (frost ? "#7387ab" : "#397651") : warm, a * 0.052 - 0.4);
      }
      if (p.kind === "flower") {
        for (let i = 0; i < 3; i++) {
          const a = i * 8 - 9;
          const b = -8 - random() * 6;
          oval(a + 1, b + 2, 4, 3, cool);
          for (let j = 0; j < 5; j++) oval(a + 2.3 * Math.cos(1.257 * j), b + 2 * Math.sin(1.257 * j), 2, 2, petals[p.tint]);
          oval(a, b, 1.8, 1.8, "#ed952e");
        }
      }
      c.restore();
    }
  }
  return canvas.toDataURL("image/jpeg", 0.94);
}

// Sections overlap at the terminal post. A zero-span piece caps an isolated gate.
function fence(count) {
  const canvas = document.createElement("canvas");
  canvas.width = count * 120 + 18;
  canvas.height = 74;
  const c = canvas.getContext("2d");
  const timber = (x, y, width, height, lean) => {
    c.save();
    c.translate(x, y);
    c.rotate(lean);
    c.fillStyle = "#503b36";
    c.beginPath();
    c.roundRect(0, 0, width, height, 4);
    c.fill();
    c.fillStyle = "#af693d";
    c.fillRect(2, 2, width - 5, height - 6);
    c.fillStyle = "#f7c77a";
    c.fillRect(2, 2, width - 5, 2);
    c.fillRect(2, 3, 2, height - 7);
    c.fillStyle = "#784834";
    c.fillRect(width * 0.4, height * 0.42, width * 0.37, height * 0.12);
    c.restore();
  };
  for (let i = 0; i <= count; i++) {
    const x = i * 120;
    timber(x, 0, 18, 74, 0);
    for (const top of [15, 44]) {
      if (i < count) timber(x + 6, top, 128, 13, i % 2 ? 0.015 : -0.012);
      c.fillStyle = "#493831";
      c.fillRect(x + 7, top + 4, 4, 4);
    }
    c.fillStyle = "#749044";
    c.fillRect(x + 1, 67, 11, 5);
    c.fillStyle = "#b6cc62";
    c.fillRect(x + 3, 64, 5, 5);
  }
  return canvas.toDataURL();
}
