import { describe, expect, test } from "vitest";
import { hit, newBeat, notesInView, PERFECT, playTo, songOf } from "./beat";
import { CLICK } from "./beatCharts";
import { BEAT } from "./beatTuning";
import { audioAt, clampOffset, heardAt, lateBy, measure, offsetLabel, OFFSET_LIMIT_MS, parseOffset, TAPS_NEEDED } from "./beatTiming";

const beatAt = (k: number) => CLICK.first + k * CLICK.interval;

describe("measuring taps against the beat", () => {
  test("a tap after the beat is late, one before it early", () => {
    expect(lateBy(beatAt(3) + 0.08)).toBeCloseTo(80);
    expect(lateBy(beatAt(3) - 0.03)).toBeCloseTo(-30);
    expect(lateBy(beatAt(-1))).toBeNull();
    expect(lateBy(beatAt(CLICK.count))).toBeNull();
  });

  test("takes the middle tap, and leaves out the odd wild one", () => {
    expect(measure([80, 82, 78, 81, 300, 79, 80, -250, 83, 77])).toEqual({ offsetMs: 80, steady: true });
  });

  test("needs enough taps, and says when they're too uneven to use", () => {
    expect(measure(Array.from({ length: TAPS_NEEDED - 1 }, () => 50))).toBeNull();
    expect(measure([-300, 200, 90, -120, 310, 10, -220, 140])?.steady).toBe(false);
  });

  test("stays within its limits, whatever was saved", () => {
    expect(clampOffset(999)).toBe(OFFSET_LIMIT_MS);
    expect(clampOffset(-999)).toBe(-OFFSET_LIMIT_MS);
    expect(Object.is(clampOffset(-0.2), 0)).toBe(true);
    expect(parseOffset("45")).toBe(45);
    expect(parseOffset("nonsense")).toBe(0);
    expect(offsetLabel(20)).toBe("+20 ms");
    expect(offsetLabel(-20)).toBe("-20 ms");
    expect(offsetLabel(0)).toBe("0 ms");
  });
});

describe("the offset in a run", () => {
  const note = songOf("garden").notes[0];

  test("someone who hears the music 120 ms late, once measured, is judged perfect on what they hear", () => {
    const late = 0.12;
    const offsetMs = measure(Array.from({ length: 8 }, (_, k) => lateBy(beatAt(k) + late) ?? 0))?.offsetMs ?? 0;
    expect(offsetMs).toBe(120);
    const tapped = note.at + late;
    expect(hit(newBeat("garden"), note.lane, heardAt(tapped, offsetMs)).marks[0]).toBe(PERFECT);
    expect(hit(newBeat("garden"), note.lane, heardAt(tapped, 0)).marks[0]).not.toBe(PERFECT);
    expect(hit(newBeat("garden"), note.lane, heardAt(tapped, -offsetMs)).marks[0]).not.toBe(PERFECT);
  });

  test("the note is drawn on the line at the moment that's judged perfect", () => {
    for (const offsetMs of [-60, 0, 120]) {
      const audio = audioAt(note.at, offsetMs);
      const state = playTo(newBeat("garden"), heardAt(audio, offsetMs));
      expect(notesInView(state, BEAT.fall)[0].along).toBeCloseTo(1);
      expect(audio).toBeCloseTo(note.at + offsetMs / 1000);
    }
  });
});
