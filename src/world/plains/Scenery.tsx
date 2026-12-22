import { PLAINS, type PlainsMap } from "@shared/plains";
import { memo, useMemo, type ReactNode } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import Reanimated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { isBlocked } from "@shared/plainsGround";
import type { MapBox } from "@shared/plainsLayout";
import { garden, plains as colours } from "../palette";
import { depthOf, flatPoint, inSight, type PlainsCamera, type Sight } from "./plainsCamera";
import { BUTTERFLY_BEAT_MS, BUTTERFLY_LAP_MS, BUTTERFLY_WING, butterfliesInSight, butterfliesOn, butterflyAt, type Butterfly as ButterflyHome } from "./butterflies";
import { Loop, useLoopClock, type LoopClock, type LoopTime } from "./Loop";
import { loopSteps } from "./loopSteps";
import { useMood } from "./Mood";
import { bakedPlant, plantsOn, type Plant as MeadowPlant } from "./meadow";

const CLOUD = require("../../../assets/images/plains/lit/cloud.png") as ImageSourcePropType;
const FAR = require("../../../assets/images/plains/lit/far.png") as ImageSourcePropType;
const NEAR = require("../../../assets/images/plains/lit/near.png") as ImageSourcePropType;
const CLOUDS = [
  { id: "far", z: -6, width: 7, depth: 3.2, speed: 0.35, start: 0 },
  { id: "middle", z: 2, width: 9, depth: 4, speed: 0.25, start: 14 },
  { id: "near", z: 7, width: 6, depth: 2.6, speed: 0.4, start: 27 },
];
/** How far past either side of the map the clouds' shadows drift before they come round again. */
const CLOUD_PAST = { before: 6, both: 16 };
/** Enough steps round a loop that the straight line between two of them is under half a pixel from the curve. */
const BUTTERFLY_STEPS = 250;
const FLAP_STEPS = 12;
const FLOCK = [0, 1, 2];

const SWAY_STEPS = 24;
type Plant = MeadowPlant & { frost: boolean };
const plantsUp = (map: PlainsMap): readonly Plant[] => {
  const { layout, snowfall } = PLAINS[map];
  const frost = map === "outpost" || !!snowfall;
  return plantsOn(layout.art).filter((plant, index) => !bakedPlant(map, index) && !isBlocked(layout, plant)).map((plant) => ({ ...plant, frost }));
};
const BLADES = [-1, 0, 1] as const;

type Clock = SharedValue<number>;

/** A blade leans out by its side's fixed angle; the sway is its tuft's, one moving view a tuft instead of one a blade. */
const Blade = ({ k, plant, side }: { k: number; plant: Plant; side: (typeof BLADES)[number] }) => {
  const height = 0.32 * k * plant.size;
  return (
    <View
      style={[
        styles.blade,
        {
          left: side * 0.06 * k - 0.025 * k,
          top: -height * (side === 0 ? 1 : 0.8),
          width: 0.05 * k,
          height: height * (side === 0 ? 1 : 0.8),
          backgroundColor: plant.frost ? (side === 0 ? colours.frostTuftLight : colours.frostTuft) : side === 0 ? colours.tuftLight : colours.tuft,
          transformOrigin: "50% 100%",
          transform: [{ rotate: `${side * 18}deg` }],
        },
      ]}
    />
  );
};

/** How a plant sways: `turn` degrees either way, `speed` radians a second, from where in the sway its own `phase` has it. */
const SWAYS = { tuft: { turn: 7, speed: 1.6 }, flower: { turn: 9, speed: 1.3 } };
const swayLap = ({ speed }: { speed: number }) => ((2 * Math.PI) / speed) * 1000;

const Sway = ({ plant, clock, children }: { plant: Plant; clock: LoopClock; children: ReactNode }) => {
  const { phase, kind } = plant;
  const steps = useMemo(() => loopSteps(SWAY_STEPS, (share) => ({ turn: Math.sin(share * 2 * Math.PI + phase) * SWAYS[kind].turn })), [phase, kind]);
  return (
    <Loop clock={clock} steps={steps} style={[styles.abs, { transformOrigin: "0px 0px" }]}>
      {children}
    </Loop>
  );
};

const TuftArt = ({ k, plant }: { k: number; plant: Plant }) => BLADES.map((side) => <Blade key={side} k={k} plant={plant} side={side} />);

const FlowerArt = ({ k, plant }: { k: number; plant: Plant }) => {
  const stem = 0.36 * k * plant.size;
  const head = 0.16 * k * plant.size;
  return (
    <>
      <View style={[styles.abs, { left: -0.015 * k, top: -stem, width: 0.03 * k, height: stem, backgroundColor: plant.frost ? colours.frostTuft : colours.stem }]} />
      <View style={[styles.abs, styles.petals, { left: -head / 2, top: -stem - head / 2, width: head, height: head, borderRadius: head, backgroundColor: colours.petals[plant.tint] }]} />
      <View style={[styles.abs, { left: -head / 5, top: -stem - head / 5, width: head / 2.5, height: head / 2.5, borderRadius: head, backgroundColor: colours.flowerHeart }]} />
    </>
  );
};

const PlantAt = memo(function PlantAt({ cam, plant, clock }: { cam: PlainsCamera; plant: Plant; clock: LoopClock }) {
  const quiet = useMood() !== null;
  const foot = cam.project([plant.x, 0, plant.z]);
  return (
    <View pointerEvents="none" style={[styles.abs, { left: foot.x, top: foot.y, zIndex: depthOf(plant.z) }, quiet ? styles.quiet : null]} testID="plains-plant">
      <Sway plant={plant} clock={clock}>
        {plant.kind === "tuft" ? <TuftArt k={cam.k} plant={plant} /> : <FlowerArt k={cam.k} plant={plant} />}
      </Sway>
    </View>
  );
});

const Cloud = ({ cam, art, cloud, time }: { cam: PlainsCamera; art: MapBox; cloud: (typeof CLOUDS)[number]; time: LoopTime }) => {
  const { start, speed, width, depth, z } = cloud;
  const span = art.maxX - art.minX + CLOUD_PAST.both;
  const clock = useLoopClock((span / speed) * 1000, time, (start / speed) * 1000);
  const k = cam.k;
  const near = cam.project([0, 0, z - depth / 2]).y;
  const far = cam.project([0, 0, z + depth / 2]).y;
  const steps = useMemo(() => {
    const origin = cam.project([0, 0, 0]).x;
    return loopSteps(1, (share) => ({ x: origin + (art.minX - CLOUD_PAST.before + share * span - width / 2) * cam.k }));
  }, [cam, art, span, width]);
  return (
    <Loop clock={clock} steps={steps} style={[styles.abs, { left: 0, top: near }]} testID="plains-cloud">
      <Image source={CLOUD} resizeMode="stretch" style={{ width: width * k, height: far - near }} />
    </Loop>
  );
};

export const Ground = memo(function Ground({ cam, art, time }: { cam: PlainsCamera; art: MapBox; time: LoopTime }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {CLOUDS.map((cloud) => (
        <Cloud key={cloud.id} cam={cam} art={art} cloud={cloud} time={time} />
      ))}
    </View>
  );
});

const PLANT_REACH = 0.6;

export const Plants = memo(function Plants({ map, cam, sight, time }: { map: PlainsMap; cam: PlainsCamera; sight: Sight; time: LoopTime }) {
  const plants = useMemo(() => plantsUp(map), [map]);
  const clocks = { tuft: useLoopClock(swayLap(SWAYS.tuft), time), flower: useLoopClock(swayLap(SWAYS.flower), time) };
  return <>{plants.map((plant) => (inSight(sight, plant, PLANT_REACH, PLANT_REACH) ? <PlantAt key={plant.id} cam={cam} plant={plant} clock={clocks[plant.kind]} /> : null))}</>;
});

const Butterfly = ({ cam, b, i, flight, beat }: { cam: PlainsCamera; b: ButterflyHome; i: number; flight: LoopClock; beat: LoopClock }) => {
  const k = cam.k;
  const wing = BUTTERFLY_WING * k;
  const path = useMemo(() => {
    const origin = cam.project([0, 0, 0]);
    return loopSteps(BUTTERFLY_STEPS, (share) => {
      const { x, y, z } = butterflyAt(b.x, b.z, i, (share * BUTTERFLY_LAP_MS) / 1000);
      const at = flatPoint(cam.k, x, y, z);
      return { x: origin.x + at.x, y: origin.y + at.y };
    });
  }, [cam, b, i]);
  const flaps = useMemo(() => loopSteps(FLAP_STEPS, (share) => ({ wide: 0.25 + 0.75 * Math.abs(Math.sin(share * Math.PI + i)) })), [i]);
  // Both wings beat alike about the body's centre line, so one moving view carries the pair.
  return (
    <Loop clock={flight} steps={path} style={[styles.abs, { left: 0, top: 0 }]} testID="plains-butterfly">
      <Loop clock={beat} steps={flaps} style={[styles.abs, { left: 0, top: 0, transformOrigin: "0px 0px" }]}>
        <View style={[styles.abs, styles.wing, { left: -wing, top: -wing / 2, width: wing, height: wing, backgroundColor: colours.wings[b.tint] }]} />
        <View style={[styles.abs, styles.wing, { left: 0, top: -wing / 2, width: wing, height: wing, backgroundColor: colours.wings[b.tint] }]} />
      </Loop>
      <View style={[styles.abs, { left: -0.015 * k, top: -0.06 * k, width: 0.03 * k, height: 0.12 * k, borderRadius: k, backgroundColor: colours.body }]} />
    </Loop>
  );
};

export const Butterflies = memo(function Butterflies({ cam, art, sight, time }: { cam: PlainsCamera; art: MapBox; sight: Sight; time: LoopTime }) {
  const homes = useMemo(() => butterfliesOn(art), [art]);
  const flight = useLoopClock(BUTTERFLY_LAP_MS, time);
  const beat = useLoopClock(BUTTERFLY_BEAT_MS, time);
  return (
    <>
      {butterfliesInSight(homes, sight).map(({ b, i }) => (
        <Butterfly key={b.id} cam={cam} b={b} i={i} flight={flight} beat={beat} />
      ))}
    </>
  );
});

type SnowProps = { k: number; height: number; time: LoopTime; count: number };

const SNOW_FALLS = { near: 0.104, far: 0.046 };
/** How far round its sway a layer goes in one fall, in radians: a little more than once, so the two never line up. */
const SNOW_SWAYS = 8;
const SNOW_BLOWS = loopSteps(24, (share) => ({ x: Math.sin(share * 2 * Math.PI) * 6 }));

// A 20.4-unit tile covers even the widest camera plus horizontal drift. Calm mode holds both.
const SnowLayer = ({ k, height, time, count, near }: SnowProps & { near: boolean }) => {
  const tile = 10.2 * k;
  const rows = Math.ceil(height / tile) + 1;
  const falls = SNOW_FALLS[near ? "near" : "far"];
  const down = useLoopClock(1000 / falls, time);
  const across = useLoopClock((2 * Math.PI * 1000) / (SNOW_SWAYS * falls), time);
  const steps = useMemo(() => loopSteps(1, (share) => ({ y: (share - 1) * tile })), [tile]);
  return (
    <Loop clock={across} steps={SNOW_BLOWS} style={[styles.abs, { left: -6, top: 0 }]}>
      <Loop clock={down} steps={steps} style={{ width: tile * 2, height: rows * tile, opacity: Math.sqrt(count / 30) }}>
        {Array.from({ length: rows }, (_, i) => (
          <Image key={i} source={near ? NEAR : FAR} resizeMode="stretch" testID={near ? "plains-snow-near" : "plains-snow-far"} style={[styles.abs, { left: 0, top: i * tile, width: tile * 2, height: tile }]} />
        ))}
      </Loop>
    </Loop>
  );
};

export const Snowfall = memo(function Snowfall(props: SnowProps) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]} testID="plains-snowfall">
      <SnowLayer {...props} near={false} />
      <SnowLayer {...props} near />
    </View>
  );
});

const BIRD_LAP = 26;
const BIRD_CROSSING = 9;

const Bird = ({ n, width, height, now }: { n: number; width: number; height: number; now: Clock }) => {
  const flight = useAnimatedStyle(() => {
    const t = now.value / 1000;
    const lap = t % BIRD_LAP;
    return { transform: [{ translateX: -width * 0.1 + (lap / BIRD_CROSSING) * width * 1.2 - n * 26 }, { translateY: height * 0.12 + n * 14 + Math.sin(t * 3 + n) * 4 }] };
  });
  const back = useAnimatedStyle(() => ({ transform: [{ rotate: `${18 + Math.sin((now.value / 1000) * 9 + n) * 18}deg` }] }));
  const front = useAnimatedStyle(() => ({ transform: [{ rotate: `${-18 - Math.sin((now.value / 1000) * 9 + n) * 18}deg` }] }));
  return (
    <Reanimated.View style={[styles.abs, { left: 0, top: 0 }, flight]}>
      <Reanimated.View style={[styles.birdWing, { left: -10, transformOrigin: "100% 50%" }, back]} />
      <Reanimated.View style={[styles.birdWing, { left: 0, transformOrigin: "0% 50%" }, front]} />
    </Reanimated.View>
  );
};

const Flock = memo(function Flock({ width, height, now }: { width: number; height: number; now: Clock }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {FLOCK.map((n) => (
        <Bird key={n} n={n} width={width} height={height} now={now} />
      ))}
    </View>
  );
});

export const birdsFlying = (now: number) => (now / 1000) % BIRD_LAP < BIRD_CROSSING;

export const Birds = ({ width, height, now, flying }: { width: number; height: number; now: Clock; flying: boolean }) => (flying ? <Flock width={width} height={height} now={now} /> : null);

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  blade: { position: "absolute", borderTopLeftRadius: 999, borderTopRightRadius: 999, borderWidth: 0.6, borderColor: garden.ink },
  quiet: { opacity: 0.45 },
  petals: { borderWidth: 1, borderColor: garden.ink },
  wing: { borderRadius: 999, borderWidth: 0.8, borderColor: garden.ink },
  birdWing: { position: "absolute", top: 0, width: 10, height: 2.5, borderRadius: 2, backgroundColor: colours.bird },
});
