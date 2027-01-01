import { curveShape } from "./curveShape.mjs";

const curves = curveShape();
// Pick the clearings in world coordinates, before the browser draws the field.
// One jittered site per cell keeps clusters apart and leaves the gates legible.
export function trailSites(map, field, fire) {
  const { blocks, edges } = field.layout;
  const { minX, minZ, maxX, maxZ } = edges;
  const clear = [...field.portals, ...field.trees];
  if (field.signpost) clear.push(field.signpost);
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
        if (map === "outpost" && x < -1 && x > -7.4 && z > -6.6 && z < -2) continue;
        if (clear.some((p) => Math.hypot(p.x - x, p.z - z) < (p === fire || p === field.signpost ? 2.3 : 1.65))) continue;
        if (blocks.some((b) => b.shape === "box"
          ? x > b.minX - 1.25 && x < b.maxX + 1.25 && z > b.minZ - 1 && z < b.maxZ + 1
          : curves.isCurve(b)
            ? curves.inside(b, x, z, 1.25)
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
  globalThis.paintTrails = ({ c, region, map, sites, blocks, edges, seed, kinds = [], x, y, unit, deep, oval, pool }) => {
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
    const litter = () => {
      for (let j = 0; j < 17; j++) {
        place(rand() * 116 - 58, rand() * 52 - 26, rand() * 6, 1, 1, () => {
          fill(j % 2 ? "#c58b3a" : "#d7bd5c", "M-12 1 Q-4 -11 13 0 Q0 8 -12 1");
          line("#865035", 1.8, "M-15 1 L6 0");
        });
      }
    };
    const moss = () => {
      for (let j = 0; j < 15; j++) {
        const a = rand() * 97 - 49;
        const b = rand() * 36 - 18;
        oval(a, b, 15, 11, "#29633e");
        oval(a - 3, b - 5, 12, 8, j % 3 ? "#6eaa48" : "#aac856");
      }
      place(18, 3, 0.6, 0.47, 0.52, fern);
    };
    const bracken = () => {
      for (let j = -1; j <= 1; j++) place(j * 32, rand() * 22, j * 0.54, 0.51, 0.7, fern);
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
      // Fallen timber stays inside the tree line, entirely off the paths.
      if (!round && width > 155 && height > 90) {
        place(width * 0.5, height - 46, rand() * 0.36 - 0.18, Math.min(1.3, width / 165), 1, bark);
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
      // A thin wet edge breaks up where the last wave soaked into the sand.
      const shore = (a) => edges.minZ + 0.65 + Math.sin(a * 0.73) * 0.32 + Math.sin(a * 1.8) * 0.12;
      for (let a = edges.minX; a < edges.maxX;) {
        const end = Math.min(a + 1.6 + rand() * 4, edges.maxX);
        const path = new Path2D();
        path.moveTo(x(a), y(shore(a)));
        for (let t = a; t < end; t += 0.06) path.lineTo(x(t), y(shore(t)));
        const foam = c.createLinearGradient(x(a), 0, x(end), 0);
        foam.addColorStop(0, "#fff9da00");
        foam.addColorStop(0.42, "#fff9dad9");
        foam.addColorStop(1, "#fff9da00");
        c.strokeStyle = foam;
        c.lineWidth = 2 + rand() * 3;
        c.stroke(path);
        path.lineTo(x(end), y(edges.minZ));
        path.lineTo(x(a), y(edges.minZ));
        const sand = c.createLinearGradient(x(a), 0, x(end), 0);
        sand.addColorStop(0, "#a4624200");
        sand.addColorStop(0.5, "#a4624255");
        sand.addColorStop(1, "#a4624200");
        c.fillStyle = sand;
        c.fill(path);
        a = end + rand() * 0.7;
      }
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
    const heather = () => {
      const bend = 0.15 + rand() * 0.48;
      const width = 19 + rand() * 12;
      for (let i = 0; i < width; i++) {
        const a = i * 4 - width * 2;
        const b = Math.sin(i * bend) * 12 + rand() * 16;
        const high = 6 + rand() * 17;
        oval(a + 5, b + 5, 14, 6, "#46535a50");
        oval(a, b - high / 2, 4, high, "#557544", 0.35);
        oval(a + 5, b - high, 5, 10, i % 3 ? "#885683" : "#78578b", 0.38);
        oval(a + 5, b - high - 6, 4, 6, i % 2 ? "#e8a5ca" : "#e3badf", 0.28);
      }
    };
    const turf = () => {
      fill("#5c684657", "M-81 7 Q-49 -24 3 -9 T83 -13 Q62 14 12 10 T-81 7");
      line("#f6e294c7", 6, "M-77 5 Q-42 -20 4 -9 T72 -9");
      line("#44615873", 4, "M-40 23 Q-22 13 17 20 T64 12");
      for (let j = 0; j < 6; j++) oval(-60 + rand() * 44, rand() * 16, 5, 12, "#7a904a", -0.4);
    };
    const terrace = (width, height, offsetX, offsetY) => {
      c.fillStyle = wash(height, "#aebc71", "#657f56", "#466766");
      c.fillRect(0, 0, width, height);
      for (let j = 0; j < height + 45; j += 43 + rand() * 28) {
        for (let a = -20; a < width + 48; a += 33 + rand() * 17) {
          place(a, j + Math.sin(a / 85 + j / 71) * 21, 0, 0.9 + rand() * 0.48, 0.65 + rand() * 0.7, () => {
            fill("#41495b", "M-26 0 L23 -7 28 22 5 34 -19 30Z");
            fill(rand() > 0.5 ? "#717a80" : "#656b77", "M-21 2 L24 -4 14 21 -10 29 -23 22Z");
            fill("#ada898", "M-21 3 L-4 0 -6 17 -17 22Z");
            fill(map === "highlands3" ? "#b1904f" : "#749048", "M-28 -14 L17 -19 34 3 5 1 -7 9 -27 7Z");
            line(map === "highlands3" ? "#f8d580" : "#c9cf75", 4, "M-21 4 L-6 5 8 -1 25 0");
          });
        }
      }
      // Standing stones belong on the stepped rock, never on the walkable turf.
      const left = Math.max(0, x(edges.minX) - offsetX);
      const right = Math.min(width, x(edges.maxX) - offsetX);
      const floor = Math.min(height, y(edges.maxZ) - offsetY);
      for (let a = left + 58; a < right - 58; a += 125 + 120 * rand()) {
        const bottom = Math.min(floor - 35, height * (0.42 + rand() * 0.55));
        place(a, bottom, rand() * 0.22 - 0.11, 1, Math.min(bottom / 122, 0.6 + rand() * 0.6), () => {
          oval(9, 2, 42, 12, "#17284088");
          fill("#40465a", "M-29 1 L-19 -98 1 -117 22 -108 27 -5 15 7Z");
          fill("#8b9395", "M-28 -3 L-18 -98 3 -116 11 -78 -5 -59 8 -52 2 0Z");
          fill("#e8d7a7", "M-25 -32 L-18 -98 1 -117 21 -106 -9 -97Z");
          line("#545363", 3, "M-13 -94 L-4 -85 -8 -76 M-19 -25 L0 -38");
          place(0, -4, 0, 0.72, 0.84, heather);
        });
      }
    };
    const dune = () => {
      fill("#b4523891", "M-98 22 Q-45 -18 7 -14 Q66 -10 93 -31 Q71 -2 25 3 T-98 22");
      line("#fff0b7ea", 8, "M-90 15 Q-41 -17 7 -14 T88 -30");
      for (let i = 0; i < 4; i++) {
        place(-21 + i * 7, 17 + 6 * i, -0.14, 1 - i * 0.15, 1, () => {
          line("#a45a3d92", 4, "M-38 4 Q-13 -3 12 0 T60 -4");
        });
      }
    };
    const clay = () => {
      // Branching fissures taper into the sand without enclosing a shape.
      c.rotate(rand() * 2.5 - 1.25);
      let a = -76;
      let b = rand() * 20;
      for (let i = 0; i < 7; i++) {
        const u = a + 12 + rand() * 17;
        const v = b * 0.6 + rand() * 39 - 20;
        let path = `M${a} ${b} L${u} ${v}`;
        if (rand() < 0.46) {
          const d = (rand() > 0.5 ? 1 : -1) * (11 + rand() * 19);
          path += ` l${rand() * 22 - 15} ${d} l${rand() * 22 - 11} ${d * 0.52}`;
        }
        place(-1, -2, 0, 1, 1, () => line("#ffe3a49c", 3, path));
        line("#904630ba", 4 - Math.abs(i - 3) * 0.84, path);
        a = u;
        b = v;
      }
    };
    const rubble = () => {
      const count = 4 + rand() * 4;
      for (let i = 0; i < count; i++) {
        const size = i ? 0.22 + rand() * 0.6 : 1.3;
        place(i ? rand() * 118 - 59 : -7, rand() * 41 - 22, rand() * 1.6 - 0.8, size, size, () => {
          fill("#ae6445", "M-23 6 L-17 -10 13 -13 20 -6 14 8 -6 11Z");
          fill("#efb979", "M-22 4 L-17 -10 13 -13 16 -6 4 -3 -5 4Z");
          line("#ffdd98", 3, "M-18 -6 L-13 -10 8 -12");
        });
      }
      fill("#ecc27edd", "M-79 9 Q-42 -8 0 4 T80 -3 L61 17 -57 14Z");
    };
    const mesa = (width, height) => {
      c.fillStyle = wash(height, "#fcce82", "#ca7046", "#95454a");
      c.fillRect(0, 0, width, height);
      for (let a = -13; a < width + 20; a += 36 + rand() * 24) {
        place(a, height, 0, 1, height / 180, () => {
          fill("#7d354085", "M-34 -180 L13 -180 32 -66 13 -52 34 0 -21 0 -11 -47 -22 -53Z");
          fill("#ed995a", "M-37 -157 L-20 -175 3 -128 -14 -70 -32 -63Z");
          fill("#b44f36", "M-27 -61 L-7 -59 1 -14 -29 -9Z");
        });
      }
      for (let j = 0; j < height; j += 39) {
        for (let a = (j % 2 ? -30 : 0); a < width; a += 58) {
          place(a, j, 0, 1, 1, () => {
            if (j > 0 && rand() < 0.5) return;
            fill("#9445318c", "M-3 1 H58 L53 22 49 31 6 34Z");
            fill("#d98b4c", "M1 0 H54 L52 17 45 25 2 29Z");
            fill("#ffda89", "M0 0 H56 L40 7 12 5 2 21Z");
          });
        }
      }
    };
    const planks = () => {
      const count = 3 + Math.floor(rand() * 4);
      for (let i = 0; i < count; i++) {
        const len = 28 + rand() * 23;
        place((i - count / 2) * 19, rand() * 18 - 9, rand() * 0.12 - 0.06, 1, len / 40, () => {
          fill("#704532", "M-10 -37 L8 -40 11 38 -9 40Z");
          fill(i % 2 ? "#ae7653" : "#ca905a", "M-9 -36 L7 -39 8 35 2 32 -2 38 -8 37Z");
          line("#edc882", 2, "M-7 31 L-7 -33 5 -37 M-1 23 Q4 14 1 4");
          line("#895435", 2, "M3 -33 L1 -10 4 -15 M-4 28 L-3 11");
          for (const b of [-29, 28]) oval(0, b, 2, 2, "#593f36");
        });
      }
    };
    const straw = () => {
      for (let i = 0; i < 19; i++) {
        oval(rand() * 110 - 55, rand() * 38 - 19, 2.6, 8 + rand() * 7, i % 2 ? "#a8844e88" : "#ffedaae6", rand() * 3);
      }
    };
    const tracks = () => {
      for (const d of [-13, 13]) {
        place(0, d, 0, 1, 1, () => {
          line("#75433186", 9, "M-81 7 Q-32 -5 16 0 L71 2");
          line("#ffdd9399", 3, "M-77 4 Q-32 -8 16 -3 L68 -1");
        });
      }
    };
    const camp = () => {
      // Follow the existing supply road. Leave the keeper's doorway and fire clear.
      for (const [a, b, angle] of [[-4.35, 2.9, -0.94], [-2.35, 1.06, -0.50], [0.2, -0.32, -0.45], [2.65, -1.77, -0.67], [4.6, -3.65, -0.94], [5.65, -5.68, -1.35], [5.9, -1.5, 0]]) {
        place(x(a), y(b), angle, unit / 60, deep / 60, tracks);
      }
      for (const [a, b, angle] of [[-3.4, 1.95, -0.8], [4.5, -3.65, -0.98]]) {
        place(x(a), y(b), angle, unit / 60, deep / 60, planks);
      }
      // Foreshortened boards set into the dirt, west of both shop doors.
      place(x(-6.5), y(-3.85), -0.09, unit / 60, deep / 60, () => {
        for (let i = 0; i < 4; i++) {
          place(-i * 5, i * 9, 0, 1, 1, () => {
            fill(i % 2 ? "#ab84557a" : "#bc946080", "M-39 0 H43 L38 8 H-44Z");
            line("#865d4166", 1.6, "M-31 3 H-17 L-8 5 M8 3 H31");
          });
        }
        place(-37, 31, 0, 0.58, 0.5, straw);
      });
    };
    c.save();
    if (region === "beach" && !blocks.some((block) => block.shape === "outline")) tide();
    const motifs = {
      forest: [roots, moss, fern, fungus, bracken, litter],
      beach: [drift, shells, shells],
      highlands: [heather, turf, turf, heather, turf],
      desert: [dune, clay, dune, rubble, clay],
      outpost: [straw, turf, straw],
    }[region];
    // Break the alignment between the terraces or dunes and the rows of clearings.
    const order = sites.map((_, i) => motifs[i % motifs.length]);
    if (region !== "outpost") {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    for (const [i, site] of sites.entries()) {
      const scale = unit * site.size / 60;
      place(x(site.x), y(site.z), site.angle, scale, deep * site.size / 60, () => {
        c.globalAlpha = 0.76 + rand() * 0.14;
        if (region === "desert") {
          c.globalAlpha = 0.96;
          c.scale(0.8 + 0.4 * rand(), 0.8 + 0.6 * rand());
        }
        if (region === "forest") {
          c.rotate(rand() * 1.9 - 0.95);
          const size = 0.59 + rand() * 0.51;
          c.scale(rand() < 0.5 ? size : -size, size);
          pool(0, 4, 83, 43, "#123c3b6b");
          for (let j = 0; j < 9; j++) {
            oval(rand() * 120 - 60, rand() * 50 - 25, 4, 9, j % 2 ? "#b7c153a3" : "#d290428f", rand() * 3);
          }
        }
        order[i]();
      });
    }
    if (region === "outpost") camp();
    const coverCurve = (block, kind) => {
      if (kind === "water" || region === "beach") return;
      const [left, back] = [x(block.minX), y(block.minZ)];
      const [width, height] = [x(block.maxX) - left, y(block.maxZ) - back];
      const rows = Math.max(1, Math.round(height / (4.5 * deep)));
      c.save();
      c.clip(new Path2D(globalThis.curves.path(block, x, y)));
      for (let row = 0; row < rows; row++) {
        const top = back + (row * height) / rows;
        c.save();
        c.translate(left, top);
        c.beginPath();
        c.rect(0, 0, width, height / rows + 1);
        c.clip();
        if (region === "forest") forestWall(width, height / rows, kind === "greattree");
        else if (region === "highlands") terrace(width, height / rows, left, top);
        else mesa(width, height / rows);
        c.restore();
      }
      c.restore();
    };
    for (const [i, block] of blocks.entries()) {
      if (globalThis.curves.isCurve(block)) {
        coverCurve(block, kinds[i]);
        continue;
      }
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
      else if (region === "beach") {
        if (!round) reef(width, height);
      }
      else if (region === "highlands") terrace(width, height, a, b);
      else if (!round) mesa(width, height);
      else {
        // A shallow turquoise shelf and glints within the original oasis.
        c.fillStyle = wash(height, "#3a7779", "#4eaba8", "#88cabe");
        c.fillRect(0, 0, width, height);
        for (let i = 0; i < 24; i++) oval(rand() * width, rand() * height, rand() * 28 + 4, 2, "#fffcc990");
        c.lineWidth = 16;
        c.strokeStyle = "#c89257";
        c.beginPath();
        c.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, 2 * Math.PI);
        c.stroke();
      }
      c.restore();
    }
    c.restore();
  };
}
