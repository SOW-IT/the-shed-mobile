const WALK_MS = 30_000;

export const inGarden = (page) =>
  page.waitForFunction(() => document.querySelector('[data-testid="world-title"]')?.getAttribute("aria-label")?.startsWith("Garden"), null, { timeout: 2000 }).then(
    () => true,
    () => false
  );

// Everyone in sight (and you) has stood still a moment: nobody is walking.
export const settled = (page) =>
  page.waitForFunction(
    () => {
      const at = [...document.querySelectorAll('[role="button"][aria-label], [data-testid="world-me"]')].map((e) => {
        const r = e.getBoundingClientRect();
        return `${e.getAttribute("aria-label")}:${Math.round(r.x)},${Math.round(r.y)}`;
      });
      const now = at.join("|");
      const last = window.__settled;
      window.__settled = { now, still: last?.now === now ? last.still + 1 : 0 };
      return window.__settled.still >= 4;
    },
    null,
    { polling: 300, timeout: WALK_MS }
  );

// How the World names a seeded account: "sweep.staff@…" is "Sweep Staff",
// shown as "Sweep S." (accountName and shortName in shared/names.ts).
export const worldNameOf = (email) => {
  const words = email.split("@")[0].split(/[._]/).map((word) => word[0].toUpperCase() + word.slice(1));
  return words.length > 1 ? `${words[0]} ${words.at(-1)[0]}.` : words[0];
};

export const clickMiddle = async (page, locator) => {
  const box = await locator.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

export const myPose = (page, want) =>
  page
    .waitForFunction((label) => document.querySelector('[data-testid="world-me"]')?.getAttribute("aria-label") === label, want, { timeout: WALK_MS })
    .then(() => true, () => false);

// On the paved circle, clear of the table: stands you up from a chair.
export const lawn = async (page, step) => {
  const stage = await page.getByTestId("world-stage").boundingBox();
  // Left of the fountain, as the iOS flow taps (30%, 45%): the notices board stands below the fountain.
  await page.mouse.click(stage.x + stage.width * (0.3 + 0.04 * step), stage.y + stage.height * 0.47);
};

export const chair = (page, side) => page.getByRole("button", { name: `Garden table, ${side} chair, sit down`, exact: true }).first();

// Back to the Garden from wherever an earlier check left you (the backyard
// has no Garden pad), by the World menu's Garden row, as world-fullscreen does.
export const toGarden = async (page) => {
  await settled(page);
  if (await inGarden(page)) return;
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  const row = page.getByTestId("world-menu-garden");
  if ((await row.count()) === 0) throw new Error(`not in the Garden and no Garden row in the menu from "${await page.getByTestId("world-title").getAttribute("aria-label")}"`);
  await row.click();
  await page.waitForFunction(() => document.querySelector('[data-testid="world-title"]')?.getAttribute("aria-label")?.startsWith("Garden"), null, { timeout: 30_000 });
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  await settled(page);
};

export const menu = async ({ page }, entry) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  const item = page.getByTestId(`world-menu-${entry}`);
  if ((await item.count()) > 0) {
    await item.click();
    return true;
  }
  await page.getByTestId("world-menu-close").click();
  return false;
};
