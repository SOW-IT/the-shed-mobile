// The café's 3D table: a wooden board with solid pieces on it, lit from the
// left. A finger drags it round and tilts it, two zoom in and slide it, and a
// tap is for the game (tableView.ts). It knows squares and solids and no
// game's rules: a game says what stands where, what each square is called,
// and what to do when one is tapped. Stacks work by giving a piece a `z`.
//
// How the table is seen lives in shared values, and every part follows them
// on the UI thread. React draws again only when the board has come a quarter
// round, to put the pieces in front of each other in their new order, and
// when it comes to rest, to move the squares a screen reader finds.

import { nearness, project, quarterOf, RIM, SHADOW, shadowTip, SLAB, SQUASH, squareCentre, tableFor, turned, type Solid } from "@/lib/games/table3d";
import { dragged, gripped, isStraight, nextQuarter, REST_EYE, squareUnder, straightened, TILTS, zoomedAt, type Eye, type Frame, type Grip, type Touch } from "@/lib/games/tableView";
import { domNode } from "@/lib/webOnly";
import { worldColours } from "@/worldColours";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector, PointerType, type GestureTouchEvent } from "react-native-gesture-handler";
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from "react-native-reanimated";
import { useCafeTheme } from "./cafeTheme";
import { Solid3D, type Seen } from "./Solid3D";

const colours = worldColours.table3d;
const TURN_MS = 420;
const FALL_MS = 240;
/** How far above its square a piece drops from, in squares. */
const DROP_FROM = 1.2;
const DIM = 0.35;
const MIN_TARGET = 44;
/** Zoomed in, the board is cut off this far outside its view, so a shadow at the edge isn't cut at rest. */
const SPILL = 6;
/** How far in it's zoomed when a stack taller than `tallest` no longer shows above the view. */
const STACKS_CUT_AT = 1.25;
/** How much a notch of a mouse wheel zooms, and a trackpad's pinch, which comes as smaller steps. */
const WHEEL_ZOOM = 0.002;
const PINCH_ZOOM = 0.01;
const WHEEL_REST_MS = 120;
/** In front of every piece. */
const MARK_ORDER = 1000;

/**
 * How the table is seen, for a game to keep and give to `Table3D`: `left`
 * and `right` send it to the next straight view that way, and `reset` back
 * to normal (at once under less motion). `rest` is the view it last came to
 * rest at, or is on its way to.
 */
export const useTableView = (calm: boolean) => {
  const yaw = useSharedValue(REST_EYE.yaw);
  const tilt = useSharedValue(REST_EYE.tilt);
  const zoom = useSharedValue(REST_EYE.zoom);
  const panX = useSharedValue(REST_EYE.panX);
  const panY = useSharedValue(REST_EYE.panY);
  const [rest, setRest] = useState(REST_EYE);
  const goTo = (to: Eye) => {
    const slide = (value: SharedValue<number>, end: number) => value.set(calm ? end : withTiming(end, { duration: TURN_MS, easing: Easing.inOut(Easing.quad) }));
    slide(yaw, to.yaw);
    slide(tilt, to.tilt);
    slide(zoom, to.zoom);
    slide(panX, to.panX);
    slide(panY, to.panY);
    setRest(to);
  };
  return {
    yaw,
    tilt,
    zoom,
    panX,
    panY,
    rest,
    setRest,
    left: () => goTo({ ...rest, yaw: nextQuarter(rest.yaw, -1) }),
    right: () => goTo({ ...rest, yaw: nextQuarter(rest.yaw, 1) }),
    reset: () => goTo(straightened(rest)),
  };
};
type TableView = ReturnType<typeof useTableView>;
type Moving = Pick<TableView, keyof Eye>;

const eyeOf = ({ yaw, tilt, zoom, panX, panY }: Moving): Eye => {
  "worklet";
  return { yaw: yaw.get(), tilt: tilt.get(), zoom: zoom.get(), panX: panX.get(), panY: panY.get() };
};

const lookFrom = ({ yaw, tilt, zoom, panX, panY }: Moving, eye: Eye) => {
  "worklet";
  yaw.set(eye.yaw);
  tilt.set(eye.tilt);
  zoom.set(eye.zoom);
  panX.set(eye.panX);
  panY.set(eye.panY);
};

// Out here because the React Compiler lifts a small function out of a component, away from the worklet that calls it,
// and iOS then can't find it on the UI thread.
const touchesOf = (event: GestureTouchEvent): Touch[] => {
  "worklet";
  return event.allTouches.map(({ id, x, y }) => ({ id, x, y }));
};

type Piece3D = {
  key: string;
  /** Where its middle stands, in squares from the board's middle (`squareCentre`), and what it stands on. */
  x: number;
  y: number;
  z?: number;
  solid: Solid;
  /** Faded back, behind a winning line. */
  dim?: boolean;
};

/** 0 above the square, 1 landed, with the smallest of bounces. */
const useDrop = (play: boolean, calm: boolean) => {
  const landed = useSharedValue(play && !calm ? 0 : 1);
  const first = useRef(play && !calm);
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    landed.set(
      withSequence(
        withTiming(1, { duration: FALL_MS, easing: Easing.in(Easing.quad) }),
        withTiming(0.95, { duration: 60, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 70, easing: Easing.in(Easing.quad) })
      )
    );
  }, [landed]);
  return landed;
};

/** A spot on the table that stays put on it as it turns and tilts: what's inside is drawn with its foot there. */
const Spot = ({ seen, cell, x, y, z = 0, order, children, testID }: { seen: Seen; cell: number; x: number; y: number; z?: number; order?: number; children: ReactNode; testID?: string }) => {
  const { yaw, tilt } = seen;
  const moved = useAnimatedStyle(() => {
    const at = turned(yaw.get(), x, y);
    return { transform: [{ translateX: at.x * cell }, { translateY: (at.y * Math.sin(tilt.get()) - z * Math.cos(tilt.get())) * cell }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.spot, { zIndex: order }, moved]} testID={testID}>
      {children}
    </Animated.View>
  );
};

const Standing = ({ piece, seen, cell, order, drop, calm }: { piece: Piece3D; seen: Seen; cell: number; order: number; drop: boolean; calm: boolean }) => {
  const landed = useDrop(drop, calm);
  const fall = useAnimatedStyle(() => ({ opacity: Math.min(1, landed.get() * 4), transform: [{ translateY: (landed.get() - 1) * cell * DROP_FROM }] }));
  return (
    <Spot seen={seen} cell={cell} x={piece.x} y={piece.y} z={piece.z} order={order} testID={`table3d-piece-${piece.key}`}>
      <View style={[styles.spot, { opacity: piece.dim ? DIM : 1 }]}>
        <Animated.View style={[styles.spot, fall]}>
          <Solid3D solid={piece.solid} cell={cell} seen={seen} />
        </Animated.View>
      </View>
    </Spot>
  );
};

/** One patch of a square piece's shadow, laid out `w` by `d` about the foot. */
const Ink = ({ solid, cell, yaw, part }: { solid: Solid; cell: number; yaw: SharedValue<number>; part: "tip" | "across" | "down" }) => {
  const [w, d] = [solid.w * cell, (solid.d ?? solid.w) * cell];
  const turn = solid.turn ?? 0;
  const { h } = solid;
  const moved = useAnimatedStyle(() => {
    const at = shadowTip({ h }, yaw.get() + turn);
    const [x, y] = [at.x * cell, at.y * cell];
    if (part === "tip") return { opacity: 1, transform: [{ translateX: x }, { translateY: y }, { skewX: "0rad" }, { skewY: "0rad" }, { scaleX: 1 }, { scaleY: 1 }] };
    // What two of its edges sweep over on the way from the foot to the tip.
    const across = part === "across";
    const long = Math.abs(across ? x : y);
    return {
      opacity: long < 0.5 ? 0 : 1,
      transform: [
        { translateX: across ? (Math.sign(x) * w + x) / 2 : x / 2 },
        { translateY: across ? y / 2 : (Math.sign(y) * d + y) / 2 },
        { skewX: across || long < 0.5 ? "0rad" : `${Math.atan(x / y)}rad` },
        { skewY: across && long >= 0.5 ? `${Math.atan(y / x)}rad` : "0rad" },
        { scaleX: across ? long / w : 1 },
        { scaleY: across ? 1 : long / d },
      ],
    };
  });
  return <Animated.View style={[styles.ink, { left: -w / 2, top: -d / 2, width: w, height: d }, moved]} />;
};

const Shadow = ({ piece, seen, cell, drop, calm }: { piece: Piece3D; seen: Seen; cell: number; drop: boolean; calm: boolean }) => {
  const { solid, x: footX, y: footY, z = 0 } = piece;
  const { yaw, tilt } = seen;
  const round = solid.shape === "round";
  const turn = solid.turn ?? 0;
  const w = solid.w * cell;
  const d = (solid.d ?? solid.w) * cell;
  const show = useSharedValue(drop && !calm ? 0 : 1);
  const first = useRef(drop && !calm);
  useEffect(() => {
    if (first.current) show.set(withDelay(FALL_MS / 2, withTiming(1, { duration: FALL_MS / 2 })));
    first.current = false;
  }, [show]);
  const fade = useAnimatedStyle(() => ({ opacity: show.get() }));
  // Flattened onto the table, so inside it's drawn as if from straight above.
  const moved = useAnimatedStyle(() => {
    const foot = turned(yaw.get(), footX, footY);
    const squash = Math.sin(tilt.get());
    // A piece up a stack throws its shadow further out, where the stack's own ends.
    const at = { x: (foot.x + SHADOW.x * z) * cell, y: (foot.y + SHADOW.y * z) * squash * cell };
    return { transform: [{ translateX: at.x }, { translateY: at.y }, { scaleY: squash }, { rotate: `${round ? 0 : yaw.get() + turn}rad` }] };
  });
  const foot = (wide: number, deep: number, x = 0, y = 0) => ({ left: x - wide / 2, top: y - deep / 2, width: wide, height: deep, borderRadius: round ? wide / 2 : 0 });
  const tip = shadowTip(solid, 0);
  const [x, y] = [tip.x * cell, tip.y * cell];
  const long = Math.hypot(x, y);
  return (
    <Animated.View style={[styles.spot, moved]}>
      <Animated.View style={[styles.spot, fade]}>
        {round ? (
          <>
            <View style={[styles.ink, foot(w + 2, w + 2)]} />
            <View style={[styles.ink, foot(w, w, x, y)]} />
            <View style={[styles.ink, { left: (x - long) / 2, top: (y - w) / 2, width: long, height: w, transform: [{ rotate: `${Math.atan2(y, x)}rad` }] }]} />
          </>
        ) : (
          <>
            <View style={[styles.ink, foot(w + 2, d + 2)]} />
            <Ink solid={solid} cell={cell} yaw={yaw} part="tip" />
            <Ink solid={solid} cell={cell} yaw={yaw} part="across" />
            <Ink solid={solid} cell={cell} yaw={yaw} part="down" />
          </>
        )}
      </Animated.View>
    </Animated.View>
  );
};

type Props = {
  /** Squares along each side, and the points across the board has. */
  n: number;
  width: number;
  view: TableView;
  pieces: readonly Piece3D[];
  /** The height of the tallest thing that can stand on it, in squares. */
  tallest: number;
  /** The piece that has just been put down: it drops onto its square. */
  dropped?: string;
  /** Squares lit up (a winning line), and the one last played. */
  lit?: readonly number[];
  last?: number;
  /** Squares to mark with a dot over whatever stands on them, where a tap belongs. */
  marks?: readonly number[];
  /** Whether taps on squares do anything. The board can be moved either way. */
  enabled: boolean;
  /** Whether a tap on this square does something. */
  open: (square: number) => boolean;
  onSquare: (square: number) => void;
  label: (square: number) => string;
  /**
   * The piece to show on a square before it counts, and what it would stand
   * on. With one, a first tap only aims at a square, and a tap on the square
   * aimed at plays it. A mouse aims by pointing, so its one click plays. The game
   * keeps `aimed`, and forgets it when it's no longer for this move. It shows
   * only on the squares `on` says (all of them, left out); on any other a
   * first tap plays.
   */
  ghost?: { solid: Solid; z?: (square: number) => number; on?: (square: number) => boolean };
  aimed?: number | null;
  onAim?: (square: number | null, by: "tap" | "mouse") => void;
  calm: boolean;
  testID: string;
};

export const Table3D = ({ n, width, view, pieces, tallest, dropped, lit = [], last, marks = [], enabled, open, onSquare, label, ghost, aimed = null, onAim, calm, testID }: Props) => {
  const c = useCafeTheme();
  const { yaw, tilt, zoom, panX, panY, rest, setRest } = view;
  const seen = { yaw, tilt };
  const moving = { yaw, tilt, zoom, panX, panY };
  const frame: Frame = { n, width, tallest };
  // Laid out once at its size at rest; the whole scene is then moved and scaled as one.
  const { rest: cell, height } = tableFor(n, width, REST_EYE.yaw, tallest);
  const across = (n + RIM * 2) * cell;
  const squares = Array.from({ length: n * n }, (_, square) => square);
  const shows = (square: number) => enabled && ghost !== undefined && open(square) && (ghost.on?.(square) ?? true);
  const aim = ghost && aimed !== null && shows(aimed) ? { square: aimed, solid: ghost.solid, ...squareCentre(n, aimed), z: ghost.z?.(aimed) } : null;

  const [quarter, setQuarter] = useState(quarterOf(REST_EYE.yaw));
  useAnimatedReaction(
    () => quarterOf(yaw.get()),
    (now, was) => {
      if (was !== null && now !== was) runOnJS(setQuarter)(now);
    }
  );
  const standing = [...pieces.map(({ key, x, y, z }) => ({ key, x, y, z })), ...(aim ? [{ key: "aim", x: aim.x, y: aim.y, z: aim.z }] : [])];
  const order = new Map(standing.sort((p, q) => nearness(quarter, p.x, p.y, p.z) - nearness(quarter, q.x, q.y, q.z)).map((piece, i) => [piece.key, i + 1]));

  const tapped = (square: number | null, clicked: boolean) => {
    if (!enabled || square === null || !open(square)) return;
    if (onAim && shows(square) && aimed !== square && !clicked) onAim(square, "tap");
    else onSquare(square);
  };
  const hovered = (square: number | null) => {
    const next = square !== null && shows(square) ? square : null;
    if (next !== aimed) onAim?.(next, "mouse");
  };

  const grip = useSharedValue<Grip | null>(null);
  // The board stops under a finger that drags it, even part way through a turn. A tap lets the turn finish.
  const stop = () => {
    "worklet";
    for (const value of [yaw, tilt, zoom, panX, panY]) cancelAnimation(value);
  };
  const hold = Gesture.Manual()
    .onTouchesDown((event, manager) => {
      const next = gripped(frame, eyeOf(moving), grip.get(), touchesOf(event));
      grip.set(next);
      if (next.doing === "pinch") stop();
      // Claimed from the page's scrolling a frame later: iOS cancels a touch that's claimed while it's still arriving.
      requestAnimationFrame(() => {
        if (grip.get() !== null) manager.activate();
      });
    })
    .onTouchesMove((event) => {
      const held = grip.get();
      if (!held) return;
      const next = dragged(frame, eyeOf(moving), held, touchesOf(event));
      grip.set(next.grip);
      if (held.doing === "tap" && next.grip.doing === "turn") stop();
      if (next.grip.doing === "turn" || next.grip.doing === "pinch") lookFrom(moving, next.eye);
    })
    .onTouchesUp((event, manager) => {
      const held = grip.get();
      if (!held) return;
      if (event.numberOfTouches > 0) {
        grip.set({ ...held, doing: "spent" });
        return;
      }
      if (held.doing === "tap") runOnJS(tapped)(squareUnder(frame, held.eye, held.start.x, held.start.y), event.pointerType === PointerType.MOUSE);
      manager.end();
    })
    .onTouchesCancelled((_event, manager) => {
      "worklet";
      manager.fail();
    })
    .onFinalize(() => {
      const held = grip.get();
      grip.set(null);
      if (held && held.doing !== "tap") runOnJS(setRest)(eyeOf(moving));
    });

  // A mouse resting on a square aims at it. The gesture library's own hover takes a first touch for a mouse, and the
  // tap would then play at once, so this listens for the mouse itself.
  const rested = (x: number, y: number) => {
    if (grip.get() === null) hovered(squareUnder(frame, eyeOf(moving), x, y));
  };
  const mouse = useRef({ rested, left: () => hovered(null) });
  useEffect(() => {
    mouse.current = { rested, left: () => hovered(null) };
  });

  // On the web a wheel or a trackpad's pinch zooms about the pointer, and the page stays where it is.
  const box = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const node = domNode(box.current);
    if (!node) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const spotOf = (event: MouseEvent) => {
      const at = node.getBoundingClientRect();
      return { x: event.clientX - at.left, y: event.clientY - at.top };
    };
    const onMove = (event: PointerEvent) => {
      const { x, y } = spotOf(event);
      if (event.pointerType === "mouse") mouse.current.rested(x, y);
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType === "mouse") mouse.current.left();
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const pointer = spotOf(event);
      const parts = { yaw, tilt, zoom, panX, panY };
      lookFrom(parts, zoomedAt({ n, width, tallest }, eyeOf(parts), Math.exp(-event.deltaY * (event.ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM)), pointer, pointer));
      clearTimeout(timer);
      timer = setTimeout(() => setRest(eyeOf(parts)), WHEEL_REST_MS);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerleave", onLeave);
    return () => {
      clearTimeout(timer);
      node.removeEventListener("wheel", onWheel);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerleave", onLeave);
    };
  }, [n, width, tallest, yaw, tilt, zoom, panX, panY, setRest]);

  // A stack taller than `tallest` shows above the view, until it's zoomed in and the board itself would too.
  const top = Math.max(0, ...pieces.map(({ z = 0, solid }) => z + solid.h));
  const over = Math.max(0, top - tallest) * Math.cos(TILTS.min) * cell;
  const edge = useAnimatedStyle(() => ({ top: -SPILL - over * Math.max(0, 1 - (zoom.get() - 1) / (STACKS_CUT_AT - 1)) }));
  const scene = useAnimatedStyle(() => {
    const table = tableFor(n, width, yaw.get(), tallest, tilt.get());
    const room = over * Math.max(0, 1 - (zoom.get() - 1) / (STACKS_CUT_AT - 1));
    return { transform: [{ translateX: table.cx + panX.get() }, { translateY: table.cy + panY.get() + room }, { scale: (table.cell / cell) * zoom.get() }] };
  });
  // Everything lying on the board is laid out flat and turned and squashed as one.
  const flat = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.sin(tilt.get()) }, { rotate: `${yaw.get()}rad` }] }));
  const slab = useAnimatedStyle(() => ({ transform: [{ translateY: SLAB * Math.cos(tilt.get()) * cell }] }));
  const spot = (square: number) => ({ left: ((square % n) + RIM) * cell, top: (Math.floor(square / n) + RIM) * cell, width: cell, height: cell });

  const still = tableFor(n, width, rest.yaw, tallest, rest.tilt);
  return (
    <View style={[styles.table, { width, height }]}>
      <GestureDetector gesture={hold} touchAction="none">
        <View ref={box} style={StyleSheet.absoluteFill} pointerEvents="box-only" testID={testID}>
          <Animated.View pointerEvents="none" style={[styles.window, edge]}>
            <Animated.View style={[styles.scene, scene]}>
              <Animated.View style={[styles.spot, slab]}>
                <Solid3D solid={{ shape: "square", w: n + RIM * 2, h: SLAB, wood: "board" }} cell={cell} seen={seen} />
              </Animated.View>
              <Animated.View style={[styles.flat, { left: -across / 2, top: -across / 2, width: across, height: across }, flat]}>
                {squares.map((square) => (
                  <View key={square} style={[styles.square, spot(square)]}>
                    <View
                      style={[
                        styles.inset,
                        { margin: cell * 0.04, borderRadius: cell * 0.13, borderWidth: cell * 0.03, backgroundColor: colours.square, borderColor: colours.squareEdge },
                        square === last && { borderColor: c.last, borderWidth: cell * 0.05 },
                        lit.includes(square) && { backgroundColor: c.win, borderColor: c.crest, borderWidth: cell * 0.05 },
                      ]}
                    />
                  </View>
                ))}
                {aim ? <View style={[styles.square, spot(aim.square), { borderWidth: cell * 0.07, borderColor: colours.hover, borderRadius: cell * 0.16 }]} /> : null}
              </Animated.View>
              <View style={[styles.shadows, { left: -across, top: -across, width: across * 2, height: across * 2 }]} needsOffscreenAlphaCompositing>
                <View style={[styles.spot, { left: across, top: across }]}>
                  {pieces.map((piece) => (
                    <Shadow key={piece.key} piece={piece} seen={seen} cell={cell} drop={piece.key === dropped} calm={calm} />
                  ))}
                </View>
              </View>
              <View style={styles.standing}>
                {pieces.map((piece) => (
                  <Standing key={piece.key} piece={piece} seen={seen} cell={cell} order={order.get(piece.key) ?? 0} drop={piece.key === dropped} calm={calm} />
                ))}
                {aim ? (
                  <Spot key="aim" seen={seen} cell={cell} x={aim.x} y={aim.y} z={aim.z} order={order.get("aim")} testID={`${testID}-preview`}>
                    <View style={[styles.spot, styles.ghost]}>
                      <Solid3D solid={aim.solid} cell={cell} seen={seen} />
                    </View>
                  </Spot>
                ) : null}
                {marks.map((square) => (
                  <Spot key={`mark-${square}`} seen={seen} cell={cell} {...squareCentre(n, square)} order={MARK_ORDER} testID={`${testID}-mark-${square}`}>
                    <View style={[styles.mark, { left: -cell * 0.17, top: -cell * 0.17, width: cell * 0.34, height: cell * 0.34, borderRadius: cell * 0.17, borderWidth: cell * 0.05 }]} />
                  </Spot>
                ))}
              </View>
            </Animated.View>
          </Animated.View>
          {squares.map((square) => {
            const { x, y } = squareCentre(n, square);
            const at = project(still, x, y);
            const w = Math.max(MIN_TARGET, cell * 0.9);
            const h = Math.max(MIN_TARGET, cell * SQUASH * 0.9);
            return (
              <Pressable
                key={square}
                // Only a screen reader or a keyboard gets here, and both have heard which square it is, so it plays at once.
                onPress={() => onSquare(square)}
                disabled={!enabled || !open(square)}
                accessibilityRole="button"
                accessibilityLabel={label(square)}
                testID={`${testID}-square-${square}`}
                style={[styles.square, { left: still.cx + (at.x - still.cx) * rest.zoom + rest.panX - w / 2, top: still.cy + (at.y - still.cy) * rest.zoom + rest.panY - h / 2, width: w, height: h }]}
              />
            );
          })}
        </View>
      </GestureDetector>
      {isStraight(rest) ? null : (
        <Pressable
          onPress={view.reset}
          accessibilityRole="button"
          accessibilityLabel="Put the board back"
          testID={`${testID}-reset`}
          style={({ pressed }) => [styles.turn, styles.reset, { backgroundColor: pressed ? c.tilePressed : c.tile, borderColor: c.tileEdge }]}
        >
          <Ionicons name="contract" size={19} color={c.text} />
        </Pressable>
      )}
    </View>
  );
};

/** The two buttons that turn the board, with a game's own words or piece between them. */
export const TurnRow = ({ onLeft, onRight, children, testID }: { onLeft: () => void; onRight: () => void; children?: ReactNode; testID: string }) => {
  const c = useCafeTheme();
  const button = (id: "left" | "right", onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Turn the board ${id}`}
      testID={`${testID}-turn-${id}`}
      style={({ pressed }) => [styles.turn, { backgroundColor: pressed ? c.tilePressed : c.tile, borderColor: c.tileEdge }]}
    >
      <Ionicons name={id === "left" ? "arrow-undo" : "arrow-redo"} size={19} color={c.text} />
    </Pressable>
  );
  return (
    <View style={styles.turnRow}>
      {button("left", onLeft)}
      <View style={styles.between}>{children}</View>
      {button("right", onRight)}
    </View>
  );
};

const styles = StyleSheet.create({
  table: { alignSelf: "center" },
  window: { position: "absolute", left: -SPILL, right: -SPILL, top: -SPILL, bottom: -SPILL, overflow: "hidden" },
  scene: { position: "absolute", left: SPILL, top: SPILL, width: 0, height: 0 },
  spot: { position: "absolute", left: 0, top: 0, width: 0, height: 0 },
  standing: { position: "absolute", left: 0, top: 0, width: 0, height: 0, zIndex: 1 },
  flat: { position: "absolute" },
  square: { position: "absolute" },
  inset: { flex: 1 },
  ink: { position: "absolute", backgroundColor: colours.shadow },
  shadows: { position: "absolute", opacity: 0.34 },
  ghost: { opacity: 0.72 },
  mark: { position: "absolute", backgroundColor: colours.hover, borderColor: colours.shadow, transform: [{ scaleY: SQUASH }] },
  turnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  turn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  reset: { position: "absolute", left: 0, top: 0 },
  between: { flex: 1, minWidth: 0 },
});
