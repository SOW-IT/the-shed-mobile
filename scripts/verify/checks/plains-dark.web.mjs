#!/usr/bin/env node
// The Caverns' dark (docs/plains/plans/caverns.md, "How the dark is drawn") on its test map, /e2e-plains-dark: unlit
// ground is dim and lit ground isn't, two lights join without either cutting into the other, monsters in the dark are
// faint with bright eyes, a move's red mark is never dimmed, "Bright cave light" lifts the dark and is kept, the
// battery saver drops the soft edges, standing still writes nothing and walking moves your light with two styles.
// The scenes are scripted, so nothing here depends on a room.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-dark";
const TIMEOUT_MS = 60_000;
const FIRST_LOAD_MS = 180_000;
const SMALL_PHONE = { width: 667, height: 375 };
const COUNTED_FRAMES = 60;
// A carried light moves its window and, the other way, the picture in it.
const WRITES_TO_WALK = 2;
const PATCH_PX = 6;
const NO_DARKER = 6;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};

const open = async (query, options = {}) => {
  const context = await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2, reducedMotion: "no-preference", ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await show(page, query);
  return page;
};
const show = async (page, query) => {
  await page.goto(`${BASE}/e2e-plains-dark?${query}`, { timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-me").waitFor({ state: "attached", timeout: FIRST_LOAD_MS });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="plains-world"] img')].every((image) => image.complete && image.naturalWidth > 0));
};

const count = (page, id) => page.getByTestId(id).count();
/** How strongly a view is drawn: its own opacity and that of everything it is in. */
const strengths = (page, id) =>
  page.evaluate((testId) => {
    const strength = (node) => (node ? Number(getComputedStyle(node).opacity) * strength(node.parentElement) : 1);
    return [...document.querySelectorAll(`[data-testid="${testId}"]`)].map(strength);
  }, id);
const groundStrength = (page) => page.evaluate(() => Number(getComputedStyle(document.querySelector('[data-testid="plains-dark-ground"]')).opacity));
const middleOf = async (page, id, n = 0) => {
  const box = await page.evaluate(([testId, at]) => {
    const { left, top, width, height } = document.querySelectorAll(`[data-testid="${testId}"]`)[at].getBoundingClientRect();
    return { left, top, width, height };
  }, [id, n]);
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, width: box.width };
};
/** How bright the ground is at a spot, 0 to 255, with everything that stands on it hidden. */
const groundAt = async (page, spots) => {
  const hidden = await page.addStyleTag({ content: '[data-testid="plains-world"] > *:not([data-testid="plains-dark"]) { visibility: hidden !important; }' });
  const shot = (await page.screenshot({ scale: "css" })).toString("base64");
  await hidden.evaluate((style) => style.remove());
  return page.evaluate(
    async ([data, at, size]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const draw = canvas.getContext("2d");
      draw.drawImage(image, 0, 0);
      return at.map(({ x, y }) => {
        const { data: pixels } = draw.getImageData(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
        let sum = 0;
        for (let n = 0; n < pixels.length; n += 4) sum += (pixels[n] + pixels[n + 1] + pixels[n + 2]) / 3;
        return sum / (pixels.length / 4);
      });
    },
    [shot, spots, PATCH_PX]
  );
};
/** The most any point of the ground is darker with the lights on than off: a light must never draw its dark rim over the ground. */
const mostDarkened = async (page) => {
  const hidden = await page.addStyleTag({ content: '[data-testid="plains-world"] > *:not([data-testid="plains-dark"]) { visibility: hidden !important; }' });
  const on = (await page.screenshot({ scale: "css" })).toString("base64");
  const off = await page.addStyleTag({ content: '[data-testid^="plains-light-"] { visibility: hidden !important; }' });
  const without = (await page.screenshot({ scale: "css" })).toString("base64");
  for (const style of [hidden, off]) await style.evaluate((node) => node.remove());
  return page.evaluate(async (shots) => {
    const [lit, dark] = await Promise.all(
      shots.map(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const draw = canvas.getContext("2d");
        draw.drawImage(image, 0, 0);
        return draw.getImageData(0, 0, image.width, image.height).data;
      })
    );
    let most = 0;
    for (let n = 0; n < lit.length; n++) most = Math.max(most, dark[n] - lit[n]);
    return most;
  }, [on, without]);
};
/** The lights drawn at full strength: each crystal's window is there lit or not, at no strength while it isn't. */
const litLights = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid^="plains-light-"]')].filter((light) => Number(getComputedStyle(light).opacity) > 0.99).map((light) => light.getAttribute("data-testid")));
const writesAFrame = (page) =>
  page.evaluate(
    (frames) =>
      new Promise((done) => {
        const writes = {};
        const watcher = new MutationObserver((changes) => {
          for (const change of changes) {
            const owner = change.target.closest("[data-testid]")?.getAttribute("data-testid") ?? "(none)";
            writes[owner] = (writes[owner] ?? 0) + 1;
          }
        });
        watcher.observe(document.querySelector('[data-testid="plains-world"]'), { attributes: true, attributeFilter: ["style"], subtree: true });
        let seen = 0;
        const tick = () => {
          if (seen++ < frames) return requestAnimationFrame(tick);
          watcher.disconnect();
          done(Object.fromEntries(Object.entries(writes).map(([owner, total]) => [owner, total / frames])));
        };
        requestAnimationFrame(tick);
      }),
    COUNTED_FRAMES
  );

try {
  const page = await open("scene=alone&light=normal");
  const shadows = await strengths(page, "plains-monster-shadow");
  expect("all five monsters cast shadows", shadows.length === 5 && shadows.every((opacity) => opacity > 0));
  await page.screenshot({ path: `${OUT}/1-alone.png` });
  expect("alone, one light is carried", (await count(page, "plains-light-carried")) === 1);
  expect("unlit ground is drawn at 30%", (await groundStrength(page)) === 0.3);
  const me = await middleOf(page, "plains-light-carried");
  const inLight = { x: me.x - me.width * 0.2, y: me.y };
  const inDark = { x: me.x - me.width * 0.62, y: me.y };
  const [lit, unlit] = await groundAt(page, [inLight, inDark]);
  expect(`lit ground is at least twice as bright as unlit ground (${lit.toFixed(0)} and ${unlit.toFixed(0)})`, lit > 2 * unlit);
  expect("unlit ground isn't black", unlit > 20);
  const aloneDarkened = await mostDarkened(page);
  expect(`your light darkens no part of the ground (${aloneDarkened})`, aloneDarkened <= NO_DARKER);
  const eyes = await strengths(page, "plains-dark-eyes");
  expect(`four monsters' eyes shine in the dark and the lit one's don't (${eyes.join(", ")})`, eyes.filter((s) => s === 1).length === 4 && eyes.filter((s) => s === 0).length === 1);
  expect("the red mark of a move in the dark is at full strength", (await strengths(page, "plains-stomp-telegraph")).join() === "1");
  const still = await writesAFrame(page);
  delete still["plains-stomp-telegraph"];
  expect(`standing still writes no styles (${JSON.stringify(still)})`, Object.keys(still).length === 0);

  // The same spot, between you and where the friend stands, before they come and with them there.
  const friendsPage = await open("scene=friends");
  await friendsPage.screenshot({ path: `${OUT}/2-friends.png` });
  expect("with a friend, two lights are carried", (await count(friendsPage, "plains-light-carried")) === 2);
  const friend = await middleOf(friendsPage, "plains-light-carried", 1);
  const mine = await middleOf(friendsPage, "plains-light-carried", 0);
  const between = [0.3, 0.4, 0.5, 0.6, 0.7].map((share) => ({ x: mine.x + (friend.x - mine.x) * share, y: mine.y + (friend.y - mine.y) * share }));
  const together = await groundAt(friendsPage, between);
  const alone = async (n) => {
    const hide = await friendsPage.addStyleTag({ content: `[data-testid="plains-light-carried"][data-hide="1"] { visibility: hidden !important; }` });
    await friendsPage.evaluate((at) => document.querySelectorAll('[data-testid="plains-light-carried"]').forEach((light, i) => light.setAttribute("data-hide", i === at ? "0" : "1")), n);
    const shades = await groundAt(friendsPage, between);
    await hide.evaluate((style) => style.remove());
    return shades;
  };
  const [byMe, byFriend] = [await alone(0), await alone(1)];
  expect(
    `where two lights meet the ground is as bright as the brighter one makes it (${together.map((n) => n.toFixed(0)).join(" ")}; yours ${byMe.map((n) => n.toFixed(0)).join(" ")}; theirs ${byFriend.map((n) => n.toFixed(0)).join(" ")})`,
    together.every((shade, n) => Math.abs(shade - Math.max(byMe[n], byFriend[n])) < 4)
  );

  await show(page, "scene=crystal");
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-testid="plains-light-a"]')).opacity === "1");
  await page.screenshot({ path: `${OUT}/3-crystal.png` });
  const litDarkened = await mostDarkened(page);
  expect(`a crystal's light and yours darken no part of the ground (${litDarkened})`, litDarkened <= NO_DARKER);
  expect("one crystal is lit and four aren't", (await count(page, "plains-crystal-lit")) === 1 && (await count(page, "plains-crystal")) === 4);

  await show(page, "scene=settings");
  await page.getByTestId("plains-setting-cave-light").evaluate((toggle) => toggle.click());
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-testid="plains-dark-ground"]')).opacity) === 0.6);
  await page.screenshot({ path: `${OUT}/4-settings.png` });
  await show(page, "scene=crystal");
  const kept = await page
    .waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-testid="plains-dark-ground"]')).opacity) === 0.6, null, { timeout: 10_000 })
    .then(() => true, () => false);
  expect("Bright cave light is kept after a reload", kept);
  await page.screenshot({ path: `${OUT}/5-bright.png` });

  const walking = await open("scene=six&walk=1");
  const writes = await writesAFrame(walking);
  await walking.screenshot({ path: `${OUT}/6-walking-six-lights.png` });
  const moved = writes["plains-light-carried"] ?? 0;
  expect(`walking moves your light with ${WRITES_TO_WALK} styles a frame (${moved.toFixed(2)})`, moved > 0 && moved <= WRITES_TO_WALK * 1.05);
  const walkingLit = await litLights(walking);
  expect(`all five crystals and your light are lit while you walk (${walkingLit.join(", ")})`, walkingLit.length === 6);
  expect("lit crystals cost nothing while you walk", !Object.keys(writes).some((owner) => /^plains-light-[a-e]$/.test(owner)));

  const saver = await open("scene=crystal", { reducedMotion: "reduce" });
  await saver.screenshot({ path: `${OUT}/7-battery-saver.png` });
  const saverLit = await litLights(saver);
  expect(`with the battery saver, your light and the one lit crystal's are drawn (${saverLit.join(", ")})`, saverLit.sort().join() === "plains-light-a,plains-light-carried");
  expect("the battery saver's lights have no soft edge", await saver.evaluate(() => [...document.querySelectorAll('[data-testid^="plains-light-"]')].every((light) => light.querySelectorAll("img").length === 1 && getComputedStyle(light).mixBlendMode === "normal")));

  const day = await open("scene=six&unlit=1");
  await day.screenshot({ path: `${OUT}/8-not-dark.png` });
  expect("a map that isn't dark has no dark, lights or eyes", (await count(day, "plains-dark")) + (await count(day, "plains-light-carried")) + (await count(day, "plains-dark-eyes")) === 0);
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

if (failures.length > 0) {
  for (const failure of failures) console.log(`FAIL ${failure}`);
  process.exit(1);
}
console.log("PASS the dark, its lights, the setting and the battery saver");
