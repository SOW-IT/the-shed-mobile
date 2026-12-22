// Runs inside the bake browser. World coordinates here are the ground's x and z,
// including the existing three units of distant scenery behind the north wall.
export function installAreaArt() {
  globalThis.paintLandmarks = ({ c, w, region, map, blocks, x, y, unit, deep }) => {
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
    const horizon = y(-9);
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

    // Set the relief into the existing walls. Only the cast shadow falls outside.
    for (const block of blocks) {
      if (block.shape !== "box") continue;
      c.save();
      c.translate(x(block.minX), y(block.minZ));
      const width = (block.maxX - block.minX) * unit;
      const height = (block.maxZ - block.minZ) * deep;
      c.shadowBlur = 13;
      c.shadowColor = "#3224499a";
      rect("#4234515c", 7, 8, width, height);
      c.shadowBlur = 0;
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
        const radius = Math.min(34, width * 0.4, height * 0.36);
        for (const a of width > 160 ? [radius + 7, width - radius - 7] : [width / 2]) {
          c.save();
          c.translate(a, height / 2);
          c.scale(radius / 32, Math.min(1.7, height / 90));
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
          const len = height * (0.08 + 0.47 * rand());
          for (let j = 0; j < len; j += 6) {
            const a = i + 4 * Math.sin(j / 15);
            const dx = j % 12 ? 11 : -11;
            poly("#34534a", a, j, a + dx, j - 3, a + dx * 0.7, j + 8, a, j + 11);
            poly("#a6bc62", a, j, a + dx, j - 3, a + dx * 0.6, j + 3);
          }
        }
      } else {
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
      }
      c.restore();
    }
  };

  // Trace each pose in a 100 × 100 frame. Source-atop keeps the hand-inked silhouette.
  globalThis.paintMonster = (c, name, w, h) => {
    const dying = name.endsWith("-dying");
    const flying = name.endsWith("-flying");
    const kind = name.replace(/-(dying|flying)$/, "");
    const original = c.getImageData(0, 0, w, h);
    c.scale(w / 100, h / 100);
    const line = (path, ink, width) => {
      c.strokeStyle = ink;
      c.lineWidth = width;
      c.stroke(new Path2D(path));
    };
    const fill = (path, ink) => {
      c.fillStyle = ink;
      c.fill(new Path2D(path));
    };
    const gold = "#ffe389";
    const frost = "#bcfbff";
    const jewel = (a, b, colour) => {
      c.save();
      c.translate(a, b);
      fill("M0 -7 L6 0 0 7 -6 0Z", "#483553");
      fill("M0 -5 L4 0 0 5 -4 0Z", colour);
      fill("M0 -5 L0 0 -4 0Z", "#fffcec");
      fill("M0 5 L0 0 4 0Z", "#28457a7a");
      c.restore();
    };
    const shine = c.createLinearGradient(16, 8, 57, 96);
    shine.addColorStop(0, "#ffde8580");
    shine.addColorStop(0.42, "#ffaf760a");
    shine.addColorStop(1, "#26246d80");
    c.fillStyle = shine;
    c.fillRect(0, 0, 100, 100);
    if (kind === "bat") {
      const ribs = flying ? "M5 18 Q24 20 34 53 M13 48 Q22 37 34 53 M22 69 Q25 52 34 53 M94 17 Q69 23 66 55 M87 46 Q74 39 66 55 M80 66 Q73 53 66 55"
        : dying ? "M5 83 Q19 63 36 71 M18 83 L24 69 M65 58 Q76 35 94 51 M79 42 L85 54"
          : "M54 67 Q69 77 83 77 M54 67 Q68 86 81 88 M54 67 Q57 81 68 89 M20 64 Q22 76 28 80";
      line(ribs, "#8844a8", 6);
      line(ribs, "#ffb4d4", 1.5);
      fill(dying ? "M40 40 Q46 48 52 45 Q42 54 40 40" : flying ? "M39 36 Q46 43 52 36 Q46 49 39 36" : "M29 27 Q37 34 45 27 Q37 41 29 27", gold);
    } else if (kind === "skeleton") {
      const rim = dying ? "M14 83 Q21 65 35 68 Q40 77 22 83Z" : "M9 65 C9 48 29 47 29 65 C29 84 9 84 9 65Z";
      line(rim, "#6d402c", 4);
      line(rim, gold, 2);
      jewel(dying ? 25 : 19, dying ? 75 : 65, "#45ddcc");
      line(dying ? "M39 34 L34 40 36 45 30 47" : "M59 5 L51 13 55 18 50 24 M51 13 L45 14", "#976356", 1.7);
    } else if (kind === "mummy") {
      const wrap = dying ? "M20 60 Q29 47 43 39 M49 73 L62 52" : "M31 23 Q48 15 73 21 M44 51 Q60 61 75 49";
      line(wrap, "#98531f", 6);
      line(wrap, gold, 3);
      jewel(dying ? 34 : 55, dying ? 46 : 19, "#16ccb2");
    } else if (kind.endsWith("golem") || kind === "golem-king") {
      const king = kind === "golem-king";
      const veins = dying ? "M44 70 L53 66 57 70 65 61 70 63 M16 70 L23 65 24 57 M78 66 L83 69 82 76"
        : "M10 66 L18 61 16 54 23 49 M66 30 L75 36 73 42 83 48 M39 63 L50 67 61 62 M74 76 L81 68 88 71";
      line(veins, king ? "#cb4418" : "#206b77", 4);
      line(veins, king ? "#ffcf54" : "#76ffff", 1.7);
      jewel(dying ? 55 : 57, dying ? 69 : 54, king ? "#ff8735" : "#52ffef");
    } else if (kind === "mountain-goat") {
      const curl = dying ? "M24 34 C28 9 57 16 53 34 Q51 47 41 41" : "M30 37 C34 10 62 16 58 37 Q56 49 46 43";
      line(curl, "#925838", 8);
      line(curl, gold, 5);
      c.setLineDash([1.5, 4]);
      line(curl, "#b4733c", 5);
      c.setLineDash([]);
    } else if (kind === "wolf") {
      fill(dying ? "M43 49 L61 58 52 57 65 68 53 65 55 73 39 65Z" : "M38 34 L58 55 45 51 50 62 39 57 38 69 28 63Z", "#345890ac");
      line(dying ? "M45 53 L54 59 M45 59 L51 64" : "M35 43 L45 53 M32 49 L39 58 M89 30 L91 42", frost, 3);
    } else if (kind === "eagle") {
      c.save();
      if (dying) {
        c.translate(-9, -10);
      } else if (flying) {
        c.translate(-20, 68);
        c.rotate(-1.05);
      }
      for (let i = 0; i < 4; i++) {
        c.translate(5, -3);
        fill("M56 61 Q59 72 70 75 L65 69 71 70 Q61 65 56 61", "#f6a250");
        line("M56 61 Q62 68 69 69", gold, 1.4);
      }
      c.restore();
    } else {
      const great = kind === "great-yeti";
      c.save();
      if (dying) c.translate(-4, great ? 20 : 17);
      if (!great) c.translate(0, 6);
      fill("M18 40 L30 54 29 48 40 56 49 47 48 54 61 41 54 59 49 57 40 66 31 57 27 60Z", great ? "#3d6db8" : "#60b2d6");
      line("M26 50 L32 56 33 52 40 60 49 52 49 56 54 51", frost, 2);
      if (great) jewel(40, 60, "#7df8ff");
      c.restore();
    }
    // Retain the original inks, including small facial marks and the defeat crosses.
    const result = c.getImageData(0, 0, w, h);
    const src = original.data;
    for (let i = 0; i < src.length; i += 4) {
      if (src[i] + src[i + 1] + src[i + 2] < 200 || src[i + 3] < 245) {
        result.data.set(src.subarray(i, i + 4), i);
      }
    }
    c.putImageData(result, 0, 0);
  };
}
