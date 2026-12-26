import { expect, test } from "vitest";
import { judgeBeam } from "./plainsBeamTape.mjs";

const FRAME_MS = 16;
const MOST_CLOSER = 0.55;
const FROM = 3;

const tapeOf = ({ stall = 0, awayAt }) => {
  const tape = [];
  for (let now = 0; now <= 3000; now += now >= 1000 && now < 1000 + FRAME_MS ? FRAME_MS + stall : FRAME_MS)
    tape.push({ now, me: { x: 0, z: 0, heading: 0 }, monsters: [{ id: 1, x: 0, z: awayAt(now) }] });
  return tape;
};
const worstOf = (tape) => judgeBeam(tape, 0)[0].worst;
const walking = (now) => FROM - now / 1000;

test.each([0, 200, 400, 1000])("a monster walking at the Mage passes when the page draws nothing for %i ms", (stall) => {
  expect(worstOf(tapeOf({ stall, awayAt: (now) => Math.max(0.2, walking(now)) }))).toBeLessThan(0.2);
});

test.each([0, 400])("a monster that jumps nearer still fails, with nothing drawn for %i ms as it does", (stall) => {
  expect(worstOf(tapeOf({ stall, awayAt: (now) => (now <= 1000 + FRAME_MS ? FROM : FROM - 1) }))).toBeGreaterThan(MOST_CLOSER);
});
