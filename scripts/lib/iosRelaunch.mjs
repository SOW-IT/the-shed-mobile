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

/** How many times the flow opens the Games list while the app loads. */
export const RELAUNCH_TRIES = 12;

/**
 * The Maestro flow run once the app has been stopped and opened again from
 * Metro: sign in as the admin, as the route pass does, then open the Games
 * list until its first tile shows (the app may still be loading its bundle,
 * and a link opened before it has loaded does nothing).
 * @param {{ bundleId: string, scheme: string, adminEmail: string, secret: string, tries?: number }} options
 */
export const relaunchFlow = ({ bundleId, scheme, adminEmail, secret, tries = RELAUNCH_TRIES }) =>
  [
    `appId: ${bundleId}`,
    "---",
    `- openLink: "${scheme}://e2e-auth?email=${encodeURIComponent(adminEmail)}&secret=${secret}"`,
    "- waitForAnimationToEnd:",
    "    timeout: 8000",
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
    '- assertNotVisible: "Sign in"',
    "",
  ].join("\n");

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
