#!/usr/bin/env node
// Quarti at the Café tables, offline, on the 3D board. Screenshots each
// seeded board at iPhone SE and Pro Max sizes and measures its squares and
// tray, and that both players' pieces are on show. Then moves the board and plays on it, by touch: a first tap shows
// the piece and a second places it, a drag turns and tilts the board and a
// pinch zooms it without placing anything, taps still find their squares
// afterwards (one with a tall piece in front), and the board goes back to
// normal. Then by mouse: the wheel zooms without scrolling the page, an
// arrow turns the board, and a round against Bot: a chosen piece can be
// changed, and Bot's pieces, a taken square and a used piece are ignored.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { pauseClock } from "../../lib/pageClock.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-cafe-alike";
const seedFile = arg("seed");
const seed = seedFile ? JSON.parse(readFileSync(seedFile, "utf8")) : null;
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const SIZES = [
  ["se", { width: 320, height: 568 }],
  ["se3", { width: 375, height: 667 }],
  ["promax", { width: 430, height: 932 }],
];
const PREVIEWS = ["alike", "alike-end", "alike-draw"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

const run = async (page, work) => {
  const id = (testId) => page.getByTestId(testId).first();
  const shows = (locator, timeout = 10_000) => locator.waitFor({ timeout }).then(() => true, () => false);
  const expect = async (what, ok) => {
    if (!(await ok)) {
      failures.push(what);
      await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
    }
  };
  const text = async (testId) => (await id(testId).textContent())?.trim() ?? "";
  const says = (testId, words, timeout = 10_000) => shows(page.getByTestId(testId).getByText(words, { exact: true }), timeout);
  const label = async (testId) => (await id(testId).getAttribute("aria-label")) ?? "";
  const labelled = (testId, words) =>
    page.waitForFunction(([name, part]) => document.querySelector(`[data-testid="${name}"]`)?.getAttribute("aria-label")?.includes(part), [testId, words], { timeout: 10_000 }).then(() => true, () => false);
  // The board's own touch handling sits over its squares, so tap where they are.
  const centre = async (testId) => {
    await id(testId).scrollIntoViewIfNeeded();
    const box = await id(testId).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const tap = async (testId) => {
    const { x, y } = await centre(testId);
    await page.mouse.click(x, y);
  };
  const open = async (preview) => {
    await page.goto(`${BASE}/games/cafe?preview=${preview}`);
    await id("cafe-board-alike").waitFor({ timeout: 30_000 });
  };
  // The piece shown on a square is drawn from a point with no size, which counts as hidden.
  const aiming = () => page.getByTestId("cafe-alike-table-preview").first().waitFor({ state: "attached", timeout: 3_000 }).then(() => true, () => false);
  // Resolves once the board has stopped turning: a piece on it keeps its place for a few frames.
  const atRest = () =>
    page.evaluate(
      () =>
        new Promise((done) => {
          let last = "";
          let same = 0;
          const tick = () => {
            const now = [...document.querySelectorAll('[data-testid^="table3d-piece-"]')].map((piece) => Object.values(piece.getBoundingClientRect().toJSON()).join()).join(";");
            same = now === last ? same + 1 : 0;
            last = now;
            if (same >= 8) done();
            else requestAnimationFrame(tick);
          };
          tick();
        })
    );
  const down = () => page.locator('[data-testid^="table3d-piece-"]').count();
  await work({ aiming, atRest, id, shows, expect, text, says, label, labelled, centre, tap, open, down });
};
const square = (n) => `cafe-alike-table-square-${n}`;

const signIn = async (page) => {
  if (!seed) return;
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
};

try {
  for (const [name, viewport] of SIZES) {
    const page = await browser.newPage({ ...PINNED, viewport, reducedMotion: "reduce" });
    page.setDefaultTimeout(TIMEOUT_MS);
    await signIn(page);
    await run(page, async ({ id, expect, says, text, label, open, down }) => {
      for (const preview of PREVIEWS) {
        await open(preview);
        const ended = preview === "alike-end" || preview === "alike-draw";
        const standing = { alike: 6, "alike-end": 11, "alike-draw": 16 }[preview];
        await expect(`${name} ${preview}: ${standing} pieces stand on the board`, Promise.resolve((await down()) === standing));
        if (preview === "alike") {
          await expect(`${name} ${preview}: it says to choose one of yours, and which colour they are`, says("cafe-alike-words", "Choose one of your light pieces"));
          await expect(`${name} ${preview}: your plate shows a light piece and theirs a dark one`, Promise.resolve((await page.getByTestId("cafe-local-plate-a").getByTestId("cafe-token-light").count()) === 1 && (await page.getByTestId("cafe-local-plate-b").getByTestId("cafe-token-dark").count()) === 1));
          await expect(`${name} ${preview}: the tray has only your colour`, Promise.resolve((await page.locator('[data-testid^="cafe-alike-piece-"][aria-label*="light"]').count()) === 8 && (await page.locator('[data-testid^="cafe-alike-piece-"]').count()) === 8));
          await expect(`${name} ${preview}: the five they have left are on show`, Promise.resolve((await page.locator('[data-testid^="cafe-alike-theirs-"]').count()) === 5));
        }
        if (preview === "alike-end") {
          await expect(`${name} ${preview}: it says which traits won`, says("cafe-alike-words", "All four are tall and hollow."));
          await expect(`${name} ${preview}: the winning line is marked`, Promise.resolve((await label(square(10))).endsWith("in the winning line") && !(await label(square(1))).includes("winning")));
          await expect(`${name} ${preview}: the end card shows`, Promise.resolve((await text("cafe-local-result")).includes("Player 1 wins")));
        }
        if (preview === "alike-draw") await expect(`${name} ${preview}: a draw`, Promise.resolve((await text("cafe-local-result")).includes("Draw")));
        const box = await id("cafe-alike-table").boundingBox();
        await expect(`${name} ${preview}: the board fits the width`, Promise.resolve(box !== null && box.x >= 0 && box.x + box.width <= viewport.width));
        for (const target of ended ? [square(0)] : [square(0), "cafe-alike-piece-1", "cafe-alike-turn-left"]) {
          const size = await id(target).boundingBox();
          await expect(`${name} ${preview}: ${target} is at least 44pt each way`, Promise.resolve(size !== null && size.width >= 44 && size.height >= 44));
        }
        await page.screenshot({ path: `${OUT}/${name}-${preview}.png`, fullPage: true });
        if (name !== "promax" && !ended) {
          await id("cafe-alike-strip").scrollIntoViewIfNeeded();
          const [board, strip] = [await id("cafe-alike-table").boundingBox(), await id("cafe-alike-strip").boundingBox()];
          await expect(`${name} ${preview}: the board and both players' pieces are on screen together`, Promise.resolve(board.y >= -1 && strip.y + strip.height <= viewport.height + 1));
          await page.screenshot({ path: `${OUT}/${name}-${preview}-tray.png` });
        }
      }
    });
    await page.close();
  }

  const phone = await (await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "no-preference" })).newPage();
  phone.setDefaultTimeout(TIMEOUT_MS);
  // A touch browser on a Mac looks like an iPad, which the web page sends on to the app once a session (src/app/+html.tsx).
  await phone.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  await signIn(phone);
  const touches = await phone.context().newCDPSession(phone);
  // Fingers, as a phone sends them: each step is where every finger on the glass is.
  const touch = async (...steps) => {
    const send = (type, points) => touches.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(({ x, y }, id) => ({ x, y, id })) });
    await send("touchStart", steps[0]);
    for (const step of steps.slice(1)) await send("touchMove", step);
    await send("touchEnd", []);
  };
  await run(phone, async ({ aiming, atRest, id, shows, expect, says, label, labelled, centre, open, down }) => {
    const choose = async (piece) => {
      await touch([await centre(`cafe-alike-piece-${piece}`)]);
      await expect(`choose: piece ${piece} is marked as chosen`, shows(id(`cafe-alike-chosen-${piece}`)));
    };
    const press = async (n) => touch([await centre(square(n))]);
    const glide = (from, dx, dy) => touch(...Array.from({ length: 11 }, (_, i) => [{ x: from.x + (dx * i) / 10, y: from.y + (dy * i) / 10 }]));
    const previewing = async () => (await phone.getByTestId("cafe-alike-table-preview").count()) > 0;
    // The squares a screen reader finds move when the board comes to rest: wait for one to leave where it was.
    const leaves = (n, from) =>
      phone.waitForFunction(
        ([name, x, y]) => {
          const box = document.querySelector(`[data-testid="${name}"]`)?.getBoundingClientRect();
          return box !== undefined && Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y) > 12;
        },
        [square(n), from.x, from.y],
        { timeout: 5_000 }
      ).then(() => true, () => false);

    // Tap: shown on the square first, moved by a tap on another, placed by a second tap on the same one.
    await open("alike-last");
    await press(1);
    await expect("tap: nothing shows on a square before a piece is chosen", Promise.resolve(!(await previewing())));
    await choose(11);
    await expect("tap: once one is, it says what to do", says("cafe-alike-words", "Tap a square to place it"));
    await press(1);
    await expect("tap: a first tap shows the piece", aiming());
    await expect("tap: and says what to do next", says("cafe-alike-words", "Tap again to place it"));
    await expect("tap: without placing it", Promise.resolve((await label(square(1))).endsWith("empty")));
    await phone.screenshot({ path: `${OUT}/play-preview.png` });
    await press(5);
    await expect("tap: a tap elsewhere moves it there", Promise.resolve((await label(square(5))).endsWith("empty") && (await previewing())));
    await press(5);
    await expect("tap: a second tap places it and wins", says("cafe-alike-words", "All four are tall and hollow."));
    await expect("tap: not on the first square", Promise.resolve((await label(square(1))).endsWith("empty")));
    await expect("tap: the end card shows", shows(id("cafe-local-result")));
    await phone.screenshot({ path: `${OUT}/play-won.png` });

    // Square 6 is empty, and the tall piece on square 10 stands in front of it: tap that piece's top.
    await open("alike");
    await expect("behind: the square behind the tall piece is empty", Promise.resolve((await label(square(6))).endsWith("empty") && (await label(square(10))).includes("Tall")));
    await choose(9);
    const tall = await centre(square(10));
    const behind = await centre(square(6));
    for (let tap = 0; tap < 2; tap++) await touch([{ x: tall.x, y: behind.y + 8 }]);
    await expect("behind: taps on the tall piece's top go to the empty square behind it", labelled(square(6), "piece"));

    // Drag: the board turns and tilts, and nothing is placed, even with a piece showing.
    await open("alike");
    const standing = await down();
    await choose(11);
    await press(0);
    await expect("drag: the piece shows first", aiming());
    const before = await centre(square(0));
    const middle = await centre(square(9));
    await glide(middle, 110, 50);
    await expect("drag: it turns the board", leaves(0, before));
    await expect("drag: and places nothing", Promise.resolve((await down()) === standing && (await label(square(0))).endsWith("empty")));
    await expect("drag: the board can be put back", shows(id("cafe-alike-table-reset")));
    await phone.screenshot({ path: `${OUT}/dragged.png` });

    // Pinch: it zooms about the fingers, places nothing, and a tap still finds its square.
    const turned = await centre(square(0));
    const spread = (apart) => [{ x: middle.x - apart, y: middle.y - apart / 3 }, { x: middle.x + apart, y: middle.y + apart / 3 }];
    await touch(...[20, 24, 28, 32, 36].map(spread));
    await expect("pinch: it zooms", leaves(0, turned));
    await expect("pinch: and places nothing", Promise.resolve((await down()) === standing));
    await phone.screenshot({ path: `${OUT}/zoomed.png` });
    // The clock is held before the piece lands, so Bot can't reply (BOT_THINK_MS) before its board is looked at. Frames
    // are the clock's too: taps need some between them. Only from here on, as real taps lose out to a running fake clock.
    await phone.clock.install();
    await pauseClock(phone, 100);
    await press(5);
    await phone.clock.runFor(100);
    await press(5);
    await phone.clock.runFor(100);
    await expect("pinch: two taps place the piece on their own square, turned, tilted and zoomed", labelled(square(5), "piece"));
    await expect("pinch: and on no other", Promise.resolve((await down()) === standing + 1 && (await label(square(0))).endsWith("empty")));
    await phone.screenshot({ path: `${OUT}/zoomed-placed.png` });
    await phone.clock.resume();
    const zoomed = await centre(square(0));
    await id("cafe-alike-table-reset").click();
    await expect("reset: the board goes back", leaves(0, zoomed));
    await expect("reset: and the button goes", id("cafe-alike-table-reset").waitFor({ state: "detached", timeout: 5_000 }).then(() => true, () => false));
    await atRest();
    await phone.screenshot({ path: `${OUT}/put-back.png` });
  });
  await phone.close();

  const page = await browser.newPage({ ...PINNED, viewport: { width: 390, height: 700 }, reducedMotion: "no-preference" });
  page.setDefaultTimeout(TIMEOUT_MS);
  await signIn(page);
  await run(page, async ({ aiming, atRest, id, shows, expect, says, label, labelled, centre, tap, open, down }) => {
    const reaches = (n, test, at) =>
      page.waitForFunction(
        ([name, kind, x, y]) => {
          const box = document.querySelector(`[data-testid="${name}"]`)?.getBoundingClientRect();
          if (!box) return false;
          const [dx, dy] = [box.x + box.width / 2 - x, box.y + box.height / 2 - y];
          return kind === "front" ? dy > 100 && Math.abs(dx) < 100 : Math.hypot(dx, dy) > 12;
        },
        [square(n), test, at.x, at.y],
        { timeout: 5_000 }
      ).then(() => true, () => false);

    // The wheel zooms about the pointer, and the page under it stays where it is.
    await open("alike");
    const first = await centre(square(0));
    const under = await centre(square(10));
    const tops = () => page.evaluate(() => [...document.querySelectorAll("*")].reduce((sum, node) => sum + node.scrollTop, window.scrollY));
    const top = await tops();
    await page.mouse.move(under.x, under.y);
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -120);
    await expect("wheel: it zooms the board", reaches(0, "away", first));
    await expect("wheel: without scrolling the page", Promise.resolve((await tops()) === top));
    const held = await centre(square(10));
    await expect("wheel: the square under the pointer stays there", Promise.resolve(Math.hypot(held.x - under.x, held.y - under.y) < 4));

    // A quarter turn by the arrow: the back left square comes round to the front left, and a click there still plays it.
    await open("alike");
    const back = await centre(square(0));
    await id("cafe-alike-turn-left").click();
    await expect("turn: the back left square comes round to the front", reaches(0, "front", back));
    await atRest();
    await tap("cafe-alike-piece-11");
    const at = await centre(square(0));
    await page.mouse.move(at.x, at.y);
    await expect("turn: a mouse resting on a square shows the piece", aiming());
    await page.screenshot({ path: `${OUT}/turned.png` });
    await tap(square(0));
    await expect("turn: one click there plays it", labelled(square(0), "piece"));

    // Against Bot.
    await page.clock.install();
    await page.goto(`${BASE}/games/cafe`);
    await id("cafe-local-picker-card").waitFor();
    await id("cafe-local-vs-bot").click();
    await id("cafe-local-alike").click();
    const yours = "Choose one of your light pieces";
    await expect("bot: you choose one of yours first", says("cafe-alike-words", yours));
    await tap(square(5));
    await expect("bot: nothing is chosen yet, so the board ignores a tap", Promise.resolve((await down()) === 0));
    await tap("cafe-alike-theirs-8");
    await expect("bot: Bot's pieces can't be chosen", Promise.resolve((await id("cafe-alike-words").textContent()) === yours && (await page.locator('[data-testid^="cafe-alike-chosen-"]').count()) === 0));
    await tap("cafe-alike-piece-7");
    await expect("bot: the piece you tap is chosen", shows(id("cafe-alike-chosen-7")));
    await tap("cafe-alike-piece-13");
    await expect("bot: and you can change it", Promise.resolve((await shows(id("cafe-alike-chosen-13"))) && (await id("cafe-alike-chosen-7").count()) === 0));
    await page.screenshot({ path: `${OUT}/bot-chosen.png` });
    // Held, so Bot's turn can't pass before it's looked for (BOT_THINK_MS).
    await pauseClock(page, 100);
    await tap(square(5));
    await page.clock.runFor(100);
    await expect("bot: it goes where you place it", labelled(square(5), "Short light square piece, hollow"));
    await expect("bot: and leaves the tray", labelled("cafe-alike-piece-13", "on the board"));
    await expect("bot: then it's Bot's turn", says("cafe-alike-words", "Their turn. Your pieces are light."));
    await page.clock.runFor(2_000);
    await page.clock.resume();
    await expect("bot: Bot places one and it's yours again", says("cafe-alike-words", yours, 20_000));
    await expect("bot: a dark one, gone from its own pieces", Promise.resolve((await down()) === 2 && (await page.locator('[data-testid^="cafe-alike-theirs-"]').count()) === 7));
    await page.screenshot({ path: `${OUT}/bot-replied.png` });
    await tap("cafe-alike-piece-13");
    await expect("bot: a used piece is ignored", Promise.resolve((await id("cafe-alike-words").textContent()) === yours));
    await tap("cafe-alike-piece-1");
    await tap(square(5));
    await expect("bot: a taken square is ignored", Promise.resolve((await down()) === 2 && (await shows(id("cafe-alike-chosen-1")))));
    await page.getByRole("button", { name: "Go back", exact: true }).first().click();
    await expect("bot: Back mid-game asks first", shows(page.getByText("This game ends if you leave.").first()));
    await page.getByRole("button", { name: "Stay", exact: true }).last().click();
    await expect("bot: Stay keeps the game", shows(id("cafe-board-alike")));
  });
  await page.close();
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Café Quarti: each seeded board shows at iPhone SE and Pro Max sizes with 44pt squares and pieces and both players' pieces on show; a first tap shows the piece and a second places it, the line and its traits are named, a drag and a pinch move the board without placing anything, taps find their squares afterwards and behind a tall piece, the board goes back to normal, the wheel zooms without scrolling the page, the arrows turn it, you choose from your own colour and can change it, Bot answers with one of its own, and Back asks first."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
