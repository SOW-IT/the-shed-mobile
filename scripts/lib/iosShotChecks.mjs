// What an iOS check's screenshots must show, for checks whose flow can't assert it: inside a Plains map Maestro finds
// nothing on iOS, so a flow there can only tap by point and take screenshots. After such a check's flow passes,
// verify.mjs compares the screenshots it names here, and fails the check when a part that must change didn't.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { changedWithin } from "./imageDiff.mjs";

/**
 * Where an Archer's circling hawk flies in The Plains 1 on the iPhone 17 Pro, as shares of the upright screenshot
 * (the game is turned sideways in it): over the Archer's head where they come in from the Garden, and none of the
 * Archer. The Archer stands still in it between the shots, so only the hawk (or a snail walking through) changes it.
 * On 22 Dec 2026 the hawk changed 6,513 of its pixels coming and 10,097 moving, the Archer's casting 0 below it.
 */
const OVER_THE_ARCHER = { left: 0.63, right: 0.846, top: 0.1, bottom: 0.205 };

/** Fewer changed pixels than this in the box is no hawk: it is about 90 pixels across. */
const HAWK_PIXELS = 1500;

/**
 * @typedef {{ what: string, before: string, after: string, box: { left: number, top: number, right: number, bottom: number }, least: number }} ShotRule
 * `before` and `after` are screenshot names (no .png); the check fails unless at least `least` pixels of `box` changed.
 */
/** @type {Record<string, ShotRule[]>} */
export const SHOT_CHECKS = {
  // Fable on #1041: the check passed with no hawk in either screenshot. The hawk is moved on the UI thread, so these
  // are its only check on a phone.
  "plains-fourth-hawk": [
    { what: "the hawk came when the skill was pressed", before: "check-plains-fourth-hawk-0", after: "check-plains-fourth-hawk-1", box: OVER_THE_ARCHER, least: HAWK_PIXELS },
    { what: "the hawk moved between two screenshots a quarter second apart", before: "check-plains-fourth-hawk-1", after: "check-plains-fourth-hawk-2", box: OVER_THE_ARCHER, least: HAWK_PIXELS },
  ],
};

/**
 * What check `name`'s screenshots in `dir` fail to show: an empty list when they show it all, or the check has no rules.
 * @param {string} name
 * @param {string} dir
 * @param {Record<string, ShotRule[]>} [rules]
 */
export const shotProblems = (name, dir, rules = SHOT_CHECKS) =>
  (rules[name] ?? []).flatMap(({ what, before, after, box, least }) => {
    const missing = [before, after].filter((shot) => !existsSync(join(dir, `${shot}.png`)));
    if (missing.length > 0) return [`${what}: no screenshot ${missing.join(" or ")}`];
    const result = changedWithin(readFileSync(join(dir, `${before}.png`)), readFileSync(join(dir, `${after}.png`)), box);
    if (result === null) return [`${what}: ${before} and ${after} are different sizes`];
    return result.changed >= least ? [] : [`${what}: only ${result.changed} pixels changed where it flies, of the ${least} it takes`];
  });
