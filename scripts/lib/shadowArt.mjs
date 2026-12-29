const DAY = { reach: 0.5, strength: 0.52, ink: "#3f5f86" };
const EVENING = { reach: 0.78, strength: 0.52, ink: "#4c4a78" };
const NIGHT = { reach: 0.6, strength: 0.52, ink: "#33457e" };
const SUNS = {
  plains1: DAY, plains2: DAY, plains3: EVENING,
  forest1: DAY, forest2: DAY, forest3: DAY,
  beach1: { ...DAY, reach: 0.36, ink: "#6d7396" }, beach2: { ...EVENING, ink: "#75528a" },
  highlands1: DAY, highlands2: DAY, highlands3: EVENING,
  ruins1: EVENING, ruins2: EVENING, ruins3: { ...EVENING, reach: 0.88 },
  mountains1: { ...DAY, ink: "#5f7cc0" }, mountains2: { ...DAY, ink: "#5f7cc0" }, mountains3: NIGHT,
  desert1: { ...DAY, reach: 0.42, ink: "#8a6480" }, desert2: { ...DAY, ink: "#8a6480" }, desert3: { ...EVENING, ink: "#66508a" },
  outpost: NIGHT,
  terraces1: DAY, terraces2: DAY, terraces3: EVENING, terraces4: NIGHT,
};
const WALLS = {
  plains3: 1.1, forest1: 1.9, forest2: 1.9, forest3: 0.5,
  highlands1: 0.9, highlands2: 0.9, highlands3: 0.9,
  ruins1: 1.3, ruins2: 1.3, ruins3: 1.3,
  mountains1: 1.2, mountains2: 1.2, mountains3: 1.2,
  desert2: 1.3, desert3: 1.3,
  terraces1: 0.8, terraces2: 0.8, terraces3: 0.8,
};
const CROWNS = {
  round: { share: 0.72, deep: 0.62, leafy: true }, autumn: { share: 0.72, deep: 0.62, leafy: true }, blossom: { share: 0.72, deep: 0.62, leafy: true },
  pine: { share: 0.86, deep: 0.5, leafy: true }, palm: { share: 0.42, deep: 0.55 }, cactus: { share: 0.8, deep: 0.14 }, lantern: { share: 0.6, deep: 0.3 }, stalagmite: { share: 1, deep: 0.3 },
};
const INDOORS = ["caverns", "cavecamp", "metro", "temple", "cellar", "quarry"];

export const shadowsOn = (map) => ({ crowns: CROWNS, sun: SUNS[map], wall: WALLS[map] ?? 0, indoors: INDOORS.some((place) => map.startsWith(place)) });

export function installShadowArt() {
  const SIDEWAYS = 0.9;
  const FORWARD = 0.46;

  globalThis.paintShadows = async ({ c, w, h, x, y, unit, deep, sun, wall, indoors, crowns, edges, blocks, trees, silhouettes }) => {
    const layer = () => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      return [canvas, canvas.getContext("2d")];
    };
    const outline = (to, block, dx = 0, dz = 0) => {
      if (block.shape === "oval") {
        to.moveTo(x(block.x + dx + block.rx), y(block.z + dz));
        to.ellipse(x(block.x + dx), y(block.z + dz), unit * block.rx, deep * block.rz, 0, 0, Math.PI * 2);
      } else to.rect(x(block.minX + dx), y(block.minZ + dz), unit * (block.maxX - block.minX), deep * (block.maxZ - block.minZ));
    };
    const offTheWalls = () => {
      const free = new Path2D();
      free.rect(0, 0, w, h);
      c.save();
      const floor = new Path2D();
      const back = y(indoors ? edges.minZ : edges.minZ - 0.8);
      if (indoors) floor.rect(x(edges.minX), back, x(edges.maxX) - x(edges.minX), y(edges.maxZ) - back);
      else floor.rect(0, back, w, h - back);
      c.clip(floor);
      for (const block of blocks) {
        const around = new Path2D(free);
        outline(around, block);
        c.clip(around, "evenodd");
      }
    };
    const lay = (canvas, blur, alpha) => {
      c.globalCompositeOperation = "multiply";
      c.globalAlpha = alpha;
      c.filter = blur > 0 ? `blur(${blur}px)` : "none";
      c.drawImage(canvas, 0, 0);
      c.filter = "none";
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    };
    const underfoot = (ink) => {
      for (const { kind, x: at, z } of trees) {
        const wide = unit * silhouettes[kind].half * (kind === "lantern" || kind === "stalagmite" ? 0.8 : 0.42);
        c.save();
        c.globalCompositeOperation = "multiply";
        c.translate(x(at) + wide * 0.12, y(z));
        c.scale(wide, wide * (deep / unit) * 0.62);
        const foot = c.createRadialGradient(0, 0, 0.15, 0, 0, 1);
        foot.addColorStop(0, ink + "a8");
        foot.addColorStop(0.5, ink + "58");
        foot.addColorStop(1, ink + "00");
        c.fillStyle = foot;
        c.fillRect(-1, -1, 2, 2);
        c.restore();
      }
    };
    const raised = wall > 0 || indoors;

    if (raised) {
      const [near, n] = layer();
      n.fillStyle = indoors ? "#3a4468" : sun.ink;
      n.strokeStyle = n.fillStyle;
      n.lineWidth = unit * (indoors ? 0.7 : 0.34);
      for (const block of blocks) {
        const foot = new Path2D();
        outline(foot, block, 0, indoors ? 0.12 : 0);
        n.fill(foot);
        n.stroke(foot);
      }
      offTheWalls();
      lay(near, unit * (indoors ? 0.26 : 0.12), indoors ? 0.62 : 0.5);
      c.restore();
    }
    if (!sun) return underfoot("#3a4468");

    const across = sun.reach * SIDEWAYS;
    const down = sun.reach * FORWARD;
    const [cast, s] = layer();
    if (wall > 0)
      for (const block of blocks) {
        const steps = 24;
        const path = new Path2D();
        for (let i = 0; i <= steps; i++) outline(path, block, (across * wall * i) / steps, (down * wall * i) / steps);
        s.fill(path, "nonzero");
      }
    const [soft, f] = layer();
    for (const { kind, x: at, z } of trees) {
      const { src, half } = silhouettes[kind];
      const image = new Image();
      image.src = src;
      await image.decode();
      const size = unit * ((2 * half) / image.width);
      const tall = size * (deep / unit) * down;
      const { share, deep: thick } = crowns[kind];
      const draw = (to, wide, dz, rows) => {
        to.setTransform(size * wide, 0, -size * across, -tall, x(at) - (size * wide * image.width) / 2 + size * image.height * across, y(z + dz) + tall * image.height);
        to.drawImage(image, 0, 0, image.width, rows, 0, 0, image.width, rows);
      };
      for (const to of [s, f]) {
        for (let n = -2; n <= 2; n++) draw(to, 1, n * 0.055, image.height);
        for (let n = -8; n <= 8; n++) draw(to, Math.sqrt(1 - (n / 8.5) ** 2), (n / 8.5) * half * thick, Math.round(image.height * share));
      }
    }
    s.setTransform(1, 0, 0, 1, 0, 0);
    f.setTransform(1, 0, 0, 1, 0, 0);
    for (const to of [s, f]) {
      to.globalCompositeOperation = "source-in";
      to.fillStyle = sun.ink;
      to.fillRect(0, 0, w, h);
    }
    let seed = 733;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (const { kind, x: at, z } of trees) {
      const { share, deep: thick, leafy } = crowns[kind];
      const { half, tall } = silhouettes[kind];
      for (let i = 0; leafy && i < 34; i++) {
        const [turn, out] = [random() * Math.PI * 2, 0.95 * Math.sqrt(random())];
        const high = tall * (1 - share / 2) + (tall * share * out * Math.sin(turn)) / 2;
        const [a, b, size] = [x(at + half * 0.86 * out * Math.cos(turn) + high * across), y(z + high * down + half * thick * (random() - 0.5) * 1.4), unit * (0.05 + 0.09 * random())];
        for (const to of [s, f]) {
          to.globalCompositeOperation = "destination-out";
          to.globalAlpha = 0.35 + 0.5 * random();
          to.beginPath();
          to.ellipse(a, b, size, size * 0.56, 0, 0, Math.PI * 2);
          to.fill();
        }
      }
    }
    offTheWalls();
    lay(cast, unit * 0.075, sun.strength);
    lay(soft, unit * 0.34, sun.strength * 0.35);
    c.restore();
    underfoot(sun.ink);
  };
}
