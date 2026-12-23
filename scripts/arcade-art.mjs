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
  // Iron straps with a pair of pegs, at each end and partway along the post.
  for (const y of [0, 128, 422, 538]) {
    at(0, y, 1, 1, () => {
      fill("#273442df", "M0 0H112V22H0Z");
      fill("#84959b9c", "M0 3H71V6H0ZM15 10H21V16H15ZM89 10H95V16H89Z");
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
  // of a moving cabin shows through the transparent body and window bars.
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
  fill("#102739", "M4 4H188V24H4Z");
  for (let x = 10; x < 180; x += 30) {
    at(x, 7, 1, 1, () => {
      fill("#88d7eb", "M0 0H22V12H0Z");
      fill("#fff4cd", "M0 0H13L5 12H0Z");
    });
  }
  fill("#ffdf8a", "M8 29H22V34H8ZM170 29H184V34H170Z");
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
    const bytes = /^(hop|flap)-/.test(name) ? pack(raw) : raw;
    writeFileSync(new URL("../assets/images/arcade/" + name + ".png", import.meta.url), bytes);
  }
  writeFileSync(new URL("./lib/arcadeHashes.json", import.meta.url), JSON.stringify(arcadeHashes(), null, 2) + "\n");
} finally {
  await browser.close();
}
