import { mkdirSync, readFileSync } from "node:fs";

export const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};

export const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
export const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";

export const readSeed = () => JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));

export const outFolder = (fallback) => {
  const folder = arg("out") ?? fallback;
  mkdirSync(folder, { recursive: true });
  return folder;
};

export const stepExpect = (failures, out) => async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${out}/failed-${failures.length}.png` });
  }
};

export const finish = (failures, passed) => {
  for (const failure of failures) console.log(`✘ ${failure}`);
  console.log(failures.length === 0 ? passed : `${failures.length} check(s) failed.`);
  process.exit(failures.length === 0 ? 0 : 1);
};

export const signInAs = async (page, email) => {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
};

export const until = async (ok, ms = 8000) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await ok()) return true;
    await pause(50);
  }
  return ok();
};

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const shows = (locator, timeout = 10_000) => locator.waitFor({ timeout }).then(() => true, () => false);

/** The screen showing what the game has stepped to: React draws in a message task, so one posted after it runs once it has. */
export const drawn = (page) =>
  page.evaluate(() => new Promise((done) => {
    const post = (left) => {
      if (left === 0) return done();
      const channel = new MessageChannel();
      channel.port1.onmessage = () => post(left - 1);
      channel.port2.postMessage(0);
    };
    post(2);
  }));
