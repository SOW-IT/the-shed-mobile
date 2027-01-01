#!/usr/bin/env node
// A Mage's Warp over a wall (Daniel, 23 Dec 2026; shared/plainsBlinkWalls.test.ts has the rules), in The Mountains 1,
// where you arrive on the ledge above a band of rock 2 units thick. A seeded Mage walks down to the rock, which
// stops them, and warps: they land on the ledge below it, and the room keeps them there.
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";
import { BLINK_WALLS_PERSON, person } from "../../lib/sweepSeedData.mjs";
import { BASE, finish, outFolder, signInAs } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-plains-blink-walls");
const TIMEOUT_MS = 60_000;
/** How long the Mage must have stood still, in the room and on the page, before the two are compared; and how long that may take to come. */
const QUIET_MS = 600;
const QUIET_WAIT_MS = 20_000;
const AGAINST_IT = 1e-6;
const ROCK_BENDS = 1;
const still = (path) => path.every((spot) => Math.hypot(spot.x - path[0].x, spot.z - path[0].z) < 0.02);

const browser = await chromium.launch();
const failures = [];
try {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 });
  await context.addInitScript(() => {
    window.seen = null;
    window.path = [];
    window.plainsTrace = (frame, ground) => {
      window.seen = { x: frame.me.x, z: frame.me.z, dead: frame.me.dead, now: frame.now, blocks: ground.blocks };
      window.path.push({ at: Date.now(), x: frame.me.x, z: frame.me.z });
      if (window.warpedAt === undefined && frame.effects.some((e) => e.kind === "trail" && e.skill === "blink")) window.warpedAt = frame.now;
    };
  });
  const page = await context.newPage();
  // What the room itself says of the Warp: where it put the Mage, and that they are there since. The page draws its own
  // guess at once, so what it shows proves nothing about the room.
  const room = { socket: null, me: null, landed: null, spot: null, path: [] };
  page.on("websocket", (socket) =>
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string" || !payload.startsWith('{"t":')) return;
      const message = JSON.parse(payload);
      if (message.t === "welcome") Object.assign(room, { socket, me: message.you });
      if (message.t !== "state" || room.me === null) return;
      const mine = message.fighters.find((fighter) => fighter.id === room.me);
      if (mine) room.spot = { x: mine.x ?? room.spot?.x, z: mine.z ?? room.spot?.z };
      for (const event of message.events ?? []) if (event.kind === "cast" && event.fighter === room.me && event.skill === "warp") room.landed = event.to;
      const hurt = (message.events ?? []).some((event) => event.kind === "hurt" && event.fighter === room.me);
      if (room.spot) room.path.push({ at: Date.now(), ...room.spot, hurt });
    }),
  );
  page.setDefaultTimeout(TIMEOUT_MS);
  await signInAs(page, person(BLINK_WALLS_PERSON).email);
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  const toGarden = async () => {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  };
  // Saved in a Plains map by a run that stopped half way.
  if ((await page.getByTestId("plains-me").count()) > 0) await toGarden();
  const teleport = async (map) => {
    await page.getByTestId("world-map-open").click();
    await panInto(page, `world-map-spot-${map}`);
    await page.getByTestId(`world-map-spot-${map}`).click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").waitFor({ state: "attached" });
    await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  };
  await teleport("mountains1");
  await page.waitForFunction(() => window.seen !== null);

  // Down against it: it stops you at its edge.
  await page.keyboard.down("ArrowDown");
  await page.waitForFunction((still) => {
    const last = window.path.filter((spot) => spot.at > Date.now() - still);
    return window.path[0].z < window.seen.z - 1 && last.length > 3 && last.every((spot) => Math.abs(spot.z - window.seen.z) < 0.02);
  }, 400, { timeout: 10_000 });
  // The rock under the ledge you arrive on: the nearest one straight below.
  const rockBelow = ({ x, z }) =>
    page.evaluate(
      (from) => {
        const edge = window.seen.blocks.find((b) => b.shape === "outline").points;
        const crossings = edge.flatMap((a, i) => {
          const b = edge[(i + 1) % edge.length];
          return a.x > from.x === b.x > from.x ? [] : [a.z + ((from.x - a.x) / (b.x - a.x)) * (b.z - a.z)];
        });
        const [minZ, maxZ] = crossings.filter((at) => at > from.z).sort((a, b) => a - b);
        return { minZ, maxZ };
      },
      { x, z },
    );
  const against = await page.evaluate(() => ({ x: window.seen.x, z: window.seen.z - 0.05 }));
  const rock = await rockBelow(against);
  if (!(Math.abs((await page.evaluate(() => window.seen.z)) - rock.minZ) < 0.05)) failures.push(`the rock under the ledge stops the Mage at its edge (z ${rock.minZ})`);
  await page.screenshot({ path: `${OUT}/plains-blink-walls-1-above.png` });
  const key = await page.waitForFunction(() => {
    const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === "Warp, ready");
    return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
  }).then((handle) => handle.jsonValue());
  // Still walking into the rock: the stick aims the Warp.
  const answered = room.socket.waitForEvent("framereceived", { predicate: () => room.landed !== null, timeout: 10_000 }).catch(() => {});
  await page.keyboard.press(key);
  await page.waitForFunction(() => window.warpedAt !== undefined, undefined, { timeout: 5000 });
  await page.keyboard.up("ArrowDown");
  await page.screenshot({ path: `${OUT}/plains-blink-walls-2-below.png` });
  await answered;
  // A second and a half on, a page alone in thinking it crossed is back above by now.
  await page.waitForFunction(() => window.seen.now - window.warpedAt > 1500);
  // Then the two are compared once both have stood still: a monster's bump moves the Mage a whole unit, in the room and on
  // the page a moment apart, and one caught between the two samples failed CI (Fable on #1054).
  const waited = Date.now();
  let after = null;
  let where = null;
  for (;;) {
    await room.socket.waitForEvent("framereceived", { timeout: 5000 });
    const since = Date.now() - QUIET_MS;
    const said = room.path.filter((spot) => spot.at >= since);
    where = room.spot;
    const drawn = await page.evaluate((from) => ({ ...window.seen, path: window.path.filter((spot) => spot.at >= from) }), since);
    after = drawn;
    const quiet = since >= waited && said.length >= 3 && drawn.path.length >= 3 && !said.some((spot) => spot.hurt) && still(said) && still(drawn.path);
    if (quiet || after.dead) break;
    if (Date.now() - waited > QUIET_WAIT_MS) {
      failures.push(`the Mage stood still for ${QUIET_MS} ms, so the page and the room could be compared`);
      break;
    }
  }
  const apart = Math.hypot(after.x - where.x, after.z - where.z);
  const hurts = room.path.filter((spot) => spot.hurt).map((spot) => `${((spot.at - waited) / 1000).toFixed(2)} s`);
  console.log(`Compared ${((Date.now() - waited) / 1000).toFixed(2)} s after the wait: ${apart.toFixed(2)} apart; the Mage was hurt at ${hurts.join(", ") || "no time"}`);
  await page.screenshot({ path: `${OUT}/plains-blink-walls-3-stays.png` });
  if (after.dead) failures.push("the Mage fell before the room could be seen to agree");
  if (!(room.landed?.z > rock.maxZ)) failures.push(`the room lands the Warp past the rock (z ${rock.maxZ}; it said ${JSON.stringify(room.landed)})`);
  if (!(apart < 0.5)) failures.push(`the page shows the Mage where the room has them (page ${after.x.toFixed(2)}, ${after.z.toFixed(2)}; room ${JSON.stringify(where)}; hurt at ${hurts.join(", ") || "no time"})`);
  const beside = await rockBelow({ x: after.x, z: against.z - ROCK_BENDS });
  if (!(after.z > beside.maxZ - AGAINST_IT)) failures.push(`the Mage is past the rock (z ${beside.minZ} to ${beside.maxZ} at x ${after.x.toFixed(2)}, where a bump may have moved them) and stays there (got z ${after.z.toFixed(2)})`);
  console.log(`Rock z ${rock.minZ} to ${rock.maxZ}; the room landed the Mage at z ${room.landed?.z}, and the page shows them at z ${after.z.toFixed(2)}`);
  await toGarden();

  // The Mountains 3's walls stop a blink, and Warp's own words say so there.
  await teleport("mountains3");
  await page.getByTestId("plains-settings").click();
  await page.getByTestId("plains-tab-skills").click();
  await page.getByTestId("plains-skill-row-warp").click();
  await page.getByTestId("plains-skill-walls-note").waitFor();
  await page.screenshot({ path: `${OUT}/plains-blink-walls-4-shut.png` });
  await page.getByTestId("plains-skills-close").click();
  await toGarden();
} catch (error) {
  failures.push(failureLine(error));
  for (const context of browser.contexts()) for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-blink-walls-failed.png` }).catch(() => {});
} finally {
  await browser.close();
}
finish(failures, "Plains blinks over walls: a Mage stopped by rock warps over it, and the room keeps them there.");
