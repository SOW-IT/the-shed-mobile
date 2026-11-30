// Garden Dash's board: the scene for this moment of the run, drawn with the
// World's shapes and avatars. The game loads it on demand, so the World's
// drawing stays out of the app's startup.

import { FARMER, JOSH_QUEK, WILFRED, type Look } from "@shared/world";
import { useBoardReach } from "@/components/games/boardReach";
import { fonts } from "@/theme";
import { Fragment, memo, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { huggingOf, type ChaseState } from "@/lib/games/chase";
import { CHASE } from "@/lib/games/chaseTuning";
import { buildChaseScene, type FigureId, type FigureSpot } from "./chaseScene";
import { CHASE_FIGURE_S, ChaseFigure, chaseFigureHeight } from "./GameAvatars";
import { chase as cc, hud } from "./palette";
import { Shape } from "./Shapes";
import { useBatterySaver } from "./settings";

/** A person is drawn about this many units tall. */
const PERSON_UNITS = 1.6;

const CHASER_LOOKS: Record<Exclude<FigureId, "player">, Look> = {
  joshk: FARMER.look,
  wilfred: WILFRED.look,
  joshq: JOSH_QUEK.look,
};

const CHASER_TAGS: Record<Exclude<FigureId, "player">, string> = {
  joshk: "Josh K.",
  wilfred: "Wilfred T.",
  joshq: "Josh Q.",
};

/** Headings in the hug: you turn round to face the camera, and they lean in from the sides. */
const HUG_HEADINGS: Record<FigureId, number> = { player: 0, joshk: 1.2, wilfred: -1.2, joshq: 0 };
const BEHIND = Math.PI;
/** The far trees along the horizon, in pixels. */
const TREELINE = 10;
/** A stumble's wobble lasts this long. */
const WOBBLE_SECONDS = 0.45;

const Placed = ({
  look,
  spot,
  unit,
  heading,
  stride,
  hugging,
  airborne,
  squash,
  tilt,
  testID,
}: {
  testID?: string;
  look: Look;
  spot: FigureSpot;
  unit: number;
  heading: number;
  stride: number;
  hugging: boolean;
  airborne: boolean;
  squash: number;
  tilt: number;
}) => {
  const height = Math.ceil(chaseFigureHeight(look) * CHASE_FIGURE_S);
  const width = Math.ceil(CHASE_FIGURE_S * 2.6);
  const k = (spot.scale * unit) / CHASE_FIGURE_S;
  return (
    <View
      pointerEvents="none"
      testID={testID}
      style={[
        styles.figure,
        {
          left: spot.x - width / 2,
          top: spot.y - height,
          width,
          height,
          transform: [{ scaleX: k }, { scaleY: k * squash }, { rotate: `${tilt}deg` }],
        },
      ]}
    >
      <ChaseFigure look={look} heading={heading} stride={stride} hugging={hugging} airborne={airborne} />
    </View>
  );
};

export const ChaseStage = memo(function ChaseStage({
  state,
  width,
  height,
  look,
}: {
  state: ChaseState;
  width: number;
  height: number;
  /** Who you run as. */
  look: Look;
}) {
  // The World's motion saver (or the phone's Reduce Motion): the plain garden, the animals still.
  const calm = useBatterySaver();
  // The picture goes on down past the board, under the home indicator, to the
  // screen's bottom edge. The top stays where it is, and nothing you touch moves.
  const below = Math.ceil(useBoardReach().bottom);
  const scene = useMemo(() => buildChaseScene(state, width, height, calm, below), [state, width, height, calm, below]);
  // Everyone keeps their own height, against the same unit.
  const unit = PERSON_UNITS / chaseFigureHeight(look);
  const hugging = huggingOf(state);
  // Into a pit: you sink where you stand, down to your head.
  const sink = state.y < 0 ? 1 + (state.y / CHASE.obstacles.pit.depth) * 0.72 : 1;
  const wobble = state.stumbledAt !== null && state.time - state.stumbledAt < WOBBLE_SECONDS ? Math.sin((state.time - state.stumbledAt) * 40) * 9 : 0;
  const looks: Record<FigureId, Look> = { player: look, ...CHASER_LOOKS };
  return (
    <View pointerEvents="none" style={[styles.board, { width, height: height + below }]} testID="chase-board">
      <View style={[styles.layer, { height: Math.max(0, scene.horizon), backgroundColor: scene.sky }]} />
      <View style={[styles.layer, { top: Math.max(0, scene.horizon - TREELINE), height: TREELINE, backgroundColor: scene.treeline }]} />
      <View style={[styles.layer, { top: Math.max(0, scene.horizon), bottom: 0, backgroundColor: scene.lawn }]} />
      {scene.ground.map((prim) => (
        <Shape key={prim.key} prim={prim} />
      ))}
      {/* Each shape straight on the board, with no view round each thing's shapes: a frame has hundreds. */}
      {scene.items.map((item) =>
        "prims" in item ? (
          // A fragment adds no view, and keeps each thing's shapes together when the things around it come and go.
          <Fragment key={item.key}>
            {item.prims.map((prim) => (
              <Shape key={prim.key} prim={prim} />
            ))}
          </Fragment>
        ) : (
          <Placed
            key={item.key}
            testID={`chase-${item.figure}`}
            look={looks[item.figure]}
            spot={item.spot}
            unit={unit}
            heading={hugging ? HUG_HEADINGS[item.figure] : BEHIND}
            stride={item.figure === "player" ? state.stride : state.stride + (item.figure === "joshk" ? 0.33 : item.figure === "wilfred" ? 0.66 : 0.5)}
            hugging={hugging}
            airborne={item.figure === "player" && state.y > 0}
            squash={item.figure !== "player" ? 1 : state.slideFor > 0 && !state.end ? 0.55 : sink}
            tilt={item.figure === "player" ? wobble : 0}
          />
        )
      )}
      {scene.tags.map((tag) => (
        <View key={tag.figure} style={[styles.tag, { left: tag.x - 40, top: tag.y - 22 }]}>
          <Text style={styles.tagText} numberOfLines={1}>
            {CHASER_TAGS[tag.figure]}
          </Text>
        </View>
      ))}
      {scene.dusk > 0 ? <View style={[StyleSheet.absoluteFill, { backgroundColor: cc.duskWash, opacity: scene.dusk }]} /> : null}
      {scene.night > 0 ? <View style={[StyleSheet.absoluteFill, { backgroundColor: cc.nightWash, opacity: scene.night }]} /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  board: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  layer: { position: "absolute", left: 0, right: 0, top: 0 },
  figure: { position: "absolute", transformOrigin: "bottom center" },
  tag: { position: "absolute", width: 80, alignItems: "center" },
  tagText: {
    fontFamily: fonts.display,
    fontSize: 12,
    color: cc.tagText,
    backgroundColor: hud.npcBg,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
    overflow: "hidden",
  },
});
