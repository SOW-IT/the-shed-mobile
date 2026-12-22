import { expect, test } from "vitest";
import { PLACE_OBSTACLES } from "../../shared/world";
import { makeCamera } from "./camera";
import { EDGE_FADE, EXTRA_ROWS, FOCUS, groundCamera, groundFrame, paintingHeight } from "./groundFrame";

test.each([[390, 844], [900, 700], [1366, 768]])("the painted lights stay under their props at %i × %i", (width, height) => {
  const cam = makeCamera(width, height, FOCUS);
  const frame = groundFrame(cam);
  for (const [place, id] of [["garden", "arcade"], ["campfire", "fire"], ["library", "lamp-left"], ["library", "lamp-right"]] as const) {
    const light = PLACE_OBSTACLES[place].find((prop) => prop.id === id);
    if (!light) throw new Error(`Missing ${id} in ${place}`);
    const { x, z } = light;
    const baked = groundCamera.project([x, 0, z]);
    const actual = cam.project([x, 0, z]);
    expect(frame.left + baked.x * frame.width / groundCamera.width).toBeCloseTo(actual.x);
    expect(frame.top + (baked.y + EXTRA_ROWS) * frame.height / paintingHeight).toBeCloseTo(actual.y);
  }
});

test.each([[390, 844], [402, 874], [844, 390], [874, 402], [1280, 800], [1920, 1000], [1920, 1080], [2560, 1080], [3440, 1440]])(
  "even the corners of a %i × %i stage are inside the unfaded floor",
  (width, height) => {
    const frame = groundFrame(makeCamera(width, height, FOCUS));
    const margin = EDGE_FADE * frame.width / groundCamera.width;
    expect(frame.left + margin).toBeLessThanOrEqual(0);
    expect(frame.top + margin).toBeLessThanOrEqual(0);
    expect(frame.left + frame.width - margin).toBeGreaterThanOrEqual(width);
    expect(frame.top + frame.height - margin).toBeGreaterThanOrEqual(height);
  }
);
