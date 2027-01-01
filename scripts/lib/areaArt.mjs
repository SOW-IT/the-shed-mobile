// Runs inside the bake browser. World coordinates here are the ground's x and z,
// including the existing three units of distant scenery behind the north wall.
export function installAreaArt() {
  globalThis.paintLandmarks = ({ c, w, map, blocks, edges, kinds = [], x, y, unit, deep }) => {
    let seed = 501 + Number(map.slice(-1)) * 227;
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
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
    rect(shade(horizon, "#fff7e500", "#fff7e500", "#fff7e588"), 0, 0, w, horizon);
    c.restore();

    // The old ridge ends just below the fence. Soften its join to the new sky.
    const foot = y(-8.55);
    const haze = c.createLinearGradient(0, horizon - 6, 0, foot);
    const mist = "#c6d5ef";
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
      mountains1: [[-5, 1, 0.06], [7, 7, -0.22], [-5, -4, -0.1], [5, 2, 0.16]],
      mountains2: [[-8, 0, -0.15], [7, 2, 0.1], [-9, 4, -0.14], [6, -5, 0.16]],
      mountains3: [[1, 1, -0.12], [-9, -3, 0.19], [-1, -4, 0.17], [-1, 6, -0.19]],
    };
    for (const [i, [a, b, angle]] of sites[map].entries()) {
      c.save();
      c.translate(x(a), y(b));
      c.scale(unit / 52, deep / 52);
      c.rotate(angle);
      if (i < 2) blueIce();
      else ridge();
      c.restore();
    }
    for (let i = 0; i < 53; i++) {
      c.save();
      c.translate(rand() * w, y(edges.minZ + rand() * (edges.maxZ - edges.minZ)));
      c.scale(0.5 + rand(), 0.5 + rand());
      stroke("M-52 7 Q-21 -1 3 1 T64 -7", "#728abe30", 3);
      stroke("M-48 5 Q-21 -3 3 -1 T57 -8 M-20 7 L23 3", "#ffffff70", 2);
      c.restore();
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
      const rows = curved ? Math.max(1, Math.round(height / (3 * deep))) : 1;
      for (let row = 0; row < rows; row++) {
        c.save();
        c.translate(0, (row * height) / rows);
        ice(width, height / rows);
        c.restore();
      }
      c.restore();
    }
  };
}
