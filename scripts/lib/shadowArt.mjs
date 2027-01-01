const DAY = { reach: 0.74, strength: 0.52, ink: "#3f5f86" };
const EVENING = { reach: 0.95, strength: 0.52, ink: "#4c4a78" };
const NIGHT = { reach: 0.8, strength: 0.52, ink: "#33457e" };
const SUNS = {
  plains1: DAY, plains2: DAY, plains3: EVENING,
  forest1: DAY, forest2: DAY, forest3: DAY,
  beach1: { ...DAY, reach: 0.44, ink: "#6d7396" }, beach2: { ...EVENING, ink: "#75528a" },
  highlands1: DAY, highlands2: DAY, highlands3: EVENING,
  ruins1: EVENING, ruins2: EVENING, ruins3: { ...EVENING, reach: 1.02 },
  mountains1: { ...DAY, ink: "#5f7cc0" }, mountains2: { ...DAY, ink: "#5f7cc0" }, mountains3: NIGHT,
  desert1: { ...DAY, reach: 0.56, ink: "#8a6480" }, desert2: { ...DAY, ink: "#8a6480" }, desert3: { ...EVENING, ink: "#66508a" },
  outpost: NIGHT,
  terraces1: DAY, terraces2: DAY, terraces3: EVENING, terraces4: NIGHT,
};
const WALLS = {
  plains3: 0.6, forest1: 1.9, forest2: 1.9, forest3: 0.5,
  highlands1: 0.9, highlands2: 0.9, highlands3: 0.9,
  ruins1: 1.3, ruins2: 1.3, ruins3: 1.3,
  mountains1: 1.2, mountains2: 1.2, mountains3: 1.2,
  desert2: 1.3, desert3: 1.3,
  terraces1: 0.8, terraces2: 0.8, terraces3: 0.8,
};
const CROWNS = {
  round: { shape: "leaves", share: 0.72, trunk: 0.21 }, autumn: { shape: "leaves", share: 0.72, trunk: 0.21 }, blossom: { shape: "leaves", share: 0.72, trunk: 0.21 },
  pine: { shape: "cone", share: 0.86, trunk: 0.17 }, palm: { shape: "fronds", share: 0.42, trunk: 0.15 },
  cactus: { shape: "picture", thick: 0.1 }, lantern: { shape: "picture", thick: 0.12 }, stalagmite: { shape: "picture", thick: 0.12 },
};
const INDOORS = ["caverns", "cavecamp", "metro", "temple", "cellar", "quarry"];

export const shadowsOn = (map) => ({ crowns: CROWNS, sun: SUNS[map], wall: WALLS[map] ?? 0, indoors: INDOORS.some((place) => map.startsWith(place)) });

export function installShadowArt() {
  const SIDEWAYS = 0.8;
  const FORWARD = 0.62;

  globalThis.paintShadows = async ({ c, w, h, x, y, unit, deep, sun, wall, indoors, crowns, edges, blocks, standing, trees, silhouettes }) => {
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
      } else if (globalThis.curves.isCurve(block)) {
        to.addPath(new Path2D(globalThis.curves.path(block, (v) => x(v + dx), (v) => y(v + dz), 10)));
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
        const wide = unit * silhouettes[kind].half * (kind === "lantern" || kind === "stalagmite" ? 0.8 : 0.3);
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
      for (const block of standing) {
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
      for (const block of standing) {
        const steps = 24;
        const path = new Path2D();
        for (let i = 0; i <= steps; i++) outline(path, block, (across * wall * i) / steps, (down * wall * i) / steps);
        s.filter = `blur(${unit * 0.06}px)`;
        s.fill(path, "nonzero");
        s.filter = "none";
      }
    let seed = 733;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const blob = (to, a, b, rx, rz) => {
      to.beginPath();
      to.ellipse(a, b, unit * rx, deep * rz, 0, 0, Math.PI * 2);
      to.fill();
    };
    const leaves = (to, spot, { half, tall }, share) => {
      for (let i = 0; i < 46; i++) {
        const [turn, lift] = [random() * Math.PI * 2, random() * 2 - 1];
        const round = 0.66 * Math.sqrt(1 - lift ** 2 * 0.8);
        const [a, b] = spot(tall * (1 - share * 0.42 + (lift * share) / 3.6), half * round * Math.cos(turn), half * 0.62 * round * Math.sin(turn));
        blob(to, a, b, half * (0.2 + 0.1 * random()), half * (0.17 + 0.08 * random()));
      }
      const [a, b] = spot(tall * (1 - share * 0.42), 0, 0);
      blob(to, a, b, half * 0.66, half * 0.44);
      to.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 34; i++) {
        const [turn, out] = [random() * Math.PI * 2, Math.sqrt(random())];
        to.globalAlpha = 0.3 + 0.45 * random();
        const [px, py] = spot(tall * (1 - share * 0.42), half * 0.92 * out * Math.cos(turn), half * 0.72 * out * Math.sin(turn));
        blob(to, px, py, 0.04 + 0.07 * random(), 0.035 + 0.05 * random());
      }
      to.globalAlpha = 1;
      to.globalCompositeOperation = "source-over";
    };
    const cone = (to, spot, { half, tall }, share) => {
      const tiers = 7;
      for (let i = 0; i < tiers; i++) {
        const [low, high] = [tall * (1 - share + (share * i) / tiers), tall * (1 - share + (share * Math.min(tiers, i + 1.9)) / tiers)];
        const wide = half * 0.94 * (1 - i / (tiers + 0.6));
        to.beginPath();
        for (let n = 0; n <= 18; n++) {
          const turn = (n / 18) * Math.PI * 2;
          const ragged = n % 2 ? 0.84 : 1.04;
          to.lineTo(...spot(low, wide * ragged * Math.cos(turn), wide * 0.6 * ragged * Math.sin(turn)));
        }
        to.fill();
        const reach = Math.hypot(across, down);
        to.beginPath();
        to.moveTo(...spot(low, (-wide * down) / reach, (wide * 0.8 * across) / reach));
        to.lineTo(...spot(low, (wide * down) / reach, (-wide * 0.8 * across) / reach));
        to.lineTo(...spot(high, 0, 0));
        to.fill();
      }
    };
    const fronds = (to, spot, { half, tall }, share) => {
      const crown = tall * (1 - share * 0.42);
      for (let i = 0; i < 8; i++) {
        const turn = (i / 8) * Math.PI * 2 + 0.3 + 0.24 * (random() - 0.5);
        const long = half * (1 + 0.26 * random());
        const bend = 0.3 * (i % 2 ? 1 : -1);
        const at = (t, side) => {
          const lean = turn + bend * t;
          const wide = 0.15 * half * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.94)) * side;
          return spot(crown - tall * 0.1 * t * t, long * t * Math.cos(lean) - wide * Math.sin(lean), long * t * 0.92 * Math.sin(lean) + wide * Math.cos(lean));
        };
        to.beginPath();
        for (let n = 0; n <= 14; n++) to.lineTo(...at(n / 14, n % 2 ? 0.5 : 1.2));
        for (let n = 14; n >= 0; n--) to.lineTo(...at(n / 14, n % 2 ? -0.5 : -1.2));
        to.fill();
      }
      const [a, b] = spot(crown, 0, 0);
      blob(to, a, b, half * 0.17, half * 0.15);
    };
    const picture = async (to, tree, { src, half }, thick) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const size = unit * ((2 * half) / image.width);
      const squash = size * (deep / unit) * down;
      for (let n = -3; n <= 3; n++) {
        to.setTransform(size, 0, -size * across, -squash, x(tree.x) - (size * image.width) / 2 + size * image.height * across, y(tree.z + (n / 3) * thick) + squash * image.height);
        to.drawImage(image, 0, 0);
      }
      to.setTransform(1, 0, 0, 1, 0, 0);
    };
    const painters = { leaves, cone, fronds };

    for (const tree of trees) {
      const { shape, share, trunk, thick } = crowns[tree.kind];
      const size = silhouettes[tree.kind];
      const spot = (high, dx = 0, dz = 0) => [x(tree.x + high * across + dx), y(tree.z + high * down + dz)];
      const [one, t] = layer();
      if (shape === "picture") await picture(t, tree, size, thick);
      else {
        painters[shape](t, spot, size, share);
        t.beginPath();
        const top = size.tall * (1 - share * 0.55);
        t.moveTo(...spot(0, -trunk * 0.7, trunk * 0.7));
        t.lineTo(...spot(0, trunk * 0.7, -trunk * 0.7));
        t.lineTo(...spot(top, trunk * 0.42, -trunk * 0.5));
        t.lineTo(...spot(top, -trunk * 0.42, trunk * 0.5));
        t.fill();
      }
      for (const [blur, from, to] of [[0.022, 1, 0], [shape === "fronds" ? 0.05 : 0.1, 0, 1]]) {
        const [part, p] = layer();
        p.filter = `blur(${unit * blur}px)`;
        p.drawImage(one, 0, 0);
        p.filter = "none";
        p.globalCompositeOperation = "destination-in";
        const fade = p.createLinearGradient(...spot(size.tall * 0.12), ...spot(size.tall * 1.05));
        fade.addColorStop(0, `rgba(0,0,0,${from})`);
        fade.addColorStop(1, `rgba(0,0,0,${to})`);
        p.fillStyle = fade;
        p.fillRect(0, 0, w, h);
        s.drawImage(part, 0, 0);
      }
    }
    s.globalCompositeOperation = "source-in";
    s.fillStyle = sun.ink;
    s.fillRect(0, 0, w, h);
    offTheWalls();
    lay(cast, unit * 0.012, sun.strength);
    c.restore();
    underfoot(sun.ink);
  };
}
