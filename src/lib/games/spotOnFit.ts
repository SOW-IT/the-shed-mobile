// How big a scale's word can be in its box. A word never breaks: the size
// shrinks until every word fits the box's width and the words wrap, at their
// spaces, onto at most two lines ("Undercooke-d" broke mid-word, Daniel 15 Dec
// 2026). Worked out from the font's own widths, so it's the same on every
// phone and testable without one.

/** FamiljenGrotesk-Bold's advance widths at 1 px, measured from the font (unlisted characters use FALLBACK). */
const WIDTHS: Readonly<Record<string, number>> = {
  " ": 0.2, "!": 0.3, '"': 0.475, "#": 0.6, $: 0.567, "%": 0.85, "&": 0.715, "'": 0.25, "(": 0.35, ")": 0.35, "*": 0.4, "+": 0.567, ",": 0.25, "-": 0.3, ".": 0.25, "/": 0.35,
  "0": 0.567, "1": 0.567, "2": 0.567, "3": 0.567, "4": 0.567, "5": 0.567, "6": 0.567, "7": 0.567, "8": 0.567, "9": 0.567, ":": 0.3, ";": 0.3, "?": 0.492, "@": 0.85,
  A: 0.625, B: 0.608, C: 0.625, D: 0.65, E: 0.55, F: 0.517, G: 0.65, H: 0.683, I: 0.267, J: 0.272, K: 0.633, L: 0.5, M: 0.892, N: 0.717, O: 0.667, P: 0.6, Q: 0.667, R: 0.608, S: 0.583, T: 0.575, U: 0.667, V: 0.625, W: 0.925, X: 0.625, Y: 0.567, Z: 0.592,
  a: 0.575, b: 0.575, c: 0.517, d: 0.575, e: 0.525, f: 0.333, g: 0.567, h: 0.567, i: 0.258, j: 0.258, k: 0.55, l: 0.262, m: 0.85, n: 0.567, o: 0.55, p: 0.575, q: 0.575, r: 0.392, s: 0.475, t: 0.333, u: 0.567, v: 0.517, w: 0.817, x: 0.517, y: 0.5, z: 0.475,
  "’": 0.25, "‘": 0.25, "“": 0.475, "”": 0.475, "–": 0.6, "—": 0.9, "…": 0.6, é: 0.525,
};
/** Wider than most letters, so an unlisted one errs towards a smaller size. */
const FALLBACK = 0.7;
/** Room for kerning and the platforms' rounding: a word is taken as this much wider than its letters add up to. */
const SLACK = 1.05;

/** `text`'s width at `size` px, with the slack. */
export const textWidth = (text: string, size: number): number => [...text].reduce((sum, ch) => sum + (WIDTHS[ch] ?? FALLBACK), 0) * size * SLACK;

/** How many lines `words` take wrapped at their spaces in `width` px at `size`; Infinity when a word alone is too wide. */
const linesAt = (words: readonly string[], width: number, size: number): number => {
  let lines = 0;
  let line = "";
  for (const word of words) {
    if (textWidth(word, size) > width) return Infinity;
    const joined = line ? `${line} ${word}` : word;
    if (line && textWidth(joined, size) > width) {
      lines += 1;
      line = word;
    } else line = joined;
  }
  return lines + (line ? 1 : 0);
};

/**
 * The biggest size from `max` down to `min`, in half-pixel steps, at which
 * `text` wraps at its spaces into at most `lines` lines of `width` px with no
 * word broken. `min` when even that doesn't fit (the box is then too small:
 * the scale's words are written to fit it at `min`).
 */
export const fitSize = (text: string, width: number, { max, min, lines = 2 }: { max: number; min: number; lines?: number }): number => {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || width <= 0) return min;
  for (let size = max; size > min; size -= 0.5) if (linesAt(words, width, size) <= lines) return size;
  return min;
};

/** Whether `text` fits `width` at `size` in `lines` lines without a broken word: for tests. */
export const fitsAt = (text: string, width: number, size: number, lines = 2): boolean => linesAt(text.trim().split(/\s+/).filter(Boolean), width, size) <= lines;

/**
 * The size to set on a scale word in its box, `room` px wide, when the
 * phone's text size multiplies every size set by `fontScale`: the fit is made
 * in the room left after it, so the word as drawn (size × fontScale) fits too,
 * down to the 13 px every bundled word fits at (as drawn).
 */
export const endSize = (word: string, room: number, fontScale: number, small: boolean): number => {
  const scale = fontScale > 0 ? fontScale : 1;
  return fitSize(word, room / scale, { max: small ? 18 : 22, min: 13 / scale });
};

/**
 * The pass screen's name, as big as fits the band `width` px wide: on one
 * line from 52 down to 30, then on two lines from 40 down to 14, so a long
 * name never breaks mid-word and leaves room for the rest of the band: the
 * longest name of the widest letter (16 Ws) fits a 280 px band at 17.
 */
export const nameSize = (name: string, width: number): number => {
  const one = fitSize(name, width, { max: 52, min: 30, lines: 1 });
  return fitsAt(name, width, one, 1) ? one : fitSize(name, width, { max: 40, min: 14, lines: 2 });
};
