// Pick the clearings in world coordinates, before the browser draws the field.
// One jittered site per cell keeps clusters apart and leaves the gates legible.
export function trailSites(map, field, fire) {
  const { blocks, edges } = field.layout;
  const { minX, minZ, maxX, maxZ } = edges;
  const clear = [...field.portals, ...field.trees];
  if (field.keeper) clear.push(field.keeper);
  if (fire) clear.push(fire);
  const sites = [];
  let seed = [...map].reduce((n, s) => n * 31 + s.charCodeAt(0), 0);
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const cols = Math.round((maxX - minX) / 4);
  const rows = Math.round((maxZ - minZ) / 3.4);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      for (let trial = 0; trial < 12; trial++) {
        const x = minX + (i + 0.32 + 0.36 * rand()) * (maxX - minX) / cols;
        const z = minZ + (j + 0.29 + 0.42 * rand()) * (maxZ - minZ) / rows;
        if (clear.some((p) => Math.hypot(p.x - x, p.z - z) < (p === fire ? 2.3 : 1.65))) continue;
        if (blocks.some((b) => b.shape === "box"
          ? x > b.minX - 1.25 && x < b.maxX + 1.25 && z > b.minZ - 1 && z < b.maxZ + 1
          : ((x - b.x) / (b.rx + 1.4)) ** 2 + ((z - b.z) / (b.rz + 1.2)) ** 2 < 1)) continue;
        sites.push({ x, z, angle: rand() * 0.9 - 0.45, size: 0.7 + 0.36 * rand() });
        break;
      }
    }
  }
  return { sites, blocks, edges, seed };
}

// Installed in the offline bake browser only. The small motifs use 60 drawing
// units per map unit. Tall scenery is clipped to the actual impassable shape.
export function installTrailArt() {
  globalThis.paintTrails = ({ c, region, sites, blocks, edges, seed, x, y, unit, deep, oval, pool }) => {
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const fill = (ink, path) => {
      c.fillStyle = ink;
      c.fill(new Path2D(path));
    };
    const line = (ink, width, path) => {
      c.strokeStyle = ink;
      c.lineWidth = width;
      c.stroke(new Path2D(path));
    };
    const place = (a, b, rotation, sx, sy, draw) => {
      c.save();
      c.translate(a, b);
      c.scale(sx, sy);
      c.rotate(rotation);
      draw();
      c.restore();
    };
    const wash = (height, ...colours) => {
      const gradient = c.createLinearGradient(0, 0, 0, height);
      colours.forEach((colour, i) => gradient.addColorStop(i / (colours.length - 1), colour));
      return gradient;
    };
    const fern = () => {
      for (let n = -3; n <= 3; n++) {
        const length = 14 + rand() * 21;
        const a = n * 0.49;
        oval(4 + Math.sin(a) * length, 4 - Math.cos(a) * length, 7, length, "#102f4159", a);
        oval(Math.sin(a) * length, -Math.cos(a) * length, 6, length, n < 1 ? "#a8cb55" : "#4d994c", a);
        oval(2 + Math.sin(a) * length, -Math.cos(a) * length, 3, length, "#21725e99", a);
      }
    };
    const fungus = () => {
      // Small shelf fungi grow in overlapping tiers, never a lone mushroom monster.
      for (let n = 0; n < 4; n++) {
        const a = n * 11;
        const b = 5 * Math.sin(n * 2.3);
        oval(a + 3, b + 5, 12, 9, "#382f39aa");
        oval(a, b, 12, 9, "#ffda90");
        oval(a, b - 2, 12, 8, "#bf653e");
        oval(a - 2, b - 5, 8, 4, "#f4aa55");
      }
    };
    const bark = () => {
      fill("#193f3e59", "M-71 6 L-41 -5 64 -7 80 16 54 22 -28 19Z");
      fill("#694234", "M-66 -12 L-44 -15 -22 -12 10 -25 2 -13 58 -14 63 11 -33 15 -72 7 -56 1Z");
      fill("#ab7342", "M-64 -10 Q-21 -15 54 -14 L50 -3 -31 1 -47 -6Z");
      line("#422e32", 3, "M-48 6 L-29 4 -17 8 49 5 M-22 -6 L6 -4 17 -8");
      oval(58, -1, 11, 14, "#d3a05a");
      oval(59, 0, 7, 9, "#79442c");
      oval(58, 1, 4, 6, "#e9b86c");
      for (let i = 0; i < 11; i++) {
        const a = i * 9 - 56;
        const b = Math.sin(i * 0.7) * 5 - 11;
        oval(a, b + 5, 10, 7, "#365931");
        oval(a - 2, b, 10, 6, i % 3 ? "#83b64e" : "#c1cf5f");
      }
    };
    const roots = () => {
      for (const path of ["M-69 -18 Q-23 19 9 3 T71 14", "M-38 0 Q-1 6 14 -24 L38 -28", "M-8 8 Q12 33 43 28"]) {
        line("#22463870", 12, path);
        line("#936838bc", 8, path);
        line("#d9b76194", 3, path);
      }
      place(-51, 5, -0.4, 0.55, 0.55, fern);
    };
    const forestWall = (width, height, round) => {
      c.fillStyle = wash(height, "#3f7143", "#174e44", "#123749");
      c.fillRect(0, 0, width, height);
      for (let a = 15; a < width; a += 41 + rand() * 25) {
        place(a, 0, 0, 0.8 + rand() * 0.45, height / 125, () => {
          fill("#472f30", "M-17 0 L-16 74 -42 119 -3 98 37 114 13 58 22 0Z");
          fill("#96613d", "M-15 0 L-14 74 -34 111 -4 85 7 15 6 0Z");
          line("#c08b46", 3, "M-12 0 L-8 48 -15 83 M1 42 L-4 77");
          line("#312e36", 2, "M3 5 Q-11 24 -3 43 M6 51 L5 80 13 90");
          fill("#644133", "M-11 78 Q-15 57 -41 43 L-26 47 -9 57Z");
        });
        const length = height * (0.24 + rand() * 0.54);
        for (let j = 0; j < length; j += 8) {
          const px = a + 18 + Math.sin(j / 17) * 6;
          oval(px, j, 7, 12, "#174d3e", j % 16 ? 0.7 : -0.7);
          oval(px - 3, j - 3, 4, 8, "#84ac42", j % 16 ? 0.7 : -0.7);
        }
        place(a - 7, height * (0.69 + rand() * 0.25), rand() * 2 - 1, 0.54, 0.48, () => {
          if (!round) fern();
        });
      }
      if (round) {
        place(width / 2, height * 0.48, -0.2, width / 200, height / 160, () => {
          oval(0, 8, 82, 63, "#633c32");
          oval(0, 0, 81, 60, "#dea561");
          for (let i = 0; i < 4; i++) {
            oval(6 - i, -4, 73 - i * 11, 53 - i * 8, "#87533c");
            oval(8 - i, -4, 69 - i * 11, 50 - i * 8, "#c98a52");
          }
          fill("#603831", "M-84 10 L-25 -8 -48 6 -36 10 -82 21Z M68 -41 L31 -14 44 -29Z M-6 62 L14 12 16 34 37 47 12 59Z");
        });
      }
      for (let a = 0; a < width + 27; a += 28) {
        const b = round ? height * 0.23 : 12 + rand() * 30;
        place(a, b, rand() - 0.5, 1, 0.75, fern);
        place(a + 8, height + 8, rand() - 0.5, 0.8, 0.6, fern);
        if (rand() < 0.26) place(a, height * 0.78, -0.15, 0.8, 0.7, fungus);
      }
    };
    const shells = () => {
      for (let i = 0; i < 7; i++) {
        const size = 0.37 + rand() * 0.63;
        place(rand() * 113 - 56, rand() * 39 - 20, rand() * 3, size, size, () => {
          oval(3, 5, 14, 10, "#98664769");
          fill(i % 2 ? "#fff1c5" : "#eeae88", "M-3 10 Q-24 -8 -8 -12 Q1 -19 11 -9 Q17 -4 3 10Z");
          line("#bc765aaa", 2, "M0 7 L-9 -8 M0 7 L-1 -12 M2 6 L9 -7");
        });
      }
    };
    const drift = () => {
      fill("#99654b55", "M-76 6 L50 -2 76 3 17 9 -37 14Z");
      fill("#aa7653", "M-75 1 L-21 -4 8 -22 -2 -5 66 -8 47 1 65 4 -41 9Z");
      line("#f6d493", 5, "M-67 2 Q-17 -1 52 -5 M-33 7 L8 3");
      line("#727547", 4, "M-58 5 q6 15 17 2 t22 11 M18 -4 q13 4 19 -13");
      place(43, 12, 0.1, 0.55, 0.56, shells);
    };
    const tide = () => {
      // Long broken ribbons of damp sand follow the coast, below the horizon.
      c.save();
      // Keep the channel and wooden crossing dry.
      if (blocks.length === 2) {
        c.beginPath();
        c.rect(0, 0, x(blocks[0].minX), y(edges.maxZ));
        c.rect(x(blocks[0].maxX), 0, x(edges.maxX), y(edges.maxZ));
        c.clip();
      }
      for (let i = 0; i < 3; i++) {
        const b = -7.1 + i * 3.4;
        for (let a = edges.minX; a < edges.maxX; a += 0.085) {
          const z = b + Math.sin(a * 0.59 + i * 4) * 0.62 + Math.sin(a * 1.7) * 0.19;
          const strength = 0.5 + 0.5 * Math.sin(a * 1.6 + i * 7);
          const px = x(a);
          const py = y(z);
          oval(px, py - 8, 9, 12 + 13 * strength, "#4b9b9c10");
          if (strength < 0.17) continue;
          oval(px, py + 5, 7, 2 + strength * 2, "#9a674031");
          oval(px, py, 6, 1 + strength * 2.5, "#fffadb99");
          if (rand() < 0.36) oval(px, py - 7 - rand() * 14, 2 + rand() * 6, 2, "#fffce1b3");
        }
      }
      c.restore();
    };
    const reef = (width, height) => {
      c.fillStyle = wash(height, "#35969b", "#15879a", "#6bdbcb");
      c.fillRect(0, 0, width, height);
      for (let i = 0; i < 28; i++) {
        const a = rand() * width;
        const b = rand() * height;
        oval(a, b, rand() * 23 + 7, 3, "#ccfff691", -0.08);
      }
      for (let a = 0; a < width + 15; a += 27) {
        const b = 10 + rand() * height * 0.45;
        place(a, b, 0.2 - rand() * 0.4, 1, 1, () => {
          fill("#405466", "M-28 12 L-18 -14 8 -21 29 -4 21 21 -11 27Z");
          fill("#8f7773", "M-28 12 L-18 -14 8 -21 10 8 -12 17Z");
          fill("#efbf85", "M-19 -10 L-12 -16 8 -21 22 -10 6 -7Z");
          line("#f6ffffce", 3, "M-16 27 Q-1 33 15 24 L26 26");
        });
      }
    };
    c.save();
    if (region === "beach") tide();
    const motifs = region === "forest" ? [bark, roots, fern, fungus, roots] : [drift, shells, shells];
    for (const [i, site] of sites.entries()) {
      const scale = unit * site.size / 60;
      place(x(site.x), y(site.z), site.angle, scale, deep * site.size / 60, () => {
        c.globalAlpha = 0.76 + rand() * 0.14;
        if (region === "forest") {
          pool(0, 4, 83, 43, "#123c3b6b");
          for (let j = 0; j < 9; j++) {
            oval(rand() * 120 - 60, rand() * 50 - 25, 4, 9, j % 2 ? "#b7c153a3" : "#d290428f", rand() * 3);
          }
        }
        motifs[i % motifs.length]();
      });
    }
    for (const block of blocks) {
      const round = block.shape === "oval";
      const a = x(round ? block.x - block.rx : block.minX);
      const b = y(round ? block.z - block.rz : block.minZ);
      const width = unit * (round ? 2 * block.rx : block.maxX - block.minX);
      const height = deep * (round ? 2 * block.rz : block.maxZ - block.minZ);
      c.save();
      c.translate(a, b);
      c.beginPath();
      if (round) c.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
      else c.rect(0, 0, width, height);
      c.clip();
      if (region === "forest") forestWall(width, height, round);
      else reef(width, height);
      c.restore();
    }
    c.restore();
  };
}
