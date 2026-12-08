import { View } from "react-native";
import { TILT, type PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };

/** A flat circle on the ground at `at`, `radius` units wide either side. */
export const GroundRing = ({ cam, at, radius, fill, edge, opacity, testID, width = 2 }: { cam: PlainsCamera; at: Spot; radius: number; fill: string; edge: string; opacity: number; testID?: string; width?: number }) => {
  const centre = cam.project([at.x, 0.02, at.z]);
  const across = 2 * radius * cam.k;
  return (
    <View
      pointerEvents="none"
      testID={testID}
      style={[{ position: "absolute", left: centre.x - across / 2, top: centre.y - across / 2, width: across, height: across, borderRadius: across / 2, borderWidth: width / TILT, backgroundColor: fill, borderColor: edge, opacity, transform: [{ scaleY: TILT }] }]}
    />
  );
};

/** A straight stroke between two screen points. */
export const Streak = ({ a, b, thick, colour, opacity }: { a: { x: number; y: number }; b: { x: number; y: number }; thick: number; colour: string; opacity: number }) => {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 0.5) return null;
  return (
    <View
      style={{
        position: "absolute",
        left: (a.x + b.x) / 2 - length / 2,
        top: (a.y + b.y) / 2 - thick / 2,
        width: length,
        height: thick,
        borderRadius: thick / 2,
        backgroundColor: colour,
        opacity,
        transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
      }}
    />
  );
};
