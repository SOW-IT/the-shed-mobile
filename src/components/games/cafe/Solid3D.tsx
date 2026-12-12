import { floorSlide, mixHex, RISE, sidesSeen, SQUASH, type Solid } from "@/lib/games/table3d";
import { gradientStyle } from "@/components/ui/gradient";
import { worldColours } from "@/worldColours";
import { StyleSheet, View } from "react-native";

const woods = worldColours.table3d;
type Wood = (typeof woods)[Solid["wood"]];

/** A side's colour by how it faces the light, from -1 (away) to 1 (toward). */
const lightOn = (wood: Wood, light: number) => mixHex(wood.side, light > 0 ? wood.lit : wood.shade, Math.min(1, Math.abs(light)));
/** How wide a hole is next to its piece, and how deep next to its width. */
const HOLE = 0.62;
const HOLE_DEPTH = 0.42;

/** A view whose middle sits on its parent's corner, so transforms turn and squash it about its own middle. */
const centred = (w: number, h: number) => ({ position: "absolute" as const, left: -w / 2, top: -h / 2, width: w, height: h });

const Round = ({ solid, cell }: { solid: Solid; cell: number }) => {
  const wood = woods[solid.wood];
  const w = solid.w * cell;
  const rise = solid.h * RISE * cell;
  // One tall pill, squashed until its ends are the ellipses of the top and the foot.
  const body = (rise + w * SQUASH) / SQUASH;
  const hole = w * HOLE;
  const slide = floorSlide(solid.w * HOLE * HOLE_DEPTH, 0).y * cell;
  return (
    <>
      <View
        style={[
          centred(w, body),
          { borderRadius: w / 2, backgroundColor: wood.side, transform: [{ translateY: -rise / 2 }, { scaleY: SQUASH }] },
          gradientStyle(`linear-gradient(to right, ${wood.side} 0%, ${wood.lit} 22%, ${wood.side} 55%, ${wood.shade} 100%)`),
        ]}
      />
      <View style={[centred(w, w), styles.middle, { borderRadius: w / 2, borderWidth: Math.max(1, cell * 0.025), borderColor: wood.edge, backgroundColor: wood.top, transform: [{ translateY: -rise }, { scaleY: SQUASH }] }]}>
        {solid.hollow ? (
          <View style={[styles.hole, { width: hole, height: hole, borderRadius: hole / 2, backgroundColor: wood.hole }]}>
            <View style={{ width: hole, height: hole, borderRadius: hole / 2, backgroundColor: wood.floor, transform: [{ translateY: slide }] }} />
          </View>
        ) : null}
      </View>
    </>
  );
};

const Square = ({ solid, cell, yaw }: { solid: Solid; cell: number; yaw: number }) => {
  const wood = woods[solid.wood];
  const w = solid.w * cell;
  const d = (solid.d ?? solid.w) * cell;
  const rise = solid.h * RISE * cell;
  const angle = yaw + (solid.turn ?? 0);
  const hole = Math.min(w, d) * HOLE;
  const slide = floorSlide(Math.min(solid.w, solid.d ?? solid.w) * HOLE * HOLE_DEPTH, angle);
  return (
    <>
      {sidesSeen(solid, yaw).map((side) => {
        const length = side.length * cell;
        // A hair taller than it should be, tucked under the top, so no seam shows between them.
        const tall = rise + 1;
        return (
          <View
            key={side.id}
            style={[
              centred(length, tall),
              {
                backgroundColor: lightOn(wood, side.light),
                transform: [{ translateX: side.x * cell }, { translateY: side.y * SQUASH * cell - tall / 2 }, { skewY: `${side.slope}rad` }, { scaleX: side.facing }],
              },
            ]}
          />
        );
      })}
      <View style={[centred(w, d), styles.middle, { borderWidth: Math.max(1, cell * 0.025), borderColor: wood.edge, backgroundColor: wood.top, transform: [{ translateY: -rise }, { scaleY: SQUASH }, { rotate: `${angle}rad` }] }]}>
        {solid.hollow ? (
          <View style={[styles.hole, { width: hole, height: hole, backgroundColor: wood.hole }]}>
            <View style={{ width: hole, height: hole, backgroundColor: wood.floor, transform: [{ translateX: slide.x * cell }, { translateY: slide.y * cell }] }} />
          </View>
        ) : null}
      </View>
    </>
  );
};

/** One piece, lit and in three dimensions, standing on the point it's placed at (its foot's middle is at 0, 0). */
export const Solid3D = ({ solid, cell, yaw }: { solid: Solid; cell: number; yaw: number }) =>
  solid.shape === "round" ? <Round solid={solid} cell={cell} /> : <Square solid={solid} cell={cell} yaw={yaw} />;

/** How much room a piece takes on screen above and below its foot's middle, in squares. */
export const solidReach = (solid: Solid) => {
  const half = (solid.shape === "round" ? solid.w : Math.hypot(solid.w, solid.d ?? solid.w)) / 2;
  return { up: solid.h * RISE + half * SQUASH, down: half * SQUASH };
};

const styles = StyleSheet.create({
  middle: { alignItems: "center", justifyContent: "center" },
  hole: { overflow: "hidden" },
});
