import { describe, expect, test } from "vitest";
import { SCORE_LIMITS } from "../../../shared/games";
import {
  autoStep,
  isGnomePreview,
  previewRound,
  bedLayout,
  holeAt,
  GNOMES_IN_ROUND,
  holdClock,
  HOLES,
  lookOf,
  markLift,
  maxGnomeScore,
  newRound,
  pointsFor,
  roundShareGone,
  roundStats,
  schedule,
  secondsLeft,
  stepRound,
  tapHole,
  TIMELINE,
  touchTime,
  wordFor,
  type GnomeState,
  type Showing,
} from "./gnome";
import { playRound, PLAYERS } from "./gnomePlayers";
import { GNOME } from "./gnomeTuning";

const FRAME = 1000 / 60;
const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 3);

const runTo = (state: GnomeState, seconds: number, startMs = 0) => {
  let next = state;
  let now = startMs;
  while (next.time < seconds && !next.over) {
    now += FRAME;
    next = stepRound(next, FRAME / 1000, now);
  }
  return { state: next, now };
};

const drawnAt = (item: Showing | undefined) => {
  if (!item || item.shownAt === null) throw new Error("nothing drawn there");
  return { ...item, shownAt: item.shownAt };
};

const firstUp = (state: GnomeState, kind: "gnome" | "sunflower") => drawnAt(state.showing.find((item) => item.kind === kind && !item.struck));

const frameOf = (state: GnomeState) => {
  if (state.frameAt === null) throw new Error("no frame yet");
  return state.frameAt;
};

describe("the points curve", () => {
  test("nothing faster than a very quick human tap scores more", () => {
    expect(pointsFor(GNOME.reactionMs.guess)).toBe(GNOME.points.most);
    expect(pointsFor(200)).toBe(GNOME.points.most);
    expect(pointsFor(250)).toBe(GNOME.points.most);
  });

  test("slower taps score less, smoothly, down to a floor", () => {
    expect([300, 400, 500, 650, 1000, 2500, 10_000].map(pointsFor)).toEqual([83, 63, 50, 38, 25, 10, 10]);
    for (let ms = GNOME.reactionMs.full; ms < 3000; ms += 10) expect(pointsFor(ms + 10)).toBeLessThanOrEqual(pointsFor(ms));
  });

  test("a tap before a person could react is a guess: the floor, and no time kept", () => {
    expect(pointsFor(0)).toBe(GNOME.points.guess);
    expect(pointsFor(GNOME.reactionMs.guess - 1)).toBe(GNOME.points.guess);
    expect(wordFor(60)).toBe("Guess");
  });

  test("each tap gets a word for how quick it was", () => {
    expect([200, 250, 251, 400, 401, 650, 651].map(wordFor)).toEqual(["Fast!", "Fast!", "Quick", "Quick", "Good", "Good", "Slow"]);
  });
});

describe("the round", () => {
  test("lasts a minute and speeds up: more at once, up for less time", () => {
    const early = TIMELINE.filter((slot) => slot.at < 15);
    const late = TIMELINE.filter((slot) => slot.at > 45);
    const gnomeUp = (slots: typeof TIMELINE) => Math.max(...slots.filter((slot) => slot.kind === "gnome").map((slot) => slot.up));
    expect(gnomeUp(late)).toBeLessThan(gnomeUp(early));
    expect(late.length / 15).toBeGreaterThan(early.length / 15 + 1);
    const together = (slots: typeof TIMELINE) => Math.max(...slots.map((slot) => slots.filter((other) => other.at === slot.at).length));
    expect(together(early)).toBe(1);
    expect(together(late)).toBe(3);
    expect(TIMELINE.every((slot) => slot.at + slot.up <= GNOME.roundSeconds)).toBe(true);
  });

  test("about one in five that pop up is a sunflower, never in the first pops", () => {
    const sunflowers = TIMELINE.filter((slot) => slot.kind === "sunflower");
    expect(sunflowers.length / TIMELINE.length).toBeGreaterThan(0.12);
    expect(sunflowers.length / TIMELINE.length).toBeLessThan(0.25);
    expect(TIMELINE.slice(0, GNOME.calmPops).every((slot) => slot.kind === "gnome")).toBe(true);
    expect(GNOMES_IN_ROUND).toBe(TIMELINE.length - sunflowers.length);
  });

  test("every seed offers the same round: the same pops at the same times, only in other holes", () => {
    const shape = (seed: number) => schedule(seed).map(({ at, up, kind }) => ({ at, up, kind }));
    const holes = new Set(SEEDS.map((seed) => schedule(seed).map((pop) => pop.hole).join(",")));
    expect(holes.size).toBe(SEEDS.length);
    for (const seed of SEEDS) expect(shape(seed)).toEqual(TIMELINE.map(({ at, up, kind }) => ({ at, up, kind })));
  });

  test("a hole is never asked to hold two at once, or one straight after another", () => {
    for (const seed of SEEDS) {
      const pops = schedule(seed);
      for (const pop of pops) {
        const clash = pops.find(
          (other) => other.id < pop.id && other.hole === pop.hole && other.at + other.up + Math.max(GNOME.duckSeconds, GNOME.lateGrace) + GNOME.holeRest > pop.at
        );
        expect(clash, `seed ${seed} pop ${pop.id}`).toBeUndefined();
      }
      expect(pops.every((pop) => pop.hole >= 0 && pop.hole < HOLES)).toBe(true);
    }
  });

  test("a player who hits every gnome at full speed tops out at the same score on every seed", () => {
    const perfect = { ...PLAYERS.veryGood, reactionMs: GNOME.reactionMs.full, spreadMs: 0, nextTargetMs: 0, sunflowerSlip: 0, straysPerMinute: 0 };
    for (const seed of SEEDS.slice(0, 12)) expect(playRound(seed, perfect).score).toBe(maxGnomeScore());
  });

  test("the server's limit takes a perfect round and nothing more", () => {
    const limit = SCORE_LIMITS[2].gnome;
    expect(limit.max).toBe(maxGnomeScore());
    expect(100 + limit.perSecond * GNOME.roundSeconds).toBeGreaterThanOrEqual(maxGnomeScore());
    expect(limit.perSecond * GNOME.roundSeconds).toBeLessThan(maxGnomeScore() + 600);
  });
});

describe("frame rate", () => {
  const shown = (fps: number) => {
    let state = newRound(11);
    const first = new Map<number, number>();
    for (let frame = 1; !state.over; frame++) {
      state = stepRound(state, 1 / fps, (frame * 1000) / fps);
      for (const item of state.showing) if (item.shownAt !== null && !first.has(item.id)) first.set(item.id, item.shownAt);
    }
    return { state, first };
  };

  test("a round at 60 and at 120 frames a second has the same pops at the same times, drawn at most a frame apart", () => {
    const at60 = shown(60);
    const at120 = shown(120);
    expect(at120.state.pops).toEqual(at60.state.pops);
    expect([...at120.first.keys()]).toEqual([...at60.first.keys()]);
    for (const [id, drawn] of at60.first) {
      const sooner = drawn - (at120.first.get(id) ?? Number.NaN);
      expect(sooner).toBeGreaterThanOrEqual(-1e-6);
      expect(sooner).toBeLessThanOrEqual(1000 / 60 + 1e-6);
    }
    expect(at120.state.shown).toBe(at60.state.shown);
  });

  test("timed from the frame each gnome is first drawn, the same taps score the same at 60 and at 120", () => {
    for (const player of [PLAYERS.ordinary, PLAYERS.veryGood]) {
      for (const seed of SEEDS.slice(0, 5)) {
        const reacting = { ...player, nextTargetMs: 0, straysPerMinute: 0 };
        const at60 = playRound(seed, reacting, seed + 1, 60);
        const at120 = playRound(seed, reacting, seed + 1, 120);
        expect(at120.score).toBe(at60.score);
        expect(roundStats(at120)).toEqual(roundStats(at60));
      }
    }
  });

  test("a player still moving from the last gnome scores within 1 percent, from the few ms each gnome shows sooner", () => {
    for (const player of [PLAYERS.ordinary, PLAYERS.veryGood]) {
      for (const seed of SEEDS.slice(0, 5)) {
        const steady = { ...player, straysPerMinute: 0 };
        const at60 = playRound(seed, steady, seed + 1, 60).score;
        const at120 = playRound(seed, steady, seed + 1, 120).score;
        expect(Math.abs(at120 - at60)).toBeLessThanOrEqual(at60 * 0.01);
      }
    }
  });
});

describe("mashing doesn't win", () => {
  const median = (scores: number[]) => [...scores].sort((a, b) => a - b)[Math.floor(scores.length / 2)];
  const scoresOf = (player: (typeof PLAYERS)[keyof typeof PLAYERS]) => SEEDS.slice(0, 20).map((seed) => playRound(seed, player).score);

  test("random taps all over the bed, one finger or two, score next to nothing", () => {
    const ordinary = median(scoresOf(PLAYERS.ordinary));
    for (const masher of [PLAYERS.masher, PLAYERS.fastMasher]) {
      const scores = scoresOf(masher);
      expect(median(scores)).toBeLessThan(ordinary / 20);
      expect(Math.max(...scores)).toBeLessThan(ordinary / 5);
    }
  });

  test("an ordinary player scores well, and a very good one far better", () => {
    const ordinary = median(scoresOf(PLAYERS.ordinary));
    const veryGood = median(scoresOf(PLAYERS.veryGood));
    expect(ordinary).toBeGreaterThan(maxGnomeScore() * 0.4);
    expect(veryGood).toBeGreaterThan(ordinary * 1.4);
    expect(veryGood).toBeLessThan(maxGnomeScore());
  });
});

describe("tapping", () => {
  const opened = () => runTo(newRound(42), GNOME.leadIn + 0.01, 10_000);

  test("a gnome scores by the time from the frame it was first drawn to the touch", () => {
    const { state } = opened();
    const gnome = firstUp(state, "gnome");
    const hit = tapHole(state, gnome.hole, gnome.shownAt + 300);
    expect(hit.score).toBe(83);
    expect(hit.marks.at(-1)).toMatchObject({ hole: gnome.hole, points: 83, word: "Quick" });
    expect(roundStats(hit)).toEqual({ hit: 1, shown: 1, guesses: 0, averageMs: 300, bestMs: 300 });
  });

  test("a touch handled late still counts from when the finger landed", () => {
    const { state, now } = opened();
    const gnome = firstUp(state, "gnome");
    const later = runTo(state, state.time + 0.5, now).state;
    expect(tapHole(later, gnome.hole, gnome.shownAt + 220).score).toBe(100);
  });

  test("a gnome drawn late on a slow phone is timed from when it was drawn", () => {
    const state = runTo(newRound(42), GNOME.leadIn - 0.05, 0).state;
    const late = stepRound(state, 0.15, frameOf(state) + 150);
    const gnome = firstUp(late, "gnome");
    expect(gnome.shownAt).toBe(late.frameAt);
    expect(tapHole(late, gnome.hole, gnome.shownAt + 250).score).toBe(100);
    expect(tapHole(late, gnome.hole, gnome.shownAt - 20).marks.at(-1)?.word).toBe("Guess");
  });

  test("a guess scores the floor and isn't kept as a reaction time", () => {
    const { state } = opened();
    const gnome = firstUp(state, "gnome");
    const guessed = tapHole(state, gnome.hole, gnome.shownAt + 40);
    expect(guessed.score).toBe(GNOME.points.guess);
    expect(roundStats(guessed)).toEqual({ hit: 1, shown: 1, guesses: 1, averageMs: null, bestMs: null });
  });

  test("the score adds up: a guess is 10, a timed tap is worth its time, and only timed taps make the average", () => {
    const crowd = TIMELINE.findIndex((slot, i) => i > 0 && TIMELINE[i - 1].at === slot.at && slot.kind === "gnome" && TIMELINE[i - 1].kind === "gnome");
    const { state } = runTo(newRound(5), TIMELINE[crowd].at + 0.01);
    const [fast, slow] = state.showing.filter((item) => item.kind === "gnome" && item.at === TIMELINE[crowd].at).map(drawnAt);
    const both = tapHole(tapHole({ ...state, score: 0 }, fast.hole, fast.shownAt + 60), slow.hole, slow.shownAt + 290);
    expect(both.score).toBe(GNOME.points.guess + pointsFor(290));
    expect(roundStats(both)).toMatchObject({ guesses: 1, averageMs: 290, bestMs: 290 });
  });

  test("a gnome can be hit once", () => {
    const { state } = opened();
    const gnome = firstUp(state, "gnome");
    const hit = tapHole(state, gnome.hole, gnome.shownAt + 300);
    expect(tapHole(hit, gnome.hole, gnome.shownAt + 350)).toBe(hit);
  });

  test("an empty hole costs a little, a sunflower more, and the score never goes below nothing", () => {
    const { state } = opened();
    const gnome = firstUp(state, "gnome");
    const empty = (gnome.hole + 1) % HOLES;
    const scored = tapHole(state, gnome.hole, gnome.shownAt + 250);
    const missed = tapHole(scored, empty, gnome.shownAt + 260);
    expect(missed.score).toBe(100 - GNOME.points.empty);
    expect(missed.strays).toBe(1);
    expect(missed.marks.at(-1)).toMatchObject({ hole: empty, points: -GNOME.points.empty, word: "Missed" });
    expect(tapHole(state, empty, gnome.shownAt + 260).score).toBe(0);
  });

  test("a sunflower costs points", () => {
    const first = TIMELINE.findIndex((slot) => slot.kind === "sunflower");
    const { state, now } = runTo(newRound(9), TIMELINE[first].at + 0.01);
    const sunflower = firstUp(state, "sunflower");
    const rich = { ...state, score: 400 };
    const hit = tapHole(rich, sunflower.hole, now);
    expect(hit.score).toBe(400 - GNOME.points.sunflower);
    expect(hit.sunflowers).toBe(1);
    expect(hit.marks.at(-1)?.word).toBe("Sunflower!");
    expect(lookOf(drawnAt(hit.showing.find((item) => item.id === sunflower.id)), hit.time, false).drooped).toBe(true);
  });

  test("a tap just after a gnome ducks is too late, and costs nothing", () => {
    const { state, now } = opened();
    const gnome = firstUp(state, "gnome");
    const gone = runTo(state, gnome.at + gnome.up + 0.05, now);
    const late = tapHole(gone.state, gnome.hole, gone.now);
    expect(late.score).toBe(0);
    expect(late.strays).toBe(0);
    expect(late.marks.at(-1)?.word).toBe("Too late");
  });

  test("several gnomes up at once can be hit at once, with several fingers", () => {
    const crowd = TIMELINE.findIndex((slot, i) => i > 0 && TIMELINE[i - 1].at === slot.at && slot.kind === "gnome" && TIMELINE[i - 1].kind === "gnome");
    const { state } = runTo(newRound(5), TIMELINE[crowd].at + 0.01);
    const gnomes = state.showing.filter((item) => item.kind === "gnome" && item.at === TIMELINE[crowd].at).map(drawnAt);
    expect(gnomes.length).toBeGreaterThanOrEqual(2);
    const both = gnomes.reduce((next, gnome) => tapHole(next, gnome.hole, gnome.shownAt + 250), state);
    expect(both.hits).toBe(gnomes.length);
    expect(new Set(gnomes.map((gnome) => gnome.hole)).size).toBe(gnomes.length);
  });

  test("taps after the round are ignored, and holes off the bed too", () => {
    const { state } = opened();
    expect(tapHole(state, -1, 0)).toBe(state);
    expect(tapHole(state, HOLES, 0)).toBe(state);
    const over = runTo(state, 61).state;
    expect(over.over).toBe(true);
    expect(tapHole(over, 0, 0)).toBe(over);
    expect(stepRound(over, 1, 0)).toBe(over);
  });
});

describe("the clock", () => {
  test("pausing holds the round, and a gnome's time carries on from where it was once it's drawn again", () => {
    const { state, now } = runTo(newRound(42), GNOME.leadIn + 0.2, 10_000);
    const before = firstUp(state, "gnome");
    const seen = now - before.shownAt;
    expect(seen).toBeGreaterThan(150);
    const held = holdClock(state);
    expect(held.frameAt).toBeNull();
    expect(held.showing.every((item) => item.shownAt === null)).toBe(true);
    const back = stepRound(held, 0, now + 30_000);
    const gnome = firstUp(back, "gnome");
    expect(gnome.shownAt).toBe(now + 30_000);
    expect(back.time).toBe(state.time);
    expect(tapHole(back, gnome.hole, now + 30_100).marks.at(-1)?.points).toBe(pointsFor(Math.round(seen + 100)));
  });

  test("a pause doesn't buy a fresh start: a finger ready over a gnome scores no more than without the pause", () => {
    const { state, now } = runTo(newRound(42), GNOME.leadIn + 0.25, 10_000);
    const gnome = firstUp(state, "gnome");
    const straight = tapHole(state, gnome.hole, now + 100).score;
    const back = stepRound(holdClock(state), 0, now + 60_000);
    expect(tapHole(back, gnome.hole, now + 60_100).score).toBeLessThanOrEqual(straight);
  });

  test("a tap handled after the first frame back, but made before it, keeps the time seen before the pause", () => {
    const { state, now } = runTo(newRound(42), GNOME.leadIn + 0.2, 10_000);
    const gnome = firstUp(state, "gnome");
    const seen = Math.round(now - gnome.shownAt);
    const back = stepRound(holdClock(state), 0, now + 5_000);
    expect(tapHole(back, gnome.hole, now + 4_990).marks.at(-1)?.points).toBe(pointsFor(seen));
  });

  test("a tap in the moment after Continue, before the next frame, still hits a gnome that was showing", () => {
    const { state, now } = runTo(newRound(42), GNOME.leadIn + 0.2, 10_000);
    const gnome = firstUp(state, "gnome");
    const held = holdClock(state);
    const hit = tapHole(held, gnome.hole, now + 5_000);
    expect(hit.hits).toBe(1);
    expect(hit.strays).toBe(0);
  });

  test("a touch on another clock is taken as now", () => {
    expect(touchTime(9_800, 10_000)).toBe(9_800);
    expect(touchTime(10_050, 10_000)).toBe(10_000);
    expect(touchTime(5, 10_000)).toBe(10_000);
    expect(touchTime(Number.NaN, 10_000)).toBe(10_000);
  });

  test("the drill's slow pace stretches the round, not the reaction time", () => {
    const slow = runTo(newRound(42, GNOME.drillPace), GNOME.leadIn + 0.01, 0);
    expect(slow.now).toBeGreaterThan((GNOME.leadIn * 1000) / GNOME.drillPace - 20);
    const gnome = firstUp(slow.state, "gnome");
    expect(tapHole(slow.state, gnome.hole, gnome.shownAt + 400).score).toBe(63);
  });

  test("the time left counts down to nothing", () => {
    const round = newRound(1);
    expect(secondsLeft(round)).toBe(60);
    expect(roundShareGone(round)).toBe(0);
    const over = runTo(round, 61).state;
    expect(secondsLeft(over)).toBe(0);
    expect(roundShareGone(over)).toBe(1);
  });
});

describe("the bed", () => {
  test("twelve holes in a 3 by 4 grid, every one a big target even on the shortest board", () => {
    const cells = bedLayout(390, 640);
    expect(cells).toHaveLength(HOLES);
    for (const cell of cells) {
      expect(cell.width).toBeGreaterThanOrEqual(120);
      expect(cell.height).toBeGreaterThanOrEqual(120);
      expect(holeAt(cell.x + 1, cell.y + 1, 390, 640)).toBe(cell.hole);
      expect(holeAt(cell.x + cell.width - 1, cell.y + cell.height - 1, 390, 640)).toBe(cell.hole);
    }
    expect(cells.filter((cell) => cell.pot)).toHaveLength(6);
  });

  test("the gnomes and pots grow on a taller board, up to what a column holds", () => {
    expect(bedLayout(390, 640)[0].sprite).toBe(113);
    expect(bedLayout(390, 854)[0].sprite).toBe(130);
    expect(bedLayout(390, 300)[0].sprite).toBe(GNOME.bed.sprite.least);
  });

  test("a touch above or beside the bed is on no hole", () => {
    expect(holeAt(100, GNOME.bed.top - 1, 390, 640)).toBeNull();
    expect(holeAt(100, 640 - GNOME.bed.bottom + 1, 390, 640)).toBeNull();
    expect(holeAt(-1, 300, 390, 640)).toBeNull();
    expect(holeAt(390, 300, 390, 640)).toBeNull();
  });
});

describe("drawing", () => {
  test("a gnome pops up quickly and ducks after its time, at once with less motion", () => {
    const [pop] = schedule(1);
    const item = { ...pop, shownAt: 0, seenMs: 0, struck: null };
    expect(lookOf(item, pop.at, false).rise).toBe(0);
    expect(lookOf(item, pop.at + GNOME.popSeconds, false).rise).toBe(1);
    expect(lookOf(item, pop.at + pop.up + GNOME.duckSeconds, false).rise).toBe(0);
    expect(lookOf(item, pop.at, true).rise).toBe(1);
    expect(lookOf(item, pop.at + pop.up, true).rise).toBe(0);
  });

  test("a gnome hit just before it would duck stays up, bonked, as long as any other", () => {
    const [pop] = schedule(1);
    const struck = { ...pop, shownAt: 0, seenMs: 0, struck: { at: pop.at + pop.up - 0.01, points: 30, word: "Slow", reaction: 800 } };
    expect(lookOf(struck, pop.at + pop.up + 0.2, false).rise).toBe(1);
  });

  test("a bonked gnome sinks soon after", () => {
    const [pop] = schedule(1);
    const struck = { ...pop, shownAt: 0, seenMs: 0, struck: { at: pop.at + 0.2, points: 100, word: "Fast!", reaction: 200 } };
    expect(lookOf(struck, pop.at + 0.25, false)).toEqual({ rise: 1, struck: true, drooped: false });
    expect(lookOf(struck, pop.at + 0.2 + GNOME.sinkAfter + GNOME.duckSeconds, false).rise).toBeCloseTo(0);
  });

  test("points float up, and stay put with less motion", () => {
    const mark = { id: 0, hole: 0, at: 1, points: 100, word: "Fast!" };
    expect(markLift(mark, 1, false)).toBe(0);
    expect(markLift(mark, 1 + GNOME.markSeconds, false)).toBe(1);
    expect(markLift(mark, 1.5, true)).toBe(0);
  });
});

describe("previews", () => {
  test("a still moment of a busy round: a hit, a sunflower and an empty hole marked", () => {
    expect(isGnomePreview("busy")).toBe(true);
    expect(isGnomePreview("nope")).toBe(false);
    const busy = previewRound("busy");
    expect(busy.marks.map((mark) => mark.word).sort()).toEqual(["Fast!", "Missed", "Sunflower!"]);
    expect(busy.showing.filter((item) => !item.struck && lookOf(item, busy.time, false).rise === 1).length).toBeGreaterThanOrEqual(2);
    expect(busy.showing.filter((item) => item.struck && lookOf(item, busy.time, false).rise === 1).length).toBe(2);
    expect(previewRound("start").showing).toHaveLength(1);
  });
});

describe("a practice round that plays itself", () => {
  test("hits each gnome a moment after it shows, and ends at its score", () => {
    let state = newRound(3);
    const step = autoStep(500);
    let now = 0;
    while (!state.over) {
      now += FRAME;
      state = step(state, FRAME / 1000, now);
    }
    expect(state.score).toBeGreaterThanOrEqual(500);
    expect(state.time).toBeLessThan(GNOME.roundSeconds);
    expect(state.sunflowers).toBe(0);
    expect(roundStats(state).averageMs).toBe(GNOME.autoReactionMs);
  });
});
