// Snakes' board: a mown patch of the Garden inside a clipped hedge, from above,
// with the World's faces. Its pictures come from scripts/arcade-art.mjs. The
// game loads this on demand.
//
// Smooth at any length without redrawing the snake each frame: between two
// steps only the head (sliding into its new square, pulling the neck after
// it) and the tail (sliding out of its old one) move, on one 0-to-1 value
// that the native driver runs. The rest of the body is still until the next
// step, each piece keyed by its square so a step adds one and drops one.

import type { Look } from "@shared/world";
import { fonts, USE_NATIVE_DRIVER } from "@/theme";
import { memo, useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, Image, StyleSheet, Text, View, type ImageStyle, type ViewStyle } from "react-native";
import { BORDERS, GARDEN, GOLDEN, HEAD_ART, HEAD_OVER, POT, PRODUCE_ART, ROCK_ART, SCARECROW, SNAIL, SOIL } from "@/components/games/snakesArt";
import { Sprite, usePicture } from "@/components/games/Sprite";
import {
  cellX,
  cellY,
  stepSeconds,
  timeLeft,
  type Dir,
  type Item,
  type Obstacle,
  type Produce,
  type SnakesState,
  type Trail,
} from "@/lib/games/snakes";
import { SNAKES } from "@/lib/games/snakesTuning";
import { CharacterHead } from "./GameAvatars";
import { farm, garden, shade, shirtColour, snakes as sc } from "./palette";
import { useBatterySaver } from "./settings";

const { cols: COLS, rows: ROWS } = SNAKES;
/** The board is drawn this wide, whatever size it's shown at. */
const WIDTH = 390;
const CELL = 27;
const HEDGE = (WIDTH - COLS * CELL) / 2;
const FIELD = { width: COLS * CELL, height: ROWS * CELL };
const OUTER = { width: FIELD.width + HEDGE * 2, height: FIELD.height + HEDGE * 2 };
/** The body's thickness, its ink, and the head's size. */
const TUBE = 20;
/** The lit part of its back, a little up and to the left of the shade. */
const LIT = 15;
const MARK = 7.5;
const INK = 1.5;
const HEAD = 25;
const FACE = 40;
/** The round of body colour a face sits on, so it reads as the snake's head. */
const COLLAR = 28;
const BEAD = 19;
/** The borders' pictures, and how far they reach in under the hedge. */
const BORDER = 120;
const TUCK = 8;


const cx = (cell: number) => (cellX(cell) + 0.5) * CELL;
const cy = (cell: number) => (cellY(cell) + 0.5) * CELL;

const ROTATE: Record<Dir, string> = { right: "0deg", down: "90deg", left: "180deg", up: "270deg" };

const dirBetween = (from: number, to: number): Dir => {
  const dx = cellX(to) - cellX(from);
  if (dx > 0) return "right";
  if (dx < 0) return "left";
  return cellY(to) > cellY(from) ? "down" : "up";
};

// The lawn, its hedge and the borders outside: drawn once.

const Garden = memo(function Garden() {
  return (
    <View testID="snakes-garden" style={styles.garden}>
      <Sprite source={GARDEN} style={styles.garden} plain={styles.gardenPlain} />
    </View>
  );
});

/** The flower borders outside the hedge, where a tall phone has room above and below it: as much of them as fits in `room`. */
const Beyond = memo(function Beyond({ top, room }: { top: number; room: number }) {
  if (top < 30) return null;
  return (
    <View style={[styles.beyond, { top: -room, height: OUTER.height + room * 2 }]}>
      {BORDERS.map((source, i) => (
        <Image key={source} source={source} fadeDuration={0} resizeMode="stretch" style={[styles.abs, { left: 0, top: room + (i ? OUTER.height - TUCK : TUCK - BORDER), width: WIDTH, height: BORDER }]} />
      ))}
    </View>
  );
});

// Things in the garden, each drawn in a square CELL across.

const H = CELL / 2;

const round = (x: number, y: number, r: number): ImageStyle => ({ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2 });

/** Anything good to eat sits on turned earth. Nothing in the way does. */
const Earth = () => <Sprite source={SOIL} style={styles.square} plain={styles.soilPlain} />;

/** The produce's pictures leave room round it: it fills two thirds of them. */
const Fruit = ({ source, colour, r }: { source: number; colour: string; r: number }) => {
  const { ready, onLoad } = usePicture(source);
  return (
    <>
      <Earth />
      {ready ? null : <View style={[round(H, H - 1, r), { borderRadius: r, backgroundColor: colour, borderWidth: INK, borderColor: garden.ink }]} />}
      <Image source={source} fadeDuration={0} style={round(H, H - 1, r * 1.5)} onLoad={onLoad} />
    </>
  );
};

const ProduceShape = ({ kind }: { kind: Produce }) => <Fruit source={PRODUCE_ART[kind]} colour={farm.crops[kind].fruit} r={kind === "carrot" ? 10.5 : 9.5} />;

/** Something new pops up where it lands (or just appears, with less motion). */
const PopIn = ({ cell, calm, children, testID }: { cell: number; calm: boolean; children: ReactNode; testID?: string }) => {
  const [scale] = useState(() => new Animated.Value(calm ? 1 : 0.2));
  useEffect(() => {
    if (calm) return;
    const pop = Animated.spring(scale, { toValue: 1, useNativeDriver: USE_NATIVE_DRIVER, speed: 18, bounciness: 10 });
    pop.start();
    return () => pop.stop();
  }, [scale, calm]);
  return (
    <Animated.View
      pointerEvents="none"
      testID={testID}
      style={[styles.abs, { left: cellX(cell) * CELL, top: cellY(cell) * CELL, width: CELL, height: CELL, transform: [{ scale }] }]}
    >
      {children}
    </Animated.View>
  );
};

const FoodPiece = memo(function FoodPiece({ cell, kind, calm }: { cell: number; kind: Produce; calm: boolean }) {
  return (
    <PopIn cell={cell} calm={calm} testID="snakes-food">
      <ProduceShape kind={kind} />
    </PopIn>
  );
});

/** A special in its last seconds blinks, then it's gone (with less motion, it just fades a little). */
const useBlink = (blinking: boolean, calm: boolean) => {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!blinking) {
      opacity.setValue(1);
      return;
    }
    if (calm) {
      opacity.setValue(0.55);
      return;
    }
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.25, duration: 160, easing: Easing.linear, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(opacity, { toValue: 1, duration: 160, easing: Easing.linear, useNativeDriver: USE_NATIVE_DRIVER }),
      ])
    );
    blink.start();
    return () => blink.stop();
  }, [blinking, calm, opacity]);
  return opacity;
};

const GoldenShape = () => (
  <>
    <Fruit source={GOLDEN} colour={sc.golden} r={11} />
    <Sparkle x={H + 10} y={H - 9} />
    <Sparkle x={H - 11} y={H + 9} small />
  </>
);

const SnailShape = () => (
  <>
    <Earth />
    <Sprite source={SNAIL} style={styles.square} plain={styles.snailPlain} />
  </>
);

const GoldenPiece = memo(function GoldenPiece({ cell, blinking, calm }: { cell: number; blinking: boolean; calm: boolean }) {
  const opacity = useBlink(blinking, calm);
  return (
    <PopIn cell={cell} calm={calm} testID="snakes-golden">
      <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
        <GoldenShape />
      </Animated.View>
    </PopIn>
  );
});

const Sparkle = ({ x, y, small = false }: { x: number; y: number; small?: boolean }) => {
  const s = small ? 5 : 7;
  return (
    <View style={[styles.abs, { left: x - s / 2, top: y - s / 2, width: s, height: s, transform: [{ rotate: "45deg" }] }]}>
      <View style={[styles.abs, { left: s / 2 - 1, top: 0, width: 2, height: s, borderRadius: 1, backgroundColor: sc.sparkle }]} />
      <View style={[styles.abs, { left: 0, top: s / 2 - 1, width: s, height: 2, borderRadius: 1, backgroundColor: sc.sparkle }]} />
    </View>
  );
};

const SnailPiece = memo(function SnailPiece({ cell, blinking, calm }: { cell: number; blinking: boolean; calm: boolean }) {
  const opacity = useBlink(blinking, calm);
  return (
    <PopIn cell={cell} calm={calm} testID="snakes-snail">
      <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
        <SnailShape />
      </Animated.View>
    </PopIn>
  );
});

/** What each obstacle looks like, at the size its picture was painted. */
const OBSTACLE_ART: Record<Obstacle["kind"], { source: number; box: ImageStyle; colour: string }> = {
  rock: { source: ROCK_ART, box: { left: H - 21.6, top: H - 32.8, width: 43.2, height: 53.2 }, colour: sc.rock },
  pot: { source: POT, box: { left: 0, top: 0, width: CELL, height: CELL }, colour: sc.pot },
  scarecrow: { source: SCARECROW, box: { left: 0, top: -6, width: CELL, height: 33 }, colour: sc.coat },
};

const ObstacleShape = ({ kind }: { kind: Obstacle["kind"] }) => {
  const { source, box, colour } = OBSTACLE_ART[kind];
  const { ready, onLoad } = usePicture(source);
  return (
    <>
      {ready ? null : <View style={[styles.block, { backgroundColor: colour }]} />}
      <Image source={source} fadeDuration={0} resizeMode="stretch" style={[styles.picture, box]} onLoad={onLoad} />
    </>
  );
};

const ObstaclePiece = memo(function ObstaclePiece({ obstacle, calm }: { obstacle: Obstacle; calm: boolean }) {
  return (
    <PopIn cell={obstacle.cell} calm={calm} testID={`snakes-obstacle-${obstacle.kind}`}>
      <ObstacleShape kind={obstacle.kind} />
    </PopIn>
  );
});

// The snake.

type Paint = { fill: string; ink: string; light: string; shade: string };

/** A bar between two squares' middles, along a row or a column, `thick` across, with round ends. */
const spanStyle = (a: number, b: number, thick: number) => {
  const left = Math.min(cx(a), cx(b)) - thick / 2;
  const top = Math.min(cy(a), cy(b)) - thick / 2;
  return { left, top, width: Math.abs(cx(a) - cx(b)) + thick, height: Math.abs(cy(a) - cy(b)) + thick, borderRadius: thick / 2 };
};

const dotStyle = (cell: number, size: number) => ({ left: cx(cell) - size / 2, top: cy(cell) - size / 2, width: size, height: size, borderRadius: size / 2 });

/** One straight run of the still body, from the middle of its first square to the middle of its last. */
const Run = memo(function Run({ a, b, thick, colour }: { a: number; b: number; thick: number; colour: string }) {
  return <View style={[styles.abs, spanStyle(a, b, thick), { backgroundColor: colour }]} />;
});

/** The squares where the body starts, turns and ends: a run lies between each two. */
const corners = (cells: readonly number[]) =>
  cells.filter((cell, i) => i === 0 || i === cells.length - 1 || dirBetween(cells[i - 1], cell) !== dirBetween(cell, cells[i + 1]));

/**
 * A bar from square `a` to square `b`, shown only part of the way: from `a`
 * as far as `p` (the neck, growing behind the head), or from `p` on to `b`
 * (the tail, shrinking after it). Clipped, so nothing pokes out of the turn.
 */
const SlidingBar = ({ a, b, thick, colour, lit, p, n, growing }: { a: number; b: number; thick: number; colour: string; lit?: string; p: Animated.Value; n: number; growing: boolean }) => {
  const box = spanStyle(a, b, thick);
  const dir = dirBetween(a, b);
  const sign = dir === "right" || dir === "down" ? 1 : -1;
  const across = dir === "left" || dir === "right";
  // The bar is the box's size; sliding it a whole square along hides it.
  const offset = p.interpolate({ inputRange: [n - 1, n], outputRange: growing ? [-sign * CELL, 0] : [0, sign * CELL], extrapolate: "clamp" });
  return (
    <View style={[styles.abs, box, styles.clip, { borderRadius: 0 }]}>
      <Animated.View
        style={[
          styles.abs,
          { left: 0, top: 0, width: box.width, height: box.height, borderRadius: thick / 2, backgroundColor: colour },
          { transform: across ? [{ translateX: offset }] : [{ translateY: offset }] },
        ]}
      >
        {lit ? <View style={[styles.litStrip, { backgroundColor: lit }]} /> : null}
      </Animated.View>
    </View>
  );
};

/** Moves its children from the middle of one square to the middle of the next as `p` goes from step n - 1 to step n. */
const Slide = ({ from, to, p, n, size, children, testID }: { from: number; to: number; p: Animated.Value; n: number; size: number; children: ReactNode; testID?: string }) => {
  const range = { inputRange: [n - 1, n], extrapolate: "clamp" as const };
  const translateX = p.interpolate({ ...range, outputRange: [cx(from) - size / 2, cx(to) - size / 2] });
  const translateY = p.interpolate({ ...range, outputRange: [cy(from) - size / 2, cy(to) - size / 2] });
  return (
    <Animated.View pointerEvents="none" testID={testID} style={[styles.abs, { left: 0, top: 0, width: size, height: size, transform: [{ translateX }, { translateY }] }]}>
      {children}
    </Animated.View>
  );
};

/** One layer of the tube (its ink outline, or its shade over that): the still runs, and the moving neck and tail, which carry their own `lit` strip. */
const TubeLayer = ({ state, p, thick, colour, lit }: { state: SnakesState; p: Animated.Value; thick: number; colour: string; lit?: string }) => {
  const { body, from } = state;
  const moved = from.head !== body[0];
  // Behind a moving head, the first square waits for the neck to reach it.
  const ends = corners(moved ? body.slice(1) : body);
  // Keyed by the end nearer the tail, so the run behind the head only grows.
  const runs = ends.length === 1 ? <Run a={ends[0]} b={ends[0]} thick={thick} colour={colour} /> : ends.slice(1).map((end, i) => <Run key={end} a={ends[i]} b={end} thick={thick} colour={colour} />);
  const tail = body[body.length - 1];
  const tailMoved = moved && from.tail !== tail;
  return (
    <>
      {runs}
      {/* The tip goes under its bar, and both go over the still body, so the lit strip runs on unbroken. */}
      {tailMoved ? (
        <Slide key={`tip${state.steps}`} from={from.tail} to={tail} p={p} n={state.steps} size={thick}>
          <View style={[StyleSheet.absoluteFill, { borderRadius: thick / 2, backgroundColor: colour }]}>{lit ? <View style={[styles.litStrip, { backgroundColor: lit }]} /> : null}</View>
        </Slide>
      ) : null}
      {tailMoved ? <SlidingBar key={`tail${state.steps}`} a={from.tail} b={tail} thick={thick} colour={colour} lit={lit} p={p} n={state.steps} growing={false} /> : null}
      {moved ? <SlidingBar key={`neck${state.steps}`} a={from.head} b={body[0]} thick={thick} colour={colour} lit={lit} p={p} n={state.steps} growing /> : null}
    </>
  );
};

/** Squares next to each other always differ in this, so beads alternate and keep their colour as the snake moves. */
const beadColour = (cell: number, paint: Paint) => ((cellX(cell) + cellY(cell)) % 2 ? paint.light : paint.fill);

/** The other design tried for a character's snake: a line of beads behind the face. Reads less well at speed. */
const Beads = ({ state, p, paint }: { state: SnakesState; p: Animated.Value; paint: Paint }) => {
  const { body, from } = state;
  const tail = body[body.length - 1];
  const tailMoved = from.head !== body[0] && from.tail !== tail;
  return (
    <>
      {body.slice(1, tailMoved ? -1 : undefined).map((cell) => (
        <View key={cell} style={[styles.abs, dotStyle(cell, BEAD), { backgroundColor: beadColour(cell, paint), borderWidth: INK, borderColor: paint.ink }]} />
      ))}
      {tailMoved ? (
        <Slide key={`tip${state.steps}`} from={from.tail} to={tail} p={p} n={state.steps} size={BEAD}>
          <View style={[StyleSheet.absoluteFill, { borderRadius: BEAD / 2, backgroundColor: beadColour(tail, paint), borderWidth: INK, borderColor: paint.ink }]} />
        </Slide>
      ) : null}
    </>
  );
};

/** Which way a marking lies on a square: along the snake, or across the corner it turns. */
const lie = (cell: number, ahead: number, behind: number | null) => {
  const [dx, dy] = behind === null ? [cellX(ahead) - cellX(cell), cellY(ahead) - cellY(cell)] : [cellX(ahead) - cellX(behind), cellY(ahead) - cellY(behind)];
  return Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
};

/** A marking on its back: a diamond, longer the way the snake lies. */
const markStyle = (turn: number): ViewStyle => ({ transform: [{ rotate: `${turn}deg` }, { scaleX: 1.35 }, { rotate: "45deg" }] });

/** One piece of the lit back with its square's marking, so a longer snake costs little more to draw. */
const LitPiece = memo(function LitPiece({ cell, toward, turn, colour, edge }: { cell: number; toward: number | null; turn: number; colour: string; edge: string }) {
  const box = toward === null ? dotStyle(cell, LIT) : spanStyle(cell, toward, LIT);
  return (
    <View style={[styles.abs, box, { backgroundColor: colour }]}>
      <View style={[styles.mark, { left: cx(cell) - box.left - MARK / 2, top: cy(cell) - box.top - MARK / 2, borderColor: edge }, markStyle(turn)]} />
    </View>
  );
});

/**
 * The lit back and its markings, one a square, so the length is easy to
 * count. Drawn from the tail up: a piece reaches over the middle of the
 * square ahead, whose own piece and marking then go on top.
 */
const LitBack = ({ state, paint }: { state: SnakesState; paint: Paint }) => {
  const { body, from } = state;
  const moved = from.head !== body[0];
  const pieces: ReactNode[] = [];
  for (let i = body.length - 1; i > 0; i--) {
    const toward = i === 1 && moved ? null : body[i - 1];
    pieces.push(<LitPiece key={`${body[i]}:${toward ?? "-"}`} cell={body[i]} toward={toward} turn={lie(body[i], body[i - 1], body[i + 1] ?? null)} colour={paint.fill} edge={paint.shade} />);
  }
  return <View style={styles.lit}>{pieces}</View>;
};

/** The garden snake's own head, looking the way it's going, and now and then its tongue. */
const SnakeHead = memo(function SnakeHead({ dir, tongue, over }: { dir: Dir; tongue: boolean; over: boolean }) {
  const source = over ? HEAD_OVER : HEAD_ART;
  return (
    <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: ROTATE[dir] }] }]}>
      {tongue && !over ? (
        <>
          <View style={[styles.abs, { left: HEAD - 2, top: HEAD / 2 - 1, width: 8, height: 2, borderRadius: 1, backgroundColor: sc.tongue }]} />
          <View style={[styles.abs, { left: HEAD + 4, top: HEAD / 2 - 3, width: 4, height: 2, borderRadius: 1, backgroundColor: sc.tongue, transform: [{ rotate: "-35deg" }] }]} />
          <View style={[styles.abs, { left: HEAD + 4, top: HEAD / 2 + 1, width: 4, height: 2, borderRadius: 1, backgroundColor: sc.tongue, transform: [{ rotate: "35deg" }] }]} />
        </>
      ) : null}
      <Sprite key={source} source={source} style={styles.head} plain={styles.headPlain} />
    </View>
  );
});

const Snake = ({ state, p, look, trail }: { state: SnakesState; p: Animated.Value; look: Look | null; trail: Trail }) => {
  const fill = look ? shirtColour(look) : sc.body;
  const paint: Paint = { fill, ink: garden.ink, light: shade(fill, 0.3), shade: shade(fill, -0.24) };
  const head = state.body[0];
  const moved = state.from.head !== head;
  const headSize = look ? FACE : HEAD + 2;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="snakes-snake">
      {look && trail === "beads" ? (
        <Beads state={state} p={p} paint={paint} />
      ) : (
        <>
          <TubeLayer state={state} p={p} thick={TUBE + INK * 2} colour={paint.ink} />
          <TubeLayer state={state} p={p} thick={TUBE} colour={paint.shade} lit={paint.fill} />
          <LitBack state={state} paint={paint} />
        </>
      )}
      <Slide from={moved ? state.from.head : head} to={head} p={p} n={state.steps} size={headSize} testID="snakes-head">
        {look ? (
          <View style={styles.face}>
            <View style={[styles.abs, { left: (FACE - COLLAR) / 2, top: (FACE - COLLAR) / 2, width: COLLAR, height: COLLAR, borderRadius: COLLAR / 2, backgroundColor: paint.fill, borderWidth: INK, borderColor: paint.ink }]} />
            <CharacterHead look={look} size={FACE - 6} />
          </View>
        ) : (
          <View style={{ width: HEAD + 2, height: HEAD + 2, padding: 1 }}>
            <SnakeHead dir={state.dir} tongue={state.steps % 9 < 2} over={state.over} />
          </View>
        )}
      </Slide>
    </View>
  );
};

/** "Nice!" over a golden pumpkin, rising and fading (still, with less motion). */
const Nice = ({ cell, calm }: { cell: number; calm: boolean }) => {
  const [rise] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (calm) return;
    const up = Animated.timing(rise, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER });
    up.start();
    return () => up.stop();
  }, [rise, calm]);
  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [0, -26] });
  const opacity = rise.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] });
  const left = Math.min(Math.max(cx(cell) - 40, 0), FIELD.width - 80);
  return (
    <Animated.View pointerEvents="none" testID="snakes-nice" style={[styles.abs, { left, top: cy(cell) - 34, width: 80, alignItems: "center" }, calm ? null : { opacity, transform: [{ translateY }] }]}>
      <Text style={styles.nice}>Nice!</Text>
    </Animated.View>
  );
};

/**
 * The run's steps as one value that the native driver moves along: step n's
 * pieces slide as it goes from n - 1 to n, so when a step happens the value
 * is already where its pieces start, and nothing jumps. A still board (a
 * preview) holds it part way through its step.
 */
const useStepProgress = (state: SnakesState, still: boolean) => {
  const { steps, over } = state;
  const [progress] = useState(() => new Animated.Value(still && !over ? steps - 0.4 : steps));
  const seconds = stepSeconds(state);
  useEffect(() => {
    if (still || over || steps === 0) {
      // A still board, a crash, or a new run (from step 0 again, at its start).
      progress.setValue(still && !over ? steps - 0.4 : steps);
      return;
    }
    const slide = Animated.timing(progress, { toValue: steps, duration: seconds * 1000, easing: Easing.linear, useNativeDriver: USE_NATIVE_DRIVER });
    slide.start();
    return () => slide.stop();
  }, [steps, over, seconds, still, progress]);
  return progress;
};

/**
 * What was just eaten, left where it was until the head gets there (a bite
 * happens as the step starts; the head takes the step to slide in), then gone.
 */
const Eaten = ({ ate, p, n }: { ate: NonNullable<SnakesState["ate"]>; p: Animated.Value; n: number }) => {
  const opacity = p.interpolate({ inputRange: [n - 1, n - 0.25, n], outputRange: [1, 1, 0], extrapolate: "clamp" });
  return (
    <Animated.View
      pointerEvents="none"
      testID="snakes-eaten"
      style={[styles.abs, { left: cellX(ate.cell) * CELL, top: cellY(ate.cell) * CELL, width: CELL, height: CELL, opacity }]}
    >
      {ate.kind === "golden" ? <GoldenShape /> : ate.kind === "snail" ? <SnailShape /> : <ProduceShape kind={ate.kind} />}
    </Animated.View>
  );
};

const Items = memo(function Items({ state, calm }: { state: SnakesState; calm: boolean }) {
  const { food, golden, snail, time } = state;
  const blinking = (item: Item | null, blinks: number) => item !== null && timeLeft(item, time) <= blinks;
  return (
    <>
      {state.obstacles.map((o) => (
        <ObstaclePiece key={o.cell} obstacle={o} calm={calm} />
      ))}
      {food.cell >= 0 ? <FoodPiece key={`food${food.cell}`} cell={food.cell} kind={food.kind} calm={calm} /> : null}
      {golden ? <GoldenPiece key={`gold${golden.cell}`} cell={golden.cell} blinking={blinking(golden, SNAKES.golden.blinks)} calm={calm} /> : null}
      {snail ? <SnailPiece key={`snail${snail.cell}`} cell={snail.cell} blinking={blinking(snail, SNAKES.snail.blinks)} calm={calm} /> : null}
    </>
  );
});

export const SnakesStage = ({
  state,
  width,
  height,
  look,
  trail = "tube",
  still = false,
}: {
  state: SnakesState;
  width: number;
  height: number;
  /** The face on the head, or null for the garden snake's own. */
  look: Look | null;
  trail?: Trail;
  /** A preview: the step held part way, nothing moving. */
  still?: boolean;
}) => {
  // A preview is a still picture: nothing pops in, blinks or floats, whatever the setting.
  const saver = useBatterySaver();
  const calm = saver || still;
  const p = useStepProgress(state, still);
  // The field as big as the board's width allows, in the middle of its height.
  const scale = Math.min(width / OUTER.width, height / OUTER.height);
  const top = (height - OUTER.height * scale) / 2;
  const left = (width - OUTER.width * scale) / 2;
  const nice = state.nice && state.steps - state.nice.step < SNAKES.niceSteps ? state.nice : null;
  const ate = state.ate && state.ate.step === state.steps && !state.over ? state.ate : null;
  return (
    <View pointerEvents="none" testID="snakes-board" style={{ width, height, backgroundColor: sc.lawn, overflow: "visible" }}>
      <View style={[styles.abs, { left, top, ...OUTER, transform: [{ scale }], transformOrigin: "top left" }]}>
        <Beyond top={top} room={top / scale} />
        <Garden />
        <View style={[styles.abs, { left: HEDGE, top: HEDGE, ...FIELD }]}>
          <Items state={state} calm={calm} />
          {ate ? <Eaten key={`ate${ate.step}`} ate={ate} p={p} n={state.steps} /> : null}
          <Snake state={state} p={p} look={look} trail={trail} />
          {nice ? <Nice key={`nice${nice.step}`} cell={nice.cell} calm={calm} /> : null}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  picture: { position: "absolute" },
  beyond: { position: "absolute", left: 0, width: WIDTH, overflow: "hidden" },
  square: { position: "absolute", left: 0, top: 0, width: CELL, height: CELL },
  garden: { position: "absolute", left: 0, top: 0, ...OUTER },
  gardenPlain: { borderWidth: HEDGE, borderColor: sc.hedgeDark, borderRadius: HEDGE * 0.6, backgroundColor: sc.lawn },
  soilPlain: { borderRadius: CELL / 2, backgroundColor: sc.soil },
  snailPlain: { borderRadius: CELL / 2, backgroundColor: sc.shell, borderWidth: INK, borderColor: garden.ink },
  block: { position: "absolute", left: 2, top: 2, width: CELL - 4, height: CELL - 4, borderRadius: 4, borderWidth: INK, borderColor: garden.ink },
  head: { position: "absolute", left: -0.5, top: -1, width: HEAD + 3, height: CELL },
  headPlain: { borderRadius: CELL / 2, backgroundColor: sc.body, borderWidth: INK, borderColor: garden.ink },
  mark: { position: "absolute", width: MARK, height: MARK, borderRadius: 1.5, borderWidth: 1.4, backgroundColor: sc.mark },
  lit: { position: "absolute", left: -1.2, top: -1.4 },
  // The same place, inside a moving part as thick as the tube.
  litStrip: { position: "absolute", left: (TUBE - LIT) / 2 - 1.2, right: (TUBE - LIT) / 2 + 1.2, top: (TUBE - LIT) / 2 - 1.4, bottom: (TUBE - LIT) / 2 + 1.4, borderRadius: LIT / 2 },
  clip: { overflow: "hidden" },
  face: { width: FACE, height: FACE, alignItems: "center", justifyContent: "flex-end" },
  nice: { fontFamily: fonts.display, fontSize: 22, color: sc.nice, textShadowColor: sc.niceEdge, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
});
