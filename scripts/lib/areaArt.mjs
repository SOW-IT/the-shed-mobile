// Runs inside the bake browser. World coordinates here are the ground's x and z,
// including the existing three units of distant scenery behind the north wall.
export function installAreaArt() {
  globalThis.paintLandmarks = ({ c, w, region, map, blocks, edges, kinds = [], x, y, unit, deep }) => {
    let seed = 501 + Number(map.slice(-1)) * 227;
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const stone = region === "ruins";
    const rect = (fill, ...box) => {
      c.fillStyle = fill;
      c.fillRect(...box);
    };
    const poly = (fill, ...pts) => {
      c.fillStyle = fill;
      c.beginPath();
      for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.closePath();
      c.fill();
    };
    const shade = (height, ...stops) => {
      const ramp = c.createLinearGradient(0, 0, 0, height);
      stops.forEach((colour, i) => ramp.addColorStop(i / (stops.length - 1), colour));
      return ramp;
    };
    c.save();
    const horizon = y(-8.75);
    c.beginPath();
    c.rect(0, 0, w, horizon);
    c.clip();
    if (stone) {
      rect(shade(horizon, "#dbb6ae", "#ffd99d", "#fff0bb"), 0, 0, w, horizon);
      // The aqueduct survives in different lengths behind each hall.
      for (let row = 0; row < 2; row++) {
        const stride = unit * (row ? 1.15 : 0.68);
        for (let i = -1; i * stride < w; i++) {
          const a = i * stride;
          const b = horizon * (row ? 0.52 : 0.28) + Math.sin(i * 0.8) * 6;
          const ink = row ? "#91696791" : "#ba858040";
          if (rand() < 0.28) continue;
          const broken = rand() < 0.35;
          rect(ink, a, broken ? b + 24 : b, stride * 0.26, horizon);
          if (broken) continue;
          rect(ink, a - 3, b - 4, stride * 0.26 + 6, 6);
          c.beginPath();
          c.arc(a + stride * 0.63, b + stride * 0.34, stride * 0.42, Math.PI, Math.PI * 2);
          c.lineWidth = stride * 0.14;
          c.strokeStyle = ink;
          c.stroke();
        }
      }
    } else {
      rect(shade(horizon, "#728bc9", "#ccdeff", "#ffdcc1"), 0, 0, w, horizon);
      for (let row = 0; row < 3; row++) {
        const span = unit * (1.7 + 0.55 * row);
        for (let a = -span; a < w + span; a += span * 1.2) {
          const peak = a + rand() * span;
          const b = horizon * (0.03 + row * 0.23 + 0.26 * rand());
          const foot = horizon + 18;
          const ice = ["#bac9ed", "#879fce", "#506397"][row];
          poly(ice, peak - span, foot, peak, b, peak + span, foot);
          poly("#ffe8cf", peak - span, foot, peak, b, peak - 0.14 * span, b + 22, peak - 0.09 * span, b + 19, peak - 0.46 * span, foot);
          poly("#edfaff", peak - span * 0.44, b + (foot - b) * 0.44, peak, b, peak + span * 0.36, b + (foot - b) * 0.36, peak + 7, b + 12, peak + 10, b + 23, peak - 5, b + 9);
          poly("#46538752", peak, b, peak + span * 0.33, foot, peak + span * 0.83, foot);
        }
      }
    }
    rect(shade(horizon, "#fff7e500", "#fff7e500", "#fff7e588"), 0, 0, w, horizon);
    c.restore();

    // The old ridge ends just below the fence. Soften its join to the new sky.
    const foot = y(-8.55);
    const haze = c.createLinearGradient(0, horizon - 6, 0, foot);
    const mist = stone ? "#e1bb93" : "#c6d5ef";
    haze.addColorStop(0, mist + "00");
    haze.addColorStop(0.3, mist);
    haze.addColorStop(1, mist + "00");
    rect(haze, 0, horizon - 6, w, foot - horizon + 6);

    // Shallow relief in the paths. Keep the raised white ovals for real slow snow.
    const stroke = (path, tint, width) => {
      c.strokeStyle = tint;
      c.lineWidth = width;
      c.stroke(new Path2D(path));
    };
    const wornCourt = () => {
      for (let j = -2; j <= 2; j++) {
        for (let i = -3; i <= 3; i++) {
          if (i * i + 2 * j * j > 11 * rand() + 3) continue;
          c.save();
          c.translate(47 * i + (j % 2) * 13, j * 35);
          poly("#6e55563d", -22, -14, 16, -16, 24, -8, 22, 14, -13, 17, -22, 12);
          poly(rand() < 0.5 ? "#f2d1a177" : "#d3ac8859", -22, -15, 16, -17, 24, -9, 19, 12, -14, 15, -22, 10);
          stroke("M-22 9 L-22 -15 14 -17", "#ffe6aa82", 2);
          if (rand() < 0.5) stroke("M-15 -15 L-6 -4 -9 1 4 14 M-6 -4 L6 -5", "#62455355", 1.6);
          c.restore();
        }
      }
      // The crossing has two worn meanders. The hall has a fan of stone rays.
      if (map === "ruins2") {
        for (const side of [-1, 1]) {
          c.save();
          c.translate(-87, side * 32);
          c.scale(1, side);
          for (let i = 0; i < 4; i++) {
            c.translate(42, 0);
            if (rand() < 0.22) continue;
            stroke("M-42 3 H-6 V27 H-30 V15 H-17", "#4169687a", 6);
            stroke("M-39 34 H-12 M-43 26 V13", "#aa623975", 5);
            rect("#fcecaf99", -17, 12, 5, 6);
          }
          c.restore();
        }
        return;
      }
      if (map === "ruins3") {
        c.translate(0, 39);
        c.scale(1, 0.84);
        c.rotate(-1.5);
        for (let i = 0; i < 17; i++) {
          c.rotate(0.17);
          if (rand() < 0.19) continue;
          const length = 69 + rand() * 37;
          poly(i % 2 ? "#4a777b75" : "#a8534570", -2, -28, -6, -length, 5, -length, 2, -28);
          rect("#ffeaaa88", -6, -length - 7, 11, 5);
          rect("#69465377", -5, -length + 8, 10, 4);
        }
        return;
      }
      // Missing tesserae break up the rings so the mosaic can't read as a target.
      c.scale(1, 0.77);
      for (let i = 0; i < 56; i++) {
        c.rotate(Math.PI / 28);
        if ((i > 16 && i < 28) || rand() < 0.18) continue;
        rect("#64464b66", 77, 0, 8, 8);
        rect(i % 4 < 2 ? "#45777280" : "#a2523f77", 60, 0, 14, 6);
        rect("#fff0b480", 61, 0, 12, 1.5);
        if (rand() > 0.3) rect("#fff1c898", 51, 0, 6, 5);
      }
    };
    const fallenColumn = () => {
      for (let i = 0; i < 4; i++) {
        c.translate(33, rand() * 6 - 3);
        c.rotate(0.09 * i);
        poly("#70505255", -16, -15, 10, -15, 16, -6, 14, 13, -9, 17, -15, 9);
        poly("#f8cf927d", -16, -15, 10, -15, 13, -9, 10, 6, -13, 11);
        for (let j = -9; j <= 5; j += 6) {
          rect("#77565754", -14, j, 25, 2);
          rect("#fff3b471", -12, j - 2, 21, 2);
        }
        poly("#b39a6f99", -16, 3, -6, 11, 4, 6, 11, 12, 17, 9, 15, 17, -17, 17);
      }
      for (let i = 0; i < 6; i++) {
        const a = rand() * 77 - 15;
        const b = rand() * 56 - 21;
        poly("#795d514a", a, b, a + 10, b - 6, a + 22, b - 3, a + 18, b + 9, a + 3, b + 7);
        poly("#ffe1a56e", a, b, a + 10, b - 6, a + 22, b - 3, a + 9, b + 3);
      }
    };
    const blueIce = () => {
      poly("#5c96be46", -114, 3, -43, -28, -8, -21, 30, -31, 106, -17, 75, 9, 37, 10, 6, 27, -76, 16);
      poly("#82d3df52", -75, 5, -17, -19, 48, -22, 75, -9, 12, 20);
      stroke("M-91 -3 L-26 -9 1 1 37 -5 75 9 M1 1 L-18 5 -27 21 M37 -5 L46 -19", "#f7ffffa8", 2);
      stroke("M-72 11 l53 -8 M-6 12 l49 -5 M29 -15 l51 -4", "#ffffff80", 3);
    };
    const ridge = () => {
      for (let i = 0; i < 5; i++) {
        c.translate(27, rand() * 12 - 6);
        const top = -8 - rand() * 25;
        poly("#46587b57", -24, 4, -9, top, 3, top + 4, 29, 0, 0, 7);
        poly("#818eac82", -24, 4, -9, top, 5, -3);
        poly("#f7fdffc2", -26, 0, -9, top - 2, 5, top + 2, 15, top + 11, -6, top + 9);
      }
      stroke("M-215 22 Q-154 2 -99 12 T55 5", "#859acd52", 6);
      stroke("M-204 18 Q-154 -3 -99 7 T49 0", "#ffffffb3", 5);
    };
    const sites = {
      ruins1: [[-7, -1, 0.15], [6, 1, -0.17], [-5, 4, -0.4], [4, -5, 0.36]],
      ruins2: [[-7, 2, -0.18], [7, 2, 0.13], [-4, -4, 0.34], [2, 8, -0.45]],
      ruins3: [[0, -1, 0], [9, 1, -0.15], [-9, -3, 0.35], [4, 4, -0.21]],
      mountains1: [[-5, 1, 0.06], [7, 7, -0.22], [-5, -4, -0.1], [5, 2, 0.16]],
      mountains2: [[-8, 0, -0.15], [7, 2, 0.1], [-9, 4, -0.14], [6, -5, 0.16]],
      mountains3: [[1, 1, -0.12], [-9, -3, 0.19], [-1, -4, 0.17], [-1, 6, -0.19]],
    };
    for (const [i, [a, b, angle]] of sites[map].entries()) {
      c.save();
      c.translate(x(a), y(b));
      c.scale(unit / 52, deep / 52);
      c.rotate(angle);
      if (stone) {
        if (i < 2) wornCourt();
        else fallenColumn();
      } else if (i < 2) blueIce();
      else ridge();
      c.restore();
    }
    if (!stone) {
      for (let i = 0; i < 53; i++) {
        c.save();
        c.translate(rand() * w, y(edges.minZ + rand() * (edges.maxZ - edges.minZ)));
        c.scale(0.5 + rand(), 0.5 + rand());
        stroke("M-52 7 Q-21 -1 3 1 T64 -7", "#728abe30", 3);
        stroke("M-48 5 Q-21 -3 3 -1 T57 -8 M-20 7 L23 3", "#ffffff70", 2);
        c.restore();
      }
    }

    const ice = (width, height) => {
      rect(shade(height, "#d3faff", "#719ad0", "#474977"), 0, 0, width, height);
      for (let i = -12; i < width; i += 14 + rand() * 18) {
        const a = i + rand() * 20;
        poly("#293d7954", i, 0, i + 31, 0, a + 12, height * 0.7, i - 8, height);
        poly("#a8e5ff96", i, 0, a + 12, height * 0.7, a + 2, height * 0.34, i - 11, height);
        const len = 12 + rand() * Math.min(54, height * 0.6);
        poly("#edffff", i, 4, i + 8, len, i + 16, 3);
        poly("#75cdea", i + 8, len, i + 16, 3, i + 8, 6);
      }
      for (let i = 0; i < width; i += 12) {
        c.beginPath();
        c.ellipse(i, 0, 16, 7 + rand() * 8, 0, 0, Math.PI * 2);
        c.fillStyle = "#fffaff";
        c.fill();
      }
    };

    // Clip the masonry and ice to the collision box, including the dark edge.
    for (const [i, block] of blocks.entries()) {
      if (block.shape === "oval" || kinds[i] === "water") continue;
      const curved = globalThis.curves.isCurve(block);
      c.save();
      if (curved) c.clip(new Path2D(globalThis.curves.path(block, x, y)));
      c.translate(x(block.minX), y(block.minZ));
      const width = (block.maxX - block.minX) * unit;
      const height = (block.maxZ - block.minZ) * deep;
      c.beginPath();
      c.rect(0, 0, width, height);
      c.clip();
      if (stone) {
        rect("#68545e", 0, 0, width, height);
        for (let j = 0; j < height; j += 21) {
          for (let i = j % 2 ? -21 : 0; i < width; i += 42) {
            rect(["#bc9074", "#d9ad83", "#b28573", "#c89776"][Math.floor(rand() * 4)], i, j, 41, 20);
            poly("#ffe6ab", i, j, i + 41, j, i + 37, j + 3, i + 2, j + 3, i, j + 15);
            poly("#6d4b505e", i + 41, j, i + 41, j + 20, i, j + 20, i + 37, j + 16);
          }
        }
        // Broken fluted shafts with a chipped lip and a dark inner ring.
        // Place shafts inside the visible span and clear of crossing walls.
        const left = Math.max(0, edges.minX - block.minX) * unit;
        const right = Math.min(width, (edges.maxX - block.minX) * unit);
        const top = Math.max(0, edges.minZ - block.minZ) * deep;
        const bottom = Math.min(height, (edges.maxZ - block.minZ) * deep);
        const radius = Math.min(34, (right - left) * 0.4, (bottom - top) * 0.36);
        const centres = curved ? [] : right - left > 160 ? [left + radius + 7, right - radius - 7] : [(left + right) / 2];
        for (const a of centres) {
          const b = (top + bottom) / 2;
          const cx = block.minX + a / unit;
          const cz = block.minZ + b / deep;
          if (blocks.some((other) => other !== block && (!globalThis.curves.isCurve(other) || globalThis.curves.inside(other, cx, cz)) && cx > other.minX && cx < other.maxX && cz > other.minZ && cz < other.maxZ)) continue;
          c.save();
          c.translate(a, b);
          c.scale(radius / 32, Math.min(1.7, (bottom - top) / 90));
          rect("#62494e", -32, 24, 64, 10);
          rect("#f4c184", -32, 21, 64, 6);
          rect("#a17462", -26, -25, 52, 46);
          for (let n = -24; n < 26; n += 9) {
            rect(n < 0 ? "#ffda99" : "#dca471", n, -22, 5, 42);
            rect("#694f52", n + 5, -18, 2, 37);
          }
          poly("#ffdda1", -28, -26, -8, -36, 2, -30, 8, -34, 28, -29, 25, -16, 10, -12, -22, -15);
          poly("#805863", -17, -24, -6, -29, 14, -27, 18, -22, 0, -19);
          c.restore();
        }
        for (let i = 3; i < width; i += 16 + 28 * rand()) {
          const len = Math.min(height, curved ? 3 * deep : height) * (0.08 + 0.47 * rand());
          for (let j = 0; j < len; j += 6) {
            const a = i + 4 * Math.sin(j / 15);
            const dx = j % 12 ? 11 : -11;
            poly("#34534a", a, j, a + dx, j - 3, a + dx * 0.7, j + 8, a, j + 11);
            poly("#a6bc62", a, j, a + dx, j - 3, a + dx * 0.6, j + 3);
          }
        }
      } else {
        const rows = curved ? Math.max(1, Math.round(height / (3 * deep))) : 1;
        for (let row = 0; row < rows; row++) {
          c.save();
          c.translate(0, (row * height) / rows);
          ice(width, height / rows);
          c.restore();
        }
      }
      c.restore();
    }
  };
}
