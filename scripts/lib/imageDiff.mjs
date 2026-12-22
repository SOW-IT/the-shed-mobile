// Compares two screenshots the way a person would: a pixel counts as changed
// when its colour moved by more than `threshold` in YIQ space (perceived
// brightness weighs most, as in pixelmatch), so PNG encoder noise and a
// one-step anti-aliasing shift don't count. A screen is judged on the share
// of its pixels that changed.
import { PNG } from "pngjs";

// The largest YIQ distance between two colours (black and white).
const MAX_DELTA = 35215;

const yiq = (r, g, b) => [0.29889531 * r + 0.58662247 * g + 0.11448223 * b, 0.59597799 * r - 0.2741761 * g - 0.32180189 * b, 0.21147017 * r - 0.52261711 * g + 0.31114694 * b];

// Pixels with transparency are blended onto white first, as a browser shows them.
const onWhite = (data, i) => {
  const a = data[i + 3] / 255;
  return [255 + (data[i] - 255) * a, 255 + (data[i + 1] - 255) * a, 255 + (data[i + 2] - 255) * a];
};

const delta = (a, b, i) => {
  const [y1, i1, q1] = yiq(...onWhite(a, i));
  const [y2, i2, q2] = yiq(...onWhite(b, i));
  const dy = y1 - y2;
  const di = i1 - i2;
  const dq = q1 - q2;
  return 0.5053 * dy * dy + 0.299 * di * di + 0.1957 * dq * dq;
};

/**
 * @param {Buffer} before PNG bytes
 * @param {Buffer} after PNG bytes
 * @returns {{ sameSize: boolean, changed: number, pixels: number, ratio: number, box: { x: number, y: number, width: number, height: number } | null, diff: Buffer | null }}
 *   `box` bounds the changed pixels; `diff` is a PNG of the after screen,
 *   faded, with each changed pixel in red (null when nothing changed).
 */
export const compareImages = (before, after, { threshold = 0.1 } = {}) => {
  const a = PNG.sync.read(before);
  const b = PNG.sync.read(after);
  if (a.width !== b.width || a.height !== b.height) {
    return { sameSize: false, changed: b.width * b.height, pixels: b.width * b.height, ratio: 1, box: { x: 0, y: 0, width: b.width, height: b.height }, diff: null };
  }
  const limit = MAX_DELTA * threshold * threshold;
  const out = new PNG({ width: b.width, height: b.height });
  let changed = 0;
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -1, -1];
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      const i = (y * b.width + x) * 4;
      if (delta(a.data, b.data, i) > limit) {
        changed++;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        out.data.set([255, 0, 0, 255], i);
      } else {
        const [r, g, bl] = onWhite(b.data, i);
        const grey = 255 - (255 - (0.299 * r + 0.587 * g + 0.114 * bl)) * 0.2;
        out.data.set([grey, grey, grey, 255], i);
      }
    }
  }
  const pixels = b.width * b.height;
  return {
    sameSize: true,
    changed,
    pixels,
    ratio: changed / pixels,
    box: changed > 0 ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
    diff: changed > 0 ? PNG.sync.write(out) : null,
  };
};

/**
 * How many pixels changed inside one part of two same-sized screenshots, judged as compareImages judges a pixel.
 * `box` is in shares of the screenshot (0 to 1), so a check names the same place on any phone's resolution.
 * @param {Buffer} before PNG bytes
 * @param {Buffer} after PNG bytes
 * @param {{ left: number, top: number, right: number, bottom: number }} box
 * @returns {{ changed: number, pixels: number } | null} null when the screenshots differ in size
 */
export const changedWithin = (before, after, box, { threshold = 0.1 } = {}) => {
  const a = PNG.sync.read(before);
  const b = PNG.sync.read(after);
  if (a.width !== b.width || a.height !== b.height) return null;
  const limit = MAX_DELTA * threshold * threshold;
  const [x0, x1] = [Math.round(box.left * b.width), Math.round(box.right * b.width)];
  const [y0, y1] = [Math.round(box.top * b.height), Math.round(box.bottom * b.height)];
  let changed = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (delta(a.data, b.data, (y * b.width + x) * 4) > limit) changed++;
  return { changed, pixels: (x1 - x0) * (y1 - y0) };
};
