// After an iOS check fails, verify relaunches the app before the next one.
//
// A check that fails or times out stops wherever it was: a sheet open, the
// keyboard up, a game mid-run, the World still loading. Every check after it
// starts from that screen. In #696's full iOS passes on 1 Dec 2026 one failure
// was followed by every later check failing at its first step: 16 of 22 after
// games-landscape, 6 World checks in a row after backyard-chat timed out (each
// failing after 72 s on "world-title is visible"). A pass then said "10 of 22
// failed" when one had, and the agent re-ran the whole pass to find out which.
//
// Checks that pass leave the app as it is (a relaunch costs 15 to 30 s), so a
// green pass takes as long as before.

/**
 * The device to landscape and back, so Maestro reads the screen size afresh,
 * then a wait for the turn to settle. Maestro's driver keeps the size from
 * when it last looked: after a check failed in a sideways game it still
 * thought the screen 402 points tall, so the relaunch found nothing below
 * that (the Games list's Hop tile is at 490) and failed, and every check after
 * arcade-podium was skipped: 58 of 58 "failed" in the 15 Dec 2026 nightly.
 * verify.mjs runs these before each check too.
 */
export const UPRIGHT_STEPS = ["- setOrientation: LANDSCAPE_LEFT", "- setOrientation: PORTRAIT", "- waitForAnimationToEnd:", "    timeout: 5000"];

/**
 * One tap on the status bar's clock, for a fresh Maestro driver's first tap.
 * The first touch a driver sends can be lost: the simulator registers XCTest's
 * virtual touchscreen twice ("unknown digitizer" in its system log), drops the
 * finger's lift, and cancels the touch when that touchscreen goes, so the
 * button sees a press and no tap. On 18 Dec 2026 that happened to 6 of 104
 * drivers' first taps and 1 of their 2,120 later ones. A driver starts with
 * the route pass, which taps nothing, and lasts until verify restarts it with
 * the app after a hung reset (after world-map-gestures, every run). So the
 * first tap was a check's: in the World's checks, the character editor's close
 * (the route pass ends on /world?sheet=character). Lost, the editor stayed
 * open and the check failed 30 s later on "world-title is visible":
 * plains-skill-tree in 2 of 9 runs that day (devotional-invite lost its first
 * tap the same way). On a fresh driver after a hung reset, the fault landed on
 * this tap instead (22:30, run 1 of #1015's checks) and the check passed.
 *
 * Only where the status bar shows (the Org screen, or the app's first screen
 * after a relaunch): SpringBoard takes the tap there and the app gets no touch. The Plains field, mahjong and a game in play hide it,
 * and the tap would land on them. Retry is off, so a tap that changes nothing
 * isn't sent again.
 */
export const WARM_UP_TAP = ["- tapOn:", '    point: "15%,2%"', "    retryTapIfNoChange: false", "    waitToSettleTimeoutMs: 500"];

export const CLOSE_PEOPLE = ["- runFlow:", "    when:", "      visible:", "        id: world-people-x", "    commands:", "      - tapOn:", "          id: world-people-x"];

/**
 * The reset verify.mjs runs before each check: UPRIGHT_STEPS, and the warm-up
 * tap only for a driver it has just restarted along with the app (the app is
 * then on its first screen, with the status bar). An ordinary reset has no tap:
 * the check before can have ended where the status bar is hidden.
 * @param {boolean} freshDriver
 */
export const resetSteps = (freshDriver) => [...UPRIGHT_STEPS, ...(freshDriver ? WARM_UP_TAP : [])];

/** How many times the flow opens the Games list while the app loads. */
export const RELAUNCH_TRIES = 12;

/** The Org screen's menu button, there only when signed in: "Open menu", or "Open menu, 3 to action" (TopBar.tsx). */
const SIGNED_IN = "Open menu.*";

/** How many times the flow signs in again when the app is still signed out. */
export const SIGN_IN_RETRIES = 3;

/**
 * The Maestro flow run once the app has been stopped and opened again from
 * Metro: turn the device upright afresh (UPRIGHT_STEPS), open the Games list until its first tile shows (the app may still be
 * loading its bundle, and a link opened before it has loaded does nothing),
 * sign in as the admin, check on the Org screen that it worked, tap its status
 * bar (WARM_UP_TAP) and end on the Games list.
 *
 * It used to sign in first, while the app was starting and renewing the
 * session it had saved, and the sign-in sometimes didn't last: 2 of 9
 * relaunches left the app signed out (12 Dec 2026). Nothing said so, as it
 * looked for "Sign in" on the Games list, which never shows those words, and a
 * later check failed instead (leaderboard-hub, on "You: 31st"). The Org
 * screen's bar shows "Sign in" signed out and the menu's button signed in.
 * @param {{ bundleId: string, scheme: string, adminEmail: string, secret: string, tries?: number }} options
 */
export const relaunchFlow = ({ bundleId, scheme, adminEmail, secret, tries = RELAUNCH_TRIES }) => {
  const openGames = [
    "- repeat:",
    "    while:",
    "      notVisible:",
    "        id: games-open-hop",
    `    times: ${tries}`,
    "    commands:",
    `      - openLink: "${scheme}://games"`,
    "      - waitForAnimationToEnd:",
    "          timeout: 5000",
    "- assertVisible:",
    "    id: games-open-hop",
  ];
  const signIn = [
    `- openLink: "${scheme}://e2e-auth?email=${encodeURIComponent(adminEmail)}&secret=${secret}"`,
    "- waitForAnimationToEnd:",
    "    timeout: 8000",
    `- openLink: "${scheme}://org"`,
    "- waitForAnimationToEnd:",
    "    timeout: 8000",
  ];
  return [
    `appId: ${bundleId}`,
    "---",
    ...UPRIGHT_STEPS,
    ...openGames,
    ...signIn,
    "- repeat:",
    "    while:",
    `      notVisible: "${SIGNED_IN}"`,
    `    times: ${SIGN_IN_RETRIES}`,
    "    commands:",
    ...signIn.map((line) => `      ${line}`),
    `- assertVisible: "${SIGNED_IN}"`,
    ...WARM_UP_TAP,
    ...openGames,
    "",
  ].join("\n");
};

/**
 * Tracks whether the next check needs a fresh app. `failed(name)` after a
 * check (or its upright reset) fails; `take()` before each check says which
 * failure the relaunch follows, once, or null when none is needed.
 */
export const relaunchTracker = () => {
  let after = null;
  return {
    failed: (name) => {
      after = name;
    },
    take: () => {
      const name = after;
      after = null;
      return name;
    },
  };
};
