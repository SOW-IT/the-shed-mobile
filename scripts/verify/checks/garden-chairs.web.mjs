#!/usr/bin/env node
// The garden table: two people each tap a chair and sit at it, facing it,
// and a third, in the Garden, sees them both seated with their names. One
// talks while sitting and stays sitting; tapping the lawn stands them up.
// The watcher takes the third chair, for a close-up of all three taken.
// Then `?preview=garden-table`, two made-up people at the table in trousers
// and a dress, and the watcher on the third chair: a close-up of each chair.
//
// The World's accessible targets don't take clicks themselves (the stage
// above them does), so a click lands at a target's middle, as a finger would.
// The checks before this one share the backend and accounts, so everyone
// walks to the Garden first.
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BASE, finish, outFolder, readSeed, signInAs } from "../../lib/webCheck.mjs";
import { chair, clickMiddle, lawn, myPose, settled, toGarden, worldNameOf } from "../../lib/worldSteps.mjs";

const OUT = outFolder("check-garden-chairs");
const seed = readSeed();
const TIMEOUT_MS = 60_000;
const LINE = "Lovely day for it";

const browser = await chromium.launch();
const failures = [];
const shot = (page, name) => page.screenshot({ path: `${OUT}/garden-chairs-${name}.png` });
// The watcher's screen is drawn at 3x, so its close-ups of each chair are sharp.
const signedIn = async (email, step, scale = 1) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 }, deviceScaleFactor: scale })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await signInAs(page, email);
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-title").waitFor();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  await toGarden(page);
  await lawn(page, step);
  return page;
};
// A close-up of the table and its three chairs, from where the chairs' targets are.
const tableShot = async (page, name) => {
  const boxes = await Promise.all(["far", "left", "right"].map((side) => chair(page, side).boundingBox()));
  const at = boxes.filter(Boolean).map((box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 }));
  if (at.length < 3) return failures.push(`no close-up of the table for ${name}: a chair's target is missing`);
  const xs = at.map((p) => p.x);
  const ys = at.map((p) => p.y);
  const clip = { x: Math.min(...xs) - 60, y: Math.min(...ys) - 90, width: Math.max(...xs) - Math.min(...xs) + 120, height: Math.max(...ys) - Math.min(...ys) + 150 };
  await page.screenshot({ path: `${OUT}/garden-chairs-${name}-close.png`, clip });
  // And each chair on its own, close enough to see the sitter's hips on the
  // seat, their pants, and their feet under the table top.
  for (const [i, side] of ["far", "left", "right"].entries()) {
    const box = boxes[i];
    if (!box) continue;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.screenshot({ path: `${OUT}/garden-chairs-${name}-${side}.png`, clip: { x: x - 70, y: y - 95, width: 140, height: 140 } });
  }
};

try {
  const a = await signedIn(seed.people.admin, 0);
  const b = await signedIn(seed.people.staff, 1);
  const watcher = await signedIn(seed.people.leader, 2, 3);
  await settled(watcher);
  await shot(watcher, "table");

  // Each taps a chair, walks over and sits.
  await clickMiddle(a, chair(a, "far"));
  if (!(await myPose(a, "You, sitting"))) failures.push(`the far chair didn't seat ${worldNameOf(seed.people.admin)}`);
  await clickMiddle(b, chair(b, "right"));
  if (!(await myPose(b, "You, sitting"))) failures.push(`the right chair didn't seat ${worldNameOf(seed.people.staff)}`);
  await clickMiddle(watcher, chair(watcher, "left"));
  if (!(await myPose(watcher, "You, sitting"))) failures.push(`the left chair didn't seat ${worldNameOf(seed.people.leader)}`);
  await settled(watcher);
  // All three chairs taken, close up: on each, the table covers the sitter's
  // legs and feet (look at it: the side chairs once had their feet on top).
  await tableShot(watcher, "full");

  // The watcher sees both at the table, each with their name, apart.
  const names = [seed.people.admin, seed.people.staff].map(worldNameOf);
  const at = await watcher.evaluate(
    (wanted) =>
      Object.fromEntries(
        [...document.querySelectorAll('[role="button"][aria-label]')]
          .filter((e) => wanted.includes(e.getAttribute("aria-label")) || e.getAttribute("aria-label")?.startsWith("Garden table"))
          .map((e) => {
            const r = e.getBoundingClientRect();
            return [e.getAttribute("aria-label"), { x: r.x + r.width / 2, y: r.y + r.height / 2 }];
          })
      ),
    names
  );
  for (const [name, side] of [[names[0], "far"], [names[1], "right"]]) {
    const seat = at[`Garden table, ${side} chair, sit down`];
    if (!at[name] || !seat) failures.push(`the watcher doesn't see ${name} or the ${side} chair`);
    else if (Math.hypot(at[name].x - seat.x, at[name].y - seat.y) > 60) failures.push(`${name} isn't on the ${side} chair for the watcher`);
  }

  // Talking while seated: the line goes out, and they stay sitting.
  await a.getByPlaceholder(/Talk to everyone/).fill(LINE);
  await a.keyboard.press("Enter");
  const heard = await watcher.getByText(LINE).first().waitFor({ timeout: 15_000 }).then(() => true, () => false);
  if (!heard) failures.push("a line said from a garden chair didn't reach the watcher");
  if (!(await myPose(a, "You, sitting"))) failures.push("talking stood the speaker up");
  await shot(watcher, "seated");
  await shot(a, "mine");

  // Tapping the lawn stands you up and walks you off.
  await lawn(a, 0);
  if (!(await myPose(a, "You"))) failures.push("tapping the lawn didn't stand you up from a garden chair");
  await lawn(b, 1);
  await myPose(b, "You");
  await lawn(watcher, 2);
  await myPose(watcher, "You");

  // The preview: two made-up people at the table, Ada in a dress on the far
  // chair and Ben in trousers on the right. The watcher takes the left chair.
  await watcher.goto(`${BASE}/world?preview=garden-table`);
  await watcher.getByTestId("world-title").waitFor();
  await toGarden(watcher);
  const crowd = ["Ada T.", "Ben T."];
  for (const name of crowd) {
    const there = await watcher.getByRole("button", { name, exact: true }).first().waitFor({ state: "attached", timeout: 20_000 }).then(() => true, () => false);
    if (!there) failures.push(`preview: ${name} isn't at the table`);
  }
  await settled(watcher);
  await shot(watcher, "preview");
  await clickMiddle(watcher, chair(watcher, "left"));
  if (!(await myPose(watcher, "You, sitting"))) failures.push("preview: the left chair didn't seat you");
  await settled(watcher);
  // Look at each: the hips rest on the seat, the lap (Ben's trousers, Ada's
  // dress, your top) shows down to the seat and, side on, along the thigh to
  // the table's edge, and the feet are under the table top. #713 drew the
  // whole sitter behind the table and the seeded accounts wear no trousers,
  // so its check never saw a lap go missing.
  await tableShot(watcher, "preview");
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

finish(failures, "Garden table: a chair seats you facing it, others see you there with your name, you can talk while sitting, and the lawn stands you up.");
