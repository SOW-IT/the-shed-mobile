// A piece drawn in three dimensions with plain views. Each of its parts is
// laid out once and only moved by transforms, so a board full of them can
// follow a finger without React drawing anything again.

import { floorSlide, mixHex, REST_TILT, RISE, sideSeen, sidesOf, SQUASH, type Solid } from "@/lib/games/table3d";
import { gradientStyle } from "@/components/ui/gradient";
import { worldColours } from "@/worldColours";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";

const woods = worldColours.table3d;
type Wood = (typeof woods)[Solid["wood"]];

/** How wide a hole is next to its piece, and how deep next to its width. */
const HOLE = 0.62;
const HOLE_DEPTH = 0.42;

/** A view whose middle sits on its parent's corner, so transforms turn and squash it about its own middle. */
const centred = (w: number, h: number) => ({ position: "absolute" as const, left: -w / 2, top: -h / 2, width: w, height: h });

/** How the table is turned and tilted, as it changes: what a piece on it follows. */
export type Seen = { yaw: SharedValue<number>; tilt: SharedValue<number> };
/** Where a part goes at a tilt and an angle. A worklet. */
type Move = (tilt: number, yaw: number) => ViewStyle;
type PartProps = { style: StyleProp<ViewStyle>; move: Move; children?: ReactNode };

/** Follows only the values it's given, so a round piece does nothing while the board turns. */
const LivePart = ({ style, move, children, tilt, yaw }: PartProps & { tilt: SharedValue<number>; yaw?: SharedValue<number> }) => {
  const moved = useAnimatedStyle(() => move(tilt.get(), yaw ? yaw.get() : 0));
  return <Animated.View style={[style, moved]}>{children}</Animated.View>;
};

const Part = ({ seen, yaw = 0, turns = false, ...part }: PartProps & { seen?: Seen; yaw?: number; turns?: boolean }) =>
  seen ? (
    <LivePart {...part} tilt={seen.tilt} yaw={turns ? seen.yaw : undefined} />
  ) : (
    <View style={[part.style, part.move(REST_TILT, yaw)]}>{part.children}</View>
  );

const Hole = ({ wood, size, round, move, ...at }: { wood: Wood; size: number; round: boolean; move: Move; seen?: Seen; yaw?: number; turns?: boolean }) => {
  const shape = { width: size, height: size, borderRadius: round ? size / 2 : 0 };
  return (
    <View style={[styles.hole, shape, { backgroundColor: wood.hole }]}>
      <Part {...at} style={[shape, { backgroundColor: wood.floor }]} move={move} />
    </View>
  );
};

type Props = { solid: Solid; cell: number; seen?: Seen; yaw?: number };

const Round = ({ solid, cell, seen }: Props) => {
  const wood = woods[solid.wood];
  const w = solid.w * cell;
  const h = solid.h * cell;
  const deep = solid.w * HOLE * HOLE_DEPTH;
  const side = [{ backgroundColor: wood.side }, gradientStyle(`linear-gradient(to right, ${wood.side} 0%, ${wood.lit} 22%, ${wood.side} 55%, ${wood.shade} 100%)`)];
  return (
    <>
      <Part
        seen={seen}
        style={[centred(w, w), { borderRadius: w / 2 }, side]}
        move={(tilt) => {
          "worklet";
          return { transform: [{ scaleY: Math.sin(tilt) }] };
        }}
      />
      <Part
        seen={seen}
        style={[centred(w, h), side]}
        move={(tilt) => {
          "worklet";
          return { transform: [{ translateY: (-h * Math.cos(tilt)) / 2 }, { scaleY: Math.cos(tilt) }] };
        }}
      />
      <Part
        seen={seen}
        style={[centred(w, w), styles.middle, { borderRadius: w / 2, borderWidth: Math.max(1, cell * 0.025), borderColor: wood.edge, backgroundColor: wood.top }]}
        move={(tilt) => {
          "worklet";
          return { transform: [{ translateY: -h * Math.cos(tilt) }, { scaleY: Math.sin(tilt) }] };
        }}
      >
        {solid.hollow ? (
          <Hole
            seen={seen}
            wood={wood}
            size={w * HOLE}
            round
            move={(tilt) => {
              "worklet";
              return { transform: [{ translateY: floorSlide(deep, 0, tilt).y * cell }] };
            }}
          />
        ) : null}
      </Part>
    </>
  );
};

const Square = ({ solid, cell, seen, yaw }: Props) => {
  const wood = woods[solid.wood];
  const { lit, side: plain, shade } = wood;
  const w = solid.w * cell;
  const d = (solid.d ?? solid.w) * cell;
  const h = solid.h * cell;
  const turn = solid.turn ?? 0;
  const deep = Math.min(solid.w, solid.d ?? solid.w) * HOLE * HOLE_DEPTH;
  return (
    <>
      {sidesOf(solid).map(({ id, nx, ny, out, length }) => (
        <Part
          key={id}
          seen={seen}
          yaw={yaw}
          turns
          style={centred(length * cell, h)}
          move={(tilt, at) => {
            "worklet";
            const { x, y, facing, slope, light } = sideSeen({ nx, ny, out }, at + turn, Math.sin(tilt));
            // A hair taller than it should be, tucked under the top, so no seam shows between them.
            const tall = h * Math.cos(tilt) + 1;
            return {
              opacity: facing === 0 ? 0 : 1,
              backgroundColor: mixHex(plain, light > 0 ? lit : shade, Math.min(1, Math.abs(light))),
              transform: [{ translateX: x * cell }, { translateY: y * Math.sin(tilt) * cell - tall / 2 }, { skewY: `${facing === 0 ? 0 : slope}rad` }, { scaleX: facing }, { scaleY: tall / h }],
            };
          }}
        />
      ))}
      <Part
        seen={seen}
        yaw={yaw}
        turns
        style={[centred(w, d), styles.middle, { borderWidth: Math.max(1, cell * 0.025), borderColor: wood.edge, backgroundColor: wood.top }]}
        move={(tilt, at) => {
          "worklet";
          return { transform: [{ translateY: -h * Math.cos(tilt) }, { scaleY: Math.sin(tilt) }, { rotate: `${at + turn}rad` }] };
        }}
      >
        {solid.hollow ? (
          <Hole
            seen={seen}
            yaw={yaw}
            turns
            wood={wood}
            size={Math.min(w, d) * HOLE}
            round={false}
            move={(tilt, at) => {
              "worklet";
              const slide = floorSlide(deep, at + turn, tilt);
              return { transform: [{ translateX: slide.x * cell }, { translateY: slide.y * cell }] };
            }}
          />
        ) : null}
      </Part>
    </>
  );
};

/**
 * One piece, lit and in three dimensions, standing on the point it's placed
 * at (its foot's middle is at 0, 0). On the table it's `seen` as the table
 * turns and tilts; anywhere else it stays turned by `yaw`.
 */
export const Solid3D = (props: Props) => (props.solid.shape === "round" ? <Round {...props} /> : <Square {...props} />);

/** How much room a piece takes on screen above and below its foot's middle, in squares, seen as the table is at rest. */
export const solidReach = (solid: Solid) => {
  const half = (solid.shape === "round" ? solid.w : Math.hypot(solid.w, solid.d ?? solid.w)) / 2;
  return { up: solid.h * RISE + half * SQUASH, down: half * SQUASH };
};

const styles = StyleSheet.create({
  middle: { alignItems: "center", justifyContent: "center" },
  hole: { overflow: "hidden" },
});
