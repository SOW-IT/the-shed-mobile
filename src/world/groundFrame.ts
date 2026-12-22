import { makeCamera, type Camera } from "./camera";

/** All stages look along the same ray. Only the focal length and screen centre change. */
export const FOCUS = { x: 0, z: -2.6 };
export const groundCamera = makeCamera(1080, 900, FOCUS);
const centreScale = (cam: Camera) => cam.project([FOCUS.x, 0, FOCUS.z]).scale;

export const groundFrame = (cam: Camera) => {
  const scale = centreScale(cam) / centreScale(groundCamera);
  const width = groundCamera.width * scale;
  const height = groundCamera.height * scale;
  return { width, height, left: (cam.width - width) / 2, top: (cam.height - height) / 2 };
};
