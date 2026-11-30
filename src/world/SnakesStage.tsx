// Snakes' board: a patch of the Garden's lawn inside a hedge, from above,
// with the World's produce, ink and faces. The game loads this on demand.
//
// Smooth at any length without redrawing the snake each frame: between two
// steps only the head (sliding into its new square, pulling the neck after
// it) and the tail (sliding out of its old one) move, on one 0-to-1 value
// that the native driver runs. The rest of the body is still until the next
// step, each piece keyed by its square so a step adds one and drops one.

import type { Look } from "@shared/world";
import { fonts, USE_NATIVE_DRIVER } from "@/theme";
import { memo, useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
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
import { CELLS, SNAKES } from "@/lib/games/snakesTuning";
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
const INK = 1.5;
const HEAD = 25;
const FACE = 40;
/** The round of body colour a face sits on, so it reads as the snake's head. */
const COLLAR = 28;
const BEAD = 19;

const cx = (cell: number) => (cellX(cell) + 0.5) * CELL;
const cy = (cell: number) => (cellY(cell) + 0.5) * CELL;

const ROTATE: Record<Dir, string> = { right: "0deg", down: "90deg", left: "180deg", up: "270deg" };

const dirBetween = (from: number, to: number): Dir => {
  const dx = cellX(to) - cellX(from);
  if (dx > 0) return "right";
  if (dx < 0) return "left";
  return cellY(to) > cellY(from) ? "down" : "up";
};

// The lawn and its hedge: drawn once.

const Lawn = memo(function Lawn() {
  const squares: ReactNode[] = [];
  for (let cell = 0; cell < CELLS; cell++) {
    if ((cellX(cell) + cellY(cell)) % 2 === 0) continue;
    squares.push(<View key={cell} style={[styles.abs, { left: cellX(cell) * CELL, top: cellY(cell) * CELL, width: CELL, height: CELL, backgroundColor: sc.lawnAlt }]} />);
  }
  return <View style={[styles.abs, { left: HEDGE, top: HEDGE, ...FIELD, backgroundColor: sc.lawn }]}>{squares}</View>;
});

/** Round bushes all the way round over a dark base, so it reads as a hedge and as solid. */
const BUSH = 18;
const Hedge = memo(function Hedge() {
  const bushes: ReactNode[] = [];
  const along = (key: string, from: { x: number; y: number }, to: { x: number; y: number }) => {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const count = Math.max(1, Math.round(length / (BUSH * 0.72)));
    for (let i = 0; i <= count; i++) {
      const x = from.x + ((to.x - from.x) * i) / count;
      const y = from.y + ((to.y - from.y) * i) / count;
      // Bushes stop at the field's edge, so the outside squares are as open as the rest.
      const r = Math.min(HEDGE / 2, BUSH / 2 - ((i * 7) % 3) * 0.7);
      bushes.push(
        <View key={`${key}${i}`} style={[styles.abs, { left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: i % 2 ? sc.hedge : sc.hedgeLight }]}>
          <View style={[styles.abs, { left: r * 0.45, top: r * 0.35, width: r * 0.55, height: r * 0.45, borderRadius: r, backgroundColor: sc.hedgeShine }]} />
        </View>
      );
    }
  };
  const mid = HEDGE / 2;
  along("t", { x: mid, y: mid }, { x: OUTER.width - mid, y: mid });
  along("b", { x: mid, y: OUTER.height - mid }, { x: OUTER.width - mid, y: OUTER.height - mid });
  along("l", { x: mid, y: mid }, { x: mid, y: OUTER.height - mid });
  along("r", { x: OUTER.width - mid, y: mid }, { x: OUTER.width - mid, y: OUTER.height - mid });
  return (
    <View pointerEvents="none" style={[styles.abs, { left: 0, top: 0, ...OUTER }]}>
      <View style={[styles.abs, { left: 0, top: 0, ...OUTER, borderRadius: HEDGE * 0.6, borderWidth: HEDGE, borderColor: sc.hedgeDark }]} />
      {bushes}
    </View>
  );
});

/** A few flowers on the lawn beyond the hedge, where a tall phone has room above and below it. */
const Beyond = memo(function Beyond({ height, top }: { height: number; top: number }) {
  if (top < 30) return null;
  const spots = [0.12, 0.3, 0.55, 0.72, 0.9];
  const flowers = spots.flatMap((fx, i) =>
    [top / 2, height - top / 2].map((y, j) => {
      const x = fx * WIDTH + (j ? 12 : -8);
      return <Flower key={`${fx}:${y}`} x={x} y={y} colour={sc.bloom[(i + j) % sc.bloom.length]} />;
    })
  );
  return <>{flowers}</>;
});

const Flower = ({ x, y, colour }: { x: number; y: number; colour: string }) => (
  <View style={[styles.abs, { left: x - 7, top: y - 7, width: 14, height: 14 }]}>
    {[0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2;
      return <View key={i} style={[styles.abs, { left: 4 + Math.cos(a) * 4, top: 4 + Math.sin(a) * 4, width: 6, height: 6, borderRadius: 3, backgroundColor: colour }]} />;
    })}
    <View style={[styles.abs, { left: 5, top: 5, width: 4, height: 4, borderRadius: 2, backgroundColor: garden.highlight }]} />
  </View>
);

// Things in the garden, each drawn in a square CELL across.

const Ball = ({ x, y, r, fill, ink = INK, squash = 1 }: { x: number; y: number; r: number; fill: string; ink?: number; squash?: number }) => (
  <View
    style={[styles.abs, { left: x - r, top: y - r * squash, width: r * 2, height: r * 2 * squash, borderRadius: r, backgroundColor: fill, borderWidth: ink, borderColor: garden.ink }]}
  />
);

const Leaf = ({ x, y, w, h, turn, fill = farm.leaf }: { x: number; y: number; w: number; h: number; turn: number; fill?: string }) => (
  <View
    style={[
      styles.abs,
      { left: x - w / 2, top: y - h / 2, width: w, height: h, borderRadius: w, backgroundColor: fill, borderWidth: 1, borderColor: garden.ink, transform: [{ rotate: `${turn}deg` }] },
    ]}
  />
);

const H = CELL / 2;

const PRODUCE_SHAPES: Record<Produce, () => ReactNode> = {
  lettuce: () => (
    <>
      <Ball x={H - 5} y={H + 2} r={7} fill={farm.crops.lettuce.dark} />
      <Ball x={H + 5} y={H + 2} r={7} fill={farm.crops.lettuce.dark} />
      <Ball x={H} y={H} r={8} fill={farm.crops.lettuce.fruit} />
      <Ball x={H} y={H - 2} r={4} fill={farm.crops.lettuce.light} ink={0} />
    </>
  ),
  carrot: () => (
    <>
      <Leaf x={H - 3} y={H - 8} w={4} h={10} turn={-25} />
      <Leaf x={H + 3} y={H - 8} w={4} h={10} turn={25} />
      <View
        style={[
          styles.abs,
          { left: H - 5, top: H - 5, width: 10, height: 17, borderTopLeftRadius: 5, borderTopRightRadius: 5, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, backgroundColor: farm.crops.carrot.fruit, borderWidth: INK, borderColor: garden.ink, transform: [{ rotate: "12deg" }] },
        ]}
      />
    </>
  ),
  strawberry: () => (
    <>
      <View
        style={[
          styles.abs,
          { left: H - 8, top: H - 6, width: 16, height: 16, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, backgroundColor: farm.crops.strawberry.fruit, borderWidth: INK, borderColor: garden.ink, transform: [{ scaleY: 1.05 }] },
        ]}
      />
      {[
        [-3, 0],
        [3, 0],
        [0, 4],
        [-3, 7],
        [3, 7],
      ].map(([dx, dy]) => (
        <View key={`${dx}:${dy}`} style={[styles.abs, { left: H + dx - 1, top: H + dy - 1, width: 2, height: 2, borderRadius: 1, backgroundColor: farm.seeds.strawberry }]} />
      ))}
      <Leaf x={H - 4} y={H - 7} w={6} h={4} turn={-15} />
      <Leaf x={H + 4} y={H - 7} w={6} h={4} turn={15} />
    </>
  ),
  tomato: () => (
    <>
      <Ball x={H} y={H + 1} r={9} fill={farm.crops.tomato.fruit} />
      <Ball x={H - 3} y={H - 2} r={2.5} fill={farm.crops.tomato.light} ink={0} />
      <Leaf x={H - 3} y={H - 7} w={6} h={3} turn={-20} />
      <Leaf x={H + 3} y={H - 7} w={6} h={3} turn={20} />
    </>
  ),
  pumpkin: () => (
    <>
      <Ball x={H} y={H + 2} r={10} fill={farm.crops.pumpkin.fruit} squash={0.82} />
      <Ball x={H - 4} y={H + 2} r={4} fill={farm.crops.pumpkin.dark} ink={0} squash={1.9} />
      <Ball x={H + 4} y={H + 2} r={4} fill={farm.crops.pumpkin.dark} ink={0} squash={1.9} />
      <Ball x={H} y={H + 2} r={4} fill={farm.crops.pumpkin.fruit} ink={0} squash={2} />
      <View style={[styles.abs, { left: H - 1.5, top: H - 9, width: 3, height: 5, borderRadius: 1, backgroundColor: farm.stem }]} />
    </>
  ),
  watermelon: () => (
    <>
      <Ball x={H} y={H + 1} r={10} fill={farm.crops.watermelon.fruit} squash={0.86} />
      {[-5, 0, 5].map((dx) => (
        <View key={dx} style={[styles.abs, { left: H + dx - 1, top: H - 6, width: 2, height: 13, borderRadius: 1, backgroundColor: farm.crops.watermelon.dark }]} />
      ))}
      <Ball x={H - 4} y={H - 2} r={2} fill={farm.crops.watermelon.light} ink={0} />
    </>
  ),
};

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
      {PRODUCE_SHAPES[kind]()}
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
    <Ball x={H} y={H + 2} r={11} fill={sc.golden} squash={0.82} />
    <Ball x={H - 4} y={H + 2} r={4} fill={sc.goldenDark} ink={0} squash={1.9} />
    <Ball x={H + 4} y={H + 2} r={4} fill={sc.goldenDark} ink={0} squash={1.9} />
    <Ball x={H} y={H + 2} r={4} fill={sc.golden} ink={0} squash={2.1} />
    <Ball x={H - 5} y={H - 1} r={2.5} fill={sc.goldenLight} ink={0} />
    <View style={[styles.abs, { left: H - 1.5, top: H - 10, width: 3, height: 5, borderRadius: 1, backgroundColor: farm.stem }]} />
    <Sparkle x={H + 10} y={H - 9} />
    <Sparkle x={H - 11} y={H + 9} small />
  </>
);

const SnailShape = () => (
  <>
    <View style={[styles.abs, { left: 3, top: H + 3, width: 22, height: 7, borderRadius: 4, backgroundColor: sc.snail, borderWidth: INK, borderColor: garden.ink }]} />
    <View style={[styles.abs, { left: 20, top: H - 3, width: 2, height: 7, backgroundColor: garden.ink, transform: [{ rotate: "20deg" }] }]} />
    <View style={[styles.abs, { left: 23, top: H - 5, width: 3, height: 3, borderRadius: 2, backgroundColor: garden.ink }]} />
    <Ball x={H - 2} y={H} r={9} fill={sc.shell} />
    <Ball x={H - 1} y={H + 1} r={5} fill={sc.shellLight} ink={1} />
    <Ball x={H} y={H + 1.5} r={2} fill={sc.shell} ink={0} />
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

const OBSTACLE_SHAPES: Record<Obstacle["kind"], () => ReactNode> = {
  rock: () => (
    <>
      <Ball x={H} y={H + 2} r={12} fill={sc.rock} squash={0.78} />
      <Ball x={H + 5} y={H + 4} r={6} fill={sc.rockDark} ink={0} squash={0.7} />
      <Ball x={H - 4} y={H - 1} r={4} fill={sc.rockLight} ink={0} squash={0.7} />
    </>
  ),
  pot: () => (
    <>
      <Leaf x={H - 5} y={H - 7} w={7} h={11} turn={-30} fill={sc.plant} />
      <Leaf x={H + 5} y={H - 7} w={7} h={11} turn={30} fill={sc.plant} />
      <Leaf x={H} y={H - 9} w={7} h={12} turn={0} fill={sc.plant} />
      <View style={[styles.abs, { left: H - 9, top: H - 2, width: 18, height: 14, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, backgroundColor: sc.pot, borderWidth: INK, borderColor: garden.ink }]} />
      <View style={[styles.abs, { left: H - 11, top: H - 4, width: 22, height: 6, borderRadius: 2, backgroundColor: sc.potRim, borderWidth: INK, borderColor: garden.ink }]} />
    </>
  ),
  scarecrow: () => (
    <>
      <View style={[styles.abs, { left: H - 1.5, top: H - 4, width: 3, height: 18, backgroundColor: sc.post }]} />
      <View style={[styles.abs, { left: 1, top: H - 1, width: CELL - 2, height: 4, borderRadius: 2, backgroundColor: sc.post, borderWidth: 1, borderColor: garden.ink }]} />
      <View style={[styles.abs, { left: H - 6, top: H - 2, width: 12, height: 11, borderRadius: 3, backgroundColor: sc.coat, borderWidth: INK, borderColor: garden.ink }]} />
      <View style={[styles.abs, { left: 0, top: H - 2, width: 4, height: 5, borderRadius: 2, backgroundColor: sc.straw }]} />
      <View style={[styles.abs, { left: CELL - 4, top: H - 2, width: 4, height: 5, borderRadius: 2, backgroundColor: sc.straw }]} />
      <Ball x={H} y={H - 7} r={5.5} fill={sc.face} />
      <View style={[styles.abs, { left: H - 9, top: H - 13, width: 18, height: 4, borderRadius: 2, backgroundColor: sc.hat, borderWidth: 1, borderColor: garden.ink }]} />
      <View style={[styles.abs, { left: H - 5, top: H - 17, width: 10, height: 6, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: sc.hat, borderWidth: 1, borderColor: garden.ink }]} />
    </>
  ),
};

const ObstaclePiece = memo(function ObstaclePiece({ obstacle, calm }: { obstacle: Obstacle; calm: boolean }) {
  return (
    <PopIn cell={obstacle.cell} calm={calm} testID={`snakes-obstacle-${obstacle.kind}`}>
      {OBSTACLE_SHAPES[obstacle.kind]()}
    </PopIn>
  );
});

// The snake.

type Paint = { fill: string; ink: string; light: string };

/** A bar between two squares' middles, `thick` across, with round ends. */
const spanStyle = (a: number, b: number, thick: number) => {
  const left = Math.min(cx(a), cx(b)) - thick / 2;
  const top = Math.min(cy(a), cy(b)) - thick / 2;
  const across = cellY(a) === cellY(b);
  return { left, top, width: across ? CELL + thick : thick, height: across ? thick : CELL + thick, borderRadius: thick / 2 };
};

const dotStyle = (cell: number, size: number) => ({ left: cx(cell) - size / 2, top: cy(cell) - size / 2, width: size, height: size, borderRadius: size / 2 });

/** One piece of the still body: its square, joined to the one in front. */
const Piece = memo(function Piece({ cell, toward, thick, colour }: { cell: number; toward: number | null; thick: number; colour: string }) {
  return <View style={[styles.abs, toward === null ? dotStyle(cell, thick) : spanStyle(cell, toward, thick), { backgroundColor: colour }]} />;
});

/**
 * A bar from square `a` to square `b`, shown only part of the way: from `a`
 * as far as `p` (the neck, growing behind the head), or from `p` on to `b`
 * (the tail, shrinking after it). Clipped, so nothing pokes out of the turn.
 */
const SlidingBar = ({ a, b, thick, colour, p, n, growing }: { a: number; b: number; thick: number; colour: string; p: Animated.Value; n: number; growing: boolean }) => {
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
      />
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

/** One layer of the tube (its ink outline, or its colour over that): the still pieces and the moving neck and tail. */
const TubeLayer = ({ state, p, thick, colour }: { state: SnakesState; p: Animated.Value; thick: number; colour: string }) => {
  const { body, from } = state;
  const moved = from.head !== body[0];
  const pieces: ReactNode[] = [];
  for (let i = 1; i < body.length; i++) {
    // The first piece behind a moving head waits for the neck to reach it.
    const toward = i === 1 && moved ? null : body[i - 1];
    pieces.push(<Piece key={`${body[i]}:${toward ?? "-"}`} cell={body[i]} toward={toward} thick={thick} colour={colour} />);
  }
  const tail = body[body.length - 1];
  const tailMoved = moved && from.tail !== tail;
  return (
    <>
      {pieces}
      {moved ? <SlidingBar key={`neck${state.steps}`} a={from.head} b={body[0]} thick={thick} colour={colour} p={p} n={state.steps} growing /> : null}
      {tailMoved ? <SlidingBar key={`tail${state.steps}`} a={from.tail} b={tail} thick={thick} colour={colour} p={p} n={state.steps} growing={false} /> : null}
      {tailMoved ? (
        <Slide key={`tip${state.steps}`} from={from.tail} to={tail} p={p} n={state.steps} size={thick}>
          <View style={[StyleSheet.absoluteFill, { borderRadius: thick / 2, backgroundColor: colour }]} />
        </Slide>
      ) : null}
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

/** The garden snake's own head: a rounded snout, eyes the way it's going, and now and then its tongue. */
const SnakeHead = memo(function SnakeHead({ dir, tongue, over }: { dir: Dir; tongue: boolean; over: boolean }) {
  return (
    <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: ROTATE[dir] }] }]}>
      {tongue && !over ? (
        <>
          <View style={[styles.abs, { left: HEAD - 2, top: HEAD / 2 - 1, width: 8, height: 2, borderRadius: 1, backgroundColor: sc.tongue }]} />
          <View style={[styles.abs, { left: HEAD + 4, top: HEAD / 2 - 3, width: 4, height: 2, borderRadius: 1, backgroundColor: sc.tongue, transform: [{ rotate: "-35deg" }] }]} />
          <View style={[styles.abs, { left: HEAD + 4, top: HEAD / 2 + 1, width: 4, height: 2, borderRadius: 1, backgroundColor: sc.tongue, transform: [{ rotate: "35deg" }] }]} />
        </>
      ) : null}
      <View style={[styles.abs, { left: 0, top: 0, width: HEAD + 2, height: HEAD, borderTopLeftRadius: HEAD / 2, borderBottomLeftRadius: HEAD / 2, borderTopRightRadius: HEAD * 0.62, borderBottomRightRadius: HEAD * 0.62, backgroundColor: sc.body, borderWidth: INK, borderColor: garden.ink }]} />
      <View style={[styles.abs, { left: HEAD * 0.62, top: HEAD * 0.3, width: 7, height: HEAD * 0.4, borderRadius: 4, backgroundColor: sc.bodyLight }]} />
      {[0.22, 0.78].map((fy) => (
        <View key={fy} style={[styles.abs, { left: HEAD * 0.42, top: HEAD * fy - 4.5, width: 9, height: 9, borderRadius: 4.5, backgroundColor: sc.eye, borderWidth: 1, borderColor: garden.ink }]}>
          {over ? (
            <View style={[styles.abs, { left: 1, top: 3, width: 5, height: 1.5, backgroundColor: sc.pupil }]} />
          ) : (
            <View style={[styles.abs, { left: 3.5, top: 2, width: 4, height: 4, borderRadius: 2, backgroundColor: sc.pupil }]} />
          )}
        </View>
      ))}
      {[0.12, 0.88].map((fy) => (
        <View key={fy} style={[styles.abs, { left: HEAD * 0.18, top: HEAD * fy - 2, width: 5, height: 4, borderRadius: 2, backgroundColor: sc.cheek }]} />
      ))}
    </View>
  );
});

const Snake = ({ state, p, look, trail }: { state: SnakesState; p: Animated.Value; look: Look | null; trail: Trail }) => {
  const fill = look ? shirtColour(look) : sc.body;
  const paint: Paint = { fill, ink: garden.ink, light: look ? shade(fill, 0.3) : sc.bodyLight };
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
          <TubeLayer state={state} p={p} thick={TUBE} colour={paint.fill} />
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
      {ate.kind === "golden" ? <GoldenShape /> : ate.kind === "snail" ? <SnailShape /> : PRODUCE_SHAPES[ate.kind]()}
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
      <Beyond height={height} top={top} />
      <View style={[styles.abs, { left, top, ...OUTER, transform: [{ scale }], transformOrigin: "top left" }]}>
        <Lawn />
        <Hedge />
        <View style={[styles.abs, { left: HEDGE, top: HEDGE, ...FIELD }]}>
          <Items state={state} calm={calm} />
          {ate ? <Eaten key={ate.step} ate={ate} p={p} n={state.steps} /> : null}
          <Snake state={state} p={p} look={look} trail={trail} />
          {nice ? <Nice key={nice.step} cell={nice.cell} calm={calm} /> : null}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  clip: { overflow: "hidden" },
  face: { width: FACE, height: FACE, alignItems: "center", justifyContent: "flex-end" },
  nice: { fontFamily: fonts.display, fontSize: 22, color: sc.nice, textShadowColor: sc.niceEdge, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
});
