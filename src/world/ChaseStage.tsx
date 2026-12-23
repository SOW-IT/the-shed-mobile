// Garden Dash's board: the scene for this moment of the run, drawn with the
// World's shapes and avatars. The game loads it on demand, so the World's
// drawing stays out of the app's startup.

import type { Look } from "@shared/world";
import { useBoardReach } from "@/components/games/boardReach";
import { fonts } from "@/theme";
import { Fragment, memo, useMemo } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import type { ChaseState } from "@/lib/games/chase";
import { CHASER_LOOKS, figurePose, PERSON_UNITS, type FigurePose } from "./chaseFigurePose";
import { buildChaseScene, type ChaseScene, type FigureId, type FigureSpot } from "./chaseScene";
import { CHASE_FIGURE_S, ChaseFigure, chaseFigureBox, chaseFigureHeight } from "./GameAvatars";
import { chase as cc, hud } from "./palette";
import { Shape } from "./Shapes";
import { useBatterySaver } from "./settings";

const CHASER_TAGS: Record<Exclude<FigureId, "player">, string> = {
  joshk: "Josh K.",
  wilfred: "Wilfred T.",
  joshq: "Josh Q.",
};

const LIGHT = require("../../assets/images/arcade/dash-light.png") as number;
const CLOUDS = require("../../assets/images/arcade/dash-clouds.png") as number;
const LAND = {
  garden: require("../../assets/images/arcade/dash-garden.png") as number,
  forest: require("../../assets/images/arcade/dash-forest.png") as number,
  farm: require("../../assets/images/arcade/dash-farm.png") as number,
};

const Panorama = memo(function Panorama({ source, width, height, offset, opacity = 1, copies = 2 }: {
  source: number; width: number; height: number; offset: number; opacity?: number; copies?: number;
}) {
  // One pixel of bleed keeps fractional camera shifts from opening a seam.
  const tile = useMemo(() => ({ width: width + 1, marginRight: -1, height }), [width, height]);
  return (
    <View style={[styles.strip, { opacity, transform: [{ translateX: -width * offset }] }]}>
      {Array.from({ length: copies }, (_, i) => (
        <Image key={`span-${i}`} source={source} fadeDuration={0} style={tile} resizeMode="stretch" />
      ))}
    </View>
  );
});

/** Behind the path on both renderers. The sky colour comes from the run clock. */
export const ChaseSky = ({ scene, width }: { scene: ChaseScene; width: number }) => {
  const { world, next, blend, clouds, woods } = scene.backdrop;
  const height = Math.max(0, scene.horizon);
  const daylight = 1 - scene.night * 0.82;
  // Scale both dimensions together. Extra copies cover wider boards.
  const hillHeight = Math.min(width * 0.36, height * 0.85);
  const span = hillHeight * 1.6 / 0.36;
  if (span < 1) return null;
  const copies = 1 + Math.ceil(width / span);
  // Composite the incoming sky as a group over the intact outgoing one.
  // Fading both landscapes separately lets sky through their opaque bases.
  const landscape = (key: keyof typeof LAND, opacity: number) => (
    <View
      key={key}
      needsOffscreenAlphaCompositing={opacity > 0 && opacity < 1}
      style={[StyleSheet.absoluteFill, { backgroundColor: scene.sky, opacity }]}
    >
      {opacity > 0 && (
        <>
          <Image source={LIGHT} fadeDuration={0} resizeMode="stretch" style={[StyleSheet.absoluteFill, { width, height, opacity: daylight * (1 - scene.dusk) }]} />
          <Panorama width={width * 1.5} height={height} offset={clouds} source={CLOUDS} opacity={daylight} />
        </>
      )}
      <Panorama width={span} height={hillHeight} offset={woods} source={LAND[key]} copies={copies} />
    </View>
  );
  return (
    <View style={[styles.layer, { height: height + 1, overflow: "hidden" }]}>
      {landscape(world, 1)}
      {landscape(next, blend)}
    </View>
  );
};

const Placed = ({
  look,
  spot,
  unit,
  pose: { heading, stride, hugging, airborne, squash, tilt },
  testID,
}: {
  testID?: string;
  look: Look;
  spot: FigureSpot;
  unit: number;
  pose: FigurePose;
}) => {
  const { width, height } = chaseFigureBox(look);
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

/**
 * This moment of the run as shapes, for a board `width` by `height`, and how
 * far the picture goes on below the board.
 */
export const useChaseScene = (state: ChaseState, width: number, height: number, calmed?: boolean) => {
  // The World's motion saver (or the phone's Reduce Motion): the plain garden, the animals still.
  const saver = useBatterySaver();
  const calm = calmed ?? saver;
  // The picture goes on down past the board, under the home indicator, to the
  // screen's bottom edge. The top stays where it is, and nothing you touch moves.
  const below = Math.ceil(useBoardReach().bottom);
  const scene = useMemo(() => buildChaseScene(state, width, height, calm, below), [state, width, height, calm, below]);
  return { scene, below };
};

/** Over everything else on the board: the near chasers' names, then dusk's and night's washes. */
export const ChaseOverlays = ({ scene }: { scene: ChaseScene }) => (
  <>
    {scene.tags.map((tag) => (
      <View key={tag.figure} style={[styles.tag, { left: tag.x - 40, top: tag.y - 22 }]}>
        <Text style={styles.tagText} numberOfLines={1}>
          {CHASER_TAGS[tag.figure]}
        </Text>
      </View>
    ))}
    {scene.dusk > 0 ? <View style={[StyleSheet.absoluteFill, { backgroundColor: cc.duskWash, opacity: scene.dusk }]} /> : null}
    {scene.night > 0 ? <View style={[StyleSheet.absoluteFill, { backgroundColor: cc.nightWash, opacity: scene.night }]} /> : null}
  </>
);

export const ChaseStage = memo(function ChaseStage({
  state,
  width,
  height,
  look,
  calm,
}: {
  state: ChaseState;
  width: number;
  height: number;
  /** Who you run as. */
  look: Look;
  /** Test builds only: the less-animation scene whatever the setting. */
  calm?: boolean;
}) {
  const { scene, below } = useChaseScene(state, width, height, calm);
  // Everyone keeps their own height, against the same unit.
  const unit = PERSON_UNITS / chaseFigureHeight(look);
  const looks: Record<FigureId, Look> = { player: look, ...CHASER_LOOKS };
  return (
    <View pointerEvents="none" style={[styles.board, { width, height: height + below }]} testID="chase-board">
      <ChaseSky scene={scene} width={width} />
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
          <Placed key={item.key} testID={`chase-${item.figure}`} look={looks[item.figure]} spot={item.spot} unit={unit} pose={figurePose(state, item.figure)} />
        )
      )}
      <ChaseOverlays scene={scene} />
    </View>
  );
});

const styles = StyleSheet.create({
  board: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  strip: { position: "absolute", bottom: 0, left: 0, flexDirection: "row" },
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
