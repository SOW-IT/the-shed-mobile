// What an iOS check's screenshots must show, for checks whose flow can't assert it: inside a Plains map Maestro finds
// nothing on iOS, so a flow there can only tap by point and take screenshots. After such a check's flow passes,
// verify.mjs looks in the screenshots it names here for the sprite the check is about, and fails the check when the
// sprite isn't where the rule says (Fable on #1041 and #1043: counting changed pixels let a snail walking past stand
// in for a frozen hawk).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

/**
 * A sprite's opaque pixels at `size` screen pixels, as the app draws it with resizeMode "contain" in a size x size
 * box, mirrored when `flip`, and turned clockwise as an upright screenshot shows a sideways game: each is
 * [dx, dy, r, g, b] from the box's top left.
 * @param {{ width: number, height: number, data: Uint8Array }} art
 */
export const spritePixels = (art, size, flip, turned = true) => {
  const pixels = [];
  for (let ty = 0; ty < size; ty++) {
    for (let tx = 0; tx < size; tx++) {
      const [x0, y0] = [Math.floor((tx * art.width) / size), Math.floor((ty * art.height) / size)];
      const [x1, y1] = [Math.max(x0 + 1, Math.floor(((tx + 1) * art.width) / size)), Math.max(y0 + 1, Math.floor(((ty + 1) * art.height) / size))];
      let [r, g, b, alpha, n] = [0, 0, 0, 0, 0];
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * art.width + (flip ? art.width - 1 - x : x)) * 4;
          const a = art.data[i + 3];
          [r, g, b, alpha, n] = [r + art.data[i] * a, g + art.data[i + 1] * a, b + art.data[i + 2] * a, alpha + a, n + 1];
        }
      }
      // Only what is solid: an edge is blended with whatever is behind it.
      if (alpha / n < 245) continue;
      pixels.push(turned ? [size - 1 - ty, tx, r / alpha, g / alpha, b / alpha] : [tx, ty, r / alpha, g / alpha, b / alpha]);
    }
  }
  return pixels;
};

/**
 * Where in `region` (screenshot pixels) the sprite looks most like itself, at any of `sizes`, either way round: its
 * centre and its score, the mean colour distance (|dr| + |dg| + |db|) over its opaque pixels. Lower is closer.
 * @param {{ width: number, height: number, data: Uint8Array }} shot
 * @param {{ width: number, height: number, data: Uint8Array }} art
 * @param {number[]} sizes
 * @param {{ left: number, top: number, right: number, bottom: number }} region
 */
export const findSprite = (shot, art, sizes, region, { step = 3, turned = true } = {}) => {
  let best = { score: Infinity, x: 0, y: 0, size: 0, flip: false };
  for (const size of sizes) {
    for (const flip of [false, true]) {
      // Every third pixel is plenty to tell a hawk from grass, and three times quicker.
      const pixels = spritePixels(art, size, flip, turned).filter((_, i) => i % 3 === 0);
      for (let y = Math.max(0, region.top); y + size <= Math.min(shot.height, region.bottom); y += step) {
        for (let x = Math.max(0, region.left); x + size <= Math.min(shot.width, region.right); x += step) {
          const enough = best.score * pixels.length;
          let sum = 0;
          for (let k = 0; k < pixels.length && sum <= enough; k++) {
            const [dx, dy, r, g, b] = pixels[k];
            const i = ((y + dy) * shot.width + x + dx) * 4;
            sum += Math.abs(shot.data[i] - r) + Math.abs(shot.data[i + 1] - g) + Math.abs(shot.data[i + 2] - b);
          }
          if (sum < enough) best = { score: sum / pixels.length, x: x + size / 2, y: y + size / 2, size, flip };
        }
      }
    }
  }
  return best;
};

/**
 * An Archer's big hawk (Raptor's line) in The Plains 1 on the iPhone 17 Pro, seeded person 353 come in from the
 * Garden. The hawk only leaves its Archer for a monster the Archer has hit (`hawkFly` in shared/plains.ts), and the
 * check hits nothing, so it circles over the Archer: the region is the screenshot's top left quarter, around them.
 * Measured on two runs, 22 Dec 2026: the hawk scored 58 to 74 at 120 pixels; with no hawk out, the best look-alike
 * (the Archer's hair) scored 117. It moved 28 and 42 pixels between the two shots taken a quarter second apart.
 */
const HAWK = {
  art: "assets/images/plains/hawk-flying.png",
  sizes: [115, 120, 125],
  region: { left: 0.5, top: 0.045, right: 1, bottom: 0.27 },
  found: 92,
  moved: 10,
};

/**
 * @typedef {{ art: string, sizes: number[], region: { left: number, top: number, right: number, bottom: number }, found: number, moved: number }} Sprite
 * `region` in shares of the screenshot; `found`, the highest score that counts as the sprite; `moved`, the fewest
 * pixels it must have moved between the shots after.
 * @typedef {{ sprite: Sprite, before: string, after: [string, string] }} ShotRule
 * No sprite in `before` (the screenshot before the action), the sprite in both of `after`, and moved between them.
 */
/** @type {Record<string, ShotRule>} */
export const SHOT_CHECKS = {
  "plains-fourth-hawk": { sprite: HAWK, before: "check-plains-fourth-hawk-0", after: ["check-plains-fourth-hawk-1", "check-plains-fourth-hawk-2"] },
};

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/**
 * What check `name`'s screenshots in `dir` fail to show (`problems`, empty when they show it all or the check has no
 * rule), and whether the sprite was missing from every shot after the action with none before (`missed`): what a tap
 * that went nowhere leaves, so the check is worth running once more.
 * @param {string} name
 * @param {string} dir
 * @param {Record<string, ShotRule>} [rules]
 * @returns {{ problems: string[], missed: boolean }}
 */
export const judgeShots = (name, dir, rules = SHOT_CHECKS, root = ROOT) => {
  const rule = rules[name];
  if (!rule) return { problems: [], missed: false };
  const { sprite, before, after } = rule;
  const missing = [before, ...after].filter((shot) => !existsSync(join(dir, `${shot}.png`)));
  if (missing.length > 0) return { problems: [`no screenshot ${missing.join(", ")}`], missed: false };
  const art = PNG.sync.read(readFileSync(join(root, sprite.art)));
  const look = (shot) => {
    const image = PNG.sync.read(readFileSync(join(dir, `${shot}.png`)));
    const { left, top, right, bottom } = sprite.region;
    const region = { left: Math.round(left * image.width), top: Math.round(top * image.height), right: Math.round(right * image.width), bottom: Math.round(bottom * image.height) };
    return findSprite(image, art, sprite.sizes, region);
  };
  const what = sprite.art.split("/").at(-1).replace(/\.png$/, "");
  const at = (spot) => `(${spot.x}, ${spot.y}), scored ${spot.score.toFixed(0)}`;
  const problems = [];
  const first = look(before);
  const already = first.score <= sprite.found;
  if (already) problems.push(`${what} was already there before: ${at(first)}, at most ${sprite.found} counts`);
  const spots = after.map(look);
  spots.forEach((spot, i) => {
    if (spot.score > sprite.found) problems.push(`no ${what} in ${after[i]}: the closest, ${at(spot)}, over the ${sprite.found} that counts`);
  });
  const missed = !already && spots.every((spot) => spot.score > sprite.found);
  if (problems.length > 0) return { problems, missed };
  const moved = Math.hypot(spots[0].x - spots[1].x, spots[0].y - spots[1].y);
  return { problems: moved >= sprite.moved ? [] : [`${what} hung still: ${moved.toFixed(0)} pixels between ${after[0]} and ${after[1]}, under the ${sprite.moved} it takes`], missed: false };
};
