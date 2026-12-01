// The smoke run of a bundle on an older build (scripts/legacy-smoke.mjs).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";

// The app each build profile makes (app.config.js): staging is a separate
// app with its own bundle id and link scheme.
const APPS = {
  production: { bundleId: "au.org.sow.theshed", scheme: "theshedmobile" },
  staging: { bundleId: "au.org.sow.theshed.staging", scheme: "theshedmobilestaging" },
};
const ADMIN = "sweep.admin@sow.org.au";
const ERRORS = '"(?i).*(something went wrong|configuration error|unmatched route|you.re offline).*"';

/** GAME_IDS from shared/games.ts, so a new game is opened without editing this. */
export const gameIds = (source = readFileSync("shared/games.ts", "utf8")) => {
  const match = source.match(/export const GAME_IDS = \[([^\]]*)\]/);
  if (!match) throw new Error("shared/games.ts has no GAME_IDS list.");
  return [...match[1].matchAll(/"([a-z0-9-]+)"/g)].map((entry) => entry[1]);
};

const yaml = (value) => JSON.stringify(value);

// Relative to Maestro's --test-output-dir: newer Maestro refuses a
// screenshot path outside it.
const shot = (name) => [`- takeScreenshot: ${yaml(name)}`];

// A screen that hit an error gets one "Try again" before the check fails: on
// the CI Mac a query can run past Convex's 1-second limit while the local
// backend is cold, and the screen recovers. A bundle that really breaks on the
// older build fails again, and the check after it fails the run.
const noErrors = () => [
  "- runFlow:",
  "    when:",
  "      visible:",
  `        text: ${ERRORS}`,
  "    commands:",
  "      - tapOn:",
    '          text: "Try again"',
    "          optional: true",
  "      - waitForAnimationToEnd:",
  "          timeout: 10000",
  "- assertNotVisible:",
  `    text: ${ERRORS}`,
];

// The e2e-auth screen is up until its sign-in or sign-out has finished, then
// replaces itself with Home. On the CI Mac that can take most of a minute
// after the "Open in" dialog, so wait for it rather than for "Sign in" to go
// (the screen's spinner has no "Sign in" either).
// It may take a moment to come up after the link, so see it first.
const authDone = () => [
  "- extendedWaitUntil:",
  "    visible:",
  '      id: "e2e-auth-busy"',
  "    timeout: 10000",
  "    optional: true",
  "- extendedWaitUntil:",
  "    notVisible:",
  '      id: "e2e-auth-busy"',
  "    timeout: 120000",
];

const absent = (entry) =>
  entry.startsWith("id:") ? ["- assertNotVisible:", `    id: ${yaml(entry.slice(3))}`] : ["- assertNotVisible:", `    text: ${yaml(entry)}`];

export const smokeFlow = ({ games, secret, missing = {}, profile = "production" }) => {
  const app = APPS[profile];
  if (!app) throw new Error(`No app for the ${profile} build profile.`);
  // On a freshly erased simulator iOS asks "Open in “The SHED”?" for a link
  // to the app's own scheme, and the link waits behind it. Say Open when it
  // asks; once allowed it usually stops asking.
  const link = (path) =>
    [
      `- openLink: ${yaml(`${app.scheme}://${path}`)}`,
      "- extendedWaitUntil:",
      '    visible: "Open"',
      "    timeout: 3000",
      "    optional: true",
      "- runFlow:",
      "    when:",
      '      visible: "Open"',
      "    commands:",
      '      - tapOn: "Open"',
    ].join("\n");
  const lines = [
    `appId: ${app.bundleId}`,
    "---",
    "- launchApp:",
    "    clearState: true",
    "- waitForAnimationToEnd:",
    "    timeout: 10000",
    ...shot("01-start"),
    ...noErrors(),
    // Signed out first, and back on Home (the e2e-auth screen replaces
    // itself with it once done): a sign-in link that arrives while that
    // screen is still up lands on the same screen, which has already run.
    link("e2e-auth?signout=1"),
    ...authDone(),
    "- extendedWaitUntil:",
    '    visible: "Sign in"',
    "    timeout: 30000",
    "- waitForAnimationToEnd:",
    "    timeout: 3000",
    link(`e2e-auth?email=${encodeURIComponent(ADMIN)}&secret=${encodeURIComponent(secret)}`),
    ...authDone(),
    "- extendedWaitUntil:",
    '    notVisible: "Sign in"',
    "    timeout: 30000",
    link("home"),
    "- extendedWaitUntil:",
    '    notVisible: "Sign in"',
    "    timeout: 30000",
    "- waitForAnimationToEnd:",
    "    timeout: 5000",
    // Signed in: the wait above can pass while a dialog hides the screen.
    '- assertNotVisible: "Sign in"',
    ...shot("02-home"),
    ...noErrors(),
    link("world"),
    "- extendedWaitUntil:",
    "    visible:",
    "      id: world-title",
    "    timeout: 60000",
    "- waitForAnimationToEnd:",
    "    timeout: 5000",
    ...shot("03-world"),
    ...noErrors(),
  ];
  games.forEach((game, index) => {
    const number = String(index + 4).padStart(2, "0");
    lines.push(
      `# ${game}`,
      link("games"),
      "- scrollUntilVisible:",
      "    element:",
      `      id: ${yaml(`games-open-${game}`)}`,
      "    timeout: 30000",
      "- tapOn:",
      `    id: ${yaml(`games-open-${game}`)}`,
      "- extendedWaitUntil:",
      '    visible: "Back to the games"',
      "    timeout: 30000",
      "- waitForAnimationToEnd:",
      "    timeout: 3000",
      ...shot(`${number}-game-${game}`),
      ...noErrors(),
      ...(missing[game]?.notVisible ?? []).flatMap(absent),
      // Leave by the back button, saying yes if it asks.
      '- tapOn: "Back to the games"',
      "- runFlow:",
      "    when:",
      '      visible: "Leave this game?"',
      "    commands:",
      '      - tapOn: "Leave game"'
    );
  });
  lines.push(link("games"), "- waitForAnimationToEnd:", "    timeout: 3000", ...shot(`${String(games.length + 4).padStart(2, "0")}-games`), ...noErrors());
  return `${lines.join("\n")}\n`;
};

/** Screenshots wider than tall: the old build turned to landscape, which it can't. */
/** Every screenshot under dir (Maestro may put them in a folder per run). */
export const screenshots = (dir) =>
  readdirSync(dir, { recursive: true })
    .map(String)
    .filter((name) => name.endsWith(".png"))
    .sort();

export const landscapeShots = (dir) =>
  screenshots(dir).filter((name) => {
    const { width, height } = PNG.sync.read(readFileSync(join(dir, name)));
    return width > height;
  });

