import type { BeatSongId } from "../../../shared/games";
import { BEAT_SONGS } from "./beatCharts";
import { BEAT } from "./beatTuning";

type BeatNote = { index: number; at: number; lane: number };
type BeatSong = { id: BeatSongId; title: string; level: string; bpm: number; seconds: number; notes: readonly BeatNote[] };

export const SONGS: readonly BeatSong[] = BEAT_SONGS.map((song) => ({
  id: song.id,
  title: song.title,
  level: song.level,
  bpm: song.bpm,
  seconds: song.durationMs / 1000,
  notes: song.notes.map(([ms, lane], index) => ({ index, at: ms / 1000, lane })),
}));

export const songOf = (id: string): BeatSong => SONGS.find((song) => song.id === id) ?? SONGS[0];

export const WAITING = 0;
export const PERFECT = 1;
export const GOOD = 2;
export const MISS = 3;
export const OFF_BEAT = 4;
export type Mark = typeof WAITING | typeof PERFECT | typeof GOOD | typeof MISS;

type Strike = { mark: Exclude<Mark, typeof WAITING> | typeof OFF_BEAT; lane: number; at: number };

export type BeatState = {
  song: BeatSongId;
  time: number;
  marks: readonly Mark[];
  perfects: number;
  goods: number;
  misses: number;
  strays: number;
  reached: number;
  breaks: readonly number[];
  combo: number;
  bestCombo: number;
  last: Strike | null;
  struck: readonly Strike[];
  score: number;
  over: boolean;
};

const CLEAR_ROAD = 0.1;

export const leadInFor = (song: BeatSongId, fall: number): number => Math.max(BEAT.leadIn, fall + CLEAR_ROAD - songOf(song).notes[0].at);

export const newBeat = (song: BeatSongId, fall = 0): BeatState => ({
  song,
  time: -leadInFor(song, fall),
  marks: songOf(song).notes.map(() => WAITING),
  perfects: 0,
  goods: 0,
  misses: 0,
  strays: 0,
  reached: -leadInFor(song, fall),
  breaks: [],
  combo: 0,
  bestCombo: 0,
  last: null,
  struck: [],
  score: 0,
  over: false,
});

export const scoreFor = ({ perfects, goods, strays, bestCombo }: Pick<BeatState, "perfects" | "goods" | "strays" | "bestCombo">, notes: number): number =>
  Math.round((BEAT.accuracyScore * (perfects + goods * BEAT.goodWorth)) / (notes + strays) + (BEAT.comboScore * bestCombo) / notes);

const withStrike = (state: BeatState, strike: Strike): Pick<BeatState, "last" | "struck"> => ({
  last: strike,
  struck: [...state.struck.filter((one) => Math.abs(strike.at - one.at) < BEAT.strikeShown), strike],
});

const combosIn = (marks: readonly Mark[], breaks: readonly number[]): Pick<BeatState, "combo" | "bestCombo"> => {
  let combo = 0;
  let bestCombo = 0;
  for (let i = 0; i <= marks.length; i++) {
    if (marks[i] === MISS || breaks.includes(i)) combo = 0;
    if (marks[i] === PERFECT || marks[i] === GOOD) combo += 1;
    bestCombo = Math.max(bestCombo, combo);
  }
  return { combo, bestCombo };
};

const mark = (state: BeatState, note: BeatNote, as: Exclude<Mark, typeof WAITING>, at: number): BeatState => {
  const marks = state.marks.map((was, i) => (i === note.index ? as : was));
  const next = {
    ...state,
    marks,
    perfects: state.perfects + (as === PERFECT ? 1 : 0),
    goods: state.goods + (as === GOOD ? 1 : 0),
    misses: state.misses + (as === MISS ? 1 : 0),
    ...combosIn(marks, state.breaks),
    ...withStrike(state, { mark: as, lane: note.lane, at }),
  };
  return { ...next, score: scoreFor(next, state.marks.length) };
};

const missBefore = (state: BeatState, passed: number, at: number): BeatState => {
  let next = state;
  for (const note of songOf(state.song).notes) {
    if (note.at >= passed) break;
    if (next.marks[note.index] === WAITING) next = mark(next, note, MISS, at);
  }
  return next;
};

export const playTo = (state: BeatState, time: number): BeatState => {
  if (state.over) return state;
  const song = songOf(state.song);
  const ended = time >= song.seconds;
  const passed = ended ? Infinity : time - BEAT.good - BEAT.grace;
  const next = missBefore({ ...state, time, reached: Math.max(state.reached, time) }, passed, time);
  return ended ? { ...next, over: true } : next;
};

const offBeat = (state: BeatState, lane: number, at: number): BeatState => {
  const { notes } = songOf(state.song);
  const started = at >= notes[0].at - BEAT.early && at <= notes[notes.length - 1].at + BEAT.good;
  const replayed = state.time < state.reached || at < state.reached - BEAT.grace;
  const late = notes.some((note) => note.lane === lane && (state.marks[note.index] === MISS || state.marks[note.index] === WAITING) && Math.abs(note.at - at) <= BEAT.early);
  const bounced = state.struck.some((one) => one.lane === lane && Math.abs(at - one.at) < BEAT.bounce);
  if (!started || replayed || late || bounced) return state;
  const played = state.marks.findLastIndex((one) => one !== WAITING) + 1;
  const next = { ...state, strays: state.strays + 1, breaks: [...state.breaks, played], combo: 0, ...withStrike(state, { mark: OFF_BEAT, lane, at }) };
  return { ...next, score: scoreFor(next, state.marks.length) };
};

export const hit = (state: BeatState, lane: number, at: number): BeatState => {
  if (state.over) return state;
  const note = songOf(state.song).notes.find((each) => each.lane === lane && state.marks[each.index] === WAITING && each.at >= at - BEAT.good);
  if (!note || note.at - at > BEAT.early) return offBeat(state, lane, at);
  const off = Math.abs(at - note.at);
  return mark(missBefore(state, at - BEAT.good, at), note, off <= BEAT.perfect ? PERFECT : off <= BEAT.good ? GOOD : MISS, at);
};

type SeenNote = BeatNote & { along: number };

export const notesInView = (state: BeatState, fall: number): SeenNote[] =>
  songOf(state.song)
    .notes.filter((note) => note.at - state.time <= fall && note.at - state.time > -BEAT.good && state.marks[note.index] === WAITING)
    .map((note) => ({ ...note, along: 1 - (note.at - state.time) / fall }));

export const markLine = (state: BeatState): string | null => {
  const { last } = state;
  if (!last || state.time - last.at > BEAT.markShown || state.time < last.at - BEAT.good) return null;
  return last.mark === PERFECT ? "Perfect" : last.mark === GOOD ? "Good" : last.mark === OFF_BEAT ? "Off beat" : "Miss";
};

export const autoPlay = (state: BeatState, time: number, target: number): BeatState => {
  let next = state;
  for (const note of songOf(state.song).notes) {
    if (note.at > time) break;
    if (next.marks[note.index] === WAITING && next.score < target) next = hit(next, note.lane, note.at);
  }
  next = playTo(next, time);
  return next.score >= target ? { ...next, over: true } : next;
};

export const resumeAt = (time: number): number => (time <= -BEAT.leadIn ? time : Math.max(-BEAT.leadIn, time - BEAT.rewind));

export const overLine = (state: BeatState): string =>
  `${songOf(state.song).title}: ${state.perfects} perfect, ${state.goods} good, ${state.misses} missed${state.strays > 0 ? `, ${state.strays} off beat` : ""}. Longest combo ${state.bestCombo}.`;
