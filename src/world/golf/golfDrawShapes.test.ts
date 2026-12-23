import { expect, test } from "vitest";
import { courseFor, EIGHTEEN } from "../../../shared/golf/course";
import { FIT } from "../../lib/golf/golfView";
import { golfCamera } from "./golfCamera";
import { Pen } from "./golfDrawShapes";
import { CUP_R } from "./golfScene";

const PHONE = { width: 390, height: 844, top: 120, bottom: 90 };

test("the shading inside a hole never spills over its edge", () => {
  let drawn = 0;
  for (const hole of courseFor(EIGHTEEN).holes) {
    for (let turn = 0; turn < 360; turn += 30) {
      for (const tilt of [35, 60, 80]) {
        const cam = golfCamera(hole, PHONE, { ...FIT, turn, tilt });
        const pen = new Pen(cam);
        pen.well([hole.cup.x, 0, hole.cup.z], CUP_R, 0.2, "black");
        const mouth = cam.project([hole.cup.x, 0, hole.cup.z]);
        const wide = CUP_R * mouth.scale;
        const tall = wide * Math.sin((cam.tilt * Math.PI) / 180);
        for (const shape of pen.take()) {
          if (!("pts" in shape)) throw new Error("the well is one shape");
          drawn++;
          for (const { x, y } of shape.pts) expect(Math.hypot((x - mouth.x) / wide, (y - mouth.y) / tall)).toBeLessThan(1.000001);
        }
      }
    }
  }
  expect(drawn).toBeGreaterThan(100);
});
