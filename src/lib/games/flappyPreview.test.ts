import { expect, test } from "vitest";
import { previewFlappy } from "./flappyPreview";
import { FLAPPY_PREVIEWS } from "./previewNames";

test.each(FLAPPY_PREVIEWS)("the %s preview is a run still going, with pipes on the board", (name) => {
  for (const [width, height] of [[390, 700], [390, 560], [700, 390]] as const) {
    const state = previewFlappy(name, width, height);
    expect(state.over).toBe(false);
    expect(state.pipes.filter((pipe) => pipe.x < width - 20).length).toBeGreaterThan(0);
  }
});
