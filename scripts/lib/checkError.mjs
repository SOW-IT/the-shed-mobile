// What a web check reports when a step throws. Playwright's message starts
// "locator.waitFor: Timeout 30000ms exceeded." and names what it was waiting
// for only on the lines after (its call log). The checks used to keep the
// first line alone, so a report read "TimeoutError: locator.waitFor: Timeout
// 30000ms exceeded." and nobody could tell which of a check's waits it was
// without rerunning it (person-card has three 30-second waits; it failed
// that way on four branches on 3 Dec). This keeps the first line and adds
// the wait from the call log and the check's own line it came from.

// Terminal colours in Playwright's call log ("\u001b[2m … \u001b[22m").
const COLOURS = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** One line for the report: the error's first line, then (what it waited for, at which line of the check). */
export const failureLine = (error) => {
  const text = String(error).replace(COLOURS, "");
  const first = text.split("\n")[0];
  const waiting = text.match(/^\s*- (waiting for .+?)\s*$/m)?.[1];
  const stack = typeof error?.stack === "string" ? error.stack.replace(COLOURS, "") : "";
  const at = stack.match(/([\w.-]+\.web\.mjs):(\d+):\d+/);
  const extras = [waiting, at ? `at ${at[1]}:${at[2]}` : undefined].filter(Boolean);
  return extras.length === 0 ? first : `${first} (${extras.join(", ")})`;
};
