// Crossing's board: the garden from above and a little in front,
// rows going up the screen, drawn with the World's colours, ink and
// avatars. Everything is a flat shape on a square grid, so a row is drawn
// once and only what moves is moved. The game loads this on demand, so the
// World's drawing stays out of the app's startup.

import { FARMER, type Look } from "@shared/world";
import { fonts } from "@/theme";
import { memo, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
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
import { CROSSING as C, type VehicleKind } from "@/lib/games/crossingTuning";
import { CrossingFigure } from "./GameAvatars";
import { crossing as cc, garden, hud, shade } from "./palette";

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

/** A box seen from above and in front: its top, `d` deep, over its front, `h` high. */
const Box = ({ x, y, w, h, d, fill, r = 3 }: { x: number; y: number; w: number; h: number; d: number; fill: string; r?: number }) => (
  <>
    <View style={[styles.inked, { left: x, bottom: y, width: w, height: h + d, borderRadius: r, backgroundColor: shade(fill, -0.18) }]} />
    <View style={[styles.inked, { left: x, bottom: y + h, width: w, height: d, borderRadius: r, backgroundColor: fill }]} />
  </>
);

const Dot = ({ x, y, r, fill, ink = INK, squash = 1 }: { x: number; y: number; r: number; fill: string; ink?: number; squash?: number }) => (
  <View
    style={[
      styles.abs,
      { left: x - r, bottom: y - r * squash, width: r * 2, height: r * 2 * squash, borderRadius: r, backgroundColor: fill, borderWidth: ink, borderColor: garden.ink },
    ]}
  />
);

const Wheel = ({ x, r }: { x: number; r: number }) => (
  <>
    <Dot x={x} y={r + 1} r={r} fill={cc.tyre} />
    <Dot x={x} y={r + 1} r={r * 0.36} fill={cc.hub} ink={0} />
  </>
);

/** A bar from one point to another, for arms and handles. */
const Bar = ({ x1, y1, x2, y2, width, fill }: { x1: number; y1: number; x2: number; y2: number; width: number; fill: string }) => {
  const length = Math.hypot(x2 - x1, y2 - y1) + width;
  return (
    <View
      style={[
        styles.inked,
        {
          left: (x1 + x2) / 2 - length / 2,
          bottom: (y1 + y2) / 2 - width / 2,
          width: length,
          height: width,
          borderRadius: width / 2,
          backgroundColor: fill,
          transform: [{ rotate: `${-Math.atan2(y2 - y1, x2 - x1)}rad` }],
        },
      ]}
    />
  );
};

/** Someone in a straw hat, from above. */
const Driver = ({ x, y }: { x: number; y: number }) => (
  <>
    <Dot x={x} y={y} r={5} fill={cc.skin} />
    <Dot x={x} y={y + 4} r={8} fill={cc.straw} squash={0.6} />
    <Dot x={x} y={y + 6} r={4} fill={shade(cc.straw, 0.2)} ink={1} squash={0.7} />
  </>
);

// The garden's traffic. Each is drawn facing right, in a box as long as it is.

const Mower = ({ driver = true }: { driver?: boolean }) => (
  <>
    <Box x={3} y={5} w={37} h={7} d={20} fill={cc.mower} r={5} />
    <Box x={24} y={12} w={14} h={5} d={15} fill={shade(cc.mower, 0.12)} />
    <Box x={6} y={12} w={11} h={7} d={13} fill={cc.mowerSeat} />
    <Bar x1={22} y1={22} x2={19} y2={30} width={3} fill={cc.tyre} />
    {driver ? <Driver x={13} y={33} /> : null}
    <Wheel x={10} r={5} />
    <Wheel x={32} r={4} />
  </>
);

const Tractor = () => (
  <>
    {/* The trailer, with hay. */}
    <Box x={3} y={6} w={54} h={9} d={21} fill={cc.trailer} />
    <Box x={8} y={17} w={20} h={8} d={15} fill={cc.hay} r={4} />
    <Box x={31} y={17} w={20} h={8} d={15} fill={shade(cc.hay, -0.08)} r={4} />
    <Bar x1={57} y1={12} x2={68} y2={12} width={3} fill={cc.tyre} />
    <Wheel x={17} r={5} />
    <Wheel x={43} r={5} />
    {/* The tractor. */}
    <Box x={68} y={8} w={58} h={9} d={19} fill={cc.tractor} r={4} />
    <Box x={70} y={17} w={25} h={15} d={17} fill={cc.tractorCab} r={4} />
    <View style={[styles.inked, { left: 75, bottom: 20, width: 16, height: 9, borderRadius: 2, backgroundColor: cc.glass }]} />
    <Box x={112} y={17} w={5} h={10} d={5} fill={cc.funnel} r={2} />
    <Wheel x={83} r={11} />
    <Wheel x={115} r={6} />
  </>
);

const Excavator = () => (
  <>
    <Box x={3} y={1} w={62} h={7} d={31} fill={cc.tracks} r={6} />
    <Box x={7} y={8} w={46} h={10} d={25} fill={cc.excavator} r={4} />
    <Box x={9} y={18} w={21} h={12} d={15} fill={shade(cc.excavator, 0.15)} r={4} />
    <View style={[styles.inked, { left: 13, bottom: 20, width: 13, height: 8, borderRadius: 2, backgroundColor: cc.glass }]} />
    <Bar x1={46} y1={26} x2={66} y2={42} width={6} fill={cc.excavatorArm} />
    <Bar x1={66} y1={42} x2={78} y2={20} width={5} fill={cc.excavatorArm} />
    <Box x={70} y={6} w={14} h={8} d={10} fill={cc.bucket} />
  </>
);

const Cart = () => (
  <>
    <Bar x1={3} y1={18} x2={12} y2={15} width={3} fill={cc.plankSeam} />
    <Box x={9} y={6} w={29} h={9} d={18} fill={cc.cart} r={5} />
    <Dot x={23} y={27} r={11} fill={cc.soil} squash={0.6} />
    <Dot x={18} y={31} r={4} fill={garden.blooms[0]} ink={1} />
    <Dot x={27} y={32} r={4} fill={garden.blooms[1]} ink={1} />
    <Dot x={23} y={27} r={3} fill={garden.leaves} ink={1} />
    <Wheel x={14} r={4} />
    <Wheel x={32} r={5} />
  </>
);

const Ute = () => (
  <>
    <Box x={3} y={6} w={81} h={9} d={21} fill={cc.ute} r={5} />
    <Box x={5} y={15} w={42} h={5} d={19} fill={cc.uteTray} />
    {/* Garden waste in the tray. */}
    <Dot x={14} y={31} r={8} fill={garden.leaves} />
    <Dot x={27} y={34} r={9} fill={garden.canopy} />
    <Dot x={38} y={30} r={7} fill={garden.canopyLight} />
    <Bar x1={20} y1={38} x2={30} y2={44} width={3} fill={garden.trunk} />
    <Box x={49} y={15} w={21} h={11} d={18} fill={shade(cc.ute, 0.3)} r={4} />
    <View style={[styles.inked, { left: 58, bottom: 17, width: 10, height: 8, borderRadius: 2, backgroundColor: cc.glass }]} />
    <Wheel x={17} r={6} />
    <Wheel x={67} r={6} />
  </>
);

const VEHICLE_ART: Record<VehicleKind, () => ReactNode> = { tractor: Tractor, excavator: Excavator, ute: Ute, cart: Cart, mower: () => <Mower /> };

const WAGON = 2 * CELL;
const TRAIN_WAGONS = (C.rail.length - 2) / 2;

/** The garden train: wagons of pot plants behind a little engine. */
const Train = () => {
  const engine = TRAIN_WAGONS * WAGON;
  return (
    <>
      {Array.from({ length: TRAIN_WAGONS }, (_, i) => {
        const x = i * WAGON;
        return (
          <View key={i} style={[styles.abs, { left: x, bottom: 0, width: WAGON, height: ROW }]}>
            <Bar x1={WAGON - 8} y1={11} x2={WAGON + 4} y2={11} width={3} fill={cc.tyre} />
            <Box x={3} y={5} w={WAGON - 10} h={10} d={20} fill={cc.wagon} />
            <Dot x={20} y={31} r={9} fill={garden.canopy} />
            <Dot x={41} y={33} r={10} fill={garden.leaves} />
            <Dot x={62} y={31} r={9} fill={garden.canopyLight} />
            <Dot x={41} y={39} r={3.5} fill={garden.blooms[i % 4]} ink={1} />
            <Dot x={18} y={36} r={3} fill={garden.blooms[(i + 1) % 4]} ink={1} />
            <Wheel x={18} r={4} />
            <Wheel x={WAGON - 25} r={4} />
          </View>
        );
      })}
      <View style={[styles.abs, { left: engine, bottom: 0, width: WAGON, height: ROW }]}>
        <Box x={2} y={5} w={WAGON - 6} h={10} d={21} fill={cc.engine} r={4} />
        <Box x={4} y={15} w={28} h={16} d={18} fill={cc.engineTrim} r={4} />
        <View style={[styles.inked, { left: 10, bottom: 19, width: 16, height: 9, borderRadius: 2, backgroundColor: cc.glass }]} />
        <Box x={36} y={15} w={40} h={9} d={15} fill={shade(cc.engine, 0.14)} r={7} />
        <Box x={60} y={24} w={9} h={11} d={8} fill={cc.funnel} r={3} />
        <Dot x={64} y={50} r={6} fill={cc.post} ink={1} />
        <Dot x={58} y={58} r={4} fill={cc.post} ink={1} />
        <Wheel x={16} r={6} />
        <Wheel x={42} r={5} />
        <Wheel x={66} r={5} />
      </View>
    </>
  );
};

const PlankArt = memo(function PlankArt({ length, style, n }: { length: number; style: PlankRow["style"]; n: number }) {
  const w = length * CELL;
  if (style === "log") {
    return (
      <>
        <Box x={1} y={9} w={w - 2} h={5} d={20} fill={cc.log} r={10} />
        <Dot x={w - 9} y={21} r={8} fill={cc.logEnd} ink={1} squash={1.1} />
        <View style={[styles.abs, { left: 12 + n * 5, bottom: 24, width: w * 0.4, height: 2, borderRadius: 1, backgroundColor: shade(cc.log, -0.2) }]} />
      </>
    );
  }
  return (
    <>
      <Box x={1} y={9} w={w - 2} h={4} d={21} fill={cc.plank} />
      {Array.from({ length: length * 2 - 1 }, (_, i) => (
        <View key={i} style={[styles.abs, { left: ((i + 1) * CELL) / 2, bottom: 15, width: 1.5, height: 17, backgroundColor: cc.plankSeam, opacity: 0.6 }]} />
      ))}
    </>
  );
});

const MoverArt = memo(function MoverArt({ kind }: { kind: VehicleKind | "train" }) {
  if (kind === "train") return <Train />;
  const Art = VEHICLE_ART[kind];
  return <Art />;
});

/** Something moving along a lane, at where the clock puts it, facing the way it goes. */
const Moving = ({ left, length, dir, children }: { left: number; length: number; dir: -1 | 1; children: ReactNode }) => (
  <View style={[styles.abs, { left: px(left), bottom: 0, width: length * CELL, height: ROW, transform: [{ scaleX: dir }] }]}>{children}</View>
);

// Things on the grass.

const PROP_ART: Record<PropKind, (props: { x: number; n: number }) => ReactNode> = {
  tree: ({ x, n }) => {
    const k = 0.85 + n * 0.3;
    return (
      <>
        <Dot x={x} y={9} r={13} fill={garden.shadow} ink={0} squash={0.4} />
        <View style={[styles.inked, { left: x - 3.5, bottom: 9, width: 7, height: 16, borderRadius: 2, backgroundColor: garden.trunk }]} />
        <Dot x={x} y={22 + 16 * k} r={17 * k} fill={garden.canopy} />
        <Dot x={x + 5 * k} y={28 + 18 * k} r={9 * k} fill={garden.canopyLight} ink={0} />
      </>
    );
  },
  rock: ({ x, n }) => (
    <>
      <Dot x={x} y={10} r={15} fill={garden.shadow} ink={0} squash={0.4} />
      <Dot x={x} y={19} r={13 + n * 3} fill={cc.rock} squash={0.8} />
      <Dot x={x + 3} y={23} r={6} fill={cc.rockLight} ink={0} squash={0.7} />
    </>
  ),
  planter: ({ x, n }) => (
    <>
      <Box x={x - 14} y={7} w={28} h={10} d={12} fill={cc.pot} r={4} />
      <Dot x={x - 6} y={27} r={6} fill={garden.leaves} ink={1} />
      <Dot x={x + 6} y={28} r={6} fill={garden.canopy} ink={1} />
      <Dot x={x} y={32} r={4.5} fill={garden.blooms[Math.floor(n * 4) % 4]} ink={1} />
      <Dot x={x - 8} y={31} r={3} fill={garden.blooms[Math.floor(n * 8) % 4]} ink={1} />
    </>
  ),
};

const Coin = ({ col }: { col: number }) => (
  <>
    <Dot x={px(col)} y={11} r={7} fill={garden.shadow} ink={0} squash={0.4} />
    <Dot x={px(col)} y={22} r={8} fill={cc.coin} />
    <Dot x={px(col) - 2} y={24} r={3} fill={cc.coinShine} ink={0} />
  </>
);

const LilyPad = ({ col, n }: { col: number; n: number }) => (
  <>
    <Dot x={px(col)} y={20} r={17} fill={garden.pad} squash={0.74} />
    <Dot x={px(col) - 2} y={21} r={11} fill={cc.padLight} ink={0} squash={0.7} />
    <View style={[styles.abs, { left: px(col) + 8, bottom: 16, width: 10, height: 3, backgroundColor: cc.water, transform: [{ rotate: `${n * 60 - 30}deg` }] }]} />
    {n > 0.55 ? <Dot x={px(col) - 7} y={24} r={4} fill={garden.blooms[n > 0.8 ? 0 : 2]} ink={1} /> : null}
  </>
);

// The ground under each row.

const DASHES = Array.from({ length: C.cols }, (_, i) => i);
const SLEEPERS = Array.from({ length: C.cols * 2 }, (_, i) => i);

const Ground = memo(function Ground({ row, below, flash }: { row: Row; below: Row["kind"] | undefined; flash: 0 | 1 | 2 }) {
  const top = -(row.index + 1) * ROW;
  if (row.kind === "grass") {
    return (
      <View style={[styles.row, { top, backgroundColor: row.index % 2 === 0 ? garden.lawn : garden.stripe }]}>
        {below !== undefined && below !== "grass" ? <View style={[styles.edge, { bottom: 0, backgroundColor: cc.lawnEdge }]} /> : null}
      </View>
    );
  }
  if (row.kind === "road") {
    return (
      <View style={[styles.row, { top, backgroundColor: row.index % 2 === 0 ? garden.pave : garden.stone }]}>
        {below === "road" ? DASHES.map((i) => <View key={i} style={[styles.dash, { left: px(i) - 9 }]} />) : <View style={[styles.edge, { bottom: 0, backgroundColor: cc.pathEdge }]} />}
      </View>
    );
  }
  if (row.kind === "rail") {
    return (
      <View style={[styles.row, { top, backgroundColor: cc.gravel }]}>
        {SLEEPERS.map((i) => (
          <View key={i} style={[styles.abs, { left: i * (CELL / 2) + 7, bottom: 7, width: 7, height: 26, borderRadius: 2, backgroundColor: cc.sleeper }]} />
        ))}
        <View style={[styles.railLine, { bottom: 11 }]} />
        <View style={[styles.railLine, { bottom: 26 }]} />
        {flash ? <View style={[StyleSheet.absoluteFill, { backgroundColor: cc.lampGlow, opacity: flash === 1 ? 1 : 0.45 }]} testID="crossing-warning" /> : null}
      </View>
    );
  }
  const foam = hash(row.index, 1);
  return (
    <View style={[styles.row, { top, backgroundColor: row.index % 2 === 0 ? cc.water : cc.waterDeep }]}>
      <View style={[styles.foam, { left: foam * 300, bottom: 8, width: 26 }]} />
      <View style={[styles.foam, { left: ((foam * 7) % 1) * 320 + 20, bottom: 27, width: 16 }]} />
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
        const Art = PROP_ART[prop];
        return <Art key={col} x={px(col)} n={hash(row.index, col)} />;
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
            {row.kind === "planks" ? <PlankArt length={mover.length} style={row.style} n={mover.id % 3} /> : <MoverArt kind={row.kind === "rail" ? "train" : row.vehicle} />}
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
        <Mower driver={false} />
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
  railLine: { position: "absolute", left: 0, right: 0, height: 3, backgroundColor: cc.rail },
  foam: { position: "absolute", height: 3, borderRadius: 1.5, backgroundColor: cc.foam },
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
