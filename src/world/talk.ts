import { BUBBLE_MS } from "../../shared/world";

const FLAP_MS = 130;
const TALK_SHORTEST_MS = BUBBLE_MS / 4;
const TALK_FREE_CHARS = 5;
const TALK_MS_PER_CHAR = 75;
export const FACE_MIN = 0.15;

export const talkMs = (text: string) => {
  const chars = Array.from(text.trim()).length;
  if (chars === 0) return 0;
  const wanted = TALK_SHORTEST_MS + Math.max(0, chars - TALK_FREE_CHARS) * TALK_MS_PER_CHAR;
  if (wanted <= TALK_SHORTEST_MS) return TALK_SHORTEST_MS;
  const pair = FLAP_MS * 2;
  return Math.min(BUBBLE_MS, Math.ceil(wanted / pair) * pair);
};

export const bubbleAge = (say: { at: number } | undefined, now: number): number | null => {
  if (!say) return null;
  const age = now - say.at;
  return age >= 0 && age < BUBBLE_MS ? age : null;
};

/** The same line said again within this is one line to the room, not two (`say` in convex/world.ts). */
const SAME_LINE_MS = 5000;

type Said = { text: string; at: number };

/**
 * Your own line, from when this phone first showed it. The server's copy carries the server's time, which this phone's
 * idea of the server's clock can be up to a second behind: the line then counted as not said yet, and its bubble went
 * away until the clock caught up. Someone else's text, or an older line of yours, is left as the server has it.
 */
export const asShown = (shown: Said | null, said: Said | undefined): Said | undefined =>
  shown && said && said.text === shown.text && Math.abs(said.at - shown.at) < SAME_LINE_MS ? shown : said;

/** `shown` once this phone's idea of the server's clock moves by `by`, so its bubble keeps its age; null once the server's copy is over too. */
export const shownAfter = (shown: Said | null, by: number, now: number): Said | null => {
  if (!shown || now - shown.at >= BUBBLE_MS + SAME_LINE_MS) return null;
  return by === 0 ? shown : { ...shown, at: shown.at + by };
};

export const talkAge = (say: { text: string; at: number } | undefined, now: number): number | null => {
  const age = bubbleAge(say, now);
  return say && age !== null && age < talkMs(say.text) ? age : null;
};

export const mouthAt = (talking: number | null, heading: number): boolean | undefined =>
  talking === null || Math.cos(heading) <= FACE_MIN ? undefined : Math.floor(talking / FLAP_MS) % 2 === 0;

export const nextFlapAt = (saidAt: number, talking: number) => saidAt + (Math.floor(talking / FLAP_MS) + 1) * FLAP_MS;

export const BUBBLE_IN_MS = 160;
export const BUBBLE_OUT_MS = 400;

export const bubbleFade = (age: number) =>
  age < 0 || age >= BUBBLE_MS ? 0 : Math.min(1, (age + 16) / BUBBLE_IN_MS, (BUBBLE_MS - age) / BUBBLE_OUT_MS);
