import { random } from "./random";
import { GNOME } from "./gnomeTuning";

type Kind = "gnome" | "sunflower";

type Slot = { at: number; up: number; kind: Kind };

export type Pop = Slot & { id: number; hole: number };

type Struck = { at: number; points: number; word: string; reaction: number | null };

export type Showing = Pop & { shownAt: number | null; seenMs: number; struck: Struck | null };

export type Mark = { id: number; hole: number; at: number; points: number; word: string };

export type GnomeState = {
  seed: number;
  pace: number;
  time: number;
  over: boolean;
  score: number;
  frameAt: number | null;
  pops: readonly Pop[];
  next: number;
  showing: readonly Showing[];
  marks: readonly Mark[];
  marked: number;
  shown: number;
  hits: number;
  timed: number;
  reactionTotal: number;
  best: number | null;
  sunflowers: number;
  strays: number;
};

export const HOLES = GNOME.columns * GNOME.rows;
const HOLE_IDS = Array.from({ length: HOLES }, (_, hole) => hole);
const SAME_CLOCK_MS = 5000;
const SAME_MOMENT = 1e-9;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const lerp = (from: number, to: number, share: number) => from + (to - from) * share;

const roundShare = (at: number) => clamp01((at - GNOME.leadIn) / (GNOME.roundSeconds - GNOME.leadIn));

const groupSize = (pop: number, share: number) => {
  if (share < GNOME.pairsFrom) return 1;
  if (share < GNOME.crowdFrom) return pop % 3 === 2 ? 2 : 1;
  if (pop % 5 === 0) return 3;
  return pop % 2 === 1 ? 2 : 1;
};

const isSunflowerSlot = (item: number) => (item * 7 + 2) % 11 < 2;

const buildTimeline = (): readonly Slot[] => {
  const slots: Slot[] = [];
  let at = GNOME.leadIn;
  let item = 0;
  for (let pop = 0; ; pop++) {
    const share = roundShare(at);
    const up = lerp(GNOME.upSeconds.first, GNOME.upSeconds.last, share);
    if (at + up > GNOME.roundSeconds) return slots;
    let sunflowerInGroup = false;
    for (let i = 0; i < groupSize(pop, share); i++, item++) {
      const sunflower: boolean = pop >= GNOME.calmPops && !sunflowerInGroup && isSunflowerSlot(item);
      sunflowerInGroup ||= sunflower;
      slots.push(
        sunflower
          ? { at, up: Math.min(up * GNOME.sunflowerUpScale, GNOME.roundSeconds - at), kind: "sunflower" }
          : { at, up, kind: "gnome" }
      );
    }
    at += lerp(GNOME.gapSeconds.first, GNOME.gapSeconds.last, share);
  }
};

export const TIMELINE = buildTimeline();

export const GNOMES_IN_ROUND = TIMELINE.filter((slot) => slot.kind === "gnome").length;

export const maxGnomeScore = () => GNOMES_IN_ROUND * GNOME.points.most;

const leavesAt = (slot: Slot) => slot.at + slot.up + Math.max(GNOME.duckSeconds, GNOME.lateGrace);

export const schedule = (seed: number): readonly Pop[] => {
  const rng = { seed };
  const freeFrom = HOLE_IDS.map(() => -Infinity);
  return TIMELINE.map((slot, id) => {
    const free = HOLE_IDS.filter((hole) => freeFrom[hole] <= slot.at);
    const choices = free.length > 0 ? free : [HOLE_IDS.reduce((soonest, hole) => (freeFrom[hole] < freeFrom[soonest] ? hole : soonest), 0)];
    const hole = choices[Math.min(choices.length - 1, Math.floor(random(rng) * choices.length))];
    freeFrom[hole] = leavesAt(slot) + GNOME.holeRest;
    return { ...slot, id, hole };
  });
};

export const newRound = (seed: number, pace = 1): GnomeState => ({
  seed,
  pace,
  time: 0,
  over: false,
  score: 0,
  frameAt: null,
  pops: schedule(seed),
  next: 0,
  showing: [],
  marks: [],
  marked: 0,
  shown: 0,
  hits: 0,
  timed: 0,
  reactionTotal: 0,
  best: null,
  sunflowers: 0,
  strays: 0,
});

export const pointsFor = (reactionMs: number): number => {
  if (reactionMs < GNOME.reactionMs.guess) return GNOME.points.guess;
  const points = Math.round((GNOME.points.most * GNOME.reactionMs.full) / reactionMs);
  return Math.min(GNOME.points.most, Math.max(GNOME.points.least, points));
};

export const wordFor = (reactionMs: number): string => {
  if (reactionMs < GNOME.reactionMs.guess) return GNOME.guessWord;
  return GNOME.words.find((band) => reactionMs <= band.within)?.word ?? GNOME.slowWord;
};

export const touchTime = (stamp: number, now: number): number => {
  const age = now - stamp;
  return Number.isFinite(age) && age >= 0 && age <= SAME_CLOCK_MS ? stamp : now;
};

const goneAt = (item: Showing) => (item.struck ? item.struck.at + GNOME.sinkAfter + GNOME.duckSeconds : leavesAt(item) + GNOME.holeRest);

export const stepRound = (state: GnomeState, dt: number, now: number): GnomeState => {
  if (state.over) return state;
  const time = Math.min(GNOME.roundSeconds, state.time + dt * state.pace);
  let next = state.next;
  const arrived: Showing[] = [];
  while (next < state.pops.length && state.pops[next].at <= time + SAME_MOMENT) {
    arrived.push({ ...state.pops[next], shownAt: now, seenMs: 0, struck: null });
    next++;
  }
  const showing = [...state.showing, ...arrived]
    .filter((item) => goneAt(item) > time)
    .map((item) => (item.shownAt === null && !item.struck ? { ...item, shownAt: now } : item));
  return {
    ...state,
    time,
    over: time >= GNOME.roundSeconds,
    frameAt: now,
    next,
    showing,
    marks: time >= GNOME.roundSeconds ? [] : state.marks.filter((mark) => time - mark.at < GNOME.markSeconds),
    shown: state.shown + arrived.filter((item) => item.kind === "gnome").length,
  };
};

const seenBy = (item: Showing, at: number) => item.seenMs + (item.shownAt === null ? 0 : Math.max(0, at - item.shownAt));

export const holdClock = (state: GnomeState): GnomeState => ({
  ...state,
  frameAt: null,
  showing: state.showing.map((item) => (item.struck ? item : { ...item, seenMs: seenBy(item, state.frameAt ?? item.shownAt ?? 0), shownAt: null })),
});

const roundTimeOf = (state: GnomeState, tapAt: number) =>
  state.frameAt === null ? state.time : state.time + ((tapAt - state.frameAt) * state.pace) / 1000;

const withMark = (state: GnomeState, hole: number, points: number, word: string): GnomeState => ({
  ...state,
  marked: state.marked + 1,
  marks: [...state.marks.filter((mark) => mark.hole !== hole), { id: state.marked, hole, at: state.time, points, word }],
  score: Math.max(0, state.score + points),
});

const strike = (state: GnomeState, target: Showing, struck: Struck): GnomeState => ({
  ...state,
  showing: state.showing.map((item) => (item.id === target.id ? { ...item, struck } : item)),
});

export const tapHole = (state: GnomeState, hole: number, tapAt: number): GnomeState => {
  if (state.over || hole < 0 || hole >= HOLES) return state;
  const at = roundTimeOf(state, tapAt);
  const here = state.showing.filter((item) => item.hole === hole);
  const target = here.find((item) => !item.struck && (item.shownAt !== null || item.seenMs > 0) && at >= item.at && at < item.at + item.up);
  if (target?.kind === "sunflower") {
    const hit = strike(state, target, { at: state.time, points: -GNOME.points.sunflower, word: GNOME.sunflowerWord, reaction: null });
    return { ...withMark(hit, hole, -GNOME.points.sunflower, GNOME.sunflowerWord), sunflowers: state.sunflowers + 1 };
  }
  if (target) {
    const reaction = Math.round(target.seenMs + (target.shownAt === null ? 0 : Math.max(0, tapAt - target.shownAt)));
    const guess = reaction < GNOME.reactionMs.guess;
    const points = pointsFor(reaction);
    const word = wordFor(reaction);
    const hit = strike(state, target, { at: state.time, points, word, reaction: guess ? null : reaction });
    return {
      ...withMark(hit, hole, points, word),
      hits: state.hits + 1,
      timed: state.timed + (guess ? 0 : 1),
      reactionTotal: state.reactionTotal + (guess ? 0 : reaction),
      best: guess ? state.best : Math.min(state.best ?? reaction, reaction),
    };
  }
  if (here.some((item) => item.struck)) return state;
  if (here.some((item) => item.kind === "gnome" && at >= item.at + item.up && at < item.at + item.up + GNOME.lateGrace)) {
    return withMark(state, hole, 0, GNOME.lateWord);
  }
  return { ...withMark(state, hole, -GNOME.points.empty, GNOME.emptyWord), strays: state.strays + 1 };
};

export const autoStep = (target: number) => (state: GnomeState, dt: number, now: number): GnomeState => {
  let next = stepRound(state, dt, now);
  for (const item of next.showing) {
    if (item.kind === "gnome" && !item.struck && item.shownAt !== null && now - item.shownAt >= GNOME.autoReactionMs) {
      next = tapHole(next, item.hole, item.shownAt + GNOME.autoReactionMs);
    }
  }
  return next.score >= target ? { ...next, over: true } : next;
};

type RoundStats = { hit: number; shown: number; guesses: number; averageMs: number | null; bestMs: number | null };

export const roundStats = (state: GnomeState): RoundStats => ({
  hit: state.hits,
  shown: state.shown,
  guesses: state.hits - state.timed,
  averageMs: state.timed > 0 ? Math.round(state.reactionTotal / state.timed) : null,
  bestMs: state.best,
});

export const secondsLeft = (state: GnomeState) => Math.max(0, Math.ceil(GNOME.roundSeconds - state.time));

export const roundShareGone = (state: GnomeState) => clamp01(state.time / GNOME.roundSeconds);

type Look = { rise: number; struck: boolean; drooped: boolean };

const easeOut = (share: number) => 1 - (1 - share) * (1 - share);

export const lookOf = (item: Showing, time: number, calm: boolean): Look => {
  const up = item.struck ? item.struck.at + GNOME.sinkAfter : item.at + item.up;
  const rising = calm ? 1 : easeOut(clamp01((time - item.at) / GNOME.popSeconds));
  const ducking = calm ? (time >= up ? 0 : 1) : 1 - clamp01((time - up) / GNOME.duckSeconds);
  return { rise: Math.min(rising, ducking), struck: item.struck !== null && item.struck.points > 0, drooped: item.struck !== null && item.kind === "sunflower" };
};

export const markLift = (mark: Mark, time: number, calm: boolean) => (calm ? 0 : easeOut(clamp01((time - mark.at) / GNOME.markSeconds)));

export type BedCell = { hole: number; row: number; x: number; y: number; width: number; height: number; ground: number; pot: boolean; sprite: number };

const isPot = (hole: number) => (Math.floor(hole / GNOME.columns) + (hole % GNOME.columns)) % 2 === 1;

const rowHeight = (height: number) => Math.max(1, (height - GNOME.bed.top - GNOME.bed.bottom) / GNOME.rows);

export const bedLayout = (width: number, height: number): BedCell[] => {
  const cellWidth = width / GNOME.columns;
  const cellHeight = rowHeight(height);
  const { least, most, ofRow, ofColumn } = GNOME.bed.sprite;
  const sprite = Math.round(Math.min(most, Math.max(least, cellHeight * ofRow), cellWidth * ofColumn));
  return HOLE_IDS.map((hole) => {
    const row = Math.floor(hole / GNOME.columns);
    const y = GNOME.bed.top + row * cellHeight;
    return { hole, row, x: (hole % GNOME.columns) * cellWidth, y, width: cellWidth, height: cellHeight, ground: y + cellHeight * GNOME.bed.groundShare, pot: isPot(hole), sprite };
  });
};

export const holeAt = (x: number, y: number, width: number, height: number): number | null => {
  const column = Math.floor((x / width) * GNOME.columns);
  const row = Math.floor((y - GNOME.bed.top) / rowHeight(height));
  if (column < 0 || column >= GNOME.columns || row < 0 || row >= GNOME.rows) return null;
  return row * GNOME.columns + column;
};

export const GNOME_PREVIEWS = ["start", "busy"] as const;
export type GnomePreview = (typeof GNOME_PREVIEWS)[number];

export const isGnomePreview = (value: string): value is GnomePreview => (GNOME_PREVIEWS as readonly string[]).includes(value);

const PREVIEW_SEED = 7;
const PREVIEW_FRAME_MS = 1000 / 60;

const playTo = (state: GnomeState, seconds: number) => {
  let next = state;
  let now = 0;
  while (next.time < seconds) {
    now += PREVIEW_FRAME_MS;
    next = stepRound(next, PREVIEW_FRAME_MS / 1000, now);
  }
  return { state: next, now };
};

export const previewRound = (preview: GnomePreview): GnomeState => {
  if (preview === "start") return playTo(newRound(PREVIEW_SEED), GNOME.leadIn + 0.2).state;
  const upAt = (at: number, kind: Kind) => TIMELINE.filter((slot) => slot.kind === kind && slot.at <= at && slot.at + slot.up > at + 0.4).length;
  const moment = TIMELINE.find((slot) => slot.at > 40 && upAt(slot.at + 0.12, "gnome") >= 3 && upAt(slot.at + 0.12, "sunflower") >= 1);
  const { state, now } = playTo(newRound(PREVIEW_SEED), (moment?.at ?? 44) + 0.12);
  const gnome = state.showing.find((item) => item.kind === "gnome" && item.shownAt !== null);
  const sunflower = state.showing.find((item) => item.kind === "sunflower");
  const empty = HOLE_IDS.find((hole) => !state.showing.some((item) => item.hole === hole));
  let shown = { ...state, score: 4_860, hits: 51, shown: 58 };
  if (gnome?.shownAt != null) shown = tapHole(shown, gnome.hole, gnome.shownAt + 230);
  if (sunflower) shown = tapHole(shown, sunflower.hole, now);
  if (empty !== undefined) shown = tapHole(shown, empty, now);
  return stepRound(shown, 0.2, now + 200);
};
