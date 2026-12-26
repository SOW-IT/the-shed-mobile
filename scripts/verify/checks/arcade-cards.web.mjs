#!/usr/bin/env node
// The arcade's game cards: each game's logo hangs off its card's top left
// corner like a badge, unclipped on the top row and the left column; the
// title and your best share the first line; under the title, who's playing
// (the seed has nobody in most games, one in Swoop, two in Mystic Man and
// five in Hop). Cards in a row keep one height. At iPhone SE and Pro Max
// widths, light and dark. Seeded test names only.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-arcade-cards";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;

const SIZES = [
  { name: "se", viewport: { width: 375, height: 667 } },
  { name: "pro-max", viewport: { width: 440, height: 956 } },
];
const SCHEMES = ["light", "dark"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    const where = `${size.name} ${scheme}`;
    const context = await browser.newContext({ ...PINNED, viewport: size.viewport, colorScheme: scheme });
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    await page.addInitScript(() => {
      const heights = (window.__cardHeights = {});
      const sample = () => {
        for (const card of document.querySelectorAll('[data-testid^="games-open-"]')) {
          if (card.tagName === "BUTTON" || card.getAttribute("role") === "button") {
            const seen = (heights[card.dataset.testid] ??= []);
            if (card.offsetHeight > 0 && seen.at(-1) !== card.offsetHeight) seen.push(card.offsetHeight);
          }
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const resized = () =>
      page.evaluate(async () => {
        for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame);
        return Object.entries(window.__cardHeights)
          .filter(([, seen]) => seen.length > 1)
          .map(([card, seen]) => `${card} ${seen.join(" to ")}`);
      });
    const id = (testId) => page.getByTestId(testId).first();
    const box = (testId) => id(testId).boundingBox();
    const text = (testId) => id(testId).textContent({ timeout: 10_000 }).then((t) => t ?? "", () => "");
    const expect = async (what, ok) => {
      if (!(await ok)) {
        failures.push(`${where}: ${what}`);
        await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
      }
    };
    try {
      await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
      await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
      await page.goto(`${BASE}/world?sheet=arcade`);
      await id("world-arcade").waitFor();
      await id("games-playing-hop").waitFor({ timeout: 30_000 }).catch(() => {});
      await id("games-playing-runner").waitFor({ timeout: 10_000 }).catch(() => {});
      // The panel grows in; measure once it's still.
      await page.waitForFunction(() => {
        const panel = document.querySelector('[data-testid="world-arcade"]');
        const style = panel && getComputedStyle(panel);
        return style !== null && style.opacity === "1" && (style.transform === "none" || style.transform === "matrix(1, 0, 0, 1, 0, 0)");
      }, null, { timeout: 10_000 }).catch(() => {});
      await page.screenshot({ path: `${OUT}/arcade-cards-${size.name}-${scheme}.png` });

      // Who's playing, in words, newest name first.
      await expect("five in Hop: one name and the count of the rest", text("games-playing-hop-line").then((t) => / and 4 others( are playing)?$| \+4$/.test(t)));
      await expect("two in Mystic Man: both names, or one and a count", text("games-playing-runner-line").then((t) => / and | \+1$/.test(t)));
      await expect("one in Swoop: their name", text("games-playing-glider-line").then((t) => t.length > 0 && !/ and | \+/.test(t)));
      // The sentence is shortened to fit; a name is never cut off with an ellipsis.
      for (const game of ["hop", "runner", "glider"]) {
        const cut = await page.evaluate((testId) => {
          const el = document.querySelector(`[data-testid="${testId}"]`);
          return el ? el.scrollWidth > el.clientWidth + 1 : true;
        }, `games-playing-${game}-line`);
        await expect(`${game}: who's playing fits its card without an ellipsis`, !cut);
      }
      await expect("nobody in Flap: no playing row", page.getByTestId("games-playing-flappy").count().then((n) => n === 0));
      // The card still says the whole sentence aloud.
      await expect("Hop's card says who's playing in its label", id("games-open-hop").getAttribute("aria-label").then((t) => /others are playing/.test(t ?? "")));

      // The badge hangs off the corner, inside the panel (not clipped).
      const panel = await box("world-arcade");
      for (const game of ["shooter", "runner", "flappy", "snakes"]) {
        const card = await box(`games-open-${game}`);
        const badge = await box(`games-open-${game}-badge`);
        await expect(`${game}: the logo hangs off the card's top left corner`, card && badge && badge.x < card.x && badge.y < card.y && badge.x + badge.width > card.x && badge.y + badge.height > card.y);
        await expect(`${game}: the logo is inside the panel, not clipped`, panel && badge && badge.x >= panel.x && badge.y >= panel.y);
      }
      // The first row's badges are inside the games' scroll view too: no
      // ancestor that clips its overflow cuts into the badge. (The badge lets
      // taps through to its card, so elementFromPoint can't find it.)
      const clipped = await page.evaluate(() => {
        const badge = document.querySelector('[data-testid="games-open-shooter-badge"]');
        if (!badge) return "no badge";
        const b = badge.getBoundingClientRect();
        for (let el = badge.parentElement; el && el !== document.body; el = el.parentElement) {
          const style = getComputedStyle(el);
          if (style.overflowX === "visible" && style.overflowY === "visible") continue;
          const r = el.getBoundingClientRect();
          if (b.left < r.left - 0.5 || b.top < r.top - 0.5 || b.right > r.right + 0.5 || b.bottom > r.bottom + 0.5) return el.getAttribute("data-testid") ?? el.tagName;
        }
        return null;
      });
      await expect(`the top row's logo is drawn, not cut off by the scroll view${clipped ? ` (cut by ${clipped})` : ""}`, clipped === null);

      // Title and best on one line; the place under the best.
      const title = await box("games-open-runner-title");
      const best = await box("games-open-runner-best");
      const place = await box("games-open-runner-place");
      await expect("the title and your best are on the same line", title && best && Math.abs(title.y - best.y) < 8 && best.x > title.x);
      await expect("your place is under your best, at the right", best && place && place.y > best.y && Math.abs(place.x + place.width - (best.x + best.width)) < 2);

      // A quiet card beside a busy one keeps its height.
      const [shooter, runner] = [await box("games-open-shooter"), await box("games-open-runner")];
      await expect("cards in a row are the same height", shooter && runner && Math.abs(shooter.height - runner.height) < 1);
      const [hop, dashCard] = [await box("games-open-hop"), await box("games-open-chase")];
      await expect("Dash, quiet, is as tall as Hop beside it with five playing", hop && dashCard && Math.abs(hop.height - dashCard.height) < 1);
      // A long title wraps rather than pushing the score out of its card.
      const dash = await box("games-open-chase");
      const dashTitle = await box("games-open-chase-title");
      await expect("Dash's title stays inside its card", dash && dashTitle && dashTitle.x + dashTitle.width <= dash.x + dash.width);
      await expect("no sideways scroll", page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      const jumpedInArcade = await resized();
      await expect(`the arcade's cards keep their height while it loads (${jumpedInArcade.join(", ")})`, jumpedInArcade.length === 0);

      await page.goto(`${BASE}/games`);
      await id("games-playing-hop").waitFor();
      await id("games-open-runner-place").waitFor();
      await id("games-open-garden").getByText(/online now$|^Nobody online/).waitFor();
      await page.screenshot({ path: `${OUT}/games-list-${size.name}-${scheme}.png` });
      const measured = await page.evaluate(() => Object.keys(window.__cardHeights).length);
      await expect("the Games list's cards were measured", measured > 5);
      const jumpedInList = await resized();
      await expect(`the Games list's cards keep their height while it loads (${jumpedInList.join(", ")})`, jumpedInList.length === 0);

      await context.clearCookies();
      await page.evaluate(() => localStorage.clear());
      await page.goto(`${BASE}/games`);
      await id("games-open-hop").waitFor();
      await id("guest-sign-in").waitFor();
      const jumpedSignedOut = await resized();
      await expect(`signed out, the cards keep their height too (${jumpedSignedOut.join(", ")})`, jumpedSignedOut.length === 0);
    } catch (error) {
      failures.push(`${where}: ${failureLine(error)}`);
      await page.screenshot({ path: `${OUT}/failed-error-${size.name}-${scheme}.png` }).catch(() => {});
    } finally {
      await context.close();
    }
  }
}
await browser.close();

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "The arcade's cards: logo badges off their corners, unclipped; title and best on one line; who's playing under the title for one, two and five; even rows; SE and Pro Max, light and dark."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
