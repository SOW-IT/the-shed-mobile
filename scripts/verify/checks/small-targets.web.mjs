#!/usr/bin/env node
// The small controls the night UI sweep found, on the web, signed in as admin:
// - the profile's notification switches toggle from a click just outside the
//   40×20 switch, inside its 44pt box, and only once per click;
// - typing an end time keeps the time typed (the browser hands on every time
//   it makes of the keys so far, and 10:00 PM starts as 1:00 PM), and an end
//   before the start is refused when it's saved, on the calendar and on a
//   campus leader's new weekly;
// - the menu's "Acting as" picker (1280 wide) and the event's Guest chip
//   (390 wide) are at least 44pt tall;
// - a request step whose approver has no name breaks their email at the @
//   instead of mid-word (390 wide);
// - on a phone the calendar's Today/Month/Week bar sits below the page, so
//   the filter chips aren't under it before you scroll;
// - the week view shows a seeded deadline (sweep-seed.mjs puts one in every
//   week a run can open on), and its half-hour block takes a 44pt tap while
//   it still draws 20pt tall.
// Each screenshot waits for the screen to stop moving: the event's rows fade
// in one after another, and a shot taken as the chip appeared caught them
// half faded, which read as a dimmed screen.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-small-targets";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: DESKTOP });
page.setDefaultTimeout(TIMEOUT_MS);
const failures = [];
const passed = [];
const step = async (name, run) => {
  try {
    await run();
    passed.push(name);
  } catch (error) {
    failures.push(`${name}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${name.replace(/\W+/g, "-")}.png` }).catch(() => {});
  }
};
// Two screenshots in a row match: entrance fades and slides (JS-driven) have
// finished. CSS animations are frozen for the comparison, so a step's
// endless pulse doesn't count as moving.
const settled = async (timeout = 10_000) => {
  const deadline = Date.now() + timeout;
  const shot = () => page.screenshot({ animations: "disabled" });
  let last = await shot();
  while (Date.now() < deadline) {
    await page.waitForTimeout(300);
    const next = await shot();
    if (next.equals(last)) return;
    last = next;
  }
  throw new Error(`the screen was still moving after ${timeout / 1000}s`);
};
const height = async (locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error("not on screen");
  return box.height;
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await step("profile switches", async () => {
    await page.goto(`${BASE}/profile`);
    const toggle = page.locator('input[role="switch"]').first();
    await toggle.waitFor({ state: "attached" });
    await page.waitForTimeout(500);
    const box = await toggle.boundingBox();
    if (!box) throw new Error("no switch on screen");
    const before = await toggle.isChecked();
    // 10px above the switch's top edge: outside the old 40×20 target.
    await page.mouse.click(box.x + box.width / 2, box.y - 10);
    await page.waitForFunction((was) => document.querySelector('input[role="switch"]')?.checked !== was, before, { timeout: 10_000 });
    await page.screenshot({ path: `${OUT}/profile-switch-toggled.png` });
    await page.waitForTimeout(800);
    if ((await toggle.isChecked()) === before) throw new Error("a click toggled it twice");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction((was) => document.querySelector('input[role="switch"]')?.checked === was, before, { timeout: 10_000 });
  });

  await step("acting as picker", async () => {
    await page.goto(`${BASE}/home`);
    const control = page.getByRole("button", { name: /^Acting as .*Change who you're acting as$/ });
    await control.waitFor();
    await settled();
    await page.screenshot({ path: `${OUT}/acting-as-sidebar.png` });
    const h = await height(control);
    if (h < 44) throw new Error(`${Math.round(h)}pt tall`);
  });

  const typeTime = async (on, label, keys, want) => {
    const field = on.locator(`input[type="time"][aria-label="${label}"]`);
    // Leaving the field first puts the cursor back on the hour.
    await field.blur();
    await field.focus();
    await on.keyboard.type(keys);
    const got = await field.inputValue();
    if (got !== want) throw new Error(`${label}: typing ${keys} gave ${got}, not ${want}`);
  };

  await step("typed end time", async () => {
    await page.goto(`${BASE}/calendar`);
    await page.getByRole("button", { name: /^Add an event on/ }).click();
    await page.getByPlaceholder("e.g. Marketing meeting").fill("Typed times");
    await typeTime(page, "Start", "0600PM", "18:00");
    await typeTime(page, "End", "1000PM", "22:00");
    await page.screenshot({ path: `${OUT}/typed-end-time.png` });
    await typeTime(page, "End", "0800AM", "08:00");
    await page.getByRole("button", { name: "Add to Calendar", exact: true }).click();
    await page.getByText("The event has to end after it starts.").waitFor();
  });

  await step("a weekly's early end time", async () => {
    // Signed in as a campus leader, whose new events start as weeklies.
    const context = await browser.newContext({ ...PINNED, viewport: DESKTOP });
    const leader = await context.newPage();
    leader.setDefaultTimeout(TIMEOUT_MS);
    try {
      await leader.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.leader)}&secret=${encodeURIComponent(SECRET)}`);
      await leader.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
      await leader.goto(`${BASE}/attendance`);
      await leader.getByRole("button", { name: "Create event", exact: true }).click();
      await typeTime(leader, "Start", "0600PM", "18:00");
      // Opened late in the evening, it ends the next day, when 5 PM is a fine end.
      if ((await leader.locator('input[type="date"][aria-label="End date"]').count()) > 0)
        await leader.getByText("Runs over several days", { exact: true }).click();
      await typeTime(leader, "End", "0500PM", "17:00");
      await leader.getByRole("button", { name: "Create weekly", exact: true }).click();
      await leader.getByText("The event has to end after it starts.").waitFor();
    } finally {
      await leader.screenshot({ path: `${OUT}/weekly-early-end.png` }).catch(() => {});
      await context.close();
    }
  });

  await page.setViewportSize(PHONE);

  await step("guest chip", async () => {
    await page.goto(`${BASE}/attendance/event/${seed.eventId}`);
    const chip = page.getByTestId("add-guest");
    await chip.waitFor();
    await settled();
    await page.screenshot({ path: `${OUT}/event-guest-chip.png` });
    const h = await height(chip);
    if (h < 44) throw new Error(`${Math.round(h)}pt tall`);
    // Nothing on the screen is left faded: the title, the Total pill, the
    // chip and every member row show at full opacity.
    const dimmed = await page.evaluate(() => {
      const shown = (el) => {
        let opacity = 1;
        for (let node = el; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
        return opacity;
      };
      const leaves = [...document.querySelectorAll("div")].filter(
        (el) => el.childElementCount === 0 && /^(Sweep .+|Total.*|Guest)$/.test(el.textContent ?? "")
      );
      if (leaves.length < 3) return "couldn't find the title and rows";
      return leaves
        .filter((el) => shown(el) < 0.99)
        .map((el) => `"${el.textContent}" at ${shown(el).toFixed(2)}`)
        .join(", ") || null;
    });
    if (dimmed) throw new Error(`faded: ${dimmed}`);
  });

  await step("step email", async () => {
    await page.goto(`${BASE}/all`);
    const domain = page.getByText(/^@sow\.org\.au$/).first();
    await domain.waitFor();
    await settled();
    await page.screenshot({ path: `${OUT}/request-step-email.png` });
    const broken = await page.evaluate(() =>
      [...document.querySelectorAll("div")].some(
        (el) => el.childElementCount === 0 && /@\S/.test(el.textContent ?? "") && el.getClientRects().length > 1
      )
    );
    if (broken) throw new Error("an email still wraps onto two lines");
  });

  await step("calendar bar", async () => {
    await page.goto(`${BASE}/calendar`);
    const today = page.getByRole("button", { name: "Today", exact: true });
    await today.waitFor();
    await page.locator('[aria-label="What"]').first().waitFor({ state: "attached" });
    await settled();
    await page.screenshot({ path: `${OUT}/calendar-phone.png` });
    const overlap = await page.evaluate(() => {
      const label = document.querySelector('[aria-label="What"]');
      let scroller = label?.parentElement ?? null;
      while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
      const todayButton = [...document.querySelectorAll('[role="button"]')].find((el) => el.textContent === "Today");
      if (!scroller || !todayButton) return "couldn't find the page or the Today button";
      const pageBottom = scroller.getBoundingClientRect().bottom;
      const barTop = todayButton.getBoundingClientRect().top;
      return pageBottom <= barTop + 0.5 ? null : `the page runs ${Math.round(pageBottom - barTop)}px under the bar`;
    });
    if (overlap) throw new Error(overlap);
  });

  await step("week deadline", async () => {
    await page.goto(`${BASE}/calendar?view=week`);
    const blocks = page.getByRole("button", { name: /^Sweep deadline.*, Deadline, due / });
    await blocks.first().waitFor({ state: "attached" });
    await blocks.first().scrollIntoViewIfNeeded();
    await settled();
    await page.screenshot({ path: `${OUT}/calendar-week-deadline.png` });
    const sizes = await blocks.evaluateAll((els) =>
      els.map((el) => ({
        label: el.getAttribute("aria-label"),
        target: el.getBoundingClientRect().height,
        drawn: el.firstElementChild?.getBoundingClientRect().height ?? 0,
      }))
    );
    for (const { label, target, drawn } of sizes) {
      if (target < 44) throw new Error(`"${label}" takes a ${Math.round(target)}pt tap`);
      if (Math.abs(drawn - 20) > 1) throw new Error(`"${label}" draws ${Math.round(drawn)}pt tall, not 20pt`);
    }
  });
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? `Small targets: ${passed.join(", ")} pass.`
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
