const MEADOW = { grain: "blades", patch: 9, warm: "#ffe98a", cool: "#2f7a78" };
const SAND = { grain: "ripples", patch: 7, warm: "#fff0c0", cool: "#a87a86" };
const SNOW = { grain: "drifts", patch: 7, warm: "#fff6e8", cool: "#7f9ad8" };
const DRY = { grain: "blades", patch: 9, warm: "#ffdf96", cool: "#6a5a6e" };

export const GROUNDS = { plains: MEADOW, forest: MEADOW, highlands: MEADOW, terraces: MEADOW, outpost: MEADOW, ruins: DRY, beach: SAND, desert: SAND, mountains: SNOW };
export const PONDS = ["beach1", "desert1"];

export function installGroundArt() {
  const hold = (v) => Math.min(1, Math.max(0, v));
  const smooth = (from, to, v) => {
    const t = hold((v - from) / (to - from));
    return t * t * (3 - 2 * t);
  };
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

  const noise = (seed) => {
    const at = (i, j) => (Math.imul(Math.imul(i + seed, 1597334677) ^ Math.imul(j - seed, 3812015801), 2246822519) >>> 0) / 4294967296;
    return (a, b) => {
      const [i, j] = [Math.floor(a), Math.floor(b)];
      const [u, v] = [smooth(0, 1, a - i), smooth(0, 1, b - j)];
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
  };

  const bandsOf = (data, w, h, top, inBlock) => {
    const seen = new Map();
    for (let j = top; j < h; j += 2)
      for (let i = 0; i < w; i += 2) {
        if (inBlock(i, j)) continue;
        const n = (j * w + i) * 4;
        const key = ((data[n] >> 2) << 12) | ((data[n + 1] >> 2) << 6) | (data[n + 2] >> 2);
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
    const colours = [...seen].sort((a, b) => b[1] - a[1]).map(([key]) => [(key >> 12) * 4 + 2, ((key >> 6) & 63) * 4 + 2, (key & 63) * 4 + 2]);
    const [one] = colours;
    const two = colours.find((colour) => Math.hypot(...colour.map((v, k) => v - one[k])) > 13);
    return [one, two ?? one];
  };

  const curveMask = (w, h, blocks, x, y) => {
    const curves = blocks.filter(globalThis.curves.isCurve);
    if (curves.length === 0) return null;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext("2d");
    for (const curve of curves) c.fill(new Path2D(globalThis.curves.path(curve, x, y, 10)));
    return c.getImageData(0, 0, w, h).data;
  };

  globalThis.paintGround = ({ c, w, h, ground: { grain, patch, warm, cool }, blocks, horizon, x, y, unit, deep, seed }) => {
    const pixels = c.getImageData(0, 0, w, h);
    const { data } = pixels;
    const top = Math.max(0, Math.ceil(horizon));
    const boxes = blocks.filter((block) => !globalThis.curves.isCurve(block)).map((block) => (block.shape === "box" ? [x(block.minX), x(block.maxX), y(block.minZ), y(block.maxZ)] : [x(block.x - block.rx), x(block.x + block.rx), y(block.z - block.rz), y(block.z + block.rz)]));
    const curved = curveMask(w, h, blocks, x, y);
    const inBlock = (i, j) => boxes.some(([left, right, back, front]) => i >= left && i <= right && j >= back && j <= front) || (curved !== null && curved[(Math.floor(j) * w + Math.floor(i)) * 4 + 3] > 0);
    const [one, two] = bandsOf(data, w, h, top, inBlock);
    const along = two.map((v, k) => v - one[k]);
    const long = Math.max(1, along.reduce((sum, v) => sum + v * v, 0));
    const share = new Float32Array(w * h);
    const rows = [];
    for (let j = top; j < h; j++) {
      const row = [0, 0, 0, 0];
      for (let i = 0; i < w; i++) {
        const n = (j * w + i) * 4;
        const off = [0, 1, 2].map((k) => data[n + k] - one[k]);
        const t = Math.min(1.35, Math.max(-0.35, off.reduce((sum, v, k) => sum + v * along[k], 0) / long));
        const away = Math.hypot(...off.map((v, k) => v - t * along[k]));
        const part = 1 - smooth(9, 24, away);
        share[j * w + i] = part;
        if (part < 0.8 || inBlock(i, j)) continue;
        for (let k = 0; k < 3; k++) row[k] += data[n + k];
        row[3]++;
      }
      rows[j] = row[3] > w * 0.04 ? row.slice(0, 3).map((v) => v / row[3]) : null;
    }
    for (let j = top; j < h; j++) if (!rows[j]) rows[j] = rows[j - 1] ?? rows.slice(j).find(Boolean) ?? one;
    const whole = [0, 1, 2].map((k) => (one[k] + two[k]) / 2);
    const [broad, fine, speck] = [noise(seed + 11), noise(seed + 47), noise(seed + 83)];
    const [sunlit, shaded] = [rgb(warm), rgb(cool)];
    for (let j = top; j < h; j++) {
      const z = j / deep;
      for (let i = 0; i < w; i++) {
        const part = share[j * w + i];
        if (part === 0) continue;
        const n = (j * w + i) * 4;
        const a = i / unit;
        const lie = 0.62 * broad(a / 3.4, z / 2.6) + 0.38 * broad(a / 1.3 + 40, z / 1.0) - 0.5;
        const mottle = fine(a / 0.42, z / 0.34) - 0.5;
        const dust = speck(a / 0.06, z / 0.06) - 0.5;
        const tint = lie > 0 ? sunlit : shaded;
        const lean = Math.min(0.3, Math.abs(lie) * 0.62);
        for (let k = 0; k < 3; k++) {
          const flat = data[n + k] + whole[k] - rows[j][k];
          const lit = flat + (tint[k] - flat) * lean + mottle * patch + dust * 7;
          data[n + k] += (lit - data[n + k]) * part;
        }
      }
    }
    c.putImageData(pixels, 0, 0);

    let turn = seed * 7919 + 17;
    const random = () => ((turn = (Math.imul(turn, 1664525) + 1013904223) >>> 0) / 4294967296);
    const onGround = (a, b) => share[Math.floor(b) * w + Math.floor(a)] > 0.8 && !inBlock(a, b);
    const area = (w / unit) * ((h - top) / deep);
    c.save();
    c.lineCap = "round";
    if (grain === "blades")
      for (let i = 0; i < area * 5; i++) {
        const [a, b] = [random() * (w - 1), top + random() * (h - top - 1)];
        const tall = unit * (0.05 + 0.07 * random());
        if (!onGround(a, b)) continue;
        const light = random() < 0.5;
        c.strokeStyle = light ? warm : cool;
        c.globalAlpha = light ? 0.3 : 0.26;
        c.lineWidth = unit * 0.014;
        c.beginPath();
        for (const lean of [-0.5, 0.05, 0.6]) {
          c.moveTo(a + lean * tall * 0.3, b);
          c.quadraticCurveTo(a + lean * tall * 0.4, b - tall * 0.6, a + lean * tall, b - tall * (1 - 0.2 * Math.abs(lean)));
        }
        c.stroke();
      }
    else
      for (let i = 0; i < area * (grain === "ripples" ? 1.3 : 0.5); i++) {
        const [a, b] = [random() * (w - 1), top + random() * (h - top - 1)];
        const long2 = unit * (0.25 + 0.6 * random());
        if (!onGround(a, b) || !onGround(Math.min(w - 1, a + long2), b)) continue;
        for (const [colour, shift, alpha] of [[cool, unit * 0.022, 0.24], [warm, 0, 0.4]]) {
          c.strokeStyle = colour;
          c.globalAlpha = alpha;
          c.lineWidth = unit * 0.018;
          c.beginPath();
          c.moveTo(a, b + shift);
          c.quadraticCurveTo(a + long2 * 0.45, b + shift - unit * 0.07, a + long2, b + shift);
          c.stroke();
        }
      }
    c.restore();
  };

  globalThis.keepPetals = ({ c, w, h, painted, horizon, landmarks, x, y }) => {
    const KEPT = 0.78;
    const inLandmark = curveMask(w, h, landmarks, x, y);
    const lit = c.getImageData(0, 0, w, h);
    for (let i = Math.ceil(horizon) * w * 4; i < lit.data.length; i += 4) {
      const [r, g, b] = [painted[i], painted[i + 1], painted[i + 2]];
      const red = smooth(26, 62, r - g) * smooth(120, 170, r);
      const yellow = smooth(70, 130, r - b) * smooth(-6, 14, r - g) * smooth(190, 225, r);
      const blue = smooth(4, 30, b - g) * smooth(150, 200, b);
      const brook = smooth(18, 46, b - r) * smooth(190, 215, g);
      const white = smooth(228, 244, Math.min(r, g, b));
      const keep = KEPT * Math.max(red, yellow, blue, brook, white, inLandmark?.[i + 3] ? 0.8 : 0);
      for (let k = 0; k < 3; k++) lit.data[i + k] += (painted[i + k] - lit.data[i + k]) * keep;
    }
    c.putImageData(lit, 0, 0);
  };

  globalThis.paintPonds = ({ c, ponds, x, y, unit, deep, seed }) => {
    let turn = seed * 104729 + 5;
    const random = () => ((turn = (Math.imul(turn, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (const pond of ponds) {
      const curve = pond.shape === "curve" ? new Path2D(globalThis.curves.path(pond, x, y)) : null;
      const block = curve ? { x: (pond.minX + pond.maxX) / 2, z: (pond.minZ + pond.maxZ) / 2, rx: (pond.maxX - pond.minX) / 2, rz: (pond.maxZ - pond.minZ) / 2 } : pond;
      const [a, b, rx, ry] = [x(block.x), y(block.z), unit * block.rx * 0.9, deep * block.rz * 0.86];
      c.save();
      if (curve) c.clip(curve);
      else {
        c.beginPath();
        c.ellipse(a, b, rx, ry, 0, 0, Math.PI * 2);
        c.clip();
      }
      const deepness = c.createLinearGradient(0, b - ry, 0, b + ry);
      for (const [at, colour] of [[0, "#1b5f7e66"], [0.35, "#3f9fb42e"], [0.7, "#c8f2ff52"], [1, "#fff6dc78"]]) deepness.addColorStop(at, colour);
      c.fillStyle = deepness;
      if (curve) c.fill(curve);
      else c.fillRect(a - rx, b - ry, 2 * rx, 2 * ry);
      c.filter = `blur(${unit * 0.07}px)`;
      c.strokeStyle = "#0f3f5caa";
      c.lineWidth = unit * 0.3;
      c.beginPath();
      if (curve) c.stroke(curve);
      else {
        c.ellipse(a + unit * 0.1, b + deep * 0.12, rx * 1.03, ry * 1.06, 0, Math.PI * 0.93, Math.PI * 1.75);
        c.stroke();
      }
      c.filter = "none";
      for (let i = 0; i < 16; i++) {
        const [turnTo, out] = [random() * 6.3, 0.8 * Math.sqrt(random())];
        const [px, py] = [a + rx * out * Math.cos(turnTo), b + ry * out * Math.sin(turnTo) + ry * 0.12];
        const wide = unit * (0.08 + 0.26 * random());
        c.fillStyle = `rgba(255,255,244,${0.25 + 0.45 * random()})`;
        c.beginPath();
        c.ellipse(px, py, wide, unit * 0.014, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
  };

  globalThis.paintGlints = ({ c, w, h, painted, sea, from, x, y, unit, deep, seed }) => {
    let turn = seed * 6151 + 3;
    const random = () => ((turn = (Math.imul(turn, 1664525) + 1013904223) >>> 0) / 4294967296);
    const inSea = curveMask(w, h, [sea], x, y);
    const shore = y(sea.minZ);
    const isWater = (a, b) => {
      const n = (Math.floor(b) * w + Math.floor(a)) * 4;
      const [r, g, blue] = [painted[n], painted[n + 1], painted[n + 2]];
      return blue - r > 55 && blue > g - 8 && (b < shore || inSea[n + 3] > 0);
    };
    const tries = ((w / unit) * (h - from)) / deep;
    for (let i = 0; i < tries * 4.5; i++) {
      const [a, b] = [random() * (w - 1), from + random() ** 1.5 * (h - from - 1)];
      const near = (b - from) / (h - from);
      const long = unit * (0.05 + 0.2 * random()) * (0.6 + 0.8 * near);
      const light = 0.25 + 0.45 * random();
      if (!isWater(a, b) || !isWater(Math.max(0, a - long), b) || !isWater(Math.min(w - 1, a + long), b)) continue;
      c.fillStyle = `rgba(255,255,240,${light})`;
      c.beginPath();
      c.ellipse(a, b, long, 0.7 + 0.9 * near, 0, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < tries * 0.28; i++) {
      const [a, b, size] = [random() * (w - 1), from + random() * (h - from - 1), unit * (0.07 + 0.09 * random())];
      if (!isWater(a, b) || !isWater(Math.max(0, a - 2 * size), b) || !isWater(Math.min(w - 1, a + 2 * size), b)) continue;
      const glow = c.createRadialGradient(a, b, 0, a, b, size * 2);
      glow.addColorStop(0, "#fffff2c8");
      glow.addColorStop(1, "#fffff200");
      c.fillStyle = glow;
      c.fillRect(a - 2 * size, b - 2 * size, 4 * size, 4 * size);
      c.fillStyle = "#fffffae6";
      c.beginPath();
      c.ellipse(a, b, size * 1.9, 0.9, 0, 0, Math.PI * 2);
      c.ellipse(a, b, 0.9, size * 1.3, 0, 0, Math.PI * 2);
      c.fill();
    }
  };

  globalThis.paintSea = ({ c, w, shore, deep, unit, seed }) => {
    let turn = seed * 6151 + 3;
    const random = () => ((turn = (Math.imul(turn, 1664525) + 1013904223) >>> 0) / 4294967296);
    const wide = deep * 0.72;
    const sheen = c.createLinearGradient(0, shore - wide, 0, shore);
    for (const [at, colour] of [[0, "#fff8e0b0"], [0.3, "#fff8e044"], [0.65, "#0b5f8a30"], [1, "#e8fff866"]]) sheen.addColorStop(at, colour);
    c.fillStyle = sheen;
    c.fillRect(0, shore - wide, w, wide);
    for (let i = 0; i < w / 7; i++) {
      const near = random();
      const long = unit * (0.05 + 0.22 * near);
      c.fillStyle = `rgba(255,255,240,${0.25 + 0.5 * random()})`;
      c.beginPath();
      c.ellipse(random() * w, shore - wide * (0.94 - 0.86 * near), long, 0.6 + near, 0, 0, Math.PI * 2);
      c.fill();
    }
  };
}
