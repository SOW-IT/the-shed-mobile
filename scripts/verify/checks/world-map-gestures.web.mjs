#!/usr/bin/env node
// The World map in the hand, on a phone held upright (Daniel, 15 Dec: "it should drag as I drag my finger across it and
// when i pinch it should zoom"): a drag from anywhere on the map moves it exactly as far as the finger, two fingers
// zoom round the point between them and pan together, a second finger joining a drag moves nothing, a zoom button
// tapped mid-drag sticks, and a double tap zooms in; and a mouse drag on a computer moves it as far as the mouse. Once from the Garden, where the map is drawn as it is, and once from The Plains, where a phone held upright
// draws it turned a quarter turn: there a drag used to move the map along the other axis.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { settledTop } from "../../lib/settledTop.mjs";
import { teleport, toGarden } from "../../lib/plainsBossCheck.mjs";
import { MAP_ZOOM_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-world-map-gestures";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PHONE = { width: 390, height: 844 };
const DRAG = 60;
const STEPS = 8;
// Within a point and a half: the board's spot is a whole pixel at a 2x screen, and a step can round either way.
const NEAR_PX = 1.5;
const QUIET_FRAMES = 6;
// ZOOM_STEP in src/world/plains/worldMapView.ts.
const ZOOM_STEP = 1.5;
const PINCH = 1.3;

mkdirSync(OUT, { recursive: true });
const fighter = person(MAP_ZOOM_PERSON);
console.log(`${fighter.email} drags, pinches and double-taps the World map on a 390x844 touch screen, in the Garden and in The Plains`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Until the board has stood still for QUIET_FRAMES frames running: the state a gesture leaves, however slow the runner.
const quiet = (page) =>
  page.evaluate(
    (frames) =>
      new Promise((done) => {
        let still = 0;
        let last = "";
        const tick = () => {
          const box = document.querySelector('[data-testid="world-map-board"]')?.getBoundingClientRect();
          const now = box ? `${box.x},${box.y},${box.width},${box.height}` : "";
          still = now === last ? still + 1 : 0;
          last = now;
          if (still >= frames) done();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    QUIET_FRAMES,
  );
const boxOf = async (page, id) => {
  const box = await page.getByTestId(id).boundingBox();
  if (!box) throw new Error(`${id} has no box`);
  return box;
};
const near = (a, b) => Math.abs(a - b) <= NEAR_PX;
const show = (box) => `${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}`;
/** Where a screen point sits on the board, as a share of its drawn box: the same share is the same place on the map, turned or not. */
const shareOf = (board, at) => ({ x: (at.x - board.x) / board.width, y: (at.y - board.y) / board.height });

const fingers = async (page) => {
  const cdp = await page.context().newCDPSession(page);
  // Each event lists every finger down; touchEnd lifts them all.
  const send = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id })) });
  const along = async (from, to) => {
    for (let step = 1; step <= STEPS; step++) await send("touchMove", from.map((f, i) => ({ id: f.id, x: f.x + ((to[i].x - f.x) * step) / STEPS, y: f.y + ((to[i].y - f.y) * step) / STEPS })));
  };
  return {
    down: (points) => send("touchStart", points),
    along,
    move: (points) => send("touchMove", points),
    up: () => send("touchEnd", []),
    tap: async (at) => {
      await send("touchStart", [{ id: 1, ...at }]);
      await send("touchEnd", []);
    },
  };
};

/** Somewhere on the window, away from its buttons and every place, where a tap lands on the map itself. */
const bareSpot = (page) =>
  page.evaluate(() => {
    const window = document.querySelector('[data-testid="world-map-window"]').getBoundingClientRect();
    for (let row = 3; row <= 7; row++)
      for (let column = 3; column <= 7; column++) {
        const at = { x: window.left + (window.width * column) / 10, y: window.top + (window.height * row) / 10 };
        const hit = document.elementFromPoint(at.x, at.y);
        if (hit && !hit.closest('[data-testid^="world-map-spot-"], [data-testid^="world-map-zoom"], [data-testid="world-map-fit"], [data-testid="world-map-close"], [data-testid^="world-map-region-"]')) return at;
      }
    return null;
  });

/** Drags from each start by DRAG each way the board has room for, and checks the board went exactly as far. */
const drags = async (page, where, starts) => {
  const hand = await fingers(page);
  for (const [name, at] of Object.entries(starts)) {
    const window = await boxOf(page, "world-map-window");
    const before = await boxOf(page, "world-map-board");
    // Toward whichever side has room, so no edge stops it short.
    const dx = before.x + DRAG <= window.x ? DRAG : -DRAG;
    const dy = before.y + DRAG <= window.y ? DRAG : -DRAG;
    await expect(page, `${where}: room to drag ${dx},${dy} from ${name} (board ${show(before)} in window ${show(window)})`, before.x + dx <= window.x && before.x + before.width + dx >= window.x + window.width && before.y + dy <= window.y && before.y + before.height + dy >= window.y + window.height);
    await hand.down([{ id: 1, ...at }]);
    await hand.along([{ id: 1, ...at }], [{ x: at.x + dx / 2, y: at.y + dy / 2 }]);
    await quiet(page);
    const midway = await boxOf(page, "world-map-board");
    await expect(page, `${where}: halfway through a drag from ${name}, the map has gone as far as the finger (${dx / 2},${dy / 2}; it went ${Math.round(midway.x - before.x)},${Math.round(midway.y - before.y)})`, near(midway.x - before.x, dx / 2) && near(midway.y - before.y, dy / 2));
    await hand.along([{ id: 1, x: at.x + dx / 2, y: at.y + dy / 2 }], [{ x: at.x + dx, y: at.y + dy }]);
    await hand.up();
    await quiet(page);
    const after = await boxOf(page, "world-map-board");
    await expect(page, `${where}: a drag of ${dx},${dy} from ${name} moves the map ${dx},${dy} (it went ${Math.round(after.x - before.x)},${Math.round(after.y - before.y)})`, near(after.x - before.x, dx) && near(after.y - before.y, dy) && near(after.width, before.width));
    await expect(page, `${where}: a drag from ${name} asks nothing`, (await page.getByTestId("teleport-dialog").count()) === 0);
  }
};

/** Two fingers spread round the window's middle, then pan together; then a second finger joins a drag. */
const pinchAndPan = async (page, where) => {
  const hand = await fingers(page);
  const window = await boxOf(page, "world-map-window");
  const middle = { x: window.x + window.width / 2, y: window.y + window.height / 2 };
  const before = await boxOf(page, "world-map-board");
  const spot = shareOf(before, middle);
  const apart = 50;
  const from = [{ id: 1, x: middle.x - apart, y: middle.y }, { id: 2, x: middle.x + apart, y: middle.y }];
  const to = [{ id: 1, x: middle.x - apart * PINCH, y: middle.y }, { id: 2, x: middle.x + apart * PINCH, y: middle.y }];
  await hand.down(from);
  await hand.along(from, to);
  await quiet(page);
  const pinched = await boxOf(page, "world-map-board");
  const grew = pinched.width / before.width;
  await expect(page, `${where}: spreading two fingers to ${PINCH}x as far apart zooms in ${PINCH}x (got ${grew.toFixed(3)}x)`, Math.abs(grew - PINCH) < 0.01);
  const kept = shareOf(pinched, middle);
  await expect(page, `${where}: the place between the fingers stays between them (moved ${Math.round((kept.x - spot.x) * pinched.width)},${Math.round((kept.y - spot.y) * pinched.height)} px)`, near(kept.x * pinched.width, spot.x * pinched.width) && near(kept.y * pinched.height, spot.y * pinched.height));
  await page.screenshot({ path: `${OUT}/world-map-gestures-${where.toLowerCase().replace(/\W+/g, "-")}-pinched.png` });

  // Both fingers move together: a pan, no zoom. (Chrome's touch emulation lifts every finger at once, so lifting one
  // of two is the unit tests' and the iOS hand test's: worldMapView.test.ts, "pinch, lift one finger".)
  const room = pinched.x + DRAG <= window.x ? DRAG : -DRAG;
  await hand.along(to, to.map((f) => ({ x: f.x + room, y: f.y })));
  await hand.up();
  await quiet(page);
  const panned = await boxOf(page, "world-map-board");
  await expect(page, `${where}: two fingers moved ${room} together pan the map ${room}, no zoom (it went ${Math.round(panned.x - pinched.x)},${Math.round(panned.y - pinched.y)}, ${(panned.width / pinched.width).toFixed(3)}x)`, near(panned.x - pinched.x, room) && near(panned.y, pinched.y) && near(panned.width, pinched.width));

  // A second finger put down part way through a drag moves nothing, and the two then drag on as one.
  const one = { id: 1, ...middle };
  const step = pinched.y + DRAG <= window.y ? DRAG / 2 : -DRAG / 2;
  await hand.down([one]);
  await hand.along([one], [{ x: one.x, y: one.y + step }]);
  const first = { id: 1, x: one.x, y: one.y + step };
  await quiet(page);
  const oneDrag = await boxOf(page, "world-map-board");
  const pair = [first, { id: 2, x: first.x + 80, y: first.y }];
  await hand.down(pair);
  await quiet(page);
  const added = await boxOf(page, "world-map-board");
  await expect(page, `${where}: a second finger put down mid-drag moves nothing (moved ${Math.round(added.x - oneDrag.x)},${Math.round(added.y - oneDrag.y)})`, near(added.x, oneDrag.x) && near(added.y, oneDrag.y) && near(added.width, oneDrag.width));
  await hand.along(pair, pair.map((f) => ({ x: f.x, y: f.y + step })));
  await hand.up();
  await quiet(page);
  const onward = await boxOf(page, "world-map-board");
  await expect(page, `${where}: and the two drag on together (${step}; it went ${Math.round(onward.x - added.x)},${Math.round(onward.y - added.y)})`, near(onward.y - added.y, step) && near(onward.x, added.x) && near(onward.width, added.width));
};

const doubleTap = async (page, where) => {
  const hand = await fingers(page);
  const at = await bareSpot(page);
  await expect(page, `${where}: somewhere bare on the map to double-tap`, at !== null);
  if (!at) return;
  const before = await boxOf(page, "world-map-board");
  const spot = shareOf(before, at);
  await hand.tap(at);
  await hand.tap(at);
  await quiet(page);
  const after = await boxOf(page, "world-map-board");
  const grew = after.width / before.width;
  // Each caller leaves room for a whole step under the most zoom (2.8 in the Garden, 2 turned in The Plains).
  await expect(page, `${where}: a double tap zooms in a step (${ZOOM_STEP}x; got ${grew.toFixed(3)}x)`, Math.abs(grew - ZOOM_STEP) < 0.01);
  const kept = shareOf(after, at);
  await expect(page, `${where}: round the tapped place (moved ${Math.round((kept.x - spot.x) * after.width)},${Math.round((kept.y - spot.y) * after.height)} px)`, near(kept.x * after.width, spot.x * after.width) && near(kept.y * after.height, spot.y * after.height));
  await expect(page, `${where}: a double tap on bare map asks nothing`, (await page.getByTestId("teleport-dialog").count()) === 0);
};

/** A second finger landing before the first has gone past the slop takes hold where both are: nothing moves (Fable on #954). */
const secondInsideSlop = async (page, where) => {
  const hand = await fingers(page);
  const window = await boxOf(page, "world-map-window");
  const middle = { x: window.x + window.width / 2, y: window.y + window.height / 2 };
  const before = await boxOf(page, "world-map-board");
  const wander = { id: 1, x: middle.x + 5, y: middle.y + 3 };
  await hand.down([{ id: 1, ...middle }]);
  await hand.move([wander]);
  const pair = [wander, { id: 2, x: wander.x + 100, y: wander.y }];
  await hand.down(pair);
  await quiet(page);
  const held = await boxOf(page, "world-map-board");
  await expect(page, `${where}: a second finger landing inside the first's slop moves nothing (moved ${Math.round(held.x - before.x)},${Math.round(held.y - before.y)}, ${(held.width / before.width).toFixed(3)}x)`, near(held.x, before.x) && near(held.y, before.y) && near(held.width, before.width));
  const step = held.x + DRAG <= window.x ? DRAG / 2 : -DRAG / 2;
  await hand.along(pair, pair.map((f) => ({ x: f.x + step, y: f.y })));
  await hand.up();
  await quiet(page);
  const after = await boxOf(page, "world-map-board");
  await expect(page, `${where}: then the two drag ${step} together, no zoom (went ${Math.round(after.x - held.x)},${Math.round(after.y - held.y)}, ${(after.width / held.width).toFixed(3)}x)`, near(after.x - held.x, step) && near(after.y, held.y) && near(after.width, held.width));
};

/** Zoom out tapped while a finger holds the map: the next move goes on from the new zoom, not back to the old (Fable on #954). */
const zoomWhileHeld = async (page, where) => {
  const hand = await fingers(page);
  const window = await boxOf(page, "world-map-window");
  const start = { id: 1, x: window.x + window.width / 2, y: window.y + window.height / 2 };
  const before = await boxOf(page, "world-map-board");
  const step = before.y + DRAG <= window.y ? DRAG / 2 : -DRAG / 2;
  await hand.down([start]);
  await hand.along([start], [{ x: start.x, y: start.y + step }]);
  await quiet(page);
  await page.getByTestId("world-map-zoom-out").click();
  await quiet(page);
  const zoomed = await boxOf(page, "world-map-board");
  await expect(page, `${where}: Zoom out works with a finger on the map (${(zoomed.width / before.width).toFixed(3)}x)`, Math.abs(zoomed.width / before.width - 1 / ZOOM_STEP) < 0.01);
  const room = zoomed.y + DRAG <= window.y ? DRAG / 2 : -DRAG / 2;
  const held = { id: 1, x: start.x, y: start.y + step };
  await hand.along([held], [{ x: held.x, y: held.y + room }]);
  await hand.up();
  await quiet(page);
  const after = await boxOf(page, "world-map-board");
  await expect(page, `${where}: and the finger drags on from the new zoom (${room}; went ${Math.round(after.y - zoomed.y)}, ${(after.width / zoomed.width).toFixed(3)}x)`, near(after.width, zoomed.width) && near(after.y - zoomed.y, room) && near(after.x, zoomed.x));
};

/** A mouse drag on a computer moves the map as far as the mouse. */
const mouseDrag = async (page) => {
  const window = await boxOf(page, "world-map-window");
  const before = await boxOf(page, "world-map-board");
  const dx = before.x + DRAG <= window.x ? DRAG : -DRAG;
  const dy = before.y + DRAG <= window.y ? DRAG : -DRAG;
  const at = { x: window.x + window.width / 2, y: window.y + window.height / 2 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + dx, at.y + dy, { steps: STEPS });
  await page.mouse.up();
  await quiet(page);
  const after = await boxOf(page, "world-map-board");
  await expect(page, `computer: a mouse drag of ${dx},${dy} moves the map ${dx},${dy} (went ${Math.round(after.x - before.x)},${Math.round(after.y - before.y)})`, near(after.x - before.x, dx) && near(after.y - before.y, dy) && near(after.width, before.width));
};

const startsIn = async (page) => {
  const window = await boxOf(page, "world-map-window");
  const place = await boxOf(page, "world-map-spot-garden").catch(() => null);
  const zoomIn = await boxOf(page, "world-map-zoom-in");
  const starts = {
    "the middle": { x: window.x + window.width / 2, y: window.y + window.height / 2 },
    "the top left corner": { x: window.x + 30, y: window.y + 70 },
    "the bottom left corner": { x: window.x + 30, y: window.y + window.height - 40 },
    "the top right, under the X": { x: window.x + window.width - 30, y: window.y + 100 },
    "just left of the zoom buttons": { x: zoomIn.x - 30, y: zoomIn.y + zoomIn.height / 2 },
  };
  if (place) starts["a place"] = { x: place.x + place.width / 2, y: place.y + Math.min(place.height, 28) / 2 };
  return starts;
};

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: PHONE, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  // A touch screen on a Mac reads as an iPad to +html.tsx, which then sends the tab to the App Store once a session.
  await page.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(fighter.email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await toGarden(page);

  // The Garden: the map drawn as it is.
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await settledTop(page, "world-map-window");
  await drags(page, "Garden", await startsIn(page));
  await page.screenshot({ path: `${OUT}/world-map-gestures-garden-dragged.png` });
  await secondInsideSlop(page, "Garden");
  await pinchAndPan(page, "Garden");
  await doubleTap(page, "Garden");
  await zoomWhileHeld(page, "Garden");
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  // The Plains: on a phone held upright the field, and the map over it, are drawn turned.
  await teleport(page, "plains1", "The Plains 1");
  await page.getByTestId("plains-minimap").click();
  await page.getByTestId("world-map").waitFor();
  await settledTop(page, "world-map-window");
  const turned = await boxOf(page, "world-map-window");
  await expect(page, `in The Plains the map is drawn turned, the full ${PHONE.width}x${PHONE.height} screen (window ${show(turned)})`, near(turned.width, PHONE.width) && near(turned.height, PHONE.height));
  // Held upright the turned board is no wider than the screen is tall: a step in gives it room every way. A double tap
  // takes it, turned.
  await doubleTap(page, "The Plains");
  await drags(page, "The Plains", { "the middle": { x: PHONE.width / 2, y: PHONE.height / 2 }, "near the top": { x: PHONE.width / 2, y: 120 }, "near the bottom": { x: PHONE.width / 2 - 60, y: PHONE.height - 140 } });
  await page.screenshot({ path: `${OUT}/world-map-gestures-plains-dragged.png` });
  await pinchAndPan(page, "The Plains");
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });
  await toGarden(page);
  await page.context().close();

  // A computer: no touch, a mouse.
  const desk = await (await browser.newContext({ ...PINNED, viewport: { width: 1024, height: 700 } })).newPage();
  desk.setDefaultTimeout(TIMEOUT_MS);
  await desk.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(fighter.email)}&secret=${encodeURIComponent(SECRET)}`);
  await desk.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await desk.goto(`${BASE}/world`);
  await desk.getByTestId("world-me").waitFor({ state: "attached" });
  await desk.getByTestId("world-map-open").click();
  await desk.getByTestId("world-map").waitFor();
  await settledTop(desk, "world-map-window");
  await mouseDrag(desk);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/world-map-gestures-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
// Every line in full, for the PR: verify's summary cuts a long list short.
writeFileSync(`${OUT}/world-map-gestures-failures.txt`, failures.map((f) => `✘ ${f}\n`).join(""));
console.log(failures.length === 0 ? "World map gestures: a drag from anywhere moves the map as far as the finger, in the Garden and turned in The Plains; a pinch zooms round the fingers, two fingers pan, and a second finger joining a drag moves nothing; a double tap zooms in; a mouse drag moves it as far as the mouse." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
