// Run node scripts/arcade-art.mjs to repaint the scenery at source resolution.
import { PNG } from "pngjs";
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { PINNED } from "./lib/pinnedBrowser.mjs";
import { arcadeHashes } from "./lib/arcadeHashes.mjs";

function paint() {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d");
  const art = {};
  const save = (name) => { art[name] = canvas.toDataURL().split(",")[1]; };
  const size = (w, h) => {
    canvas.width = w;
    canvas.height = h;
  };
  const fill = (colour, path) => {
    c.fillStyle = colour;
    c.fill(new Path2D(path));
  };
  const wash = (height, ...colours) => {
    const gradient = c.createLinearGradient(0, 0, 0, height);
    colours.forEach((colour, i) => gradient.addColorStop(i / (colours.length - 1), colour));
    return gradient;
  };
  let seed = 793;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const at = (x, y, w, h, draw) => {
    c.save();
    c.translate(x, y);
    c.scale(w, h);
    draw();
    c.restore();
  };

  // A bank of soft billows, lit from above, that thins to nothing below.
  // With no line or level edge underneath it can't pass for a ledge.
  const billow = (x, y, w, h, light, shade, puffs) => {
    const cloud = new OffscreenCanvas(Math.ceil(w), Math.ceil(h));
    const k = cloud.getContext("2d");
    const lobes = (dx, dy, grow) => {
      k.beginPath();
      for (const [px, py, r] of puffs) {
        k.moveTo((px + dx + r * grow) * w, (py + dy) * h);
        k.arc((px + dx) * w, (py + dy) * h, r * w * grow, 0, 7);
      }
      k.fill();
    };
    k.fillStyle = shade;
    lobes(0, 0, 1);
    // Sunlit crowns, with the shade left showing in the folds underneath.
    k.globalCompositeOperation = "source-atop";
    k.filter = `blur(${w * 0.022}px)`;
    k.fillStyle = light;
    lobes(-0.022, -0.075, 0.93);
    k.filter = "none";
    k.globalCompositeOperation = "destination-out";
    const thin = k.createLinearGradient(0, h * 0.4, 0, h * 0.96);
    thin.addColorStop(0, "#0000");
    thin.addColorStop(1, "#000");
    k.fillStyle = thin;
    k.fillRect(0, 0, w, h);
    c.drawImage(cloud, x, y);
  };

  // Warm horizon light shines through the thin parts of the two tinted masks.
  size(960, 270);
  c.fillStyle = wash(270, "#35578645", "#fff7da00", "#ffe9b9af", "#fff0cbdb", "#fff0cb00");
  c.fillRect(0, 0, 960, 270);
  save("swoop-sky");

  // One continuous image, even across a fractional native transform. Copy
  // pixels verbatim so the two ends of a scroll cycle are identical.
  const range = (name) => {
    const tile = c.getImageData(0, 0, canvas.width, canvas.height);
    size(tile.width * 2, tile.height);
    c.putImageData(tile, 0, 0);
    c.putImageData(tile, tile.width, 0);
    save(name);
  };
  size(1536, 360);
  // Each face meets its neighbour on the same skyline. Keep the ends level.
  const ridge = [[0, 138], [103, 87], [153, 103], [276, 29], [318, 66], [362, 56], [512, 149], [670, 81],
    [709, 84], [779, 61], [834, 13], [854, 42], [902, 69], [946, 48], [1065, 130], [1111, 121], [1224, 51], [1260, 44], [1284, 64], [1320, 73], [1390, 118], [1450, 104], [1536, 138]];
  fill(wash(360, "#ffffff82", "#ffffff36", "#ffffff1a"), "M0 105 Q164 17 306 45 T632 88 Q714 97 769 59 T1096 75 Q1280 -18 1536 105 V360 H0Z");
  fill(wash(360, "#ffffffae", "#ffffff61", "#ffffff22"), "M" + ridge.map(([x, y]) => x + " " + y).join(" L") + " V360 H0Z");
  const summits = [
    [276, 29, 1, "M0 0 L-62 39 -39 30 -43 41 -5 16 0 32 10 21 29 31Z"],
    [834, 13, 1.08, "M0 0 L-51 45 -23 30 -30 44 -5 21 5 48 10 27 32 37 17 25Z"],
    [1260, 44, 0.93, "M0 0 L-39 8 -78 40 -34 20 -25 31 -1 13 14 26 12 16 60 31 26 21Z"],
  ];
  for (const [x, y, scale, snow] of summits) {
    at(x, y, scale, scale, () => {
      fill("#ffffff56", "M0 0 L39 36 24 34 56 78 31 67 92 130 8 85 18 92 -23 91 -4 40 -21 51Z");
      fill("#ffffff39", "M-15 22 L-57 70 -43 68 -110 131 -57 101 -32 65Z M63 64 L106 89 132 123 95 101Z");
      c.globalCompositeOperation = "destination-out";
      fill("#ffffff99", snow);
    });
  }
  range("swoop-peaks");

  size(1536, 280);
  fill(wash(280, "#ffffffd4", "#ffffff8f", "#ffffff33"), "M0 85 C140 85 134 14 270 43 S455 168 628 76 S790 39 927 84 S1183 18 1291 36 S1455 85 1536 85 V280 H0Z");
  fill("#ffffff66", "M0 135 Q164 177 380 108 T753 97 Q839 153 1015 145 Q1407 65 1536 135 V280 H0Z");
  for (const [x, y, w, h] of [[232, 111, 212, 61], [529, 153, 137, 38], [762, 96, 282, 52], [1248, 109, 236, 58]]) {
    at(x, y, w / 200, 1, () => {
      fill(wash(66, "#ffffff85", "#ffffff00"), "M-120 12 Q-32 -42 118 12 Q23 33 -110 65Z");
    });
    for (let i = 0; i < w; i += 5 + random() * 10) {
      const rise = Math.sin(i / w * Math.PI);
      at(x - w / 2 + i, y - rise * 18 + random() * 14, 0.45 + random() * 0.7, (0.12 + random() * rise) * h / 60, () => {
        fill("#ffffffad", "M-3 7 L-12 2 -6 -11 -9 -9 -3 -29 -6 -26 0 -62 6 -29 4 -31 10 -12 6 -15 12 3 3 5Z");
      });
    }
  }
  range("swoop-woods");
  // Dash's sky and distant landscape turn at different speeds. Keep the
  // washes transparent so the run's sunset still colours the whole sky.
  size(8, 500);
  c.fillStyle = wash(500, "#468bccac", "#79cbe057", "#ffebbd9a", "#ffce97e6");
  c.fillRect(0, 0, 8, 500);
  save("dash-light");
  size(1200, 500);
  for (const [x, y, w, h] of [[120, 109, 1, 1], [468, 365, 1.37, 0.85], [816, 278, 1.53, 1.42], [1164, 193, 1.13, 1.06]]) {
    for (const wrap of [-1200, 0, 1200]) {
      at(x + wrap, y, w, h, () => {
        fill("#fff7ecdf", "M-93 11 Q-75 1 -57 2 Q-50 -17 -31 -11 Q-12 -44 23 -34 Q45 -35 52 -9 Q70 -14 80 1 L116 9 Q40 21 -93 11");
        fill("#ffffffdf", "M-64 4 Q-54 -13 -31 -11 Q-6 -47 23 -34 Q-14 -28 -18 -2 Q-43 -6 -64 4");
        fill("#caa7b535", "M-52 11 Q-26 6 17 3 L-7 -1 Q17 -17 43 -8 L32 -25 Q48 -18 52 -8 Q74 -11 84 5Z");
        fill("#fff9eac4", "M-107 22 L-17 16 -28 21Z M33 25 L90 18 142 20Z");
      });
    }
  }
  save("dash-clouds");

  const barn = (x, y, k) => at(x, y, k, k, () => {
    fill("#923f40", "M-48 0 V-42 L-16 -70 18 -41 V0Z");
    fill("#b65941", "M16 -41 H58 V0 H16Z");
    fill("#604553", "M-55 -39 L-16 -77 28 -77 66 -39 15 -39 -16 -65 -46 -39Z");
    fill("#f1c17d", "M-55 -39 L-17 -77 29 -77 39 -68 -15 -69 -48 -39Z");
    fill("#ffdc9e", "M-32 0 V-33 H0 V0Z M-21 -52 H-10 V-42 H-21Z");
    fill("#703e45", "M-28 0 V-29 H-4 V0Z M25 -30 H36 V-14 H25Z M43 -30 H52 V-14 H43Z");
  });
  const grove = (x, y, scale, pine) => at(x, y, scale, scale, () => {
    if (pine) {
      fill("#255663", "M-21 1 L-10 -21 -17 -17 -6 -40 -13 -36 0 -81 13 -37 8 -39 17 -17 12 -21 24 1Z");
      fill("#539478", "M-21 1 L-10 -21 -17 -17 -6 -40 -13 -36 0 -81 4 -44 -2 -50 2 -30 -5 -34 3 -11 -6 -16Z");
    } else {
      fill("#366c5b", "M-4 0 V-18 C-38 -18 -36 -53 -20 -56 C-16 -88 28 -77 25 -46 C46 -33 29 -12 3 -17 V0Z");
      fill("#81ad61", "M-23 -27 Q-41 -41 -20 -56 Q-8 -88 18 -65 Q27 -47 10 -38 L5 -45 Q-3 -27 -23 -27");
      fill("#bbce71", "M-30 -45 Q-28 -55 -18 -56 Q-13 -78 8 -70 Q-8 -63 -4 -54Z");
    }
  });
  for (const world of ["garden", "forest", "farm"]) {
    size(1280, 288);
    const forest = world === "forest";
    const farm = world === "farm";
    fill(wash(288, "#7898ad", "#92b4b8", "#ffdfa6"), "M0 101 Q105 101 172 60 T396 77 T684 62 T894 95 T1136 75 Q1202 101 1280 101 V288 H0Z");
    fill(forest ? "#508689" : "#75a495", "M0 136 Q88 136 178 123 T436 139 Q638 39 821 120 T1100 123 Q1192 136 1280 136 V288 H0Z");
    for (let x = 0; x < 1280; x += 6 + random() * 19) {
      const y = 148 + 24 * Math.sin(x * Math.PI / 320);
      const k = (0.28 + random() * 0.58) * (forest ? 1.6 : 1);
      for (const px of [x, x - 1280, x + 1280]) grove(px, y, k, forest || x < 235 || x > 1060);
    }
    fill(wash(288, "#dddc9700", "#c9ddb244", "#fff5e2bf"), "M0 0 H1280 V288 H0Z");
    fill(farm ? "#dfbf66" : forest ? "#518577" : "#a1c875", "M0 138 C200 138 183 201 418 144 S712 199 850 144 S1060 138 1280 138 V288 H0Z");
    fill(farm ? "#b69a50" : forest ? "#396d69" : "#78a66e", "M0 187 Q116 187 277 174 T568 188 T879 162 T1108 198 Q1209 187 1280 187 V288 H0Z");
    if (farm) {
      for (let i = 0; i < 11; i++) {
        fill("#fff1a389", `M${826 + i * 11} 145 l${-130 + i * 19} 40 h12Z`);
      }
    }
    for (const [x, y, k] of [[221, 194, 0.8], [679, 212, 1.04], [1136, 191, 0.72]]) {
      barn(x, y, farm ? k * 1.25 : k);
      grove(x - k * 55, y, k * 1.25, forest);
    }
    fill(forest ? "#2e6960" : farm ? "#b5c96b" : "#659b61", "M0 191 C175 191 213 178 429 215 S763 144 983 178 S1100 191 1280 191 V288 H0Z");
    for (let x = 0; x < 1280; x += 13 + random() * 40) {
      const k = 0.42 + random() * (forest ? 1.48 : 0.75);
      const y = 246 + Math.sin(x * Math.PI / 160) * 16;
      for (const px of [x, x - 1280, x + 1280]) grove(px, y, k, forest || (farm && x < 510));
    }
    fill(forest ? "#2b5950" : farm ? "#99ae54" : "#488453", "M0 234 Q180 234 289 256 T649 226 T1002 247 Q1119 234 1280 234 V288 H0Z");
    save("dash-" + world);
  }
  // Flap. Leave the sky transparent for the live sunset and the moving sun.
  size(80, 80);
  c.scale(80 / 192, 80 / 192);
  const gleam = c.createRadialGradient(96, 96, 18, 96, 96, 96);
  gleam.addColorStop(0, "#fff6bb97");
  gleam.addColorStop(1, "#fff6bb00");
  c.fillStyle = gleam;
  c.fillRect(0, 0, 192, 192);
  save("flap-glow");

  size(624, 1190);
  fill(wash(1000, "#3468be30", "#3468be20", "#9be4ff00", "#fff3c29c"), "M0 0H624V994H0Z");
  const puffs = [[0.19, 0.6, 0.13], [0.8, 0.62, 0.12], [0.34, 0.46, 0.17], [0.67, 0.5, 0.16], [0.5, 0.36, 0.2], [0.44, 0.66, 0.17], [0.6, 0.68, 0.14]];
  const cumulus = (x, y, scale) => billow(x, y, 250 * scale, 154 * scale, "#fffdf4", "#c9e0ee", puffs);
  cumulus(18, 92, 0.93);
  cumulus(338, 206, 1.16);
  cumulus(150, 428, 0.62);
  cumulus(-128, 640, 1.38);
  cumulus(380, 712, 0.76);

  fill("#b4cfd6", "M0 887Q85 848 171 900T364 919Q522 809 624 853V1010H0");
  fill("#83b3c4", "M0 880Q90 884 142 928T312 983Q407 948 464 956L624 879V1010H0");
  at(0, 980, 1, 1, () => {
    fill(wash(210, "#ffe9bf", "#83d5d7", "#469cb6"), "M0 0H624V210H0Z");
    for (let i = 0; i < 135; i++) {
      const x = random() * 624;
      const y = random() * 210;
      c.fillStyle = Math.abs(x - 285) < 34 + y * 0.23 ? "#fff7cbaa" : "#f4fffa55";
      c.fillRect(x, y, random() * 54 + 4, 1 + random() * 3);
    }
  });
  // Terracotta roofs and cypresses on the far headland.
  fill("#679ba1", "M624 910Q540 898 511 937T390 991L361 1011H624Z");
  for (const [x, y, k] of [[569, 915, 1], [499, 947, 0.76], [531, 938, 1.15], [459, 965, 0.65], [590, 941, 1.3]]) {
    at(x, y, k, k, () => {
      fill("#517e80", "M-9 8Q-15 -8 -8 -39Q1 -14 -4 8Z");
      fill("#ffedcc", "M0 3V-14L9 -22L29 -12V3Z");
      fill("#dea28b", "M15 3V-14H29V3ZM5 -8H9V0H5Z");
      fill("#c8705a", "M-3 -12L8 -24H25L33 -12H16L8 -20Z");
    });
  }
  fill("#568c89", "M624 947Q551 932 506 982T406 1002L368 1011H624Z");
  fill("#fffde0ac", "M0 1093L202 1089L249 1094L168 1101H0ZM343 1015L624 1009V1018Z");
  fill("#548b90", "M0 947L124 993L213 1040L195 1086L0 1098Z");
  fill("#81aea1", "M60 976L134 1003L137 1042L116 1085L110 1029ZM162 1019L211 1043L185 1073L188 1048Z");
  fill("#78af87", "M0 929Q87 936 119 982T224 1038Q146 1031 104 1004T0 997Z");
  fill("#b7cf8a", "M0 930Q85 930 124 983Q153 1016 224 1038Q150 1026 115 989Q71 943 0 945");
  save("flap-coast");

  // A strip of sod, seamless over one 480-point scroll cycle.
  size(960, 112);
  fill("#59392855", "M0 23H960V35Q495 46 0 35Z");
  fill("#fff4a683", "M0 0H960V6H0Z");
  for (let i = 0; i < 95; i++) {
    at(random() * 930, 28, 0.4 + random(), 0.5 + random() * 0.9, () => {
      fill("#19483d60", "M0 0L3 -9L8 -3L14 -11L12 0Z");
      if (random() < 0.51) fill("#84432036", "M1 46L9 39L16 43L13 48H3Z");
    });
  }
  range("flap-sod");

  // Split timber pilings. The live wood colour shows through the grain.
  size(112, 560);
  fill("#56242a55", "M75 0H112V560H70L77 288L73 181Z");
  fill("#ffce8444", "M0 0H18L12 169L16 413L13 560H0Z");
  for (const x of [16, 49, 83, 96]) {
    at(x, 0, 1, 1, () => {
      fill("#361e2a6b", "M0 0L3 61L1 130L5 245L0 301L3 488L1 560L-1 560L-2 301L2 245L-2 130Z");
    });
  }
  for (let i = 0; i < 26; i++) {
    at(4 + random() * 102, random() * 560, random() + 0.3, 0.2 + random(), () => {
      fill(i % 3 ? "#43192e35" : "#ffcf804b", "M0 -85Q-7 -12 1 35L3 96Q2 20 0 -8Z");
    });
  }
  fill("#45233578", "M34 102Q49 177 34 210Q22 171 34 102M62 342Q75 399 60 435Q55 367 62 342");
  // Iron straps with a pair of pegs, at each end and partway along. The picture is
  // hung at one length for every post, so the straps are the same size on them all.
  for (const y of [0, 128, 422, 548]) {
    at(0, y, 1, 1, () => {
      fill("#273442df", "M0 0H112V12H0Z");
      fill("#84959b9c", "M0 2H71V3.5H0ZM15 5.5H21V8.5H15ZM89 5.5H95V8.5H89Z");
    });
  }
  save("flap-post");

  // Hop. The dawn light, peaks and valley form a single panorama. Its sun
  // stays round because the whole painting scales uniformly with board width.
  size(624, 1120);
  const dawn = c.createLinearGradient(0, 0, 0, 1120);
  dawn.addColorStop(0, "#a9cfe400");
  dawn.addColorStop(0.2, "#a9cfe4");
  dawn.addColorStop(0.4, "#f6ccbf");
  dawn.addColorStop(0.56, "#ffdfaa");
  dawn.addColorStop(1, "#a7c4ba");
  c.fillStyle = dawn;
  c.fillRect(0, 0, 624, 1120);
  for (const [r, colour] of [[103, "#ffefc537"], [76, "#fff3c447"], [51, "#fffbda"]]) {
    at(144, 430, r, r, () => fill(colour, "M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0"));
  }
  fill("#e2b9b3", "M0 469L74 511L118 499L161 538L212 475L280 528L440 484L624 419V740H0Z");
  fill("#b2a5b6", "M0 542L82 486L184 588L236 552L277 574L349 482L390 453L456 347L523 440L550 451L624 536V750H0Z");
  fill("#9497b3", "M456 347L523 440L550 451L624 536V680L510 570L473 508L492 526L444 446L462 454L439 407Z");
  fill("#fff0d6", "M277 574L349 482L390 453L456 347L441 410L410 440L397 481L381 470L352 512L358 491Z");
  fill("#d9cfda", "M456 347L523 440L550 451L578 486L513 445L495 453L480 414L468 431L441 410Z");
  fill("#efcaba", "M25 526L82 486L112 517L79 507L59 533L63 516ZM397 517L444 446L430 507L455 490L398 606L414 528L377 552Z");
  fill("#8797aa", "M0 566L60 594L120 646L225 598L299 670L453 606L477 572L526 551L582 475L624 459V920H0Z");
  fill("#ffd9ae99", "M460 604L526 551L582 475L542 555L550 547L521 596L528 567Z");
  // Atmospheric perspective in the ravine, with pine silhouettes on both banks.
  fill("#ebd5c7a8", "M0 658Q98 605 235 668T624 606V909H0Z");
  fill("#8099a2", "M0 564L79 618L119 622L191 704L291 767L397 804L624 741V1120H0Z");
  fill("#688797", "M624 555L563 612L506 626L468 688L396 704L331 822L149 930L0 890V1120H624Z");
  fill("#adabb1", "M624 555L563 612L506 626L468 688L396 704L331 822L419 749L441 716L438 783L488 706L511 659L496 717L559 639Z");
  fill("#efd3b9", "M624 555L563 612L506 626L468 688L490 676L517 637L565 623Z");
  const fir = "M0 0L-7 23L-4 22L-14 43L-9 41L-20 61L-14 59L-25 81L-17 78L-30 98L0 93L28 99L17 77L23 79L14 58L19 61L9 40L13 43L4 22L8 24Z";
  for (const [base, slope, colour, height] of [[794, 0.34, "#628e92", 68], [1000, -0.27, "#467885", 116], [944, 0.23, "#336479", 172]]) {
    fill(colour, "M0 " + base + "l624 " + slope * 624 + "V1220H0Z");
    for (let x = -8; x < 648; x += height * (0.06 + random() * 0.13)) {
      const h = height * (0.29 + random() * 0.69);
      at(x, base + slope * x - h * 0.84, h / 100, h / 100, () => fill(colour, fir));
    }
  }
  save("hop-valley");

  // Above the forest only the tallest cliffs stand clear of a sea of cloud.
  // Everything is a translucent tint, so the same picture serves noon and dusk.
  size(468, 600);
  c.scale(0.75, 0.75);
  fill(wash(560, "#6f8fae5c", "#6f8fae10"), "M0 262L54 214L88 232L139 171L190 236L252 206L330 268L404 222L470 252L531 188L577 214L624 180V620H0Z");
  fill(wash(640, "#4f6f927a", "#4f6f9218"), "M352 520L386 392L409 372L418 316L446 284L463 226L492 158L511 180L519 226L548 262L556 318L587 344L624 420V640H352Z");
  fill("#fff5e08c", "M492 158L463 226L446 284L418 316L409 372L386 392L370 452L421 404L433 344L462 316L474 250L486 222Z");
  fill("#ffffff70", "M492 158L511 180L519 226L503 212L494 236L484 214L468 232Z");
  fill("#38567c30", "M511 180L519 226L548 262L556 318L587 344L624 420V520L560 420L536 342L520 300Z");
  fill(wash(700, "#4f6f926e", "#4f6f9214"), "M0 470L36 402L61 388L82 326L112 300L141 352L149 404L186 436L214 512L262 560V680H0Z");
  fill("#fff5e07a", "M112 300L82 326L61 388L36 402L0 470V512L48 430L74 414L93 352Z");
  // Far banks are small and hazy; near ones wide and bright.
  for (const [y, w, light, shade, step] of [
    [470, 210, "#f4f8fdd8", "#b9cbdfd0", 118],
    [522, 300, "#fbfcffe8", "#c0d0e4e0", 170],
    [590, 400, "#ffffff", "#c9d6e9", 214],
    [676, 480, "#ffffff", "#d3deee", 262],
  ]) {
    for (let x = -w * 0.62; x < 640; x += step * (0.8 + random() * 0.4)) {
      billow(x, y + random() * 26 - w * 0.24, w, w * 0.56, light, shade, puffs);
    }
  }
  // Past the clouds the page shows again, so the sea has no bottom edge.
  c.globalCompositeOperation = "destination-out";
  const deep = c.createLinearGradient(0, 640, 0, 800);
  deep.addColorStop(0, "#0000");
  deep.addColorStop(1, "#000000c0");
  c.fillStyle = deep;
  c.fillRect(0, 640, 624, 160);
  save("hop-mist");

  // The summit ridge under the stars, faint enough to stay behind the climb.
  size(468, 330);
  c.scale(0.75, 0.75);
  fill(wash(440, "#30406af2", "#222e50f2"), "M0 212L58 160L96 182L151 116L204 176L262 138L318 194L392 128L436 158L498 84L548 146L586 126L624 164V440H0Z");
  fill("#dbe6ff38", "M151 116L204 176L183 170L172 192L156 160L139 184L122 152ZM498 84L548 146L522 140L512 166L497 132L480 158L462 128ZM392 128L436 158L412 160L399 176L380 142Z");
  fill(wash(440, "#151d38fa", "#0c1226fa"), "M0 330L47 288L70 296L128 226L163 262L188 254L247 322L318 344L377 300L404 306L459 232L487 214L521 268L549 262L624 334V440H0Z");
  fill("#c5d6ff2e", "M128 226L163 262L147 262L140 288L125 262L100 284L83 280ZM487 214L521 268L500 262L494 290L478 258L452 284L436 264L459 232Z");
  save("hop-crest");

  // Each 64 by 14 landing surface is painted at 3x. The speed colour
  // of a moving cabin shows through its roof and floor, above and below the windows.
  size(192, 42);
  fill("#463944", "M0 0H192V25L181 38L134 42L77 39L39 42L12 35L0 26Z");
  fill("#996754", "M6 10H185L179 30L146 34L130 23L121 34L60 31L55 19L45 35L13 28Z");
  fill("#d59760", "M9 17L43 14L31 29L13 27ZM68 21L106 17L86 29L71 27ZM143 19L178 17L158 29Z");
  fill("#438554", "M5 5H187V18L171 21L159 15L128 18L109 24L91 18L53 17L40 23L8 16Z");
  fill("#b8e85f", "M5 4H187L183 10L136 9L111 16L105 11L49 10L36 15L5 10Z");
  save("hop-moss");
  size(192, 42);
  fill("#193954", "M0 0H192V28L177 41L113 36L94 42L79 35L35 42L0 31Z");
  fill("#63ceec", "M5 5H187L181 25L168 34L119 28L91 33L64 27L30 34L6 25Z");
  fill("#e7ffff", "M6 5H186L179 11L115 12L139 24L97 13L74 12L44 29L54 12L6 15Z");
  fill("#1e3548", "M83 0L106 15L91 23L105 38L79 21L92 14L69 0ZM100 15L135 3L112 15L117 26Z");
  save("hop-ice");
  size(192, 42);
  fill("#102739", "M4 12H188V28H4Z");
  for (let x = 10; x < 180; x += 30) {
    at(x, 14, 1, 1, () => {
      fill("#88d7eb", "M0 0H22V11H0Z");
      fill("#fff4cd", "M0 0H13L5 11H0Z");
    });
  }
  fill("#ffdf8a", "M8 32H22V37H8ZM170 32H184V37H170Z");
  save("hop-cabin");
  size(66, 48);
  fill("#203943", "M28 45L8 40L1 25L26 31L27 20Q-9 12 2 0H64Q73 14 39 20V32L64 21L59 38L44 48H23Z");
  fill("#60ab53", "M33 44L11 37L8 31L29 36V16H36V38L57 28L53 36Z");
  fill("#fa555f", "M5 4H61Q61 13 43 13Q31 24 20 13Q6 13 5 4");
  fill("#ffdb47", "M20 4H46Q34 23 20 4Z");
  save("hop-bloom");

  // A tiny summit guide in a saffron parka, blue snow goggles and a long scarf.
  size(120, 108);
  fill("#272039", "M31 69C-9 26 43 -8 75 1Q118 4 116 47L109 71L102 75Q122 98 95 102L93 108H26L20 96L4 99L12 85L0 75Z");
  fill("#d8522e", "M31 68C0 36 38 2 70 6Q111 5 111 43L99 70L89 79L96 101H33L37 78Z");
  fill("#ffae2e", "M28 51Q18 7 71 6Q107 9 109 32Q54 21 46 57ZM55 82L86 75L91 101H50Z");
  fill("#fff19a", "M32 31Q37 12 65 11L60 16Q42 17 32 31");
  fill("#19334a", "M24 35L49 39Q55 23 101 27Q117 29 114 52Q111 75 90 63L81 60Q49 77 46 51L25 48Z");
  fill("#55c2dc", "M53 42Q55 32 80 33L79 51Q56 69 53 42M90 33Q116 27 106 55Q87 60 90 33");
  fill("#e0ffff", "M55 44L62 35L74 33L58 53ZM92 43L99 33H106L92 51Z");
  fill("#652353", "M39 69Q68 79 99 66L97 80L44 89L22 83L12 92L16 82L8 77Z");
  fill("#ff4974", "M37 71L13 77L36 80L46 85L94 77L94 72Q60 82 37 71");
  save("hop-guide");

  // Two curtains of chalk. Vary the height of individual strokes on the fold.
  for (const [name, colour, phase] of [["mint", "#7fddb5", 0], ["lilac", "#b79bea", 2.1]]) {
    size(224, 86);
    c.scale(0.35, 0.35);
    for (let x = 0; x < 640; x += 2) {
      const t = x / 640;
      const y = 161 + 49 * Math.sin(t * 6.8 + phase) + 19 * Math.sin(t * 15 + phase);
      const h = 66 + 40 * random();
      const chalk = c.createLinearGradient(0, y - h, 0, y + 13);
      chalk.addColorStop(0, colour + "00");
      chalk.addColorStop(0.78, colour + "66");
      chalk.addColorStop(0.88, colour + "ba");
      chalk.addColorStop(1, colour + "00");
      c.globalAlpha = Math.min(1, t * 9, (1 - t) * 9) * (0.38 + random() * 0.3);
      c.fillStyle = chalk;
      c.fillRect(x, y - h, 2, h + 13);
    }
    save("hop-" + name);
  }

  // A soft trail of chalk dust behind the linked stars, fading at all edges.
  size(168, 151);
  c.scale(0.5, 0.5);
  for (let x = 0; x < 336; x++) {
    const y = 232 - 0.51 * x + 18 * Math.sin(x / 39);
    const dust = c.createLinearGradient(0, y - 66, 0, y + 66);
    dust.addColorStop(0, "#a5bcff00");
    dust.addColorStop(0.42, "#9db4ff26");
    dust.addColorStop(0.64, "#c2a0ec20");
    dust.addColorStop(1, "#8ea7ef00");
    c.globalAlpha = Math.sin(Math.PI * x / 336);
    c.fillStyle = dust;
    c.fillRect(x, y - 66, 1, 132);
    c.fillStyle = random() > 0.83 ? "#ffebbcaa" : "#c2e2ff75";
    const r = 0.3 + random() ** 5 * 1.3;
    c.fillRect(x, y + (random() - random()) * 65, r, r);
  }
  save("hop-dust");

  // One twinkle, for every star that joins a constellation.
  size(48, 48);
  const halo = c.createRadialGradient(24, 24, 0, 24, 24, 24);
  halo.addColorStop(0, "#fff8e0a0");
  halo.addColorStop(0.3, "#cfe0ff40");
  halo.addColorStop(1, "#cfe0ff00");
  c.fillStyle = halo;
  c.fillRect(0, 0, 48, 48);
  fill("#fffdf2", "M24 5Q25 21 43 24Q25 26 24 43Q23 26 5 24Q23 22 24 5Z");
  save("hop-star");

  // Mystic Man. A moonlit wood with old ruins, in three depths that all wrap
  // at 760 units. Everything behind the path is a soft shape with no outline
  // and stands in mist, never on the stones, so only obstacles look solid.
  const wrapped = (span, x, draw) => {
    for (const px of [x - span, x, x + span]) draw(px);
  };
  /** Repeats a strip's first 4 units after its last, so two copies overlap where they join and no line shows. */
  const lapped = () => {
    c.save();
    c.resetTransform();
    c.drawImage(canvas, 0, 0, 8, canvas.height, 1520, 0, 8, canvas.height);
    c.restore();
  };
  const skyline = (colour, base, waves, floor, span = 760) => {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(0, floor);
    for (let x = 0; x <= span; x += 2) {
      c.lineTo(x, waves.reduce((y, [turns, swell, start]) => y - swell * Math.sin((turns * x * 2 * Math.PI) / span + start), base));
    }
    c.lineTo(span, floor);
    c.fill();
  };
  size(200, 200);
  const moonlight = c.createRadialGradient(100, 100, 20, 100, 100, 100);
  moonlight.addColorStop(0, "#ffe9d08c");
  moonlight.addColorStop(0.35, "#e9b9d233");
  moonlight.addColorStop(1, "#e9b9d200");
  c.fillStyle = moonlight;
  c.fillRect(0, 0, 200, 200);
  at(100, 100, 24, 24, () => {
    fill("#fdeedd", "M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0");
    fill("#e3c4c2", "M-0.5 -0.45A0.24 0.2 0 1 0 -0.02 -0.45A0.24 0.2 0 1 0 -0.5 -0.45M0.18 0.1A0.3 0.26 0 1 0 0.78 0.1A0.3 0.26 0 1 0 0.18 0.1M-0.5 0.42A0.18 0.14 0 1 0 -0.14 0.42A0.18 0.14 0 1 0 -0.5 0.42");
  });
  save("runner-moon");

  size(1528, 480);
  c.scale(2, 2);
  for (let i = 0; i < 90; i++) {
    const r = 0.4 + random() ** 4 * 1.1;
    c.fillStyle = random() < 0.2 ? "#ffdcb8b0" : "#cbb8f080";
    c.fillRect(random() * 758, random() * 130, r, r);
  }
  skyline("#3c2a5c", 118, [[2, 24, 0.4], [5, 13, 2.1], [11, 5, 0.8]], 240);
  skyline("#463567", 156, [[3, 15, 1.7], [7, 8, 0.2], [17, 3, 1]], 240);
  for (let x = 0; x < 760; x += 5 + random() * 9) {
    const h = 26 + random() * 30;
    const y = 190 - 9 * Math.sin((x * 4 * Math.PI) / 760) - h;
    wrapped(760, x, (px) => at(px, y, h / 100, h / 100, () => fill("#392957", fir)));
  }
  fill("#392957", "M0 176H760V240H0Z");
  c.fillStyle = wash(240, "#5b539000", "#5b539000", "#5b539000", "#4a427638", "#343159");
  c.fillRect(0, 0, 760, 240);
  lapped();
  save("runner-ridges");

  // Arches, columns and leaning stones among tall firs.
  size(1520, 420);
  c.scale(2, 2);
  const dark = "#281a41";
  const lit = "#51407a";
  // Nothing crosses the join: a see-through layer would show its overlap.
  for (let x = 4; x < 760; x += 13 + random() * 34) {
    const h = 70 + random() * 92;
    if (x < 1 + h * 0.42 || x > 759 - h * 0.42) continue;
    at(x, 206 - h, h / 100, h / 100, () => fill("#2f204a", fir));
  }
  const arch = (x, y, k) => at(x, y, k, k, () => {
    fill(dark, "M-46 0V-84Q-46 -128 0 -132Q46 -128 46 -84V0H26V-82Q24 -108 0 -110Q-24 -108 -26 -82V0Z");
    fill(lit, "M46 -84V0H41V-84Q41 -120 4 -127Q44 -124 46 -84M-26 -82V0H-30V-82Q-29 -106 -10 -111Q-25 -104 -26 -82");
    fill("#5d4c84", "M-8 -133L8 -133L6 -111H-6Z");
    fill("#4a5f63", "M-46 -84Q-44 -108 -30 -120L-22 -121Q-38 -108 -39 -84L-42 -62Z");
  });
  const column = (x, y, k, broken) => at(x, y, k, k, () => {
    fill(dark, broken ? "M-9 0V-66L-3 -73L2 -64L9 -70V0Z" : "M-9 0V-98H-14V-108H14V-98H9V0Z");
    fill(lit, broken ? "M5 0V-67L9 -70V0Z" : "M5 0V-98H14V-108H10V-100H5Z");
    fill("#2b1b43", "M-4 0V-60H-2V0ZM1 0V-58H2V0Z");
  });
  const stone = (x, y, k, lean) => at(x, y, k, k, () => {
    c.rotate(lean);
    fill(dark, "M-15 4L-13 -58Q-4 -70 8 -64L15 4Z");
    fill(lit, "M8 -64L15 4H10L4 -64Z");
  });
  arch(150, 214, 1);
  column(236, 214, 0.9, true);
  column(268, 214, 1, false);
  stone(356, 214, 0.9, -0.1);
  stone(389, 214, 0.62, 0.13);
  arch(517, 214, 0.78);
  column(596, 214, 0.82, false);
  column(626, 214, 0.76, true);
  stone(706, 214, 1.02, 0.07);
  // The mist hides every foot.
  c.globalCompositeOperation = "destination-out";
  c.fillStyle = wash(210, "#0000", "#0000", "#0000", "#0000009a", "#000");
  c.fillRect(0, 0, 760, 210);
  save("runner-ruins");

  // The path: worn slabs with moss in the joints. Its top edge is dead level.
  size(1528, 96);
  c.scale(2, 2);
  fill(wash(48, "#4a3560", "#2a1b40", "#1e1430"), "M0 0H760V48H0Z");
  for (let row = 0; row < 3; row++) {
    const y = [3, 15, 30][row];
    const h = [10, 13, 18][row];
    let x = row * 21;
    const first = x;
    while (x < 760 + first) {
      const left = 760 + first - x;
      const w = left < 78 ? left : 34 + random() * 44;
      const tone = ["#6a5183", "#543d6e", "#3d2a55"][row];
      wrapped(760, x, (px) => {
        fill(tone, `M${px + 3} ${y}H${px + w - 4}L${px + w - 1} ${y + 3}V${y + h - 2}H${px + 1}V${y + 3}Z`);
        fill("#ffffff16", `M${px + 3} ${y}H${px + w - 4}L${px + w - 2} ${y + 2}H${px + 2}Z`);
      });
      if (random() < 0.4) wrapped(760, x, (px) => fill("#5f7d5a88", `M${px - 2} ${y + h}Q${px + 1} ${y + 2} ${px + 7} ${y + 1}Q${px + 5} ${y + 5} ${px + 5} ${y + h}Z`));
      x += w;
    }
  }
  fill("#e5ad66", "M0 0H760V2H0Z");
  lapped();
  save("runner-path");

  // Obstacle surfaces: shading over each one's own colour and outline.
  size(120, 300);
  fill("#ffffff38", "M0 0H120V300H0Z");
  fill("#ffffff52", "M0 0H70L40 20L30 90L0 110Z");
  fill("#2b1b3f1e", "M120 0V300H78L88 190L74 120L92 40Z");
  fill("#2b1b3f66", "M30 90L52 120L48 126L22 94ZM88 190L60 214L62 220L90 200Z");
  fill("#6f9a62", "M0 0H120V14Q104 34 96 18Q86 12 80 30Q70 46 62 22Q48 10 38 26Q28 40 22 20L0 30Z");
  fill("#a9c77a", "M0 0H120V7Q60 16 0 9Z");
  save("runner-stone");
  size(120, 300);
  fill("#ffffff3d", "M0 0H34L22 300H0Z");
  fill("#2b1b3f18", "M120 0V300H86L94 0Z");
  fill("#fff1c8", "M60 62L84 96L60 130L36 96ZM60 80L49 96L60 112L71 96ZM36 148L60 170L84 148V160L60 182L36 160ZM36 176L60 198L84 176V188L60 210L36 188Z");
  fill("#2b1b3f55", "M0 236H120V242H0ZM0 38H120V44H0Z");
  fill("#6f9a62", "M0 0H120V12Q92 26 84 14Q70 34 56 14Q30 24 22 14L0 26Z");
  save("runner-monolith");
  size(240, 110);
  fill(wash(110, "#ffffff52", "#ffffff00", "#2b1b3f66"), "M0 0H240V110H0Z");
  for (let i = 0; i < 16; i++) fill(i % 2 ? "#2b1b3f4d" : "#ffdfa638", `M${50 + random() * 60} ${8 + i * 6}Q140 ${4 + i * 6 + random() * 6} ${170 + random() * 70} ${8 + i * 6}V${10 + i * 6}Q140 ${7 + i * 6} 50 ${10 + i * 6}Z`);
  fill("#6f9a62", "M96 0H220Q206 20 190 8Q176 26 158 8Q136 18 126 8Q112 16 96 0Z");
  save("runner-bark");
  // A brass lantern spirit: two lit eyes in a hooped shell.
  size(200, 100);
  fill(wash(100, "#fff2b480", "#fff2b400", "#6b3d1080"), "M0 0H200V100H0Z");
  fill("#8a5a1c88", "M30 0H40V100H30ZM160 0H170V100H160Z");
  fill("#fff6c89a", "M40 0H44V100H40ZM170 0H174V100H170Z");
  fill("#3a2140", "M56 32Q74 18 92 32V62Q74 76 56 62ZM108 32Q126 18 144 32V62Q126 76 108 62Z");
  fill("#aefaff", "M66 38Q74 32 82 38V54Q74 60 66 54ZM118 38Q126 32 134 38V54Q126 60 118 54Z");
  save("runner-spirit");
  // Vines: one strand, and the clump that marks how low they hang.
  size(48, 600);
  fill("#3e6b3a", "M21 0H27Q31 150 25 300T27 600H20Q14 450 22 300T21 0Z");
  for (let y = 12; y < 590; y += 26 + random() * 16) {
    const side = random() < 0.5 ? -1 : 1;
    at(24, y, side, 1, () => {
      fill("#5b8f4e", "M0 0Q14 -14 22 2Q12 14 0 4Z");
      fill("#93bb68", "M2 0Q12 -9 20 1Q10 2 2 2Z");
    });
  }
  save("runner-vine");
  size(300, 66);
  fill("#3e6b3a", "M0 33Q0 0 33 0H267Q300 0 300 33T267 66H33Q0 66 0 33Z");
  fill("#6fa05a", "M6 33Q6 6 33 6H267Q294 6 294 33T267 58H33Q6 58 6 33Z");
  for (let i = 0; i < 44; i++) {
    at(18 + random() * 264, 14 + random() * 38, 1, 1, () => {
      c.rotate(random() * 6.3);
      fill(["#87b765", "#5b8f4e", "#a9cd77"][i % 3], "M-10 0Q0 -9 11 0Q0 9 -10 0Z");
    });
  }
  save("runner-leaves");

  // Mystic Man himself, standing and sliding. His legs and cape are live.
  size(112, 192);
  c.scale(4, 4);
  fill("#fff1e6", "M14 -0.5L22.5 10Q25 13 25 17Q24.8 21.6 22 24Q26 27 26 33L26.6 46.8H2.6L3.4 33Q3.6 27 7 24Q3.2 21 3.2 16.4Q3.4 12 6.4 9.4Z");
  fill("#ff6f59", "M14 2L21.4 11Q23.6 13.6 23.6 17Q23.2 21.6 19.6 23.6Q24.4 26.6 24.6 33L25 45.4H4.2L4.8 33Q5.2 26.6 9 23.6Q4.8 21.4 4.6 16.6Q4.8 13 7.6 10.4Z");
  fill("#d9503f", "M14 2L21.4 11Q23.6 13.6 23.6 17Q23.2 21.6 19.6 23.6Q24.4 26.6 24.6 33L25 45.4H18.6Q21 33 16.6 24.4Q21 21 20 15.6Q18.6 9 14 2ZM9 45.4Q8 36 10.6 29Q11.4 38 11.4 45.4Z");
  fill("#ff9c80", "M13.4 4.6L8.6 11Q6 13.4 6 16Q8.4 9.6 13.4 4.6M9.4 25.6Q6.4 28 6.2 35L6 41Q7.4 31 9.4 25.6");
  fill("#1a0f2e", "M8.2 17Q8.4 11.4 15 11.4Q22 11.4 22 17T15.4 22.4Q8.4 22.4 8.2 17Z");
  fill("#9bf6ff", "M12.4 15.2Q13.8 14.4 14.8 16V18.4Q13.4 19.4 12.2 18ZM17.4 16Q18.6 14.4 20 15.2L20.2 18Q19 19.4 17.4 18.4Z");
  fill("#ffffff", "M12.8 15.6H13.8V16.6H12.8ZM18.4 15.6H19.4V16.6H18.4Z");
  fill("#fff1e6", "M4.4 42H25L25 44H4.2ZM14.6 28L18.4 32L14.6 36L10.8 32Z");
  fill("#f2b84b", "M14.6 29.8L16.8 32L14.6 34.2L12.4 32Z");
  save("runner-man");
  size(160, 104);
  c.scale(4, 4);
  fill("#fff1e6", "M0 13L8 9Q14 7 22 9.4Q23 1.4 31 1.2Q40 1.6 40 11Q39.8 18 34 20.4Q33 26 27 26H8Q3 25 5 19Z");
  fill("#ff6f59", "M2.4 13.4L8.6 10.6Q15 8.6 23.4 11Q24 3 31 2.8Q38.4 3 38.4 11Q38.2 17 32.8 19.2Q32 24.6 27 24.6H8.6Q5 24 6.6 18.6Z");
  fill("#d9503f", "M2.4 13.4L8.6 10.6Q9 16 14 18.6T32.8 19.2Q32 24.6 27 24.6H8.6Q5 24 6.6 18.6Z");
  fill("#1a0f2e", "M27 11Q27.4 6 32.6 6Q37.4 6.2 37.4 11T32.4 16Q27.2 16 27 11Z");
  fill("#9bf6ff", "M29.4 9.4Q30.6 8.6 31.6 10V12Q30.4 13 29.4 11.8ZM33.6 10Q34.8 8.6 36 9.4V11.8Q35 13 33.6 12Z");
  fill("#fff1e6", "M8 21.6H31.8L31 23.4H7.6Z");
  save("runner-slide");

  // Shooter. High over the clouds on a clear night. The sky stays darker than
  // anything that can hurt you, with no pink, no white and no round specks.
  size(312, 560);
  c.scale(0.8, 0.8);
  fill(wash(700, "#0a1230", "#101c48", "#1a2a62", "#24356e"), "M0 0H390V700H0Z");
  for (const [x, y, r, colour] of [[70, 210, 210, "#4a2f7a"], [330, 420, 240, "#1f4a80"], [120, 610, 220, "#3a3480"]]) {
    const haze = c.createRadialGradient(x, y, 0, x, y, r);
    haze.addColorStop(0, colour + "50");
    haze.addColorStop(1, colour + "00");
    c.fillStyle = haze;
    c.fillRect(0, 0, 390, 700);
  }
  at(312, 128, 74, 74, () => {
    const body = "M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0";
    fill("#22336a", body);
    c.save();
    c.clip(new Path2D(body));
    fill("#2c4080", "M-1 -0.62Q0 -0.4 1 -0.66V-0.4Q0 -0.16 -1 -0.36ZM-1 0.06Q0 0.3 1 0.02V0.16Q0 0.46 -1 0.2Z");
    fill("#0e183c99", "M0.1 -1.1Q0.95 0 0.1 1.1H1.2V-1.1Z");
    c.restore();
    c.rotate(-0.36);
    fill("#3a4f92", "M-1.62 0Q-1.5 0.36 0 0.38T1.62 0Q1.5 0.24 0 0.25T-1.62 0Z");
  });
  save("shooter-sky");

  // Stars and wisps of cloud, each one board tall and seamless top to bottom.
  size(468, 840);
  c.scale(1.2, 1.2);
  for (let i = 0; i < 120; i++) {
    const r = 0.5 + random() ** 4 * 1.2;
    c.fillStyle = random() < 0.25 ? "#c9b8f088" : "#a9c0ff80";
    c.fillRect(random() * 388, 2 + random() * 694, r, r);
  }
  save("shooter-stars");
  size(156, 280);
  c.scale(0.4, 0.4);
  c.filter = "blur(4px)";
  for (const [x, y, w, h] of [[40, 90, 190, 26], [250, 128, 150, 20], [320, 330, 170, 28], [120, 372, 130, 18], [60, 560, 210, 30], [300, 604, 140, 18]]) {
    wrapped(700, y, (py) => at(x, py, w, h, () => {
      fill("#7f9be030", "M-0.9 0.2Q-0.5 -0.9 0 -0.5Q0.4 -1.2 0.7 -0.2Q1.1 0.2 0.5 0.5T-0.9 0.2Z");
      fill("#a5b9f01c", "M-0.6 0Q-0.2 -0.8 0.2 -0.5Q0.6 -0.6 0.6 0Z");
    }));
  }
  c.filter = "none";
  save("shooter-wisps");

  // The plane, nose up, with its small bright heart where it can be hit.
  size(136, 136);
  c.scale(4, 4);
  fill("#0a1230", "M17 0Q21 2 21.4 9L34 16.4V22L21 21.4L20.4 26L26 30V33.6H8V30L13.6 26L13 21.4L0 22V16.4L12.6 9Q13 2 17 0Z");
  fill("#bcdccd", "M13 10.4L1.4 17V20.6L13.4 19.8ZM21 10.4L32.6 17V20.6L20.6 19.8ZM14 27L9.4 30.6V32.2H24.6V30.6L20 27Z");
  fill("#8fbfae", "M1.4 19V20.6L13.4 19.8V18ZM32.6 19V20.6L20.6 19.8V18ZM9.4 31.2V32.2H24.6V31.2Z");
  fill("#f2b84b", "M1.4 17L5 14.9V20.3L1.4 20.6ZM32.6 17L29 14.9V20.3L32.6 20.6Z");
  fill("#f5f3e3", "M17 1.4Q20 4 20 11L19.2 28H14.8L14 11Q14 4 17 1.4Z");
  fill("#ffffff", "M16.6 2.6Q14.8 6 15 12L15.6 26H16.6Z");
  fill("#ff4d6d", "M13 17A4 4 0 1 0 21 17A4 4 0 1 0 13 17");
  fill("#ffb3c1", "M14.6 16A1.6 1.4 0 1 0 17.8 16A1.6 1.4 0 1 0 14.6 16");
  save("shooter-plane");

  // Four kinds of enemy, told apart by outline first and colour second. Each
  // fills the circle that shots land on.
  const ring = "M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0";
  size(120, 120);
  at(60, 60, 60, 60, () => {
    fill("#4a2030", "M0 0.98L-0.34 0.62L-0.98 0.5L-0.86 -0.12L-0.98 -0.72L-0.36 -0.7L0 -0.96L0.36 -0.7L0.98 -0.72L0.86 -0.12L0.98 0.5L0.34 0.62Z");
    fill("#e08a63", "M-0.3 0.5L-0.86 0.4L-0.74 -0.1L-0.84 -0.6L-0.3 -0.56ZM0.3 0.5L0.86 0.4L0.74 -0.1L0.84 -0.6L0.3 -0.56Z");
    fill("#f6b48c", "M-0.36 -0.5L-0.78 -0.54L-0.7 -0.2L-0.36 -0.2ZM0.36 -0.5L0.78 -0.54L0.7 -0.2L0.36 -0.2Z");
    fill("#c96f4c", "M0 0.84L-0.3 0.5V-0.56L0 -0.82L0.3 -0.56V0.5Z");
    at(0, 0.16, 0.27, 0.27, () => fill("#2b1b3f", ring));
    at(0, 0.16, 0.15, 0.15, () => fill("#ffe39a", ring));
  });
  save("shooter-small");
  size(104, 104);
  at(52, 52, 52, 52, () => {
    fill("#4a3410", "M0 1L-0.42 0.36L-0.98 -0.3L-0.46 -0.44L-0.4 -0.94L0 -0.66L0.4 -0.94L0.46 -0.44L0.98 -0.3L0.42 0.36Z");
    fill("#f5d042", "M0 0.82L-0.3 0.3L-0.76 -0.24L-0.34 -0.32L-0.3 -0.74L0 -0.52L0.3 -0.74L0.34 -0.32L0.76 -0.24L0.3 0.3Z");
    fill("#fff0a0", "M0 0.82L-0.3 0.3L-0.76 -0.24L-0.34 -0.32L0 -0.5Z");
    fill("#c9891f", "M0 0.6L-0.14 0.1L0 -0.34L0.14 0.1Z");
    at(0, 0.08, 0.15, 0.15, () => fill("#2b1b3f", ring));
  });
  save("shooter-fast");
  size(192, 192);
  at(96, 96, 96, 96, () => {
    fill("#3d1524", "M0 0.98L-0.3 0.84L-0.62 0.98L-0.72 0.56L-1 0.34L-0.86 -0.1L-0.96 -0.5L-0.56 -0.66L-0.36 -0.96H0.36L0.56 -0.66L0.96 -0.5L0.86 -0.1L1 0.34L0.72 0.56L0.62 0.98L0.3 0.84Z");
    fill("#c9603a", "M0 0.86L-0.28 0.72L-0.54 0.84L-0.62 0.48L-0.88 0.3L-0.76 -0.1L-0.84 -0.42L-0.48 -0.56L-0.3 -0.86H0.3L0.48 -0.56L0.84 -0.42L0.76 -0.1L0.88 0.3L0.62 0.48L0.54 0.84L0.28 0.72Z");
    fill("#e98a5a", "M-0.3 -0.86H0.3L0.48 -0.56L0.36 -0.4H-0.36L-0.48 -0.56ZM-0.84 -0.42L-0.6 -0.5L-0.54 -0.1L-0.76 -0.1ZM0.84 -0.42L0.6 -0.5L0.54 -0.1L0.76 -0.1Z");
    fill("#8f3c2c", "M-0.46 0.1H0.46L0.36 0.66L0 0.8L-0.36 0.66ZM-0.88 0.3L-0.62 0.48L-0.58 0.24ZM0.88 0.3L0.62 0.48L0.58 0.24Z");
    for (const x of [-0.24, 0.24]) {
      at(x, 0.02, 0.2, 0.2, () => fill("#2b1b3f", ring));
      at(x, 0.02, 0.11, 0.11, () => fill("#ffe39a", ring));
    }
  });
  save("shooter-big");
  size(272, 272);
  at(136, 136, 136, 136, () => {
    for (let i = 0; i < 8; i++) {
      c.save();
      c.rotate((i * Math.PI) / 4);
      fill("#3a1030", "M-0.2 -0.76L-0.13 -1H0.13L0.2 -0.76Z");
      fill("#d06aa6", "M-0.1 -0.8L-0.06 -0.93H0.06L0.1 -0.8Z");
      c.restore();
    }
    at(0, 0, 0.88, 0.88, () => fill("#3a1030", ring));
    at(0, 0, 0.8, 0.8, () => fill("#9b3d78", ring));
    at(-0.06, -0.08, 0.62, 0.62, () => fill("#b9558f", ring));
    at(0, 0, 0.52, 0.52, () => fill("#5e1f47", ring));
    fill("#e79ac8", "M-0.62 -0.42Q-0.36 -0.76 0.06 -0.74Q-0.34 -0.64 -0.54 -0.34Z");
    for (const x of [-0.28, 0, 0.28]) {
      at(x, 0, 0.12, 0.12, () => fill("#2b1b3f", ring));
      at(x, 0, 0.07, 0.07, () => fill("#ffe39a", ring));
    }
  });
  save("shooter-giant");

  // The mini bosses. The gunship is a broad armoured hull with a gun on each
  // wing; the tempest is a storm drawn round one eye.
  size(336, 336);
  at(168, 168, 168, 168, () => {
    fill("#0f2a33", "M0 0.98L-0.24 0.74L-0.5 0.8L-0.6 0.5L-0.98 0.34L-0.92 -0.2L-0.72 -0.42L-0.7 -0.7L-0.36 -0.72L-0.2 -0.96H0.2L0.36 -0.72L0.7 -0.7L0.72 -0.42L0.92 -0.2L0.98 0.34L0.6 0.5L0.5 0.8L0.24 0.74Z");
    fill("#4f7f86", "M0 0.88L-0.2 0.64L-0.42 0.68L-0.5 0.4L-0.88 0.26L-0.83 -0.16L-0.62 -0.36L-0.6 -0.6L-0.3 -0.62L-0.15 -0.86H0.15L0.3 -0.62L0.6 -0.6L0.62 -0.36L0.83 -0.16L0.88 0.26L0.5 0.4L0.42 0.68L0.2 0.64Z");
    fill("#7fb3b5", "M-0.15 -0.86H0.15L0.3 -0.62L0.2 -0.44H-0.2L-0.3 -0.62ZM-0.83 -0.16L-0.62 -0.36L-0.5 -0.3L-0.54 -0.06L-0.8 0ZM0.83 -0.16L0.62 -0.36L0.5 -0.3L0.54 -0.06L0.8 0Z");
    fill("#2d5560", "M-0.34 -0.3H0.34L0.42 0.1L0.2 0.56L0 0.72L-0.2 0.56L-0.42 0.1ZM-0.88 0.26L-0.5 0.4L-0.48 0.22L-0.86 0.1ZM0.88 0.26L0.5 0.4L0.48 0.22L0.86 0.1Z");
    for (const x of [-0.66, 0.66]) {
      fill("#0f2a33", `M${x - 0.13} -0.04H${x + 0.13}V0.58H${x - 0.13}Z`);
      fill("#ffb347", `M${x - 0.07} 0.02H${x + 0.07}V0.1H${x - 0.07}ZM${x - 0.07} 0.4H${x + 0.07}V0.52H${x - 0.07}Z`);
    }
    at(0, 0.08, 0.27, 0.27, () => fill("#0f2a33", ring));
    at(0, 0.08, 0.19, 0.19, () => fill("#ffb347", ring));
    at(-0.03, 0.04, 0.09, 0.09, () => fill("#ffe39a", ring));
  });
  save("shooter-gunship");
  size(400, 400);
  at(200, 200, 200, 200, () => {
    for (let i = 0; i < 6; i++) {
      c.save();
      c.rotate((i * Math.PI) / 3);
      fill("#1d1140", "M-0.34 -0.52Q-0.3 -0.92 0.3 -0.98Q0.12 -0.78 0.4 -0.46Z");
      fill("#7c5bc4", "M-0.24 -0.54Q-0.2 -0.82 0.14 -0.89Q0.02 -0.72 0.28 -0.48Z");
      fill("#b79cf0", "M-0.2 -0.6Q-0.14 -0.8 0.08 -0.86Q-0.06 -0.74 -0.04 -0.6Z");
      c.restore();
    }
    at(0, 0, 0.68, 0.68, () => fill("#1d1140", ring));
    at(0, 0, 0.6, 0.6, () => fill("#5a3fa0", ring));
    at(-0.05, -0.07, 0.46, 0.46, () => fill("#7c5bc4", ring));
    for (const turn of [0, 2.1, 4.2]) {
      c.save();
      c.rotate(turn);
      fill("#ffd66b", "M0.34 -0.42L0.5 -0.2L0.42 -0.18L0.54 0.04L0.34 -0.14L0.42 -0.17Z");
      c.restore();
    }
    at(0, 0, 0.32, 0.32, () => fill("#1d1140", ring));
    at(0, 0, 0.24, 0.24, () => fill("#ffe39a", ring));
    fill("#2b1b3f", "M0 -0.2Q0.1 0 0 0.2Q-0.1 0 0 -0.2Z");
  });
  save("shooter-tempest");

  // The mark round an enemy that brings a gun: four gold brackets, open
  // between, so the enemy inside still reads.
  size(288, 288);
  at(144, 144, 144, 144, () => {
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate((i * Math.PI) / 2);
      fill("#4a3410", "M-0.42 -0.98H0.42L0.5 -0.76L0.16 -0.8L0 -0.62L-0.16 -0.8L-0.5 -0.76Z");
      fill("#ffd66b", "M-0.36 -0.93H0.36L0.4 -0.83L0.13 -0.86L0 -0.7L-0.13 -0.86L-0.4 -0.83Z");
      c.restore();
    }
  });
  save("shooter-mark");

  // A dropped gun: a mint crate with corners, far bigger than a bullet and
  // nothing like its pink, with the way the gun fires drawn on it.
  const barrels = {
    double: "M-0.34 0.44V-0.42H-0.12V0.44ZM0.12 0.44V-0.42H0.34V0.44Z",
    diagonal: "M-0.24 0.46V-0.36H-0.05V0.46ZM0.05 0.46V-0.36H0.24V0.46ZM-0.3 0.2L-0.6 -0.26L-0.46 -0.36L-0.3 -0.1ZM0.3 0.2L0.6 -0.26L0.46 -0.36L0.3 -0.1Z",
    triple: "M-0.52 0.46V-0.24H-0.32V0.46ZM-0.1 0.46V-0.5H0.1V0.46ZM0.32 0.46V-0.24H0.52V0.46Z",
    spray: "M-0.09 0.5L-0.14 -0.5H0.14L0.09 0.5ZM-0.13 0.44L-0.42 -0.38L-0.22 -0.45L-0.07 0.4ZM0.13 0.44L0.42 -0.38L0.22 -0.45L0.07 0.4ZM-0.18 0.42L-0.62 -0.14L-0.48 -0.26ZM0.18 0.42L0.62 -0.14L0.48 -0.26Z",
  };
  for (const [gun, glyph] of Object.entries(barrels)) {
    size(144, 144);
    at(72, 72, 72, 72, () => {
      fill("#06281f", "M-0.62 -0.98H0.62L0.98 -0.62V0.62L0.62 0.98H-0.62L-0.98 0.62V-0.62Z");
      fill("#ffd66b", "M-0.58 -0.88H0.58L0.88 -0.58V0.58L0.58 0.88H-0.58L-0.88 0.58V-0.58Z");
      fill("#1c8a68", "M-0.5 -0.74H0.5L0.74 -0.5V0.5L0.5 0.74H-0.5L-0.74 0.5V-0.5Z");
      fill("#3fc79a", "M-0.5 -0.74H0.5L0.74 -0.5V0.04H-0.74V-0.5Z");
      fill("#06281f", glyph);
      at(0, -0.05, 1, 1, () => fill("#fffbe6", glyph));
    });
    save("shooter-gun-" + gun);
  }

  // Stack. The farm at harvest, hazy enough that the bales stand off it. The
  // lowest part runs on under the lawn, which leaves the board first.
  size(468, 540);
  c.scale(1.2, 1.2);
  fill("#a9cbd0", "M0 150Q60 96 130 130T262 104T390 142V450H0Z");
  fill("#97bfae", "M0 196Q90 138 190 178T390 158V450H0Z");
  for (let x = 4; x < 390; x += 9 + random() * 15) grove(x, 200 - 14 * Math.sin(x / 62) + random() * 6, 0.24 + random() * 0.22, random() < 0.35);
  fill("#e6cf86", "M0 226Q120 186 226 214T390 200V450H0Z");
  for (let i = 0; i < 12; i++) fill("#c9a95a70", `M${150 + i * 12} 212L${-60 + i * 48} 330H${-46 + i * 48}L${153 + i * 12} 212Z`);
  fill("#a4c983", "M0 268Q70 232 160 262T390 246V450H0Z");
  barn(86, 274, 0.92);
  grove(30, 280, 0.95, false);
  grove(148, 276, 0.7, false);
  grove(330, 268, 0.8, true);
  grove(356, 272, 1.02, true);
  grove(300, 270, 0.62, false);
  fill("#8cba72", "M0 300Q100 276 210 300T390 290V450H0Z");
  for (let i = 0; i < 9; i++) {
    fill("#f7efd8", `M${196 + i * 22} 312V291L${198 + i * 22} 288L${200 + i * 22} 291V312Z`);
  }
  fill("#f7efd8", "M190 296H390V299H190ZM190 304H390V307H190Z");
  fill("#dfeff04d", "M0 0H390V450H0Z");
  c.globalCompositeOperation = "destination-out";
  fill(wash(116, "#000", "#000", "#0000"), "M0 0H390V116H0Z");
  c.globalCompositeOperation = "source-over";
  save("stack-farm");

  size(468, 72);
  c.scale(1.2, 1.2);
  fill(wash(60, "#8fce86", "#6fb573"), "M0 0H390V60H0Z");
  for (let i = 0; i < 90; i++) {
    at(random() * 386, 8 + random() ** 0.7 * 50, 0.6 + random() * 0.6, 0.6 + random() * 0.6, () => fill(random() < 0.5 ? "#4f9a5f70" : "#b7e29a80", "M0 0L2 -7L4 -2L7 -8L8 0Z"));
  }
  for (let i = 0; i < 26; i++) fill("#f0d27a90", `M${random() * 380} ${12 + random() * 44}l9 -2l0 1.4Z`);
  save("stack-yard");

  size(300, 160);
  billow(0, 0, 300, 160, "#fffef8", "#d6e6ee", puffs);
  save("stack-cloud");

  // Straw at its real size: a cut bale crops the picture and never squeezes it.
  size(600, 90);
  c.scale(3, 3);
  fill(wash(30, "#f6dc8e", "#e9c46a", "#d3a548"), "M0 0H200V30H0Z");
  for (let i = 0; i < 1500; i++) {
    at(random() * 200, random() * 30, 1, 1, () => {
      c.rotate((random() - 0.5) * (random() < 0.3 ? 2.6 : 1.1));
      c.fillStyle = ["#fdedb4", "#c08d30", "#f4d680", "#a8762a"][i % 4] + (i % 4 === 3 ? "78" : "a0");
      c.fillRect(0, 0, 3 + random() * 6, 0.45 + random() * 0.45);
    });
  }
  fill("#fff3c466", "M0 0H200V4H0Z");
  fill("#8a5a3a4d", "M0 24H200V30H0Z");
  save("stack-straw");

  size(468, 840);
  c.scale(1.2, 1.2);
  for (let i = 0; i < 110; i++) {
    const r = 0.6 + random() ** 4 * 1.6;
    c.fillStyle = random() < 0.25 ? "#ffe6bdc8" : "#d8e2ffb4";
    c.fillRect(random() * 388, 2 + random() * 694, r, r);
  }
  save("stack-stars");
  // Light gathering at the horizon, over whatever colour the sky is.
  size(8, 256);
  fill(wash(256, "#fff4d600", "#fff4d614", "#fff4d670"), "M0 0H8V256H0Z");
  save("stack-glow");

  // Slicer. All sky and no ground, as asked for: only pale treetops far off.
  // The top is the score bar's own colour, so the two meet unseen.
  size(720, 340);
  fill(wash(340, "#cde9ec", "#cde9ec", "#d9eff0", "#e8f5ee", "#f6f3dc"), "M0 0H720V340H0Z");
  fill("#d3e8e8", "M0 300Q90 262 190 288T390 276T560 290T720 268V340H0Z");
  fill("#cfe6dc", "M0 316Q120 290 260 310T520 304T720 298V340H0Z");
  c.globalAlpha = 0.2;
  for (let x = -6; x < 720; x += 15 + random() * 20) grove(x, 340 + random() * 8, 0.32 + random() * 0.36, random() < 0.3);
  c.globalAlpha = 1;
  save("slicer-sky");

  // The produce, each centred in a box three radii wide so its top can stick
  // out. The circle a swipe cuts is one unit round the middle.
  const disc = "M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0";
  const inBox = (name, draw) => {
    size(288, 288);
    at(144, 144, 96, 96, draw);
    save("slicer-" + name);
  };
  const inside = (shape, draw) => {
    c.save();
    c.clip(new Path2D(shape));
    draw();
    c.restore();
  };
  const spot = (colour, x, y, rx, ry, turn = 0) => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(rx, ry);
    fill(colour, disc);
    c.restore();
  };
  const sprig = (y, k) => at(0, y, k, k, () => {
    fill("#2f6b40", "M0 0.1Q-0.5 -0.34 -1 -0.06Q-0.7 0.3 0 0.16ZM0 0.1Q0.5 -0.34 1 -0.06Q0.7 0.3 0 0.16ZM0 0.1Q-0.5 0.2 -0.56 0.62Q-0.1 0.5 0 0.14ZM0 0.1Q0.5 0.2 0.56 0.62Q0.1 0.5 0 0.14Z");
    fill("#6fb35c", "M-0.06 0.06Q-0.5 -0.24 -0.88 -0.05Q-0.5 0.08 -0.06 0.12ZM0.06 0.06Q0.5 -0.24 0.88 -0.05Q0.5 0.08 0.06 0.12Z");
    fill("#4a7a3c", "M-0.08 0.1L-0.05 -0.34L0.1 -0.42L0.09 0.1Z");
  });
  const berry = "M0 1C-0.5 0.86 -0.98 0.2 -0.92 -0.32C-0.86 -0.82 -0.4 -0.92 0 -0.78C0.4 -0.92 0.86 -0.82 0.92 -0.32C0.98 0.2 0.5 0.86 0 1Z";
  const root = "M0 1.14C-0.2 1.04 -0.6 -0.2 -0.56 -0.62C-0.5 -0.96 0.5 -0.96 0.56 -0.62C0.6 -0.2 0.2 1.04 0 1.14Z";
  const gourd = "M0 -0.72C0.3 -0.92 0.74 -0.8 0.94 -0.4C1.16 0.1 0.98 0.7 0.56 0.86C0.3 0.96 0.14 0.9 0 0.86C-0.14 0.9 -0.3 0.96 -0.56 0.86C-0.98 0.7 -1.16 0.1 -0.94 -0.4C-0.74 -0.8 -0.3 -0.92 0 -0.72Z";
  const leafy = "M0 -1C0.26 -1.04 0.34 -0.86 0.54 -0.84C0.86 -0.72 0.78 -0.5 0.94 -0.3C1.08 0 0.92 0.16 0.9 0.4C0.8 0.76 0.56 0.74 0.4 0.92C0.1 1.06 -0.1 0.96 -0.36 0.94C-0.7 0.86 -0.72 0.62 -0.88 0.44C-1.06 0.14 -0.92 -0.04 -0.96 -0.3C-0.86 -0.66 -0.64 -0.66 -0.5 -0.86C-0.3 -1 -0.2 -0.94 0 -1Z";
  const shine = (x, y, k = 1) => spot("#ffffff8c", x, y, 0.26 * k, 0.13 * k, -0.7);

  inBox("tomato", () => {
    fill("#d9483b", disc);
    inside(disc, () => {
      spot("#ee6a52", -0.2, -0.22, 0.82, 0.8);
      spot("#f58a6c", -0.32, -0.36, 0.42, 0.4);
      fill("#b5352f59", "M0.2 -1Q0.62 0 0.1 1H1V-1Z");
    });
    shine(-0.46, -0.44);
    sprig(-0.84, 0.66);
  });
  inBox("tomato-cut", () => {
    fill("#c93d33", disc);
    at(0, 0, 0.9, 0.9, () => fill("#f47f6c", disc));
    for (let i = 0; i < 5; i++) {
      c.save();
      c.rotate((i * Math.PI * 2) / 5 + 0.3);
      fill("#d8473a", "M0.2 -0.14Q0.7 -0.44 0.76 0Q0.7 0.44 0.2 0.14Z");
      for (const [x, y] of [[0.42, -0.08], [0.58, 0.1], [0.6, -0.16]]) spot("#ffe0a0", x, y, 0.07, 0.04);
      c.restore();
    }
  });
  inBox("strawberry", () => {
    fill("#d63a4a", berry);
    inside(berry, () => {
      spot("#ef6370", -0.26, -0.2, 0.62, 0.72);
      fill("#a9263c59", "M0.3 -1Q0.6 0.2 0 1H1V-1Z");
    });
    for (const [x, y] of [[-0.6, -0.24], [-0.2, -0.4], [0.24, -0.34], [0.62, -0.26], [-0.42, 0.1], [0.02, 0], [0.44, 0.1], [-0.2, 0.4], [0.24, 0.42], [0, 0.72]]) spot("#ffe9a0", x, y, 0.05, 0.085);
    shine(-0.5, -0.5, 0.8);
    sprig(-0.84, 0.8);
  });
  inBox("strawberry-cut", () => {
    fill("#d63a4a", berry);
    at(0, 0, 0.86, 0.86, () => fill("#f58d92", berry));
    at(0, 0, 0.6, 0.62, () => fill("#fbc9c4", berry));
    spot("#fff1e6", 0, -0.06, 0.15, 0.4);
  });
  inBox("lettuce", () => {
    fill("#3f8a48", leafy);
    at(0, 0.02, 0.88, 0.88, () => fill("#64ad55", leafy));
    at(-0.06, -0.06, 0.7, 0.7, () => { c.rotate(0.5); fill("#8cc968", leafy); });
    at(-0.08, -0.08, 0.46, 0.46, () => { c.rotate(1.2); fill("#b9e28a", leafy); });
    fill("#dff3b4", "M-0.05 0.86Q0 0.3 -0.1 -0.2L0.02 -0.2Q0.1 0.3 0.09 0.86ZM0 0.4Q-0.34 0.24 -0.52 -0.1Q-0.26 0.1 0 0.24ZM0.04 0.4Q0.36 0.24 0.56 -0.06Q0.3 0.12 0.04 0.24Z");
  });
  inBox("lettuce-cut", () => {
    fill("#4c9a4c", leafy);
    for (const [k, turn, colour] of [[0.88, 0.2, "#ddf2b8"], [0.74, 0.7, "#8cc968"], [0.62, 1.1, "#eaf8c8"], [0.46, 1.7, "#a6d67a"], [0.32, 2.2, "#f4fbdc"]]) at(0, 0, k, k, () => { c.rotate(turn); fill(colour, leafy); });
  });
  inBox("carrot", () => {
    fill("#3f8a48", "M-0.05 -0.74Q-0.62 -1 -0.5 -1.42Q-0.3 -1.3 -0.2 -1.1Q-0.2 -1.4 0 -1.48Q0.22 -1.36 0.2 -1.1Q0.34 -1.34 0.52 -1.4Q0.6 -1 0.05 -0.74Z");
    fill("#7cc067", "M-0.04 -0.8Q-0.44 -1.02 -0.42 -1.3Q-0.2 -1.1 -0.04 -0.8M0 -0.8Q-0.1 -1.2 0.02 -1.38Q0.12 -1.16 0 -0.8M0.06 -0.8Q0.44 -1.04 0.44 -1.28Q0.2 -1.12 0.06 -0.8");
    fill("#e8762c", root);
    inside(root, () => {
      fill("#f79a4d", "M-0.6 -1H0.06Q0.1 0.3 -0.02 1.2H-0.6Z");
      fill("#c2591d73", "M0.28 -1Q0.36 0.2 0 1.2H0.7V-1Z");
      for (const [x, y, w] of [[-0.6, -0.42, 0.36], [0.2, -0.24, 0.4], [-0.5, 0.06, 0.3], [0.1, 0.3, 0.3], [-0.3, 0.52, 0.22]]) fill("#c2591d", `M${x} ${y}Q${x + w / 2} ${y + 0.08} ${x + w} ${y}V${y + 0.05}Q${x + w / 2} ${y + 0.13} ${x} ${y + 0.05}Z`);
    });
    shine(-0.3, -0.62, 0.7);
  });
  inBox("carrot-cut", () => {
    fill("#e8762c", root);
    at(0, 0.02, 0.84, 0.92, () => fill("#f9b36c", root));
    at(0, 0, 0.42, 0.84, () => fill("#fdd49a", root));
  });
  const pumpkin = (name, body, light, dark, stem) => inBox(name, () => {
    fill(dark, gourd);
    inside(gourd, () => {
      spot(body, -0.7, 0.06, 0.4, 0.86);
      spot(body, 0.7, 0.06, 0.4, 0.86);
      spot(body, 0, 0.04, 0.44, 0.94);
      spot(light, -0.76, -0.08, 0.17, 0.56);
      spot(light, -0.12, -0.08, 0.2, 0.68);
      spot(light + "80", 0.66, -0.12, 0.12, 0.5);
    });
    fill(stem, "M-0.14 -0.66L-0.1 -0.98Q0 -1.14 0.24 -1.16L0.26 -1Q0.14 -0.96 0.16 -0.66Q0 -0.56 -0.14 -0.66Z");
    shine(-0.2, -0.5, 0.8);
    if (name === "golden") {
      for (const [x, y, k] of [[-1.12, -0.7, 0.24], [1.14, -0.36, 0.18], [-0.86, 1.06, 0.16], [0.94, 0.98, 0.22]]) at(x, y, k, k, () => {
        fill("#d2972a", "M0 -1.3Q0.2 -0.2 1.3 0Q0.2 0.2 0 1.3Q-0.2 0.2 -1.3 0Q-0.2 -0.2 0 -1.3Z");
        fill("#fff6c9", "M0 -1Q0.16 -0.16 1 0Q0.16 0.16 0 1Q-0.16 0.16 -1 0Q-0.16 -0.16 0 -1Z");
      });
    }
  });
  pumpkin("pumpkin", "#ec8a36", "#f9ae5c", "#c5631f", "#5c7f3c");
  pumpkin("golden", "#f6c744", "#ffeeb0", "#d2972a", "#a8741c");
  const pumpkinCut = (name, skin, flesh, heart) => inBox(name, () => {
    fill(skin, gourd);
    at(0, 0.01, 0.88, 0.88, () => fill(flesh, gourd));
    at(0, 0.04, 0.56, 0.6, () => fill(heart, gourd));
    for (const [x, y, turn] of [[-0.3, -0.1, 0.5], [0.28, -0.14, -0.5], [-0.16, 0.26, 0.2], [0.2, 0.28, -0.2], [0, -0.26, 0], [-0.4, 0.2, 0.8], [0.42, 0.16, -0.8]]) spot("#fff6dc", x, y, 0.055, 0.11, turn);
  });
  pumpkinCut("pumpkin-cut", "#d8742a", "#fbd08e", "#ee9a45");
  pumpkinCut("golden-cut", "#e0a930", "#fff3c4", "#f8d568");
  inBox("watermelon", () => {
    fill("#4f9d58", disc);
    inside(disc, () => {
      spot("#6fb868", -0.26, -0.26, 0.76, 0.74);
      for (const [x, bend] of [[-0.78, -0.3], [-0.36, -0.16], [0.08, 0.02], [0.5, 0.2], [0.86, 0.3]]) fill("#2e6b40", `M${x * 0.5} -1.02Q${x + bend + 0.1} -0.6 ${x + bend * 0.6} -0.3T${x + bend} 0.2T${x * 0.5} 1.02H${x * 0.5 + 0.06}Q${x + bend + 0.26} 0.6 ${x + bend + 0.2} 0.2T${x + bend * 0.6 + 0.16} -0.3T${x * 0.5 + 0.06} -1.02Z`);
      fill("#1f4d3059", "M0.3 -1Q0.7 0.1 0.1 1H1V-1Z");
    });
    shine(-0.46, -0.5);
  });
  inBox("watermelon-cut", () => {
    fill("#2e6b40", disc);
    at(0, 0, 0.94, 0.94, () => fill("#8ccb74", disc));
    at(0, 0, 0.87, 0.87, () => fill("#f4f7d8", disc));
    at(0, 0, 0.8, 0.8, () => fill("#f2626b", disc));
    at(0, 0, 0.5, 0.5, () => fill("#f98088", disc));
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + 0.3;
      const r = i % 2 ? 0.62 : 0.42;
      spot("#2a1f1f", Math.cos(a) * r, Math.sin(a) * r, 0.045, 0.085, a - Math.PI / 2);
    }
  });
  inBox("can", () => {
    fill("#3c648c", "M0.2 0.36L0.78 -0.42L0.68 -0.62L1.02 -0.86L1.16 -0.62L0.9 -0.36L0.36 0.6Z");
    fill("#31557a", "M-0.72 -0.46Q-0.66 -1.06 -0.2 -1.06Q0.3 -1.06 0.36 -0.46H0.2Q0.14 -0.88 -0.2 -0.88Q-0.5 -0.88 -0.56 -0.46Z");
    fill("#5f93bf", "M-0.92 -0.5H0.42L0.5 0.76Q0.46 0.92 0.3 0.92H-0.8Q-0.96 0.92 -1 0.76Z");
    fill("#8fb8da", "M-0.8 -0.36H-0.5L-0.54 0.8H-0.86Z");
    fill("#3c648c", "M-0.96 -0.56H0.46V-0.38H-0.96ZM-0.98 0.58H0.48L0.49 0.7H-0.99Z");
    fill("#f6d365", "M-0.24 -0.12Q0.1 0.06 0.02 0.3Q-0.1 0.5 -0.24 0.42Q-0.4 0.5 -0.5 0.3Q-0.56 0.06 -0.24 -0.12Z");
  });
  inBox("hive", () => {
    const skep = "M0 -0.96C0.4 -0.96 0.56 -0.66 0.68 -0.4C0.86 -0.1 0.98 0.3 0.96 0.7Q0.94 0.96 0.72 0.98H-0.72Q-0.94 0.96 -0.96 0.7C-0.98 0.3 -0.86 -0.1 -0.68 -0.4C-0.56 -0.66 -0.4 -0.96 0 -0.96Z";
    fill("#3d2210", skep);
    at(0, 0.01, 0.93, 0.94, () => fill("#8a5a2b", skep));
    inside(skep, () => {
      for (const y of [-0.78, -0.42, -0.06, 0.3, 0.66]) {
        fill("#b98348", `M-1 ${y}Q0 ${y + 0.16} 1 ${y}V${y + 0.13}Q0 ${y + 0.29} -1 ${y + 0.13}Z`);
        fill("#4a2c16", `M-1 ${y + 0.22}Q0 ${y + 0.38} 1 ${y + 0.22}V${y + 0.27}Q0 ${y + 0.43} -1 ${y + 0.27}Z`);
      }
    });
    fill("#24150b", "M-0.3 0.98V0.7Q-0.3 0.42 0 0.42T0.3 0.7V0.98Z");
  });
  inBox("gnome", () => {
    fill("#2b4f80", "M-0.72 1Q-0.86 0.4 -0.4 0.24H0.4Q0.86 0.4 0.72 1Z");
    fill("#3e6fb0", "M-0.62 0.94Q-0.72 0.44 -0.36 0.3H0.3Q0.4 0.6 0.3 0.94Z");
    fill("#b8402f", "M-0.62 -0.24Q-0.4 -1.1 0.14 -1.44Q0.56 -0.9 0.62 -0.24Q0 -0.02 -0.62 -0.24Z");
    fill("#e8624f", "M-0.5 -0.3Q-0.3 -1 0.1 -1.28Q0.02 -0.8 0.02 -0.2Q-0.3 -0.2 -0.5 -0.3Z");
    fill("#f0c7a5", "M-0.5 -0.22Q0 -0.02 0.5 -0.22Q0.56 0.3 0 0.34Q-0.56 0.3 -0.5 -0.22Z");
    fill("#fffef8", "M-0.6 0Q-0.3 0.16 0 0.12Q0.3 0.16 0.6 0Q0.62 0.62 0 0.96Q-0.62 0.62 -0.6 0Z");
    fill("#dfe6e4", "M0.1 0.2Q0.34 0.3 0.5 0.16Q0.46 0.6 0.04 0.86Q0.24 0.5 0.1 0.2Z");
    spot("#e08a72", 0, 0.08, 0.16, 0.13);
    spot("#2b2a26", -0.22, -0.06, 0.055, 0.07);
    spot("#2b2a26", 0.22, -0.06, 0.055, 0.07);
  });

  // Crossing. Everything is painted at the size and place the rules know it
  // by: `y` counts up from a row's near edge, as it does on the board.
  const ink = "#1f3a33";
  const base = 61;
  const outlined = (colour, path, width = 1.5) => {
    fill(colour, path);
    c.strokeStyle = ink;
    c.lineWidth = width;
    c.lineJoin = "round";
    c.stroke(new Path2D(path));
  };
  const slab = (x, y, w, h, r) => {
    const t = base - y - h;
    const q = Math.min(r, w / 2, h / 2);
    return `M${x + q} ${t}H${x + w - q}Q${x + w} ${t} ${x + w} ${t + q}V${t + h - q}Q${x + w} ${t + h} ${x + w - q} ${t + h}H${x + q}Q${x} ${t + h} ${x} ${t + h - q}V${t + q}Q${x} ${t} ${x + q} ${t}Z`;
  };
  const glaze = (path, from, to, ...colours) => {
    const g = c.createLinearGradient(0, base - from, 0, base - to);
    colours.forEach((colour, i) => g.addColorStop(i / (colours.length - 1), colour));
    fill(g, path);
  };
  /** A box from above and in front, `d` deep over `h` high, lit from the top left. */
  const box = (x, y, w, h, d, colour, r = 3) => {
    const front = slab(x + 0.75, y + 0.75, w - 1.5, h + d - 1.5, r);
    const top = slab(x + 0.75, y + h + 0.75, w - 1.5, d - 1.5, r);
    outlined(colour, front);
    glaze(front, y + h, y, "#1f3a3340", "#1f3a3380");
    outlined(colour, top);
    glaze(top, y + h + d, y + h, "#ffffff52", "#ffffff0a", "#1f3a331a");
    if (w > 9 && d > 6) fill("#ffffff6b", slab(x + 3, y + h + d - 3.4, w - 6, 1.2, 0.6));
  };
  const orb = (x, y, r, colour, squash = 1, line = 1.5) => {
    c.save();
    c.translate(x, base - y);
    c.scale(1, squash);
    outlined(colour, `M${-r + 0.7} 0A${r - 0.7} ${r - 0.7} 0 1 0 ${r - 0.7} 0A${r - 0.7} ${r - 0.7} 0 1 0 ${-r + 0.7} 0Z`, line);
    c.restore();
  };
  const plain = (x, y, rx, ry, colour) => {
    c.save();
    c.translate(x, base - y);
    c.scale(rx, ry);
    fill(colour, "M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0");
    c.restore();
  };
  /** A clump of leaves: a scalloped edge, darker below, with lit leaves on top. */
  const bush = (x, y, r, dark, light) => {
    const lobes = Math.max(7, Math.round(r * 0.75));
    let path = "";
    for (let i = 0; i <= lobes; i++) {
      const a = (i * Math.PI * 2) / lobes;
      const b = a - Math.PI / lobes;
      const point = (angle, reach) => `${x + Math.cos(angle) * reach} ${base - y + Math.sin(angle) * reach}`;
      path += i ? `Q${point(b, r * 1.12)} ${point(a, r * 0.88)}` : `M${point(a, r * 0.88)}`;
    }
    outlined(dark, path + "Z", r > 6 ? 1.5 : 1);
    c.save();
    c.clip(new Path2D(path));
    plain(x + r * 0.2, y - r * 0.8, r * 1.1, r * 0.7, "#1f3a3333");
    plain(x - r * 0.18, y + r * 0.26, r * 0.66, r * 0.6, light + "73");
    for (let i = 0; i < r * 1.6; i++) {
      const a = random() * 6.3;
      const q = random() * r * 0.7;
      plain(x - r * 0.16 + Math.cos(a) * q, y + r * 0.2 + Math.sin(a) * q, r * 0.13, r * 0.08, light);
    }
    c.restore();
  };
  const flower = (x, y, r, colour) => {
    for (let i = 0; i < 5; i++) orb(x + Math.cos(i * 1.257) * r * 0.62, y + Math.sin(i * 1.257) * r * 0.62, r * 0.62, colour, 1, 0.7);
    for (let i = 0; i < 5; i++) plain(x + Math.cos(i * 1.257) * r * 0.5, y + Math.sin(i * 1.257) * r * 0.5, r * 0.42, r * 0.42, colour);
    plain(x, y, r * 0.32, r * 0.32, colour === "#f6d365" ? "#c9603a" : "#f6c744");
  };
  const wheel = (x, r) => {
    orb(x, r + 1, r, "#2e3b37");
    if (r > 5) for (let i = 0; i < 10; i++) plain(x + Math.cos(i * 0.628) * r * 0.78, r + 1 + Math.sin(i * 0.628) * r * 0.78, r * 0.09, r * 0.09, "#5b6b65");
    plain(x, r + 1, r * 0.46, r * 0.46, "#d8d2be");
    plain(x, r + 1, r * 0.18, r * 0.18, "#7c857c");
  };
  const rod = (x1, y1, x2, y2, width, colour) => {
    for (const [w, tone] of [[width, ink], [width - 2, colour]]) {
      c.strokeStyle = tone;
      c.lineWidth = Math.max(1, w);
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x1, base - y1);
      c.lineTo(x2, base - y2);
      c.stroke();
    }
  };
  const glass = (x, y, w, h) => {
    outlined("#bfe3ec", slab(x, y, w, h, 2));
    fill("#ffffffb0", `M${x + 2} ${base - y - 1.6}L${x + w * 0.42} ${base - y - h + 1.4}H${x + w * 0.7}L${x + w * 0.32} ${base - y - 1.6}Z`);
  };
  const under = (x, w) => plain(x + w / 2, 3, w / 2, 3.2, "#1f3a3338");
  const thing = (name, w, draw, scale = 2.5) => {
    size(Math.round((w + 8) * scale), 64 * scale);
    c.scale(scale, scale);
    c.translate(4, 0);
    draw();
    save("crossing-" + name);
  };
  const cell = 390 / 9;
  const straw = "#e9c46a";
  const hay = (x, y, w, h, d) => {
    box(x, y, w, h, d, straw, 4);
    c.save();
    c.clip(new Path2D(slab(x + 1.5, y + 1, w - 3, h + d - 2, 3)));
    for (let i = 0; i < 34; i++) fill(random() < 0.5 ? "#fbe9ac" : "#b98530a0", `M${x + random() * w} ${base - y - random() * (h + d)}l${2 + random() * 3} ${random() * 2 - 1}l-0.2 0.7Z`);
    c.restore();
    for (const at2 of [0.3, 0.7]) fill("#8a5a3a", slab(x + w * at2 - 0.6, y + 1, 1.2, h + d - 2, 0.4));
  };

  for (const driver of [true, false]) thing(driver ? "mower" : "josh-mower", cell, () => {
    under(2, 40);
    box(3, 5, 37, 7, 20, "#d8503f", 5);
    box(24, 12, 14, 5, 15, "#e2604c");
    for (const x of [27, 30, 33]) fill("#8f2f26", slab(x, 20, 1.2, 8, 0.6));
    box(6, 12, 11, 7, 13, "#3f5a52");
    fill("#ffe9a8", slab(37.4, 12, 1.8, 3, 0.8));
    rod(22, 22, 19, 30, 3, "#2e3b37");
    if (driver) {
      orb(13, 33, 5, "#e8b48a");
      orb(13, 37, 8, straw, 0.6);
      plain(13, 37.6, 6, 2.6, "#f6dd97");
      orb(13, 39, 4, "#f3d684", 0.7, 1);
      fill("#c9603a", slab(9.4, 36.6, 7.2, 1.3, 0.6));
    }
    wheel(10, 5);
    wheel(32, 4);
  });
  thing("tractor", cell * 3, () => {
    under(4, 120);
    box(3, 6, 54, 9, 21, "#b7845e");
    for (const x of [16, 30, 44]) fill("#6e462c70", slab(x, 7, 1, 7, 0.4));
    hay(8, 17, 20, 8, 15);
    hay(31, 17, 20, 8, 15);
    rod(57, 12, 68, 12, 3, "#2e3b37");
    wheel(17, 5);
    wheel(43, 5);
    box(68, 8, 58, 9, 19, "#4e9a5b", 4);
    for (const y of [22, 25, 28, 31]) fill("#1f3a3355", slab(100, y, 9, 1.2, 0.5));
    fill("#f6d365", slab(97, 10.4, 26, 1.8, 0.8));
    fill("#fff1c8", slab(122.4, 13, 2.4, 3.6, 1));
    box(70, 17, 25, 15, 17, "#f5ebd2", 4);
    glass(75, 20, 16, 9);
    box(112, 17, 5, 10, 5, "#2e3b37", 2);
    wheel(83, 11);
    wheel(115, 6);
  });
  thing("excavator", cell * 2, () => {
    box(3, 1, 62, 7, 31, "#3f4a46", 6);
    for (let x = 8; x < 62; x += 5) fill("#8a978f70", slab(x, 2.4, 1.8, 4.6, 0.6));
    box(7, 8, 46, 10, 25, "#f2b84b", 4);
    for (let x = 33; x < 50; x += 5) fill("#2e3b37", `M${x} ${base - 9.6}l3 -6h2.2l-3 6Z`);
    for (const y of [23, 26, 29]) fill("#a8741c", slab(36, y, 12, 1.2, 0.5));
    box(9, 18, 21, 12, 15, "#f7cb74", 4);
    glass(13, 20, 13, 8);
    rod(46, 26, 66, 42, 6, "#d99a2b");
    rod(66, 42, 78, 20, 5, "#d99a2b");
    rod(52, 26, 63, 35, 2.6, "#d8d2be");
    plain(66, 42, 1.6, 1.6, "#2e3b37");
    box(70, 6, 14, 8, 10, "#8a97a6");
    for (const x of [71.6, 75.6, 79.6]) fill("#e4e8ec", `M${x} ${base - 6.8}h2.8l-1.4 2.8Z`);
  });
  thing("cart", cell, () => {
    under(8, 32);
    rod(3, 18, 12, 15, 3, "#9a6b4a");
    box(9, 6, 29, 9, 18, "#7fa98a", 5);
    orb(23, 27, 11, "#6e462c", 0.6);
    for (let i = 0; i < 12; i++) plain(15 + random() * 16, 24 + random() * 6, 0.7, 0.5, "#a9764a");
    bush(23, 28, 5, "#5b9a55", "#a9d67a");
    flower(17, 31, 4, "#f4a6b8");
    flower(28, 32, 4, "#f6d365");
    wheel(14, 4);
    wheel(32, 5);
  });
  thing("ute", cell * 2, () => {
    under(4, 80);
    box(3, 6, 81, 9, 21, "#f5ebd2", 5);
    fill("#c9603a", slab(5, 10.4, 77, 1.8, 0.8));
    box(5, 15, 42, 5, 19, "#d9826a");
    bush(14, 31, 8, "#5b9a55", "#a9d67a");
    bush(38, 30, 7, "#6fb35c", "#c4e48c");
    bush(27, 34, 9, "#31856b", "#7dc07a");
    rod(20, 38, 30, 44, 3, "#9a6b4a");
    box(49, 15, 21, 11, 18, "#fbf6e6", 4);
    glass(58, 17, 10, 8);
    fill("#ffe08a", slab(80, 11, 3, 4, 1));
    fill("#d8503f", slab(4.4, 12.4, 2, 3, 0.6));
    wheel(17, 6);
    wheel(67, 6);
  });
  for (const n of [0, 1]) {
    thing(`wagon${n}`, cell * 2, () => {
      const w = cell * 2;
      rod(w - 8, 11, w + 3, 11, 3, "#2e3b37");
      box(3, 5, w - 10, 10, 20, "#b7845e");
      for (let x = 14; x < w - 10; x += 11) fill("#6e462c70", slab(x, 6, 1, 8, 0.4));
      bush(20, 31, 9, "#31856b", "#7dc07a");
      bush(62, 31, 9, "#6fb35c", "#c4e48c");
      bush(41, 33, 10, "#5b9a55", "#a9d67a");
      flower(41, 39, 4, n ? "#f6d365" : "#f4a6b8");
      flower(18, 36, 3.4, n ? "#f08a6c" : "#ffffff");
      flower(62, 36, 3.2, n ? "#ffffff" : "#f6d365");
      wheel(18, 4);
      wheel(w - 25, 4);
    });
  }
  thing("engine", cell * 2, () => {
    const w = cell * 2;
    box(2, 5, w - 6, 10, 21, "#2a6256", 4);
    fill("#f2b84b", slab(5, 9, w - 14, 1.8, 0.8));
    box(4, 15, 28, 16, 18, "#c9603a", 4);
    glass(10, 19, 16, 9);
    box(36, 15, 40, 9, 15, "#35796a", 7);
    for (const x of [45, 54]) fill("#f2b84b", slab(x, 16, 2, 22, 0.8));
    plain(74, 21, 2.6, 3.2, "#fff1c8");
    box(60, 24, 9, 11, 8, "#2e3b37", 3);
    plain(66, 50, 6, 5.4, "#fffef8e6");
    plain(59, 57, 4, 3.6, "#fffef8b8");
    wheel(16, 6);
    wheel(42, 5);
    wheel(66, 5);
  });
  for (const length of [2, 3, 4]) {
    const w = length * cell;
    thing(`plank${length}`, w, () => {
      box(1, 9, w - 2, 4, 21, "#c99a62");
      for (let i = 0; i < length * 9; i++) {
        const x = 5 + random() * (w - 30);
        const y = base - 15 - random() * 16;
        fill(i % 2 ? "#8a5a3a55" : "#f3d2a066", `M${x} ${y}q9 ${random() * 2 - 1} 18 0v0.8q-9 0.6 -18 0Z`);
      }
      for (let i = 1; i < length * 2; i++) {
        fill("#6e462cb0", slab((i * cell) / 2, 9.8, 1.3, 23, 0.4));
        for (const y of [17, 29]) plain((i * cell) / 2 - 3, y, 0.9, 0.9, "#5b3a26");
      }
    });
    thing(`log${length}`, w, () => {
      box(1, 9, w - 2, 5, 20, "#9a6b4a", 10);
      for (let i = 0; i < length * 10; i++) {
        const x = 8 + random() * (w - 44);
        const y = base - 12 - random() * 18;
        fill(i % 3 ? "#5b3a2673" : "#cf9f7399", `M${x} ${y}q${6 + random() * 5} ${random() * 3 - 1.5} ${14 + random() * 10} 0v0.9q-9 0.7 -${14 + random() * 6} 0Z`);
      }
      for (let i = 0; i < length; i++) plain(16 + i * cell * 0.86 + random() * 8, 31, 5 + random() * 4, 1.8, "#7dbf6c");
      orb(w - 9, 21, 8, "#d9a35f", 1.1, 1);
      for (const r of [5.4, 3.2]) {
        c.strokeStyle = "#9a6b4a";
        c.lineWidth = 0.9;
        c.stroke(new Path2D(`M${w - 9 - r} ${base - 21}a${r} ${r * 1.1} 0 1 0 ${r * 2} 0a${r} ${r * 1.1} 0 1 0 ${-r * 2} 0`));
      }
    });
  }

  // On the grass, centred in a square-and-a-bit.
  thing("tree", 52, () => {
    plain(26, 9, 14, 5, "#1f3a3340");
    outlined("#9a6b4a", slab(22.5, 8, 7, 18, 2));
    fill("#6e462c80", slab(26.5, 9, 2.4, 14, 1));
    bush(26, 38, 17, "#31856b", "#87cc69");
  }, 3);
  thing("rock", 44, () => {
    plain(22, 9, 16, 5, "#1f3a3340");
    const path = `M8 ${base - 13}Q7 ${base - 25} 15 ${base - 30}Q23 ${base - 34} 30 ${base - 28}Q38 ${base - 22} 36 ${base - 12}Q33 ${base - 8} 22 ${base - 8}T8 ${base - 13}Z`;
    outlined("#b9b6a8", path);
    c.save();
    c.clip(new Path2D(path));
    fill("#dedbd0", `M8 ${base - 20}L15 ${base - 31}L29 ${base - 30}L25 ${base - 20}Z`);
    fill("#8f8d8280", `M25 ${base - 20}L30 ${base - 30}L40 ${base - 20}L36 ${base - 6}H27Z`);
    fill("#6fa05a", `M6 ${base - 16}Q12 ${base - 18} 14 ${base - 11}Q10 ${base - 6} 6 ${base - 6}Z`);
    c.restore();
  }, 3);
  [["#f4a6b8", "#ffffff"], ["#f6d365", "#f08a6c"]].forEach(([one, two], n) => {
    thing(`planter${n}`, 44, () => {
      plain(22, 8, 17, 4, "#1f3a3340");
      box(8, 7, 28, 10, 12, "#c9603a", 4);
      fill("#8f3c2466", slab(10, 13.4, 24, 1.4, 0.6));
      bush(16, 27, 6.4, "#5b9a55", "#a9d67a");
      bush(28, 28, 6.4, "#31856b", "#7dc07a");
      flower(22, 32, 4.6, one);
      flower(13.6, 31, 3.6, two);
      flower(30, 32, 3.4, two);
    }, 3);
  });
  for (const n of [0, 1]) {
    thing(`lily${n}`, 44, () => {
      const pad = `M22 ${base - 20}L39 ${base - 24}A17 12.6 0 1 0 38.4 ${base - 15}Z`;
      plain(22, 17.6, 17.4, 12, "#1f3a3330");
      outlined("#5fa066", pad);
      c.save();
      c.clip(new Path2D(pad));
      plain(19, 22, 13, 8.4, "#86c873");
      for (let i = 0; i < 9; i++) {
        const a = 0.5 + i * 0.66;
        c.strokeStyle = "#4b8a5470";
        c.lineWidth = 0.8;
        c.stroke(new Path2D(`M22 ${base - 20}L${22 + Math.cos(a) * 16} ${base - 20 + Math.sin(a) * 12}`));
      }
      c.restore();
      if (n) flower(14, 24, 4.6, "#f4a6b8");
    }, 3);
  }
  thing("coin", 24, () => {
    plain(12, 11, 7, 2.8, "#1f3a3340");
    orb(12, 22, 8, "#f6c744");
    plain(12, 22, 5.4, 5.4, "#d99a2b");
    plain(12, 22, 4.5, 4.5, "#fbd768");
    plain(9.6, 25, 1.7, 1.2, "#fff6d0");
  }, 3);

  // The rows. The lawn's flowers lie flat and tiny, so nothing on open grass
  // could be a coin or something in the way.
  const strip = (name, colour, draw) => {
    size(780, 80);
    c.scale(2, 2);
    fill(colour, "M0 0H390V40H0Z");
    draw();
    save("crossing-" + name);
  };
  for (const [name, colour] of [["lawn", "#82c78b"], ["stripe", "#95d28a"]]) {
    strip(name, colour, () => {
      for (let i = 0; i < 130; i++) at(random() * 386, 4 + random() * 34, 0.36 + random() * 0.3, 0.36 + random() * 0.3, () => fill(random() < 0.6 ? "#4f9a5f59" : "#d3f0a870", "M0 0L2 -7L4 -2L7 -8L8 0Z"));
      for (let i = 0; i < 5; i++) {
        const x = 8 + random() * 374;
        const y = 6 + random() * 28;
        for (const [dx, dy] of [[-0.9, 0], [0.9, 0], [0, -0.9], [0, 0.9]]) fill("#fffef8b8", `M${x + dx - 0.6} ${y + dy - 0.6}h1.2v1.2h-1.2Z`);
      }
    });
  }
  for (const [name, colour] of [["path", "#f1e6cc"], ["path2", "#eadcbd"]]) {
    strip(name, colour, () => {
      for (const y of [11, 28]) fill("#cdb98a38", `M0 ${y}Q100 ${y - 1.6} 195 ${y}T390 ${y}V${y + 5}Q290 ${y + 6.4} 195 ${y + 5}T0 ${y + 5}Z`);
      for (let i = 0; i < 110; i++) {
        const r = 0.5 + random() * 1.1;
        at(random() * 388, 2 + random() * 36, r, r * 0.7, () => fill(["#bfa878a0", "#fffaf0", "#d3bf93"][i % 3], "M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0"));
      }
    });
  }
  for (const [name, colour] of [["water", "#7fc6da"], ["water2", "#6bb6cc"]]) {
    strip(name, colour, () => {
      fill(wash(40, "#ffffff1f", "#ffffff00", "#2c7c8a2e"), "M0 0H390V40H0Z");
      for (let i = 0; i < 30; i++) {
        const x = random() * 360;
        const y = 4 + random() * 33;
        const w = 8 + random() * 22;
        fill(i % 3 ? "#ffffff59" : "#3f93ab66", `M${x} ${y}Q${x + w / 4} ${y - 2} ${x + w / 2} ${y}T${x + w} ${y}Q${x + w * 0.75} ${y + 2.6} ${x + w / 2} ${y + 1.1}T${x} ${y}Z`);
      }
    });
  }
  strip("rail", "#d8ccb0", () => {
    for (let i = 0; i < 520; i++) {
      const r = 0.7 + random() * 1.2;
      at(random() * 388, 1 + random() * 38, r, r * 0.8, () => fill(["#b3a584", "#efe6d0", "#c4b691", "#9d937a"][i % 4], "M-1 0.2L-0.4 -0.9L0.7 -0.7L1 0.3L0.2 0.9Z"));
    }
    for (let i = 0; i < 18; i++) {
      const x = i * (cell / 2) + 7;
      fill("#5b3a2680", `M${x + 0.8} 8h7v26h-7Z`);
      fill("#9a6b4a", `M${x} 7h7v26h-7Z`);
      fill("#c08f69", `M${x} 7h1.6v26h-1.6Z`);
      fill("#6e462c80", `M${x + 3} 9h0.8v22h-0.8ZM${x + 5} 8h0.6v20h-0.6Z`);
    }
    for (const y of [11, 26]) {
      fill("#1f3a3340", `M0 ${y + 3}H390V${y + 4.4}H0Z`);
      fill("#4b5a55", `M0 ${y}H390V${y + 3}H0Z`);
      fill("#aebbb5", `M0 ${y}H390V${y + 0.9}H0Z`);
    }
  });

  // Snakes and Doubles, seen from straight above: `y` counts down from here on.
  const down = (y) => base - y;
  const scene = (name, w, h, scale, draw) => {
    size(Math.round(w * scale), Math.round(h * scale));
    c.scale(scale, scale);
    draw();
    save(name);
  };
  const turned = (x, y, turn, draw) => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    draw();
    c.restore();
  };
  const petalled = (x, y, r, petals, colour, eye) => {
    for (let i = 0; i < petals; i++) turned(x, y, (i * Math.PI * 2) / petals + 0.3, () => at(r * 0.58, 0, r * 0.46, r * 0.3, () => fill(colour, disc)));
    at(x, y, r * 0.28, r * 0.28, () => fill(eye, disc));
  };
  const blade2d = (x, y, turn, long, wide, colour, vein) => turned(x, y, turn, () => {
    fill(colour, `M0 0Q${long * 0.4} ${-wide} ${long} 0Q${long * 0.4} ${wide} 0 0Z`);
    if (vein) fill(vein, `M${long * 0.08} -0.3L${long * 0.86} 0L${long * 0.08} 0.3Z`);
  });

  const square = 27;
  const wall = 19.5;
  scene("snakes-garden", 390, 552, 2, () => {
    fill("#8bca84", `M${wall - 1} ${wall - 1}h353v515h-353Z`);
    for (let y = 0; y < 19; y++) {
      for (let x = 0; x < 13; x++) {
        const [left, top] = [wall + x * square, wall + y * square];
        if ((x + y) % 2) fill("#a4d68a", `M${left} ${top}h27v27h-27Z`);
        // Mown one way, then the other. Nothing on a square is as big as a bite.
        for (let i = 0; i < 3; i++) {
          at(left + 3 + random() * 20, top + 9 + random() * 15, 0.34 + random() * 0.2, 0.34 + random() * 0.2, () => fill((x + y) % 2 ? "#7fbf7199" : "#6fb47580", "M0 0L2 -7L4 -2L7 -8L8 0Z"));
        }
      }
    }
    // The hedge's shade falls inside, and stops short of the first square's middle.
    fill("#1f3a3326", `M${wall} ${wall}h351v5h-346v508h-5Z`);
    // Clipped box: a dark side all round, and a blade2d top that never leans over a square.
    const ring = `M12 0.8H378Q389.2 0.8 389.2 12V540Q389.2 551.2 378 551.2H12Q0.8 551.2 0.8 540V12Q0.8 0.8 12 0.8ZM${wall} ${wall}V532.5H370.5V${wall}Z`;
    fill("#2c5f3c", ring);
    c.save();
    c.clip(new Path2D(ring), "evenodd");
    const edge = (n) => {
      const d = n * 1844;
      if (d < 370) return [10 + d, 9, 0];
      if (d < 922) return [380.5, 9 + ((d - 370) * 532) / 552, 1];
      if (d < 1292) return [380 - (d - 922), 541.5, 0];
      return [9.5, 541 - ((d - 1292) * 532) / 552, 1];
    };
    for (let i = 0; i < 300; i++) {
      const [x, y, side] = edge(i / 300);
      const off = (random() - 0.5) * 9;
      const r = 4.4 + random() * 2.6;
      at(x + (side ? off : 0), y + (side ? 0 : off), r, r * 0.9, () => fill(["#3f7f4a", "#4b9056", "#58a05f"][i % 3], disc));
    }
    for (let i = 0; i < 460; i++) {
      const [x, y, side] = edge(random());
      const off = (random() - 0.5) * 13;
      blade2d(x + (side ? off : 0), y + (side ? 0 : off), random() * 6.3, 3.4 + random() * 1.8, 1.7, ["#7cbd74", "#69ae68", "#356f45", "#93cc82"][i % 4]);
    }
    c.restore();
    c.strokeStyle = "#1f3a3399";
    c.lineWidth = 1.2;
    c.stroke(new Path2D(ring));
    // A few roses have come up through it, well apart and on the outside.
    for (const [x, y, colour] of [[58, 7, "#f4a6b8"], [73, 10, "#fffef8"], [263, 8, "#f08a6c"], [383, 131, "#f4a6b8"], [381, 146, "#f6d365"], [382, 402, "#fffef8"], [318, 545, "#f4a6b8"], [121, 544, "#f6d365"], [106, 546, "#f08a6c"], [7, 463, "#f4a6b8"], [8, 229, "#fffef8"]]) {
      petalled(x, y, 5, 5, colour, colour === "#f6d365" ? "#c9603a" : "#e0a33a");
    }
  });

  // The borders outside the hedge, thickest against it and thinning into the lawn.
  const border = (name, clumps, extra) => scene(name, 390, 120, 1.6, () => {
    for (let i = 0; i < 46; i++) at(random() * 382, 8 + random() * 108, 0.4 + random() * 0.3, 0.4 + random() * 0.3, () => fill(i % 3 ? "#4f9a5f59" : "#d3f0a870", "M0 0L2 -7L4 -2L7 -8L8 0Z"));
    extra?.();
    for (const [x, y, r, kind] of clumps) {
      const [dark, light] = [["#31856b", "#7dc07a"], ["#5b9a55", "#a9d67a"], ["#6fb35c", "#c4e48c"], ["#4c8f86", "#9fd0b8"]][kind % 4];
      at(x + 3, y + 5, r * 1.02, r * 0.95, () => fill("#1f3a332e", disc));
      bush(x, down(y), r, dark, light);
      const colour = ["#f4a6b8", "#fffef8", "#f6d365", "#a79ad8", "#f08a6c"][(kind + Math.round(x)) % 5];
      for (let i = 0; i < r / 3.4; i++) {
        const a = random() * 6.3;
        const q = r * (0.25 + random() * 0.55);
        petalled(x + Math.cos(a) * q, y + Math.sin(a) * q, 3.4 + random() * 1.7, 5 + (kind % 3), colour, colour === "#f6d365" ? "#8a5a3a" : "#f0b93e");
      }
    }
  });
  border("snakes-border0", [[44, 84, 12, 1], [98, 99, 17, 0], [18, 103, 19, 3], [68, 106, 14, 2], [132, 110, 11, 1], [301, 95, 13, 2], [338, 101, 19, 0], [376, 90, 17, 1], [271, 110, 11, 3], [364, 113, 10, 2]], () => {
    // A stone birdbath, off the middle.
    at(209, 88, 25, 23, () => fill("#1f3a3330", disc));
    for (const [r, colour] of [[21, "#8f8d82"], [19.6, "#d6d3c7"], [15.4, "#a5a294"], [14.4, "#7fc6da"]]) at(206, 84, r, r, () => fill(colour, disc));
    fill("#ffffff8c", "M197 80Q203 73 211 75Q203 77 199 83Z");
    fill("#3f93ab66", "M200 91Q208 95 215 88Q209 98 200 91Z");
  });
  border("snakes-border1", [[24, 22, 20, 0], [62, 15, 14, 2], [13, 50, 12, 1], [94, 13, 11, 3], [372, 19, 18, 2], [336, 14, 13, 1], [306, 11, 10, 0], [381, 45, 10, 3]], () => {
    for (const [x, y, w, h, turn] of [[196, 14, 21, 11, 0.1], [207, 41, 19, 12, -0.16], [190, 68, 22, 12, 0.2], [212, 97, 20, 13, -0.08]]) {
      at(x + 1.6, y + 3, w, h, () => fill("#1f3a3338", disc));
      turned(x, y, turn, () => {
        at(0, 0, w, h, () => fill("#aaa798", disc));
        at(-1, -1.4, w * 0.92, h * 0.84, () => fill("#cfccbf", disc));
        at(-w * 0.3, -h * 0.34, w * 0.42, h * 0.26, () => fill("#e4e1d6", disc));
      });
    }
  });

  // What's on the squares. Anything good to eat sits on turned earth; nothing in the way does.
  const onSquare = (name, draw, w = square, h = square) => scene("snakes-" + name, w, h, 4, draw);
  onSquare("soil", () => {
    at(13.5, 14.5, 12.6, 11.6, () => fill("#4a2f1d", disc));
    at(13.2, 13.8, 11.7, 10.6, () => fill("#7a4e31", disc));
    for (let i = 0; i < 22; i++) {
      const a = random() * 6.3;
      const q = 5 + random() * 5.4;
      at(13.2 + Math.cos(a) * q, 13.8 + Math.sin(a) * q * 0.9, 0.7 + random() * 0.8, 0.6 + random() * 0.5, () => fill(i % 2 ? "#a9764a" : "#56361f", disc));
    }
  });
  onSquare("snail", () => {
    at(14, 21, 11, 3.2, () => fill("#1f3a3340", disc));
    outlined("#e3d9bd", "M2 21Q2 17.6 7 17.6H18Q20.4 17 21 12.6Q21.6 10 24 10.4Q26.4 11 26 14.4Q25.4 21.4 19 21.6H4Q2 21.6 2 21Z", 1.2);
    for (const [x, y] of [[23, 5.6], [26, 6.6]]) {
      fill(ink, `M${x - 0.6} ${y}L${x - 0.9} 11H${x + 0.1}L${x + 0.6} ${y}Z`);
      at(x, y, 1.1, 1.1, () => fill(ink, disc));
    }
    orb(11.6, down(12), 9, "#c9894a", 1, 1.4);
    for (const [r, colour] of [[6.6, "#e9b77a"], [4.7, "#a5662f"], [3.2, "#f3cf98"], [1.3, "#a5662f"]]) at(12.2, 12.6, r, r, () => fill(colour, disc));
    fill("#ffffff80", "M5.4 9.6Q7 5.6 11 5Q7.6 7 6.6 10.4Z");
  });
  onSquare("pot", () => {
    at(15, 23.4, 10, 2.8, () => fill("#1f3a3340", disc));
    outlined("#c9603a", "M4.6 13H22.4L20.4 24Q20.2 25.6 18.6 25.6H8.4Q6.8 25.6 6.6 24Z", 1.3);
    fill("#e88a62", "M6.6 15H10L10.8 24.6H8.4Z");
    fill("#8f3c24a0", "M17.4 15H21.2L19.4 24.6H16.6Z");
    outlined("#e07a50", "M3 10.4H24V14.6H3Z", 1.3);
    // An agave: spiky, so it can't be a lettuce.
    for (const [turn, long, colour] of [[-2.9, 11, "#3b7a5f"], [-0.24, 11, "#3b7a5f"], [-2.5, 12, "#4c9470"], [-0.64, 12, "#4c9470"], [-2.05, 11.6, "#63ab80"], [-1.1, 11.6, "#63ab80"], [-1.57, 11.4, "#86c795"]]) {
      blade2d(13.5, 11.6, turn, long + 1, 4.4, ink);
      blade2d(13.5, 11.4, turn, long, 3.2, colour, "#dff3d080");
    }
  });
  onSquare("scarecrow", () => {
    at(13.5, 31, 8, 2, () => fill("#1f3a3340", disc));
    outlined("#8a5a3a", "M12 14H15V31H12Z", 1);
    outlined("#8a5a3a", "M0.8 14.4H26.2V17.4H0.8Z", 1);
    for (const [x, way] of [[3, -1], [24, 1]]) for (const lean of [-1.6, 0, 1.6]) fill("#e9c46a", `M${x} 15L${x + way * 3} ${15.9 + lean}L${x} 17Z`);
    outlined("#5b7fa6", "M4.4 12.6H22.6V18.4H19.4V27H7.6V18.4H4.4Z", 1.2);
    fill("#86a6c8", "M8.4 14H11.4V26H8.4Z");
    fill("#e8624f", "M15 20H18V23H15Z");
    orb(13.5, down(9), 5.6, "#f1d9a6", 1, 1.2);
    for (const x of [11.6, 15.4]) at(x, 9.6, 0.7, 0.9, () => fill(ink, disc));
    fill("#e8843c", "M13 10.6L16.2 11.4L13 12.2Z");
    outlined("#d9a35f", "M3.6 7.4Q8.4 5.4 9 1.4Q13.5 -0.4 18 1.4Q18.6 5.4 23.4 7.4Q13.5 9.4 3.6 7.4Z", 1.2);
    fill("#c9603a", "M8.6 4.6Q13.5 6 18.4 4.6L18.8 6.2Q13.5 7.4 8.2 6.2Z");
  }, 27, 33);

  // The snake's own head, facing right.
  for (const over of [false, true]) {
    onSquare(over ? "head-over" : "head", () => {
      outlined("#2c7c8a", "M1 13.5Q1 1.4 11 1.2Q18 1.2 23.4 6.4Q27 9.8 26.8 13.5Q27 17.2 23.4 20.6Q18 25.8 11 25.8Q1 25.6 1 13.5Z", 1.5);
      fill("#3b9fb0", "M2 13Q2.4 2.6 11 2.2Q17.4 2.4 22.6 7Q25.6 10 25.4 13Q24 19 17 21Q4 22.4 2 13Z");
      fill("#6fc0cc", "M4 11.4Q6 4.8 11.6 4.2Q17 4.6 21 8.6Q14 8.4 11 10.8Q7.6 13.6 4 11.4Z");
      fill("#f6d36599", "M2 13.5L7 10.6L12.4 13.5L7 16.4Z");
      for (const y of [11.6, 15.4]) at(24.2, y, 0.7, 0.55, () => fill(ink, disc));
      for (const y of [6, 21]) {
        at(8.4, y < 13 ? 3.8 : 23.2, 2.4, 1.3, () => fill("#f4a6b8b0", disc));
        orb(15.4, down(y), 4.9, "#fffef8", 1, 1.2);
        if (over) fill(ink, `M12.4 ${y - 0.8}H18.4V${y + 0.8}H12.4Z`);
        else {
          at(16.8, y, 2.4, 2.4, () => fill(ink, disc));
          at(17.5, y - 0.9, 0.8, 0.8, () => fill("#ffffff", disc));
        }
      }
    }, 28, 27);
  }
  scene("snakes-badge", 40, 34, 3, () => {
    for (const [w, tone] of [[11, ink], [8.6, "#3b9fb0"], [3, "#6fc0cc"]]) {
      c.strokeStyle = tone;
      c.lineWidth = w;
      c.lineCap = c.lineJoin = "round";
      c.stroke(new Path2D("M7 27H25Q33 27 32 19"));
    }
    for (const x of [10, 18]) at(x, 27, 2.6, 2, () => fill("#fff3b8d0", disc));
    turned(31, 14, -Math.PI / 2, () => {
      outlined("#3b9fb0", "M-7 0Q-7 -7.6 1 -7.6Q10.6 -6 10.6 0Q10.6 6 1 7.6Q-7 7.6 -7 0Z", 1.3);
      for (const y of [-3.8, 3.8]) {
        orb(2.4, down(y), 3, "#fffef8", 1, 1);
        at(3.4, y, 1.4, 1.4, () => fill(ink, disc));
      }
    });
  });

  // Doubles: a seed tray on the potting bench.
  scene("doubles-bench", 390, 840, 1, () => {
    fill("#e6cfa6", "M0 0H390V840H0Z");
    [0, 71, 137, 214, 281, 349].forEach((x, i, all) => {
      const w = (all[i + 1] ?? 390) - x;
      fill(["#e6cfa6", "#dec598", "#ead6b1", "#e1c99f", "#e8d2ab", "#dcc294"][i], `M${x} 0h${w}V840h${-w}Z`);
      for (let n = 0; n < 13; n++) {
        const gx = x + 5 + random() * (w - 12);
        const y = random() * 800;
        const long = 60 + random() * 190;
        fill("#a97b4a30", `M${gx} ${y}q${random() * 5 - 2.5} ${long / 2} 0 ${long}q${1.5 + random()} ${-long / 2} 0 ${-long}Z`);
      }
      if (i % 2) {
        const y = 120 + random() * 560;
        for (const [r, tone] of [[7, "#a97b4a40"], [4.6, "#8a5a3a4d"], [2.2, "#6e462c66"]]) at(x + w * 0.45, y, r * 0.7, r * 1.5, () => fill(tone, disc));
      }
      if (x) fill("#8a623c8c", `M${x - 0.8} 0h1.6V840h-1.6Z`);
      if (x) fill("#fff3d680", `M${x + 0.8} 0h1V840h-1Z`);
    });
  });
  const potAbove = (x, y, r, plant) => {
    at(x + 4, y + 6, r * 1.05, r * 1.02, () => fill("#5b3a2640", disc));
    for (const [k, colour] of [[1, "#8f3c24"], [0.95, "#d9764c"], [0.84, "#a84f30"], [0.79, "#4a2f1d"], [0.74, "#6e462c"]]) at(x, y, r * k, r * k, () => fill(colour, disc));
    fill("#f2a27d", `M${x - r * 0.86} ${y - r * 0.1}Q${x - r * 0.76} ${y - r * 0.72} ${x - r * 0.1} ${y - r * 0.88}Q${x - r * 0.64} ${y - r * 0.6} ${x - r * 0.86} ${y - r * 0.1}Z`);
    plant();
  };
  const rosette = (x, y, r, count, dark, light) => {
    for (let ringNo = 0; ringNo < 2; ringNo++) {
      for (let i = 0; i < count; i++) blade2d(x, y, (i * 6.283) / count + ringNo * 0.5, r * (ringNo ? 0.66 : 1), r * 0.34, ringNo ? light : dark, "#ffffff59");
    }
  };
  scene("doubles-top", 390, 170, 2, () => {
    potAbove(44, 118, 34, () => rosette(44, 118, 38, 9, "#3f8f62", "#7fc27a"));
    potAbove(108, 141, 23, () => {
      for (const turn of [-0.7, 2.44]) blade2d(108, 141, turn, 17, 9, "#7dc07a", "#ffffff80");
    });
    potAbove(170, 122, 25, () => {
      rosette(170, 122, 23, 7, "#5b9a55", "#a9d67a");
      petalled(167, 118, 9, 6, "#fffef8", "#f0b93e");
      petalled(180, 129, 7, 6, "#fffef8", "#f0b93e");
    });
    // The watering can comes in from the right, cut off by the edge.
    fill("#5b3a2638", "M262 92Q290 70 330 74Q390 62 398 122Q394 160 340 158Q306 156 300 124L262 104Z");
    fill("#3c648c", "M254 74L262 66L322 96L312 116Z");
    at(256, 74, 11, 14, () => fill("#31557a", disc));
    at(254, 73, 8.6, 11.4, () => fill("#8fb8da", disc));
    for (const [dx, dy] of [[0, 0], [-3, -5], [3, 5], [-3, 4], [3, -4]]) at(254 + dx, 73 + dy, 1.1, 1.3, () => fill("#31557a", disc));
    for (const [r, colour] of [[42, "#31557a"], [40, "#5f93bf"], [33, "#4b7ba6"], [30, "#2b4f70"]]) at(352, 110, r, r, () => fill(colour, disc));
    fill("#8fb8da", "M314 102Q318 78 342 72Q324 84 319 106Z");
    fill("#a9d8e6", "M326 118Q340 128 366 122Q374 116 380 104Q386 132 356 138Q334 138 326 118Z");
    fill("#31557a", "M340 60H350V160H340Z");
    fill("#8fb8da", "M341.6 62H345V158H341.6Z");
  });
  scene("doubles-bottom", 390, 170, 2, () => {
    // A trowel, a packet of seed with some spilt, and a ball of twine.
    turned(82, 66, -0.42, () => {
      at(3, 7, 62, 13, () => fill("#5b3a2633", disc));
      fill("#6e7a80", "M-6 -15Q30 -19 62 0Q30 19 -6 15Q-12 0 -6 -15Z");
      fill("#b9c4c8", "M-4 -12Q28 -15 56 -1Q26 0 -6 0Z");
      fill("#8f9ca2", "M-6 0Q26 0 56 0Q28 14 -4 12Z");
      fill("#6e7a80", "M-22 -2.6H-6V2.6H-22Z");
      fill("#8f3c24", "M-66 -7Q-72 0 -66 7H-26Q-20 5 -20 0T-26 -7Z");
      fill("#d9764c", "M-65 -5.6Q-69 0 -65 1H-24Q-21.6 0 -26 -5.6Z");
    });
    turned(309, 62, 0.2, () => {
      fill("#5b3a2638", "M-28 -36H36V46H-28Z");
      fill("#d9cdb0", "M-32 -42H32V40H-32Z");
      fill("#fffef8", "M-30.4 -40.4H30.4V38.4H-30.4Z");
      fill("#7fb9c9", "M-26 -28H26V20H-26Z");
      fill("#c9603a", "M-26 24H26V28H-26ZM-18 31H18V33.4H-18Z");
      fill("#d9cdb0", "M-30.4 -34H30.4V-33H-30.4Z");
      fill("#3f8f62", "M-1.6 -2H1.6V20H-1.6Z");
      blade2d(0, 12, -0.5, 17, 7, "#5fae6d");
      blade2d(0, 14, 3.6, 17, 7, "#5fae6d");
      petalled(0, -9, 17, 13, "#f6c744", "#6e462c");
    });
    for (const [x, y, turn] of [[252, 88, 0.5], [264, 104, 1.8], [240, 109, 2.7], [257, 122, 0.1], [228, 94, 1.1], [276, 121, 2.2]]) {
      at(x + 1, y + 1.6, 4, 2.6, () => fill("#5b3a2640", disc));
      turned(x, y, turn, () => {
        at(0, 0, 4.4, 2.3, () => fill("#4a3b33", disc));
        fill("#efe6d0", "M-3.6 -0.3Q0 -1.5 3.8 -0.2Q0 0 -3.6 -0.3Z");
      });
    }
    at(170, 121, 25, 23, () => fill("#5b3a2638", disc));
    at(166, 115, 24, 23, () => fill("#8f6a3c", disc));
    // Wound one way all over, then the other way round its middle.
    for (const [turn, from, to] of [[0.6, -21, 21], [-0.8, -9, 10]]) turned(166, 115, turn, () => {
      for (let v = from, i = 0; v <= to; v += 2.5, i++) {
        const reach = Math.sqrt(23 * 23 - v * v);
        c.strokeStyle = ["#d9b271", "#f0d39b", "#c79b5a"][i % 3];
        c.lineWidth = 2.7;
        c.stroke(new Path2D(`M${-reach} ${v}Q0 ${v + 4} ${reach} ${v}`));
      }
    });
    c.strokeStyle = "#c79b5a";
    c.stroke(new Path2D("M186 127Q206 142 196 154T166 157"));
  });
  // The tray is painted for a board 364 across: cells of 77, 10 apart, 13 in, inside a rim of 4.
  const cells = Array.from({ length: 16 }, (_, i) => [17 + (i % 4) * 87, 17 + Math.floor(i / 4) * 87]);
  const rounded = (x, y, w, h, r) => `M${x + r} ${y}h${w - r * 2}q${r} 0 ${r} ${r}v${h - r * 2}q0 ${r} ${-r} ${r}h${r * 2 - w}q${-r} 0 ${-r} ${-r}v${r * 2 - h}q0 ${-r} ${r} ${-r}Z`;
  scene("doubles-tray", 372, 376, 2, () => {
    fill("#5b3823", rounded(0, 0, 372, 376, 18));
    fill("#a87449", rounded(0, 0, 372, 370, 18));
    fill("#c99566", rounded(1.4, 1.4, 369.2, 365, 17));
    fill("#a87449", rounded(3.6, 3.8, 365, 362.6, 15));
    c.save();
    c.clip(new Path2D(rounded(0, 0, 372, 368, 18)));
    for (let i = 0; i < 60; i++) {
      const y = random() * 366;
      fill(i % 3 ? "#7a4e3166" : "#dcae7f59", `M${random() * 330} ${y}q${20 + random() * 30} ${random() * 3 - 1.5} ${50 + random() * 60} 0q-30 1.6 -70 1Z`);
    }
    c.restore();
    for (const [x, y] of [[10, 10], [362, 10], [10, 359], [362, 359]]) {
      at(x, y, 2.6, 2.6, () => fill("#5b3823", disc));
      at(x - 0.5, y - 0.6, 1.4, 1.4, () => fill("#e4d3b8", disc));
    }
    for (const [x, y] of cells) {
      fill("#d9a878a0", rounded(x - 1, y, 79, 78.4, 11));
      fill("#3b2415", rounded(x, y, 77, 77, 10));
      fill("#5e3b25", rounded(x, y + 4, 77, 73, 10));
      for (let i = 0; i < 13; i++) at(x + 6 + random() * 65, y + 9 + random() * 63, 0.9 + random() * 2, 0.7 + random() * 1.3, () => fill(["#7a4e31", "#4a2d1a", "#8c6040"][i % 3], disc));
    }
  });

  // The tiles, from seed to sunflower. What grows on each keeps to the corners, clear of its number.
  const tile = (value, bg, light, dark, corner) => scene("doubles-" + value, 77, 73, 3, () => {
    // Its own round corners, so the app needn't cut them.
    c.clip(new Path2D(rounded(0, 0, 77, 73, 9)));
    c.fillStyle = wash(73, light, bg, bg);
    c.fillRect(0, 0, 77, 73);
    fill(dark + "40", "M0 73V60Q38 70 77 60V73Z");
    for (const [x, y, turn] of [[0, 0, 0], [77, 73, Math.PI]]) turned(x, y, turn, () => corner(turn > 0));
    fill("#ffffff66", rounded(5, 2.4, 67, 2.4, 1.2));
    c.strokeStyle = dark + "59";
    c.lineWidth = 1.2;
    c.stroke(new Path2D(rounded(3, 3, 71, 67, 8)));
  });
  const spray = (colour, vein) => {
    for (const [x, y, turn, long] of [[14, 6, 0.1, 17], [6, 14, 1.47, 15], [21, 5, 0.42, 11], [5, 20, 1.15, 10]]) blade2d(x, y, turn, long, 4.6, colour, vein);
  };
  tile(2, "#fffef8", "#ffffff", "#c9bf9f", () => {
    for (const [x, y, turn] of [[12, 11, 0.7], [23, 9, -0.2], [10, 22, 1.7]]) turned(x, y, turn, () => {
      at(0.6, 1, 5, 3, () => fill("#1f3a3326", disc));
      at(0, 0, 4.8, 2.7, () => fill("#8a5a3a", disc));
      fill("#d9a878", "M-3.6 -0.6Q0 -2 3.6 -0.4Q0 -0.4 -3.6 -0.6Z");
    });
  });
  tile(4, "#dce8e0", "#f2f8f3", "#7f9f8d", () => {
    fill("#6fae72", "M4 4L16 14L15 15.4L3 6Z");
    blade2d(15, 14, -0.5, 13, 6, "#7dbf78", "#ffffff99");
    blade2d(15, 14, 2, 13, 6, "#5fa866", "#ffffff80");
  });
  tile(8, "#a8d58c", "#c6e8ab", "#4f8a48", () => {
    for (const [x, y, r] of [[13, 13, 8.4], [27, 8, 4.6], [8, 27, 4.4]]) {
      for (const turn of [0.5, 2.6, 4.7]) at(x + Math.cos(turn) * r * 0.62, y + Math.sin(turn) * r * 0.62, r * 0.6, r * 0.6, () => fill("#5fa552", disc));
      for (const turn of [0.5, 2.6, 4.7]) at(x + Math.cos(turn) * r * 0.55, y + Math.sin(turn) * r * 0.55, r * 0.3, r * 0.3, () => fill("#86c56f", disc));
    }
  });
  tile(16, "#43884c", "#65ab66", "#1f4d30", () => {
    spray("#2f6d3e", "#9bd08a80");
    turned(12, 12, -0.78, () => {
      at(0, 0, 13, 5, () => fill("#a9d67a", disc));
      for (const x of [-7, 0, 7]) at(x, 0, 3.1, 3.1, () => fill("#dcf2a4", disc));
    });
  });
  tile(32, "#2f8fa1", "#57b3c2", "#1a5562", () => {
    spray("#217080", "#a8e0e880");
    petalled(12, 12, 10, 9, "#bfe6f2", "#f6d365");
    petalled(27, 7, 5, 7, "#e4f6fa", "#f6d365");
  });
  tile(64, "#345b8c", "#4d7ab0", "#182f4f", () => {
    for (const turn of [0.16, 0.78, 1.4]) turned(0, 0, turn, () => {
      fill("#b9cdf0", "M4 -0.6L32 0L4 0.6Z");
      for (let i = 0; i < 7; i++) for (const way of [-1, 1]) blade2d(8 + i * 3.4, 0, way * 0.9, 6.4 - i * 0.6, 1.8, i % 2 ? "#8fabdc" : "#b9cdf0");
    });
  });
  tile(128, "#f4a6b8", "#fbc8d3", "#a5506a", () => {
    fill("#8a5a3a", "M0 4Q18 10 34 5L34 6.4Q18 12.4 0 7Z");
    petalled(13, 13, 10, 5, "#fff3f5", "#d9576f");
    petalled(28, 8, 6, 5, "#ffe1e8", "#d9576f");
    petalled(8, 28, 5.4, 5, "#fff3f5", "#d9576f");
  });
  tile(256, "#cc5a42", "#e8806a", "#7a2618", () => {
    spray("#8c3626", "#f7b7a080");
    at(12, 12, 11, 10, () => fill("#ffb08f", disc));
    at(9, 10, 7, 6, () => fill("#ffd0b4", disc));
    at(12.6, 12.6, 4, 4, () => fill("#3a1a1a", disc));
    at(12.6, 12.6, 1.8, 1.8, () => fill("#a9d67a", disc));
  });
  tile(512, "#97402a", "#bd6240", "#4a1a10", () => {
    for (const [x, y, turn, k, colour] of [[11, 11, 0.8, 1, "#f2a03c"], [29, 8, 0.1, 0.56, "#e8b54a"], [8, 29, 1.6, 0.52, "#e0763a"]]) turned(x, y, turn, () => at(0, 0, k, k, () => {
      fill(colour, "M12 0L6 -3L8 -10L1 -6L-3 -11L-4 -4L-11 -4L-6 0L-11 4L-4 4L-3 11L1 6L8 10L6 3Z");
      fill("#7a2f1480", "M-10 -0.4L11 0L-10 0.4ZM-3 0L5 -6L-2 0.6ZM-3 0L5 6L-2 -0.6Z");
    }));
  });
  tile(1024, "#1d4a41", "#2f6a5e", "#06201c", () => {
    spray("#c79a3a", "#fff0b8a0");
    petalled(12, 12, 9, 8, "#f6d365", "#fffef8");
  });
  tile(2048, "#f6c744", "#ffe58f", "#9a6410", () => {
    petalled(9, 9, 21, 15, "#e58f1f", "#6e462c");
    petalled(9, 9, 17, 13, "#ffdf6b", "#6e462c");
    for (let i = 0; i < 12; i++) at(9 + Math.cos(i * 2.4) * i * 0.4, 9 + Math.sin(i * 2.4) * i * 0.4, 0.8, 0.8, () => fill("#c79a5a", disc));
  });
  tile("beyond", "#0f2523", "#234440", "#000000", () => {
    for (const way of [0, 1]) for (let i = 0; i < 5; i++) blade2d(way ? 5 + i * 0.5 : 8 + i * 5.6, way ? 8 + i * 5.6 : 5 + i * 0.5, (way ? 1.57 : 0) + (i % 2 ? 0.6 : -0.5), 8.4, 2.6, i % 2 ? "#f6d365" : "#c79a3a");
    petalled(9, 9, 6, 8, "#fff0b8", "#f6c744");
  });

  return art;
}

/** Even channel values only, a step nobody can see, and the smallest of the PNG filters: a fifth off. */
function pack(raw) {
  const image = PNG.sync.read(raw);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const clear = data[i + 3] === 0;
    for (let j = i; j < i + 4; j++) data[j] = clear ? 0 : Math.min(255, Math.round(data[j] / 2) * 2);
  }
  return [-1, 0, 1, 2, 4]
    .map((filterType) => PNG.sync.write(image, { deflateStrategy: 0, filterType }))
    .reduce((a, b) => (b.length < a.length ? b : a));
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ ...PINNED });
  const art = await page.evaluate(paint);
  for (const [name, data] of Object.entries(art)) {
    const raw = Buffer.from(data, "base64");
    const bytes = /^(hop|flap|runner|shooter|stack|slicer|crossing|snakes|doubles)-/.test(name) ? pack(raw) : raw;
    writeFileSync(new URL("../assets/images/arcade/" + name + ".png", import.meta.url), bytes);
  }
  writeFileSync(new URL("./lib/arcadeHashes.json", import.meta.url), JSON.stringify(arcadeHashes(), null, 2) + "\n");
} finally {
  await browser.close();
}
