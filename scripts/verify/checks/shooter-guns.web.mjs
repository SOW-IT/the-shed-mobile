#!/usr/bin/env node
// Shooter's new guns are won, not given. In practice runs that fly themselves
// (?start=, ?autoplay=, test builds only), the double's marked carrier and
// both mini bosses come at their scores, are shot down, drop a pickup, and
// only the pickup changes the gun. A boss warns before it fires and its HP
// bar goes down. Each attack has its own warning, drawn in its own shape. A
// practice run leaves the player's unfinished run alone. The mark and the pickup hold still with Reduce Motion on.
// Then a picture of each moment.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-shooter-guns";
// A boss takes a run that flies itself about 20 s to beat, and far longer on a runner that drops frames.
const TIMEOUT_MS = 120_000;
const VIEWPORT = { width: 390, height: 844 };

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

const withPage = async (label, options, steps) => {
  const page = await browser.newPage({ ...PINNED, viewport: VIEWPORT, ...options });
  page.setDefaultTimeout(TIMEOUT_MS);
  try {
    await steps(page);
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await page.close();
  }
};

const wins = (from, before, after, boss) =>
  withPage(`win-${after}`, {}, async (page) => {
    await page.goto(`${BASE}/games/shooter?start=${from}&autoplay=1000000`);
    await page.getByText(/to start/i).first().waitFor();
    // Everything the run shows from its first frame, in the order it comes.
    await page.evaluate(() => {
      window.shown = [];
      window.hp = [];
      const look = () => {
        for (const id of ["shooter-mark", "shooter-hp-gunship", "shooter-hp-tempest", "shooter-boss-tell", "shooter-pickup"]) {
          if (!window.shown.includes(id) && document.querySelector(`[data-testid="${id}"]`)) window.shown.push(id);
        }
        const gun = document.querySelector('[data-testid^="shooter-gun-"]')?.dataset.testid;
        if (gun && !window.shown.includes(gun)) window.shown.push(gun);
        const bar = document.querySelector('[data-testid^="shooter-hp-"]')?.firstElementChild;
        if (bar) window.hp.push(parseFloat(bar.style.width));
        requestAnimationFrame(look);
      };
      look();
    });
    await page.keyboard.press("ArrowLeft");
    await page.getByTestId(`shooter-gun-${after}`).waitFor({ state: "attached" });
    await page.screenshot({ path: `${OUT}/won-${after}.png` });
    const { shown, hp } = await page.evaluate(() => ({ shown: window.shown.filter((id) => id !== "shooter-gun-single"), hp: window.hp }));
    const guns = [`shooter-gun-${before}`].filter((id) => id !== "shooter-gun-single");
    const expected = [...guns, ...(boss ? [`shooter-hp-${boss}`, "shooter-boss-tell"] : ["shooter-mark"]), "shooter-pickup", `shooter-gun-${after}`];
    if (shown.join() !== expected.join()) failures.push(`${after}: the run showed ${shown.join(", ")}, not ${expected.join(", ")}`);
    if (boss && !(hp[0] > hp.at(-1) && hp.every((width, i) => i === 0 || width <= hp[i - 1]))) failures.push(`${after}: the boss's HP bar didn't go down (${hp[0]} to ${hp.at(-1)})`);
  });

const near = (a, b, by) => Math.abs(a - b) < by;
/** How each warning is drawn: five rays spread out, a bar across the top but for one gap, or two arms pointing opposite ways. */
const drawnAs = {
  fan: (bars) => bars.length === 5 && bars.every(({ turn }, i) => i === 0 || (turn - bars[i - 1].turn > 0.1 && turn - bars[i - 1].turn < 0.4)),
  wall: (bars, board) =>
    bars.length === 2 && bars.every(({ turn }) => turn === 0) && bars[0].left === 0 && near(bars[1].left + bars[1].width, board, 2) && near(bars[1].left - bars[0].width, 104, 2),
  spiral: (bars) => bars.length === 2 && near(Math.cos(bars[0].turn - bars[1].turn), -1, 0.01),
};

/** Each attack has a warning of its own shape, and only its own, with Reduce Motion on too. */
const warns = (kind) =>
  withPage(`warn-${kind}`, { reducedMotion: "reduce" }, async (page) => {
    await page.goto(`${BASE}/games/shooter?preview=warn-${kind}`);
    await page.getByTestId("shooter-boss-tell").waitFor({ state: "attached" });
    const shapes = await page.locator('[data-testid^="shooter-tell-"]').evaluateAll((all) => all.map((el) => el.dataset.testid));
    if (shapes.join() !== `shooter-tell-${kind}`) failures.push(`the ${kind} is warned of by ${shapes.join(", ") || "nothing"}`);
    // What's drawn in it: each bar's place and size on the board, and its turn in radians.
    const { board, bars } = await page.getByTestId(`shooter-tell-${kind}`).evaluate((shape) => ({
      board: shape.offsetWidth,
      bars: [...shape.children].map((bar) => {
        const { a, b } = new DOMMatrix(getComputedStyle(bar).transform);
        const { backgroundColor, opacity } = getComputedStyle(bar);
        const drawn = bar.offsetWidth > 0 && bar.offsetHeight > 0 && backgroundColor !== "rgba(0, 0, 0, 0)" && opacity !== "0";
        return { left: bar.offsetLeft, width: bar.offsetWidth, turn: Math.atan2(b, a), drawn };
      }),
    }));
    if (!drawnAs[kind](bars, board) || !bars.every((bar) => bar.drawn)) failures.push(`the ${kind}'s warning is drawn as ${JSON.stringify(bars)} on a board ${board} wide`);
  });

/** A run left unfinished stays as it was: a practice run or a still moment opens without it, and it carries on after. */
const leavesSavedRun = () =>
  withPage("saved-run", {}, async (page) => {
    const saved = () => page.evaluate(() => window.localStorage.getItem("games.kept.shooter"));
    const continues = page.getByRole("button", { name: "Continue", exact: true });
    await page.goto(`${BASE}/games/shooter`);
    await page.getByText(/to start/i).first().waitFor();
    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(() => window.localStorage.getItem("games.kept.shooter") !== null);
    await page.goto(`${BASE}/games/shooter?preview=gunship`);
    await page.getByTestId("shooter-hp-gunship").waitFor({ state: "attached" });
    const before = await saved();
    if (before === null) failures.push("a still moment lost the saved run");
    await page.goto(`${BASE}/games/shooter?start=3000&autoplay=1000000`);
    await page.getByText(/to start/i).first().waitFor();
    await page.keyboard.press("ArrowLeft");
    await page.getByTestId("shooter-mark").waitFor({ state: "attached" });
    if ((await continues.count()) > 0) failures.push("a practice run carried on the saved run");
    if ((await saved()) !== before) failures.push("a practice run changed the saved run");
    await page.goto(`${BASE}/games/shooter`);
    await continues.last().waitFor();
  });

/** The turn (b) and size (a) of a piece on a still board, from its transform. */
const pose = async (reducedMotion, preview, id) => {
  let matrix = null;
  await withPage(`pose-${preview}-${reducedMotion}`, { reducedMotion }, async (page) => {
    await page.goto(`${BASE}/games/shooter?preview=${preview}`);
    await page.getByTestId(id).waitFor({ state: "attached" });
    const css = await page.getByTestId(id).evaluate((el) => getComputedStyle(el).transform);
    matrix = css.match(/-?[\d.]+(e-?\d+)?/g).slice(0, 2).map(Number);
  });
  return matrix;
};

const holdsStill = async (preview, id) => {
  const [moving, still] = await Promise.all([pose("no-preference", preview, id), pose("reduce", preview, id)]);
  if (!moving || !still) return;
  if (still[0] !== 1 || still[1] !== 0) failures.push(`${id} still turns or swells with Reduce Motion on (${still})`);
  if (moving[0] === 1 && moving[1] === 0) failures.push(`${id} doesn't move with Reduce Motion off, so nothing was tested`);
};

const picture = (preview) =>
  withPage(`preview-${preview}`, {}, async (page) => {
    await page.goto(`${BASE}/games/shooter?preview=${preview}`);
    await page.getByTestId("shooter-plane").waitFor({ state: "attached" });
    // Each piece's picture has come once its plain shape has gone.
    await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="shooter-plane"], [data-testid="shooter-enemy"], [data-testid="shooter-pickup"]')].every((piece) => [...piece.querySelectorAll("*")].every((el) => getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)")));
    await page.screenshot({ path: `${OUT}/${preview}.png` });
  });

await Promise.all([wins(3000, "single", "double", null), wins(17500, "diagonal", "triple", "gunship"), wins(25000, "triple", "spray", "tempest")]);
await holdsStill("carrier", "shooter-mark");
await holdsStill("pickup", "shooter-pickup");
await Promise.all([...["fan", "wall", "spiral"].map(warns), leavesSavedRun()]);
const PREVIEWS = ["carrier", "pickup", "single", "double", "diagonal", "triple", "spray", "gunship", "tempest", "warn-fan", "warn-wall", "warn-spiral"];
for (let i = 0; i < PREVIEWS.length; i += 3) await Promise.all(PREVIEWS.slice(i, i + 3).map(picture));

await browser.close();
if (failures.length > 0) {
  for (const failure of failures) console.error(`✘ ${failure}`);
  process.exit(1);
}
console.log("shooter-guns: the double, triple and spray are each won from what brings them, and the mark and pickup keep to Reduce Motion");
