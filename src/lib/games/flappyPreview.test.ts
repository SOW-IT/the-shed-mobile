import { expect, test } from "vitest";
import { previewFlappy } from "./flappyPreview";
import { GAME_VIEWS } from "./playArea";
import { FLAPPY_PREVIEWS } from "./previewNames";

test.each(FLAPPY_PREVIEWS)("the %s preview is a run still going, with pipes on the board", (name) => {
  // Every shape of board a phone or a browser gives Flap.
  const { size: width, aspects: [tallest, widest] } = GAME_VIEWS.flappy;
  for (let height = Math.floor(width / widest); height <= Math.ceil(width / tallest); height++) {
    const state = previewFlappy(name, width, height);
    expect(state.over, `${width} x ${height}`).toBe(false);
    expect(state.pipes.filter((pipe) => pipe.x < width - 20).length).toBeGreaterThan(0);
  }
});
