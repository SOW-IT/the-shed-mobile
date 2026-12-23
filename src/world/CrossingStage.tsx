// Crossing's board: the garden from above and a little in front,
// rows going up the screen, drawn with the World's colours, ink and
// avatars. Everything is a flat shape on a square grid, so a row is drawn
// once and only what moves is moved. The game loads this on demand, so the
// World's drawing stays out of the app's startup.

import { FARMER, type Look } from "@shared/world";
import { fonts } from "@/theme";
import { memo, type ReactNode } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import {
  joshPeek,
  joshVisit,
  moverLeft,
  rowAt,
  warning,
  whereAt,
  worldTime,
  type CrossingState,
  type GrassRow,
  type LilyRow,
  type Move,
  type PlankRow,
  type PropKind,
  type RailRow,
  type RoadRow,
  type Row,
} from "@/lib/games/crossing";
import { CROSSING as C, VEHICLES, type VehicleKind } from "@/lib/games/crossingTuning";
import { CrossingFigure } from "./GameAvatars";
import { crossing as cc, garden, hud } from "./palette";
import { Preload, usePicture } from "@/components/games/Sprite";

/** The board is drawn this wide, whatever size it's shown at. */
const WIDTH = 390;
const CELL = WIDTH / C.cols;
/** A row's depth on the screen. */
const ROW = 40;
const INK = 1.5;
const FIGURE = { width: 78, height: 54 };
/** How far up its square a figure stands. */
const STAND = 11;
const HEADINGS: Record<Move, number> = { up: Math.PI, down: 0, left: -1.25, right: 1.25 };

/** The middle of a square, or anywhere across, in pixels. */
const px = (x: number) => (x + 0.5) * CELL;

/** A number in [0, 1) that's always the same for the same row and slot. */
const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

// Shapes. Everything in a row is placed from the row's near edge (`y` up
// from it) and its left.

const Dot = ({ x, y, r, fill, ink = INK, squash = 1 }: { x: number; y: number; r: number; fill: string; ink?: number; squash?: number }) => (
  <View
    style={[
      styles.abs,
      { left: x - r, bottom: y - r * squash, width: r * 2, height: r * 2 * squash, borderRadius: r, backgroundColor: fill, borderWidth: ink, borderColor: garden.ink },
    ]}
  />
);

/**
 * One painted thing. The pictures are 64 units tall with a small margin
 * round them, set so a thing stands exactly where the rules have it. Until
 * its picture loads it is a plain block in `colour`, never missing.
 */
const Painted = ({ source, colour, width, left = 0 }: { source: number; colour: string; width: number; left?: number }) => {
  const { ready, onLoad } = usePicture(source);
  return (
    <>
      {ready ? null : <View testID="crossing-plain" style={[styles.plain, { left: left + 3, width: width - 6, backgroundColor: colour }]} />}
      <Image source={source} fadeDuration={0} onLoad={onLoad} style={[styles.abs, { left: left - 4, bottom: -3, width: width + 8, height: 64 }]} />
    </>
  );
};

// The garden's traffic. Each is painted facing right, in a box as long as it is.

const VEHICLE_ART: Record<VehicleKind, number> = {
  tractor: require("../../assets/images/arcade/crossing-tractor.png") as number,
  excavator: require("../../assets/images/arcade/crossing-excavator.png") as number,
  ute: require("../../assets/images/arcade/crossing-ute.png") as number,
  cart: require("../../assets/images/arcade/crossing-cart.png") as number,
  mower: require("../../assets/images/arcade/crossing-mower.png") as number,
};

const JOSH_MOWER = require("../../assets/images/arcade/crossing-josh-mower.png") as number;

const WAGON = 2 * CELL;
const TRAIN_WAGONS = (C.rail.length - 2) / 2;
const WAGON_ART = [require("../../assets/images/arcade/crossing-wagon0.png") as number, require("../../assets/images/arcade/crossing-wagon1.png") as number];
const ENGINE = require("../../assets/images/arcade/crossing-engine.png") as number;

/** The garden train: wagons of pot plants behind a little engine. */
const Train = () => (
  <>
    {Array.from({ length: TRAIN_WAGONS }, (_, i) => (
      <Painted key={i} source={WAGON_ART[i % 2]} colour={cc.traffic} width={WAGON} left={i * WAGON} />
    ))}
    <Painted source={ENGINE} colour={cc.traffic} width={WAGON} left={TRAIN_WAGONS * WAGON} />
  </>
);

const PLANK_ART: Record<PlankRow["style"], Record<number, number>> = {
  plank: { 2: require("../../assets/images/arcade/crossing-plank2.png") as number, 3: require("../../assets/images/arcade/crossing-plank3.png") as number, 4: require("../../assets/images/arcade/crossing-plank4.png") as number },
  log: { 2: require("../../assets/images/arcade/crossing-log2.png") as number, 3: require("../../assets/images/arcade/crossing-log3.png") as number, 4: require("../../assets/images/arcade/crossing-log4.png") as number },
};

const MoverArt = memo(function MoverArt({ kind }: { kind: VehicleKind | "train" }) {
  if (kind === "train") return <Train />;
  return <Painted source={VEHICLE_ART[kind]} colour={cc.traffic} width={VEHICLES[kind].length * CELL} />;
});

/** Something moving along a lane, at where the clock puts it, facing the way it goes. */
const Moving = ({ left, length, dir, children }: { left: number; length: number; dir: -1 | 1; children: ReactNode }) => (
  <View style={[styles.abs, { left: px(left), bottom: 0, width: length * CELL, height: ROW, transform: [{ scaleX: dir }] }]}>{children}</View>
);

// Things on the grass.

const TREE = require("../../assets/images/arcade/crossing-tree.png") as number;
const ROCK = require("../../assets/images/arcade/crossing-rock.png") as number;
const PLANTERS = [require("../../assets/images/arcade/crossing-planter0.png") as number, require("../../assets/images/arcade/crossing-planter1.png") as number];
const COIN = require("../../assets/images/arcade/crossing-coin.png") as number;
const LILIES = [require("../../assets/images/arcade/crossing-lily0.png") as number, require("../../assets/images/arcade/crossing-lily1.png") as number];

/** A prop in its square; `n` makes each a little different, always the same one in the same place. */
const Prop = ({ kind, col, n }: { kind: PropKind; col: number; n: number }) => {
  const size = kind === "tree" ? 52 : 44;
  const source = kind === "tree" ? TREE : kind === "rock" ? ROCK : PLANTERS[n > 0.5 ? 1 : 0];
  const k = kind === "tree" ? 0.88 + n * 0.24 : 1;
  return (
    <View style={[styles.prop, { left: px(col) - size / 2, width: size, transform: [{ scaleX: (n * 10) % 1 > 0.5 ? -k : k }, { scaleY: k }] }]}>
      <Painted source={source} colour={garden.canopy} width={size} />
    </View>
  );
};

const Coin = ({ col }: { col: number }) => <Painted source={COIN} colour={cc.star} width={24} left={px(col) - 12} />;

const LilyPad = ({ col, n }: { col: number; n: number }) => <Painted source={LILIES[n > 0.55 ? 1 : 0]} colour={garden.pad} width={44} left={px(col) - 22} />;

const PIECES = [...Object.values(VEHICLE_ART), JOSH_MOWER, ...WAGON_ART, ENGINE, ...Object.values(PLANK_ART).flatMap((lengths) => Object.values(lengths)), TREE, ROCK, ...PLANTERS, COIN, ...LILIES];

// The ground under each row.

const DASHES = Array.from({ length: C.cols }, (_, i) => i);
const GROUND: Record<Row["kind"], readonly [number, number]> = {
  grass: [require("../../assets/images/arcade/crossing-lawn.png") as number, require("../../assets/images/arcade/crossing-stripe.png") as number],
  road: [require("../../assets/images/arcade/crossing-path.png") as number, require("../../assets/images/arcade/crossing-path2.png") as number],
  planks: [require("../../assets/images/arcade/crossing-water.png") as number, require("../../assets/images/arcade/crossing-water2.png") as number],
  lilies: [require("../../assets/images/arcade/crossing-water.png") as number, require("../../assets/images/arcade/crossing-water2.png") as number],
  rail: [require("../../assets/images/arcade/crossing-rail.png") as number, require("../../assets/images/arcade/crossing-rail.png") as number],
};

/** The row's painting, turned about on some rows so no two neighbours match. */
const Turf = ({ row }: { row: Row }) => (
  <Image
    source={GROUND[row.kind][row.index % 2 === 0 ? 0 : 1]}
    fadeDuration={0}
    resizeMode="stretch"
    style={[styles.turf, { transform: [{ scaleX: row.kind !== "rail" && hash(row.index, 3) > 0.5 ? -1 : 1 }] }]}
  />
);

const Ground = memo(function Ground({ row, below, flash }: { row: Row; below: Row["kind"] | undefined; flash: 0 | 1 | 2 }) {
  const top = -(row.index + 1) * ROW;
  if (row.kind === "grass") {
    return (
      <View style={[styles.row, { top, backgroundColor: row.index % 2 === 0 ? garden.lawn : garden.stripe }]}>
        <Turf row={row} />
        {below !== undefined && below !== "grass" ? <View style={[styles.edge, { bottom: 0, backgroundColor: cc.lawnEdge }]} /> : null}
      </View>
    );
  }
  if (row.kind === "road") {
    return (
      <View style={[styles.row, { top, backgroundColor: row.index % 2 === 0 ? garden.pave : garden.stone }]}>
        <Turf row={row} />
        {below === "road" ? DASHES.map((i) => <View key={i} style={[styles.dash, { left: px(i) - 9 }]} />) : <View style={[styles.edge, { bottom: 0, backgroundColor: cc.pathEdge }]} />}
      </View>
    );
  }
  if (row.kind === "rail") {
    return (
      <View style={[styles.row, { top, backgroundColor: cc.gravel }]}>
        <Turf row={row} />
        {flash ? <View style={[StyleSheet.absoluteFill, { backgroundColor: cc.lampGlow, opacity: flash === 1 ? 1 : 0.45 }]} testID="crossing-warning" /> : null}
      </View>
    );
  }
  return (
    <View style={[styles.row, { top, backgroundColor: row.index % 2 === 0 ? cc.water : cc.waterDeep }]}>
      <Turf row={row} />
      {below !== "planks" && below !== "lilies" ? <View style={[styles.edge, { bottom: 0, backgroundColor: cc.foam }]} /> : null}
    </View>
  );
});

// What stands or moves on each row.

const GrassThings = memo(function GrassThings({ row, coin }: { row: GrassRow; coin: boolean }) {
  return (
    <>
      {DASHES.map((col) => {
        const prop = row.props[col];
        if (!prop) return null;
        return <Prop key={col} kind={prop} col={col} n={hash(row.index, col)} />;
      })}
      {coin && row.coin !== null ? <Coin col={row.coin} /> : null}
    </>
  );
});

const LilyThings = memo(function LilyThings({ row, coin }: { row: LilyRow; coin: boolean }) {
  return (
    <>
      {row.pads.map((col) => (
        <LilyPad key={col} col={col} n={hash(row.index, col)} />
      ))}
      {coin && row.coin !== null ? <Coin col={row.coin} /> : null}
    </>
  );
});

/** The lamp at each end of the fast lane: lit, turn about, while the bell rings. */
const Lamps = ({ flash }: { flash: 0 | 1 | 2 }) => (
  <>
    {[10, WIDTH - 10].map((x, i) => {
      const lit = flash !== 0 && (flash === 1) === (i === 0);
      return (
        <View key={x} style={[styles.abs, { left: 0, bottom: 0 }]}>
          <View style={[styles.inked, { left: x - 2.5, bottom: 30, width: 5, height: 22, borderRadius: 2, backgroundColor: cc.post }]} />
          {lit ? <Dot x={x} y={57} r={12} fill={cc.lampGlow} ink={0} /> : null}
          <Dot x={x} y={57} r={6.5} fill={lit ? cc.lampOn : cc.lampOff} />
        </View>
      );
    })}
  </>
);

const LaneThings = memo(function LaneThings({ row, time, coin, flash }: { row: RoadRow | PlankRow | RailRow; time: number; coin: boolean; flash: 0 | 1 | 2 }) {
  return (
    <>
      {row.kind === "road" && coin && row.coin !== null ? <Coin col={row.coin} /> : null}
      {row.movers.map((mover) => {
        const left = moverLeft(row, mover, time);
        if (left > C.cols || left + mover.length < -1) return null;
        return (
          <Moving key={mover.id} left={left} length={mover.length} dir={row.kind === "planks" ? 1 : row.dir}>
            {row.kind === "planks" ? <Painted source={PLANK_ART[row.style][mover.length]} colour={garden.trunk} width={mover.length * CELL} /> : <MoverArt kind={row.kind === "rail" ? "train" : row.vehicle} />}
          </Moving>
        );
      })}
      {row.kind === "rail" ? <Lamps flash={flash} /> : null}
    </>
  );
});

const Things = ({ row, time, coin, flash }: { row: Row; time: number; coin: boolean; flash: 0 | 1 | 2 }) => (
  <View pointerEvents="none" style={[styles.things, { top: -(row.index + 1) * ROW }]}>
    {row.kind === "grass" ? (
      <GrassThings row={row} coin={coin} />
    ) : row.kind === "lilies" ? (
      <LilyThings row={row} coin={coin} />
    ) : (
      <LaneThings row={row} time={time} coin={coin} flash={flash} />
    )}
  </View>
);

/** The bell's flash: off, or one of two turns, four a second. */
const flashOf = (row: Row, time: number): 0 | 1 | 2 => (row.kind === "rail" && warning(row, time) ? (Math.floor(time * 4) % 2 === 0 ? 1 : 2) : 0);

// You, and Josh.

/** A figure standing on a row: `x` across, `y` pixels up from the row's near edge. */
const Standing = ({
  x,
  row,
  lift = 0,
  raise = 0,
  look,
  heading,
  cheering,
  transform,
  shadow = true,
  testID,
  children,
}: {
  x: number;
  row: number;
  lift?: number;
  /** Standing on something: a plank or a pad's top. */
  raise?: number;
  look: Look;
  heading: number;
  cheering?: boolean;
  transform?: ({ rotate: string } | { scale: number } | { translateY: number })[];
  shadow?: boolean;
  testID?: string;
  children?: ReactNode;
}) => (
  <View pointerEvents="none" style={[styles.abs, { left: px(x) - FIGURE.width / 2, top: -row * ROW - STAND - raise - FIGURE.height, width: FIGURE.width, height: FIGURE.height }]} testID={testID}>
    {shadow ? <Dot x={FIGURE.width / 2} y={0} r={11 - Math.min(4, lift / 4)} fill={garden.shadow} ink={0} squash={0.4} /> : null}
    <View style={[styles.figure, { bottom: lift, transform }]}>
      <CrossingFigure look={look} width={FIGURE.width} height={FIGURE.height} heading={heading} cheering={cheering} />
    </View>
    {children}
  </View>
);

const HOP_LIFT = 13;
/** A plank's or a pad's top is this far above the water. */
const FLOAT_RAISE = 7;
const afloatOn = (state: CrossingState, index: number) => {
  const kind = rowAt(state, index)?.kind;
  return kind === "planks" || kind === "lilies";
};
const BUMP_SECONDS = 0.16;
const STARS = [0, 1, 2];

const JOSH_LINES = { idle: "No dawdling on my lawn!", behind: "Keep up! Off you hop!" } as const;

/** You, for this moment of the run: mid-hop, bumped, splashing, or being seen off. */
const Player = ({ state, look }: { state: CrossingState; look: Look }) => {
  const end = state.end;
  const visit = joshVisit(state);
  if (visit) {
    // Turned to Josh while he tells you off, then away from him and off.
    const away = visit.from < 0 ? "right" : "left";
    const toward = visit.from < 0 ? "left" : "right";
    const skip = visit.leaving ? Math.abs(Math.sin(state.time * 22)) * 7 : 0;
    return <Standing x={visit.playerX} row={visit.row} lift={skip} look={look} heading={HEADINGS[visit.leaving ? away : visit.shooing ? toward : state.facing]} testID="crossing-player" />;
  }
  if (end && (end.kind === "splash" || end.kind === "swept")) {
    const since = state.time - end.at;
    const sink = Math.min(1, since / 0.3);
    const ring = Math.min(1, since / 0.7);
    return (
      <Standing x={end.x} row={end.row} look={look} heading={HEADINGS[state.facing]} transform={[{ translateY: sink * 16 }, { scale: 1 - sink }]} shadow={false} testID="crossing-player">
        <View style={[styles.ring, { left: FIGURE.width / 2 - 26 * ring, bottom: 2 - 9 * ring, width: 52 * ring, height: 18 * ring, opacity: 1 - ring }]} />
        <View style={[styles.ring, { left: FIGURE.width / 2 - 15 * ring, bottom: 2 - 5 * ring, width: 30 * ring, height: 10 * ring, opacity: 1 - ring * 0.6 }]} />
        {STARS.map((i) => (
          <View key={i} style={[styles.drop, { left: FIGURE.width / 2 - 3 + (i - 1) * 22 * ring, bottom: 4 + Math.sin(ring * Math.PI) * (26 - Math.abs(i - 1) * 8), opacity: 1 - ring }]} />
        ))}
      </Standing>
    );
  }
  if (end) {
    // Bumped: knocked back a little and laid flat, seeing stars.
    const since = state.time - end.at;
    const p = Math.min(1, since / 0.3);
    return (
      <Standing x={end.x} row={end.row - 0.55 * p} lift={Math.sin(p * Math.PI) * 16} look={look} heading={HEADINGS.down} transform={[{ rotate: `${p * 82}deg` }]} testID="crossing-player">
        {p >= 1
          ? STARS.map((i) => {
              const a = state.time * 5 + (i * Math.PI * 2) / 3;
              return <View key={i} style={[styles.star, { left: FIGURE.width / 2 + 14 + Math.cos(a) * 13, bottom: 24 + Math.sin(a) * 5 }]} />;
            })
          : null}
      </Standing>
    );
  }
  const at = whereAt(state);
  const hop = state.hop;
  const row = hop ? hop.fromRow + (hop.toRow - hop.fromRow) * at.lift : state.row;
  const bump = state.bumpedAt !== null && state.time - state.bumpedAt < BUMP_SECONDS ? Math.sin(((state.time - state.bumpedAt) / BUMP_SECONDS) * Math.PI) * 0.14 : 0;
  const dx = state.facing === "left" ? -bump : state.facing === "right" ? bump : 0;
  const dy = state.facing === "up" ? bump : state.facing === "down" ? -bump : 0;
  const raised = (index: number) => (afloatOn(state, index) ? FLOAT_RAISE : 0);
  const raise = hop ? raised(hop.fromRow) + (raised(hop.toRow) - raised(hop.fromRow)) * at.lift : raised(state.row);
  return <Standing x={at.x + dx} row={row + dy} lift={hop ? Math.sin(at.lift * Math.PI) * HOP_LIFT : 0} raise={raise} look={look} heading={HEADINGS[state.facing]} testID="crossing-player" />;
};

/** Josh Kim on his mower: nosing in at the edge while you get nowhere, then riding in from the side. */
const Josh = ({ state }: { state: CrossingState }) => {
  const ending = joshVisit(state);
  const visit = ending ?? joshPeek(state);
  if (!visit) return null;
  const stopped = !!ending && ending.shooing && !ending.leaving;
  const way = visit.from < 0 ? "right" : "left";
  const rumble = stopped ? 0 : Math.abs(Math.sin(state.time * 30)) * 1.5;
  return (
    <>
      <Standing
        x={visit.joshX - 0.2 * -visit.from}
        row={visit.row}
        lift={9 + rumble}
        look={FARMER.look}
        heading={HEADINGS[way]}
        cheering={stopped}
        shadow={false}
        testID={state.end ? "crossing-josh" : "crossing-josh-coming"}
      />
      <View pointerEvents="none" style={[styles.abs, { left: px(visit.joshX) - CELL / 2, top: -(visit.row + 1) * ROW, width: CELL, height: ROW, transform: [{ scaleX: -visit.from }, { translateY: -rumble }] }]}>
        <Painted source={JOSH_MOWER} colour={cc.traffic} width={CELL} />
      </View>
    </>
  );
};

const TAG_WIDTH = 80;
const BUBBLE_WIDTH = 168;

export const CrossingStage = memo(function CrossingStage({
  state,
  width,
  height,
  look,
}: {
  state: CrossingState;
  width: number;
  height: number;
  /** Who you hop as. */
  look: Look;
}) {
  const k = width / WIDTH;
  const tall = height / k;
  const time = worldTime(state);
  const from = Math.max(state.firstRow, Math.floor(state.camRow) - 2);
  const to = Math.min(state.firstRow + state.rows.length - 1, Math.floor(state.camRow + tall / ROW) + 1);
  const shown = state.rows.slice(from - state.firstRow, to - state.firstRow + 1);
  const visit = joshVisit(state);
  const end = state.end;
  // You're drawn with your row, so what's nearer the camera is drawn over you.
  const bumped = end && !visit && end.kind !== "splash" && end.kind !== "swept";
  const playerRow = visit ? visit.row : bumped ? end.row - 1 : whereAt(state).row;
  const world = tall + state.camRow * ROW;
  const tagX = visit ? Math.min(WIDTH - TAG_WIDTH / 2, Math.max(TAG_WIDTH / 2, px(visit.joshX))) : 0;
  const bubbleX = visit ? Math.min(WIDTH - BUBBLE_WIDTH / 2 - 4, Math.max(BUBBLE_WIDTH / 2 + 4, px(visit.joshX))) : 0;
  const overHead = visit ? world - visit.row * ROW - STAND - FIGURE.height - 9 : 0;
  return (
    <View pointerEvents="none" style={[styles.board, { width, height }]} testID="crossing-board">
      <Preload sources={PIECES} />
      <View style={[styles.scaled, { width: WIDTH, height: tall, transform: [{ scale: k }] }]}>
        <View style={[styles.world, { transform: [{ translateY: world }] }]}>
          {shown.map((row, i) => (
            <Ground key={row.index} row={row} below={(shown[i - 1] ?? state.rows[row.index - 1 - state.firstRow])?.kind} flash={flashOf(row, time)} />
          ))}
          {[...shown].reverse().map((row) => (
            <View key={row.index} pointerEvents="none">
              <Things row={row} time={row.kind === "grass" || row.kind === "lilies" ? 0 : time} coin={!state.taken.includes(row.index)} flash={flashOf(row, time)} />
              {row.index === playerRow ? (
                <>
                  <Josh state={state} />
                  <Player state={state} look={look} />
                </>
              ) : null}
            </View>
          ))}
        </View>
        {visit ? (
          <>
            <View style={[styles.tag, { left: tagX - TAG_WIDTH / 2, top: overHead - 16 }]}>
              <Text style={styles.tagText} numberOfLines={1}>
                Josh K.
              </Text>
            </View>
            {visit.shooing && end ? (
              <View style={[styles.bubble, { left: bubbleX - BUBBLE_WIDTH / 2, bottom: tall - overHead + 22 }]} testID="crossing-josh-says">
                <Text style={styles.bubbleText}>{JOSH_LINES[end.kind === "behind" ? "behind" : "idle"]}</Text>
              </View>
            ) : null}
          </>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  board: { position: "absolute", left: 0, top: 0, overflow: "hidden", backgroundColor: garden.lawn },
  scaled: { position: "absolute", left: 0, top: 0, transformOrigin: "top left" },
  world: { position: "absolute", left: 0, top: 0, width: WIDTH, height: 0 },
  abs: { position: "absolute" },
  inked: { position: "absolute", borderWidth: INK, borderColor: garden.ink },
  row: { position: "absolute", left: 0, width: WIDTH, height: ROW, overflow: "hidden" },
  things: { position: "absolute", left: 0, width: WIDTH, height: ROW },
  edge: { position: "absolute", left: 0, right: 0, height: 3 },
  dash: { position: "absolute", bottom: -1.5, width: 18, height: 3, borderRadius: 1.5, backgroundColor: cc.pathDash },
  plain: { position: "absolute", bottom: 7, height: 26, borderRadius: 6, borderWidth: INK, borderColor: garden.ink },
  turf: { position: "absolute", left: 0, top: 0, width: WIDTH, height: ROW },
  prop: { position: "absolute", bottom: 0, height: ROW, transformOrigin: "bottom center" },
  figure: { position: "absolute", left: 0, transformOrigin: "bottom center" },
  ring: { position: "absolute", borderRadius: 30, borderWidth: 2.5, borderColor: cc.splash },
  drop: { position: "absolute", width: 6, height: 6, borderRadius: 3, backgroundColor: cc.splash },
  star: { position: "absolute", width: 7, height: 7, borderRadius: 2, backgroundColor: cc.star, borderWidth: 1, borderColor: garden.ink, transform: [{ rotate: "45deg" }] },
  tag: { position: "absolute", width: TAG_WIDTH, alignItems: "center" },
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
  bubble: {
    position: "absolute",
    width: BUBBLE_WIDTH,
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: INK,
    borderColor: garden.ink,
    backgroundColor: cc.bubble,
  },
  bubbleText: { fontFamily: fonts.display, fontSize: 14, color: cc.bubbleText, textAlign: "center" },
});
