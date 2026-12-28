import { describe, expect, test } from "vitest";
import { BEAT_SONG_IDS, SCORE_LIMITS, SONG_TITLES, songBoard } from "../../../shared/games";
import { autoPlay, GOOD, hit, leadInFor, markLine, MISS, newBeat, notesInView, OFF_BEAT, overLine, PERFECT, playTo, resumeAt, scoreFor, songOf, SONGS, WAITING, type BeatState } from "./beat";
import { fallAt, NOTE_LENGTH, roadFor } from "./beatRoad";
import { BEAT } from "./beatTuning";

const playedBy = (id: BeatState["song"], late: (index: number) => number | null) => {
  let state = newBeat(id);
  for (const note of songOf(id).notes) {
    const by = late(note.index);
    if (by === null) continue;
    state = hit(playTo(state, note.at + by), note.lane, note.at + by);
  }
  return playTo(state, songOf(id).seconds);
};

describe.each(SONGS)("$title's notes", (song) => {
  test("come in order, in the four lanes, after a bar to listen and before the song ends", () => {
    const bar = (4 * 60) / song.bpm;
    song.notes.forEach((note, i) => {
      expect(note.index).toBe(i);
      expect(note.lane).toBeGreaterThanOrEqual(0);
      expect(note.lane).toBeLessThan(BEAT.lanes);
      if (i > 0) expect(note.at).toBeGreaterThanOrEqual(song.notes[i - 1].at);
    });
    expect(song.notes[0].at).toBeGreaterThanOrEqual(bar);
    expect(song.notes[song.notes.length - 1].at + BEAT.good).toBeLessThan(song.seconds);
  });

  test("never ask for a lane twice inside one tap's window, or more than two lanes at once", () => {
    for (let lane = 0; lane < BEAT.lanes; lane++) {
      const times = song.notes.filter((note) => note.lane === lane).map((note) => note.at);
      expect(times.length).toBeGreaterThan(song.notes.length / 10);
      for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThan(BEAT.good + BEAT.early - 0.01);
    }
    for (const note of song.notes) expect(song.notes.filter((other) => Math.abs(other.at - note.at) < 0.05).length).toBeLessThanOrEqual(2);
  });

  test("a flawless run scores the same top score in every song, and the server takes it", () => {
    const state = playedBy(song.id, () => 0);
    expect(state).toMatchObject({ over: true, score: 10_000, misses: 0, goods: 0, bestCombo: song.notes.length });
    expect(state.score).toBe(SCORE_LIMITS[2][songBoard(song.id)].max);
    expect(state.score).toBeLessThanOrEqual(SCORE_LIMITS[2][songBoard(song.id)].perSecond * song.seconds);
  });

  test("tapping every lane as fast as thumbs go doesn't beat playing it", () => {
    let state = newBeat(song.id);
    for (let at = 0; at < song.seconds; at += 0.1) for (let lane = 0; lane < BEAT.lanes; lane++) state = hit(playTo(state, at), lane, at);
    expect(playTo(state, song.seconds).score).toBeLessThan(2_000);
  });
});

describe("a tap", () => {
  const first = songOf("garden").notes[0];
  const markAt = (off: number, lane = first.lane) => hit(newBeat("garden"), lane, first.at + off).marks[first.index];

  test("is perfect, good or a miss by how far off the beat it is, early or late", () => {
    for (const side of [-1, 1]) {
      expect(markAt(side * 0.044)).toBe(PERFECT);
      expect(markAt(side * 0.09)).toBe(GOOD);
    }
    expect(markAt(-0.15)).toBe(MISS);
  });

  test("in a lane with no note is off beat: it breaks the combo and costs points", () => {
    const struck = hit(playTo(newBeat("garden"), first.at), first.lane, first.at);
    const stray = hit(struck, (first.lane + 1) % BEAT.lanes, first.at);
    expect(stray).toMatchObject({ strays: 1, combo: 0, bestCombo: 1, misses: 0, last: { mark: OFF_BEAT } });
    expect(stray.marks).toEqual(struck.marks);
    expect(stray.score).toBeLessThan(struck.score);
    expect(markLine(stray)).toBe("Off beat");
  });

  test("before the notes start or after they end does nothing", () => {
    const state = newBeat("garden");
    expect(hit(state, first.lane, first.at - 0.5)).toBe(state);
    const { notes } = songOf("garden");
    const last = notes[notes.length - 1];
    const ended = playTo(state, last.at + 0.5);
    expect(hit(ended, last.lane, last.at + 0.5)).toBe(ended);
  });

  test("just too late for a note is only that note's miss", () => {
    const waiting = playTo(newBeat("garden"), first.at + 0.13);
    expect(hit(waiting, first.lane, first.at + 0.13)).toBe(waiting);
    const missed = playTo(waiting, first.at + BEAT.good + BEAT.grace + 0.01);
    expect(missed).toMatchObject({ misses: 1, strays: 0 });
    expect(hit(missed, first.lane, first.at + 0.13)).toBe(missed);
  });

  test("that lands in time still counts when a slow phone hands it over late", () => {
    const slow = playTo(newBeat("garden"), first.at + 0.2);
    expect(hit(slow, first.lane, first.at + 0.03)).toMatchObject({ perfects: 1, misses: 0, combo: 1 });
    expect(hit(slow, first.lane, first.at + 0.08)).toMatchObject({ goods: 1, misses: 0, combo: 1 });
  });

  test("on a note already played isn't off beat in the moments replayed after a pause", () => {
    const { notes } = songOf("garden");
    let state = newBeat("garden");
    for (const note of notes.slice(0, 12)) state = hit(playTo(state, note.at), note.lane, note.at);
    const back = playTo(state, resumeAt(state.time));
    expect(back.time).toBeLessThan(notes[11].at);
    expect(hit(back, notes[8].lane, back.time)).toBe(back);
  });

  test("a note missed before a hit doesn't break the combo the hit started", () => {
    const { notes } = songOf("beach");
    const pair = notes.findIndex((note, i) => i > 0 && note.at - notes[i - 1].at < BEAT.good && note.lane !== notes[i - 1].lane);
    expect(pair).toBeGreaterThan(0);
    const later = notes[pair];
    const struck = hit(playTo(newBeat("beach"), later.at), later.lane, later.at);
    const settled = playTo(struck, notes[pair - 1].at + BEAT.good + BEAT.grace + 0.01);
    expect(settled.marks[pair - 1]).toBe(MISS);
    expect(settled).toMatchObject({ combo: 1, bestCombo: 1 });
  });

  test("a note stays open for as long as a tap on it can still arrive", () => {
    const slow = playTo(newBeat("garden"), first.at + 0.08 + BEAT.grace);
    expect(hit(slow, first.lane, first.at + 0.08)).toMatchObject({ goods: 1, misses: 0 });
  });

  test("off the beat still counts against a run when it's handed over late", () => {
    const { notes } = songOf("garden");
    const gap = notes.findIndex((note, i) => i > 0 && note.at - notes[i - 1].at > 2 * BEAT.early + 0.02);
    const at = (notes[gap - 1].at + notes[gap].at) / 2;
    expect(hit(playTo(newBeat("garden"), at + BEAT.grace - 0.01), notes[gap].lane, at)).toMatchObject({ strays: 1 });
  });

  test("counts once for each note, and not after the run is over", () => {
    const state = hit(newBeat("garden"), first.lane, first.at);
    expect(hit(state, first.lane, first.at + 0.01)).toBe(state);
    const over = playTo(newBeat("garden"), 1000);
    expect(hit(over, first.lane, first.at)).toBe(over);
    expect(playTo(over, 1)).toBe(over);
  });
});

describe("the speed", () => {
  const speeds = [BEAT.slowest, 1, 1.5, BEAT.fastest];

  test("changes when a note comes into view, never when it's due", () => {
    for (const { id, notes } of SONGS) {
      for (const speed of speeds) {
        const fall = fallAt(speed);
        for (const note of notes) {
          const along = (time: number) => notesInView({ ...newBeat(id), time }, fall).find(({ index }) => index === note.index)?.along;
          expect(along(note.at - fall - 0.001)).toBeUndefined();
          expect(along(note.at - fall + 0.001)).toBeCloseTo(0);
          expect(along(note.at)).toBe(1);
        }
      }
    }
  });

  test("tapping each note by eye, on the line or a set time off it, scores the same at every speed", () => {
    const byEye = (id: BeatState["song"], speed: number, off: number) => {
      const fall = fallAt(speed);
      let state = newBeat(id);
      for (const { index } of songOf(id).notes) {
        const seen = notesInView(playTo(state, songOf(id).notes[index].at - fall / 2), fall).find((note) => note.index === index);
        const at = songOf(id).notes[index].at - fall / 2 + (1 - (seen?.along ?? 0)) * fall + off;
        state = hit(playTo(state, at), songOf(id).notes[index].lane, at);
      }
      const { perfects, goods, misses, strays, bestCombo, score } = playTo(state, songOf(id).seconds);
      return { perfects, goods, misses, strays, bestCombo, score };
    };
    for (const { id } of SONGS) for (const off of [-0.07, 0, 0.07]) for (const speed of speeds) expect(byEye(id, speed, off)).toEqual(byEye(id, 1, off));
    expect(byEye("beach", BEAT.fastest, 0).score).toBe(10_000);
  });

  test("at every speed, no note is already part of the way down when a song starts", () => {
    for (const { id } of SONGS) for (const speed of speeds) expect(notesInView(newBeat(id, fallAt(speed)), fallAt(speed))).toEqual([]);
  });

  test("waits longer before a song only when a note would otherwise start part of the way down", () => {
    for (const { id } of SONGS) {
      expect(leadInFor(id, fallAt(1))).toBe(BEAT.leadIn);
      expect(newBeat(id, fallAt(1))).toEqual(newBeat(id));
      expect(leadInFor(id, fallAt(BEAT.slowest))).toBeGreaterThan(BEAT.leadIn);
    }
    const long = newBeat("metro", fallAt(BEAT.slowest));
    expect(long.reached).toBe(long.time);
  });

  test("a pause before the song starts begins the wait again at the speed it carries on at", () => {
    for (const { id } of SONGS) {
      for (const [before, after] of [
        [1, BEAT.slowest],
        [BEAT.slowest, BEAT.fastest],
      ]) {
        const paused = playTo(newBeat(id, fallAt(before)), -0.5);
        const resumed = playTo(paused, resumeAt(paused.time, leadInFor(id, fallAt(after))));
        expect(resumed.time).toBe(-leadInFor(id, fallAt(after)));
        expect(notesInView(resumed, fallAt(after))).toEqual([]);
      }
    }
    expect(resumeAt(20, leadInFor("metro", fallAt(BEAT.slowest)))).toBe(20 - BEAT.rewind);
  });

  test("at its slowest, notes in a lane still have room between them", () => {
    const road = roadFor(460, 150);
    for (const { notes } of SONGS) {
      notes.forEach((note, i) => {
        const next = notes.slice(i + 1).find(({ lane }) => lane === note.lane);
        if (next) expect(((next.at - note.at) / fallAt(BEAT.slowest)) * road.length).toBeGreaterThan(2 * NOTE_LENGTH);
      });
    }
  });
});

describe("a run", () => {
  test("a note let past is a miss once its window closes, and breaks the combo", () => {
    const [a, b] = songOf("garden").notes;
    const one = hit(newBeat("garden"), a.lane, a.at);
    expect(one.combo).toBe(1);
    expect(playTo(one, b.at + BEAT.good + BEAT.grace - 0.01).marks[b.index]).toBe(WAITING);
    expect(playTo(one, b.at + BEAT.good + BEAT.grace + 0.01)).toMatchObject({ combo: 0, bestCombo: 1, misses: 1 });
  });

  test("good taps are worth half, and a miss costs the combo part", () => {
    expect(playedBy("metro", () => 0.07).score).toBe(6_000);
    const middle = Math.floor(songOf("metro").notes.length / 2);
    const slipped = playedBy("metro", (i) => (i === middle ? null : 0)).score;
    expect(slipped).toBeLessThan(9_000);
    expect(slipped).toBeGreaterThan(8_500);
    expect(playedBy("metro", () => null).score).toBe(0);
  });

  test("the score never goes down on the way without an off-beat tap", () => {
    let state = newBeat("beach");
    let last = 0;
    for (const note of songOf("beach").notes) {
      state = note.index % 7 === 0 ? playTo(state, note.at + 0.11) : hit(playTo(state, note.at), note.lane, note.at);
      expect(state.score).toBeGreaterThanOrEqual(last);
      last = state.score;
    }
    expect(scoreFor(state, state.marks.length)).toBe(last);
  });

  test("after a pause it plays the last moments again, without marking them twice", () => {
    const reached = playTo(newBeat("garden"), 20);
    expect(resumeAt(20)).toBe(20 - BEAT.rewind);
    expect(resumeAt(-BEAT.leadIn)).toBe(-BEAT.leadIn);
    expect(resumeAt(-1)).toBe(-BEAT.leadIn);
    const back = playTo(reached, resumeAt(20));
    expect(back.time).toBe(18);
    expect(back.misses).toBe(reached.misses);
    expect(notesInView(back, BEAT.fall).every((note) => note.at > 19.7)).toBe(true);
  });

  test("notes fall from the top to the line as their time comes", () => {
    const { at } = songOf("garden").notes[0];
    const along = (time: number) => notesInView(playTo(newBeat("garden"), time), BEAT.fall).find((note) => note.index === 0)?.along;
    expect(along(at - BEAT.fall - 0.01)).toBeUndefined();
    expect(along(at - BEAT.fall)).toBeCloseTo(0);
    expect(along(at)).toBeCloseTo(1);
  });

  test("keeps the last hits for their effects, one a lane, then lets them go", () => {
    const { notes } = songOf("beach");
    const upTo = (index: number) => notes.slice(0, index + 1).reduce((state, note) => hit(playTo(state, note.at), note.lane, note.at), newBeat("beach"));
    const { struck, last } = upTo(20);
    expect(struck.at(-1)).toEqual(last);
    expect(struck).toEqual(
      notes.slice(0, 21).filter((note) => notes[20].at - note.at < BEAT.strikeShown).map(({ lane, at }) => ({ mark: PERFECT, lane, at }))
    );
  });

  test("says how each tap went, for a moment, and sums the run up", () => {
    const { at, lane } = songOf("garden").notes[0];
    const state = hit(playTo(newBeat("garden"), at), lane, at);
    expect(markLine(state)).toBe("Perfect");
    expect(markLine(playTo(state, at + 0.55))).toBeNull();
    expect(markLine(hit(playTo(newBeat("garden"), at), lane, at + 0.08))).toBe("Good");
    expect(markLine(playTo(newBeat("garden"), at + BEAT.good + BEAT.grace + 0.01))).toBe("Miss");
    expect(markLine(newBeat("garden"))).toBeNull();
    expect(overLine(playedBy("garden", () => 0))).toMatch(/^Garden Stroll: \d+ perfect, 0 good, 0 missed\. Longest combo \d+\.$/);
  });

  test("the practice run plays itself to its score, then ends", () => {
    let state = newBeat("garden");
    for (let time = 0; time < 60 && !state.over; time += 1 / 60) state = autoPlay(state, time, 2_000);
    expect(state.over).toBe(true);
    expect(state.score).toBeGreaterThanOrEqual(2_000);
    expect(state.misses).toBe(0);
  });

  test("one off-beat tap keeps a run with every note perfect under 10,000", () => {
    for (const { id, notes, seconds } of SONGS) {
      let state = newBeat(id);
      for (const note of notes) {
        state = hit(playTo(state, note.at), note.lane, note.at);
        if (note.index === notes.length - 1) state = hit(state, (note.lane + 1) % BEAT.lanes, note.at);
      }
      const over = playTo(state, seconds);
      expect(over).toMatchObject({ perfects: notes.length, strays: 1, bestCombo: notes.length });
      expect(over.score).toBeLessThan(10_000);
      expect(overLine(over)).toContain("1 off beat");
    }
  });

  test("the leaderboard's songs are the game's", () => {
    expect(SONGS.map(({ id }) => id)).toEqual([...BEAT_SONG_IDS]);
    for (const { id, title } of SONGS) expect(SONG_TITLES[id]).toBe(title);
  });

  test("an unknown song is the first one", () => expect(songOf("nope")).toBe(SONGS[0]));
});
