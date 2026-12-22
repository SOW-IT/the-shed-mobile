import { makeCamera, type Camera } from "./camera";

/** All stages look along the same ray. Only the focal length and screen centre change. */
export const FOCUS = { x: 0, z: -2.6 };
export const groundCamera = makeCamera(1800, 720, FOCUS);
// Extra rows above and below the reference camera cover tall phones without
// changing the lens. Beyond the feathered margin the solid floor continues.
export const EXTRA_ROWS = 180;
export const EDGE_FADE = 72;
export const paintingHeight = groundCamera.height + 2 * EXTRA_ROWS;
const centreScale = (cam: Camera) => cam.project([FOCUS.x, 0, FOCUS.z]).scale;

export const groundFrame = (cam: Camera) => {
  const scale = centreScale(cam) / centreScale(groundCamera);
  const width = groundCamera.width * scale;
  const height = paintingHeight * scale;
  return { width, height, left: (cam.width - width) / 2, top: (cam.height - height) / 2 };
};
