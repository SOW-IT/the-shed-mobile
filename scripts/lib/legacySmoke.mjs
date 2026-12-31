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
// backend is cold, and the screen recovers. After the retry the flow waits
// for something only the loaded screen shows (`ready`, a Maestro selector),
// so the check below can't pass while the retried screen is still loading.
// A bundle that really breaks on the older build never shows it, and fails.
const noErrors = (ready) => [
  "- runFlow:",
  "    when:",
  "      visible:",
  `        text: ${ERRORS}`,
  "    commands:",
  "      - tapOn:",
  '          text: "Try again"',
  "          optional: true",
  "      - extendedWaitUntil:",
  "          visible:",
  ...ready.map((line) => `            ${line}`),
  "          timeout: 60000",
  "- assertNotVisible:",
  `    text: ${ERRORS}`,
];

// Opening a screen: wait for its loaded sign (`ready`). If the screen shows
// an error instead (on the CI Mac the cold local backend can run a query past
// Convex's 1-second limit), say "Try again" once, and then the sign is
// required. A bundle that really breaks the screen errors again and fails here.
const arrive = (ready, timeout = 60000) => [
  "- extendedWaitUntil:",
  "    visible:",
  ...ready.map((line) => `      ${line}`),
  `    timeout: ${timeout}`,
  "    optional: true",
  "- runFlow:",
  "    when:",
  "      visible:",
  `        text: ${ERRORS}`,
  "    commands:",
  "      - tapOn:",
  '          text: "Try again"',
  "          optional: true",
  "- extendedWaitUntil:",
  "    visible:",
  ...ready.map((line) => `      ${line}`),
  "    timeout: 60000",
];

// Selectors for each screen's "loaded" sign. Signed in, the top bar's menu
// button reads "Open menu" (or "Open menu, 2 to action"); signed out it is
// "Sign in" (src/components/nav/TopBar.tsx).
const SIGNED_IN = ['text: "Open menu.*"'];
const SIGNED_OUT = ['text: "Sign in"'];
const byId = (id) => [`id: ${yaml(id)}`];
const byText = (text) => [`text: ${yaml(text)}`];

// The e2e-auth screen is up until its sign-in or sign-out has finished, then
// replaces itself with Home. On the CI Mac that can take most of a minute
// after the "Open in" dialog. It may take a moment to come up after the link,
// so look for it first. Its going is not proof on its own (it may not have
// come up yet): the flow then waits for a positive sign, SIGNED_IN or
// SIGNED_OUT.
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

// The title of iOS's "Open in “The SHED”?" dialog for a link to the app's own scheme.
const OPEN_IN = "Open in .*";

export const smokeFlow = ({ games, secret, missing = {}, profile = "production" }) => {
  const app = APPS[profile];
  if (!app) throw new Error(`No app for the ${profile} build profile.`);
  // On a freshly erased simulator iOS asks "Open in “The SHED”?" for a link
  // to the app's own scheme, and the link waits behind it. Say Open when it
  // asks; once allowed it usually stops asking. A tap while the dialog is
  // still sliding in can miss it and leave it up, hiding the app (main's run
  // 46733982030 failed that way twice), so wait for it to settle and tap
  // again for as long as it stays.
  const link = (path) =>
    [
      `- openLink: ${yaml(`${app.scheme}://${path}`)}`,
      "- extendedWaitUntil:",
      `    visible: ${yaml(OPEN_IN)}`,
      "    timeout: 3000",
      "    optional: true",
      "- repeat:",
      "    while:",
      `      visible: ${yaml(OPEN_IN)}`,
      "    times: 5",
      "    commands:",
      "      - waitForAnimationToEnd:",
      "          timeout: 2000",
      '      - tapOn: "Open"',
    ].join("\n");
  const anyGame = byId(`games-open-(${games.join("|")})`);
  const lines = [
    `appId: ${app.bundleId}`,
    "---",
    "- launchApp:",
    "    clearState: true",
    "- waitForAnimationToEnd:",
    "    timeout: 10000",
    ...shot("01-start"),
    ...noErrors(SIGNED_OUT),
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
    link("home"),
    // Signed in, shown by the menu button only a signed-in top bar has. The
    // sign-in may still be finishing when Home opens.
    ...arrive(SIGNED_IN, 120000),
    "- waitForAnimationToEnd:",
    "    timeout: 5000",
    '- assertNotVisible: "Sign in"',
    ...shot("02-home"),
    ...noErrors(SIGNED_IN),
    link("world"),
    ...arrive(byId("world-title")),
    "- waitForAnimationToEnd:",
    "    timeout: 5000",
    ...shot("03-world"),
    ...noErrors(byId("world-title")),
  ];
  games.forEach((game, index) => {
    const number = String(index + 4).padStart(2, "0");
    lines.push(
      `# ${game}`,
      link("games"),
      ...arrive(anyGame),
      "- scrollUntilVisible:",
      "    element:",
      `      id: ${yaml(`games-open-${game}`)}`,
      "    timeout: 30000",
      // On the CI Mac a tap while the list is still settling (it has just
      // been pushed over the World) can do nothing: 2.14.124's run
      // 47046778853 tapped Shooter in both attempts, the app got the touch,
      // and the list stayed. So let it settle, and if the list is still
      // there after the tap (a game covers it), tap once more. A game that
      // really doesn't open still fails below.
      "- waitForAnimationToEnd:",
      "    timeout: 3000",
      "- tapOn:",
      `    id: ${yaml(`games-open-${game}`)}`,
      "- extendedWaitUntil:",
      "    visible:",
      '      text: "Back to the games"',
      "    timeout: 15000",
      "    optional: true",
      "- runFlow:",
      "    when:",
      "      visible:",
      `        id: ${yaml(`games-open-${game}`)}`,
      "    commands:",
      "      - tapOn:",
      `          id: ${yaml(`games-open-${game}`)}`,
      ...arrive(byText("Back to the games")),
      "- waitForAnimationToEnd:",
      "    timeout: 3000",
      ...shot(`${number}-game-${game}`),
      ...noErrors(byText("Back to the games")),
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
  lines.push(link("games"), "- waitForAnimationToEnd:", "    timeout: 3000", ...shot(`${String(games.length + 4).padStart(2, "0")}-games`), ...noErrors(anyGame));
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


const ENTITIES = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&amp;": "&" };

/**
 * One line on why a smoke attempt failed, for the job summary, even when
 * Maestro died before writing its report. `report` is the JUnit report (or
 * ""), `log` Maestro's own output, `code` its exit code, and `timedOut` true
 * when the attempt ran past `minutes` and was stopped.
 */
export const failureReason = ({ report = "", log = "", code, timedOut = false, minutes }) => {
  if (timedOut) return `Maestro ran past ${minutes} minutes and was stopped, so the attempt has no report`;
  const failure = report.match(/<failure[^>]*>([^<]*)/)?.[1]?.trim();
  if (failure) {
    const text = failure.replace(/&(?:lt|gt|quot|apos|amp);/g, (entity) => ENTITIES[entity]);
    // The driver's HTTP server on the simulator went away mid-flow.
    return /Failed to connect to \/?127\.0\.0\.1/.test(text) ? `${text} (Maestro's iOS driver stopped answering)` : text;
  }
  if (log.includes("iOS driver not ready in time")) {
    return "Maestro's iOS driver didn't start on the simulator in time, so the app was never opened (no Maestro report)";
  }
  const last = log
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /(?:Exception|Error)\b/.test(line) && !line.startsWith("at "))
    .at(-1);
  if (last) return `Maestro stopped with no report: ${last.slice(0, 300)}`;
  return `Maestro exited with code ${code} and wrote no report`;
};
