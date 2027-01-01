// Each redrawn map with its layout drawn over its painted field (docs/plains/plans/map-layouts.md, "The art": "one
// screenshot with the layout's outlines drawn over the field"), so a reviewer sees at once whether the painted pond or
// hedge is where the block is. The outlines are this check's own, drawn from the layout the page traces
// (`plainsTrace`, a dev build's), on the field picture's own box: nothing in the app draws them.
// The maps are in two halves, a check each (plains-map-layouts and plains-map-layouts-far): the 20 in one check took
// 203-297 s of verify's 300 on GitHub's machines, and a slow one cut it off on the last map (#1093's CI). A new
// redrawn map goes in the shorter half.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "./pinnedBrowser.mjs";
import { curveShape } from "./curveShape.mjs";
import { failureLine } from "./checkError.mjs";
import { MAP_LAYOUTS_PERSON, person } from "./sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-map-layouts";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
/** Tall enough for the camera's largest scale, and as wide as The Beach 1's 37 units and its art's edges at 84 px a unit. */
const WHOLE_MAP = { width: 3300, height: 1300 };
/** shared/plainsLayout.ts's PICTURE_SCALE: the ground is squashed this much front to back. */
const TILT = 768 / 21.6 / (1376 / 24);
const isDark = (map) => map.startsWith("caverns");
/** The maps redrawn so far, with how many blocks each was drawn with. */
export const NEAR_MAPS = [
  { map: "plains1", title: "The Plains 1", blocks: 2 },
  { map: "plains2", title: "The Plains 2", blocks: 2 },
  { map: "plains3", title: "The Plains 3", blocks: 2 },
  { map: "forest1", title: "The Forest 1", blocks: 2 },
  { map: "forest2", title: "The Forest 2", blocks: 2 },
  { map: "forest3", title: "The Forest 3", blocks: 2 },
  { map: "beach1", title: "The Beach 1", blocks: 2 },
  { map: "beach2", title: "The Beach 2", blocks: 1 },
  { map: "highlands1", title: "The Highlands 1", blocks: 1 },
  { map: "highlands2", title: "The Highlands 2", blocks: 1 },
  { map: "highlands3", title: "The Highlands 3", blocks: 1 },
  { map: "terraces1", title: "The Terraces 1", blocks: 1 },
  { map: "terraces2", title: "The Terraces 2", blocks: 1 },
  { map: "caverns1", title: "The Caverns 1", blocks: 1 },
  { map: "caverns2", title: "The Caverns 2", blocks: 1 },
  { map: "metro1", title: "The Metro 1", blocks: 1 },
  { map: "metro2", title: "The Metro 2", blocks: 1 },
  { map: "cloudtop", title: "The Cloudtop 1", blocks: 2 },
];
/** The other half. */
export const FAR_MAPS = [
  { map: "ruins1", title: "The Ruins 1", blocks: 1 },
  { map: "ruins2", title: "The Ruins 2", blocks: 2 },
  { map: "ruins3", title: "The Ruins 3", blocks: 1 },
  { map: "outpost", title: "The Outpost", blocks: 1 },
  { map: "mountains1", title: "The Mountains 1", blocks: 1 },
  { map: "mountains2", title: "The Mountains 2", blocks: 1 },
  { map: "mountains3", title: "The Mountains 3", blocks: 1 },
  { map: "desert1", title: "The Desert 1", blocks: 2 },
  { map: "desert2", title: "The Desert 2", blocks: 1 },
  { map: "desert3", title: "The Desert 3", blocks: 1 },
  { map: "terraces3", title: "The Terraces 3", blocks: 1 },
  { map: "terraces4", title: "The Terraces 4", blocks: 1 },
  { map: "caverns3", title: "The Caverns 3", blocks: 2 },
  { map: "caverns4", title: "The Caverns 4", blocks: 1 },
  { map: "cavecamp", title: "The Lantern Camp", blocks: 1 },
  { map: "metro3", title: "The Metro 3", blocks: 2 },
  { map: "metro4", title: "The Metro 4", blocks: 2 },
  { map: "cloudtop2", title: "The Cloudtop 2", blocks: 2 },
  { map: "cloudtop3", title: "The Cloudtop 3", blocks: 2 },
];

const toGarden = async (page) => {
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
};

const teleportTo = async (page, map, title) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await page.getByTestId(`world-map-spot-${map}`).scrollIntoViewIfNeeded();
  await page.getByTestId(`world-map-spot-${map}`).click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("world-me").waitFor({ state: "detached" });
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  // The trip's veil fades out over the field: wait until it has gone, or the screenshots are dark.
  await page.waitForFunction(() => {
    const veil = document.querySelector('[data-testid="world-veil"]');
    return !veil || Number(getComputedStyle(veil).opacity) === 0;
  });
};

// RN Web paints Image as a background and keeps a transparent img for accessibility.
// Check the painted layer as well as the download, including on slow connections.
const waitForPicture = (page, id) =>
  page.waitForFunction((key) => {
    const nodes = [...document.querySelectorAll(`[data-testid="${key}"]`)];
    return nodes.length > 0 && nodes.every((node) => {
      const img = node.querySelector("img");
      if (!img?.complete || !img.naturalWidth) return false;
      return [...node.children].some((layer) => {
        const box = layer.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && layer.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(layer).backgroundImage !== "none";
      });
    });
  }, id);

/** Draws the traced layout over the field picture: the edges dashed white, each block red, each gate a purple ring. */
const drawOverlay = (page, art) =>
  page.evaluate((id) => {
    const ground = window.seenGround;
    const field = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
    if (!ground || !field) return null;
    const { art } = ground;
    const px = (x) => field.left + ((x - art.minX) / (art.maxX - art.minX)) * field.width;
    const py = (z) => field.top + ((z - art.minZ) / (art.maxZ - art.minZ)) * field.height;
    const ux = field.width / (art.maxX - art.minX);
    const uz = field.height / (art.maxZ - art.minZ);
    const shapes = [`<rect x="${px(ground.edges.minX)}" y="${py(ground.edges.minZ)}" width="${(ground.edges.maxX - ground.edges.minX) * ux}" height="${(ground.edges.maxZ - ground.edges.minZ) * uz}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="12 8"/>`];
    for (const b of ground.blocks) {
      if (b.shape === "box") shapes.push(`<rect data-block="1" x="${px(b.minX)}" y="${py(b.minZ)}" width="${(b.maxX - b.minX) * ux}" height="${(b.maxZ - b.minZ) * uz}" fill="rgba(255,0,0,0.12)" stroke="#f00" stroke-width="4"/>`);
      else if (window.curves.isCurve(b)) shapes.push(`<path data-block="1" d="${window.curves.path(b, px, py)}" fill="rgba(255,0,0,0.12)" stroke="#f00" stroke-width="4"/>`);
      else shapes.push(`<ellipse data-block="1" cx="${px(b.x)}" cy="${py(b.z)}" rx="${b.rx * ux}" ry="${b.rz * uz}" fill="rgba(255,0,0,0.12)" stroke="#f00" stroke-width="4"/>`);
    }
    for (const gate of ground.gates) shapes.push(`<ellipse cx="${px(gate.x)}" cy="${py(gate.z)}" rx="${0.8 * ux}" ry="${0.8 * uz}" fill="none" stroke="#7a4fd6" stroke-width="5"/>`);
    const overlay = document.createElement("div");
    overlay.id = "layout-overlay";
    overlay.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
    overlay.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${window.innerWidth}" height="${window.innerHeight}">${shapes.join("")}</svg>`;
    document.body.appendChild(overlay);
    // Where each gate's label stands across the screen, against where the overlay put the gate: the gates on screen,
    // across and down (the game draws no label for one out of sight: The Forest 1's south gate is below the screen
    // when you arrive in the north-west, #945's CI).
    const onScreen = (gate) => px(gate.x) >= 0 && px(gate.x) <= window.innerWidth && py(gate.z) >= 0 && py(gate.z) <= window.innerHeight;
    const gates = ground.gates.filter(onScreen).map((gate) => {
      const label = document.querySelector(`[data-testid="plains-portal-${gate.to}"]`)?.getBoundingClientRect();
      return { to: gate.to, drawn: label ? label.left + label.width / 2 : null, traced: px(gate.x), unit: ux };
    });
    return { blocks: overlay.querySelectorAll("[data-block]").length, aspect: field.width / field.height, artAspect: (art.maxX - art.minX) / (art.maxZ - art.minZ), gates, round: ground.round };
  }, art);

/** Visits each of `maps` and holds its picture to its layout, then ends the process: 0 if every map passed. */
export const checkMapLayouts = async (maps) => {
  mkdirSync(OUT, { recursive: true });
  const email = person(MAP_LAYOUTS_PERSON).email;
  console.log(`signed in as ${email}`);

  const browser = await chromium.launch();
  const failures = [];
  const expect = async (page, what, ok) => {
    if (!(await ok)) {
      failures.push(what);
      await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
    }
  };

  try {
    const context = await browser.newContext({ ...PINNED, viewport: WHOLE_MAP, deviceScaleFactor: 1 });
    await context.addInitScript(`window.curves = (${curveShape})()`);
    await context.addInitScript(() => {
      window.plainsTrace = (_frame, ground) => {
        window.seenGround = ground;
      };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
    await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

    for (const { map, title, blocks } of maps) {
      await toGarden(page);
      await teleportTo(page, map, title);
      await page.waitForFunction((count) => window.seenGround?.blocks?.length === count, blocks);
      const art = isDark(map) ? "plains-dark-ground" : "plains-field-art";
      await waitForPicture(page, art);
      if (map === "forest1") await waitForPicture(page, "plains-canopy");
      await page.screenshot({ path: `${OUT}/plains-map-layouts-${map}.png` });
      const drawn = await drawOverlay(page, art);
      await expect(page, `${title}: the page traced its layout and the field picture is on screen`, drawn !== null);
      if (!drawn) continue;
      await page.screenshot({ path: `${OUT}/plains-map-layouts-${map}-overlay.png` });
      await expect(page, `${title} is on its own drawing (round ${drawn.round})`, drawn.round >= 1);
      await expect(page, `${title}: all ${blocks} blocks outlined (drew ${drawn.blocks})`, drawn.blocks === blocks);
      await expect(page, `${title}: the field picture covers the art box at the ground's tilt (${drawn.aspect.toFixed(3)} against ${(drawn.artAspect / TILT).toFixed(3)})`, Math.abs(drawn.aspect / (drawn.artAspect / TILT) - 1) < 0.01);
      await expect(page, `${title}: at least one gate is on screen to hold the overlay to`, drawn.gates.length > 0);
      for (const gate of drawn.gates) await expect(page, `${title}: the gate to ${gate.to} is drawn where the overlay puts it (${gate.drawn} against ${gate.traced.toFixed(0)} px)`, gate.drawn !== null && Math.abs(gate.drawn - gate.traced) < gate.unit * 0.5);
      await page.evaluate(() => document.getElementById("layout-overlay")?.remove());
    }
  } catch (error) {
    failures.push(failureLine(error));
    for (const [i, context] of browser.contexts().entries())
      for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-map-layouts-failed-${i + 1}.png` }).catch(() => {});
  } finally {
    await browser.close();
  }

  for (const failure of failures) console.log(`✘ ${failure}`);
  console.log(failures.length === 0 ? `Plains map layouts: ${maps.map((r) => r.title).join(" and ")} each traced their own drawing, with every block outlined over the painted field and every gate where the game draws it.` : `${failures.length} check(s) failed.`);
  process.exit(failures.length === 0 ? 0 : 1);
};
