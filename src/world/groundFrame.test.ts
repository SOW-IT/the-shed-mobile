import { expect, test } from "vitest";
import { PLACE_OBSTACLES } from "../../shared/world";
import { makeCamera } from "./camera";
import { FOCUS, groundCamera, groundFrame } from "./groundFrame";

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
    expect(frame.top + baked.y * frame.height / groundCamera.height).toBeCloseTo(actual.y);
  }
});
