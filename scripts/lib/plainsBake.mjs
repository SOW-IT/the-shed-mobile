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
  const { HEALING_SPOTS } = await load("shared/plainsFountain.ts");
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
    const input = {
      map, region, grade, art, plants, base: url(name), light: mask && url(mask + "-light.png"),
      portals: field.portals, trees: field.trees, snow: field.snow ?? [], fire: HEALING_SPOTS.find((spot) => spot.place === map),
    };
    save("lit/" + name, await page.evaluate(paint, input));
  }
  for (const name of ["tree-round", "tree-pine", "tree-autumn", "tree-palm", "tree-cactus", "portal"]) {
    save("lit/" + name + ".png", await page.evaluate(relight, { name, src: url(name + ".png") }));
  }
  for (const name of ["cloud", "near", "far"]) save("lit/" + name + ".png", await page.evaluate(weather, name));
  for (let count = 0; count <= 4; count++) save("lit/fence-" + count + ".png", await page.evaluate(fence, count));
}

async function paint({ map, region, grade, art, plants, base, light, portals, trees, snow, fire }) {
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
  const unit = w / (art.maxX - art.minX);
  const deep = h / (art.maxZ - art.minZ);
  const pool = (a, b, rx, ry, colour, angle = 0) => {
    c.save();
    c.translate(a, b);
    c.rotate(angle);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, colour);
    g.addColorStop(1, colour.slice(0, 7) + "00");
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  };
  for (const tree of trees) {
    const a = x(tree.x);
    const b = y(tree.z);
    const size = tree.kind === "pine" ? 1.6 : 1.15;
    pool(a + unit * 0.72, b + deep * 0.58, unit * size, deep * 0.92, "#22376288", 0.43);
    pool(a, b, unit * 0.97, deep * 0.48, "#0e343b9c");
    for (let i = 0; i < 12; i++) {
      pool(a + unit * (0.6 + random()), b + deep * random(), unit * 0.42, deep * 0.35, "#2734652b");
    }
  }
  for (const patch of snow) {
    // Clip to the precise ellipse the room uses to slow a walker.
    c.save();
    c.translate(x(patch.x), y(patch.z));
    c.scale(unit * patch.rx, deep * patch.rz);
    c.beginPath();
    c.arc(0, 0, 1, 0, Math.PI * 2);
    c.clip();
    const ridge = c.createLinearGradient(-0.14, -1, 0.14, 1);
    for (const [at, colour] of [[0, "#a4bee8"], [0.14, "#f8ffff"], [0.42, "#ffffff"], [0.72, "#e2ecff"], [0.89, "#afc6ef"], [1, "#817bad"]]) ridge.addColorStop(at, colour);
    c.fillStyle = ridge;
    c.fillRect(-1, -1, 2, 2);
    for (let i = 0; i < 12; i++) {
      const a = random() * 2 - 1;
      const b = random() * 1.6 - 0.8;
      pool(a, b, 0.38, 0.07, "#869ad248", -0.18);
      pool(a, b - 0.07, 0.38, 0.05, "#ffffffed", -0.18);
    }
    c.strokeStyle = "#919dd6";
    c.lineWidth = 0.05;
    c.stroke();
    c.restore();
  }
  for (const gate of portals) {
    pool(x(gate.x), y(gate.z), unit * 1.52, deep * 1.22, "#ffe479c9");
    pool(x(gate.x), y(gate.z), unit, deep * 0.65, "#fffacff5");
  }
  if (fire) pool(x(fire.x), y(fire.z), unit * fire.reach, deep * fire.reach, "#ffad39ee");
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

// Preserve each silhouette and its existing anchor. Light the same contours in every pose.
function relight({ name, src }) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = reject;
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const w = canvas.width = image.width;
      const h = canvas.height = image.height;
      const c = canvas.getContext("2d");
      c.drawImage(image, 0, 0);
      c.globalCompositeOperation = "source-atop";
      const light = c.createLinearGradient(0, 0, w * 0.45, h);
      light.addColorStop(0, "#ffed9399");
      light.addColorStop(0.4, "#ffde730d");
      light.addColorStop(0.86, "#193c6d66");
      c.fillStyle = light;
      c.fillRect(0, 0, w, h);
      let seed = 48;
      const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      if (name.startsWith("tree-")) {
        const pine = name === "tree-pine";
        for (let i = 0; i < 70; i++) {
          const a = random() * w;
          const b = random() * h * (pine ? 0.89 : 0.67);
          const tint = a / w + b / h < 0.92 ? "#fff69575" : "#12355352";
          for (let j = -1; j <= 1; j++) {
            c.fillStyle = tint;
            c.beginPath();
            c.ellipse(a + j * 13, b + Math.abs(j) * 7, pine ? 5 : 12, pine ? 15 : 6, j * 0.56, 0, Math.PI * 2);
            c.fill();
          }
        }
      } else if (name === "portal") {
        c.globalCompositeOperation = "destination-over";
        c.shadowBlur = 10;
        c.shadowColor = "#fff3ac";
        c.drawImage(image, 0, 0);
      }
      resolve(canvas.toDataURL());
    };
    image.src = src;
  });
}

function weather(name) {
  const cloud = name === "cloud";
  const canvas = document.createElement("canvas");
  const w = canvas.width = cloud ? 256 : 768;
  const h = canvas.height = cloud ? 128 : 384;
  const c = canvas.getContext("2d");
  let seed = name === "far" ? 95 : 34;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < (cloud ? 33 : name === "far" ? 23 : 11); i++) {
    const r = cloud ? random() * 23 + 15 : name === "far" ? random() + 1.7 : random() * 2 + 2.9;
    const x = r + (w - 2 * r) * random();
    const y = r + (h - 2 * r) * random();
    const wash = c.createRadialGradient(x, y, 0, x, y, r);
    wash.addColorStop(0, cloud ? "#19396813" : name === "far" ? "#e1f4ffab" : "#ffffff");
    wash.addColorStop(1, cloud ? "#19396800" : "#ffffff00");
    c.fillStyle = wash;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  return canvas.toDataURL();
}
