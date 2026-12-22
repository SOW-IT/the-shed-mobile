import { createElement } from "react";
import { Platform, View, type ViewStyle } from "react-native";
import { TILT, type PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };

/**
 * For a view with an edge (`borderWidth`) and nothing in it. An iPhone draws an edge itself only on a view that clips;
 * any other it paints on the main thread into a picture, again at each new size, and a ring that grows is a new size
 * every frame: a quarter of that thread's time in a crowded fight. It looks the same.
 */
export const EDGE_ONLY = { overflow: "hidden" } as const;

type ShapeStyle = Pick<ViewStyle, "backgroundColor" | "opacity" | "overflow"> & { left: number; top: number; width: number; height: number; borderRadius: number; borderWidth?: number; borderColor?: string; turn?: number; squash?: number };

/**
 * A plain shape in a spell: no children, no touches. A spell draws dozens anew every frame, and on the web a `View` is
 * most of what each costs (its props and styles are worked through every time), so there it is the bare element a `View`
 * would have made.
 */
const Shape = ({ testID, turn, squash, ...style }: ShapeStyle & { testID?: string }) =>
  Platform.OS === "web"
    ? createElement("div", { "data-testid": testID, style: { ...style, position: "absolute", boxSizing: "border-box", borderStyle: style.borderWidth ? "solid" : "none", pointerEvents: "none", transform: turn === undefined ? `scaleY(${squash ?? 1})` : `rotate(${turn}rad)` } })
    : <View pointerEvents="none" testID={testID} style={[style, { position: "absolute", transform: [turn === undefined ? { scaleY: squash ?? 1 } : { rotate: `${turn}rad` }] }]} />;

export const Disc = ({ at, size, colour, opacity, squash = 1 }: { at: { x: number; y: number }; size: number; colour: string; opacity: number; squash?: number }) =>
  size <= 0 || opacity <= 0 ? null : <Shape left={at.x - size / 2} top={at.y - size / 2} width={size} height={size} borderRadius={size / 2} backgroundColor={colour} opacity={opacity} squash={squash} />;

/** The same over a spot on the field, `height` and `size` in units. */
export const Dot = ({ cam, at, height, size, colour, opacity }: { cam: PlainsCamera; at: Spot; height: number; size: number; colour: string; opacity: number }) => (
  <Disc at={cam.project([at.x, height, at.z])} size={size * cam.k} colour={colour} opacity={opacity} />
);

/** A flat circle on the ground at `at`, `radius` units wide either side. */
export const GroundRing = ({ cam, at, radius, fill, edge, opacity, testID, width = 2 }: { cam: PlainsCamera; at: Spot; radius: number; fill: string; edge: string; opacity: number; testID?: string; width?: number }) => {
  const centre = cam.project([at.x, 0.02, at.z]);
  const across = 2 * radius * cam.k;
  return (
    <Shape testID={testID} left={centre.x - across / 2} top={centre.y - across / 2} width={across} height={across} borderRadius={across / 2} borderWidth={width / TILT} borderColor={edge} backgroundColor={fill} opacity={opacity} squash={TILT} overflow={EDGE_ONLY.overflow} />
  );
};

/** A straight stroke between two screen points. */
export const Streak = ({ a, b, thick, colour, opacity }: { a: { x: number; y: number }; b: { x: number; y: number }; thick: number; colour: string; opacity: number }) => {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 0.5) return null;
  return (
    <Shape left={(a.x + b.x) / 2 - length / 2} top={(a.y + b.y) / 2 - thick / 2} width={length} height={thick} borderRadius={thick / 2} backgroundColor={colour} opacity={opacity} turn={Math.atan2(b.y - a.y, b.x - a.x)} />
  );
};
