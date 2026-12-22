import { PLAINS, type PlainsMap } from "@shared/plains";
import { memo, useMemo } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import Reanimated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { isBlocked } from "@shared/plainsGround";
import type { MapBox } from "@shared/plainsLayout";
import { garden, plains as colours } from "../palette";
import { depthOf, flatPoint, inSight, type PlainsCamera, type Sight } from "./plainsCamera";
import { BUTTERFLY_BEAT_MS, BUTTERFLY_LAP_MS, BUTTERFLY_WING, butterfliesInSight, butterfliesOn, butterflyAt, type Butterfly as ButterflyHome } from "./butterflies";
import { useTicked, type Ticking } from "./drawn";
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

const SWAY_STEP_MS = 100;
const PLANT_GROUPS = 6;
type Plant = MeadowPlant & { frost: boolean };
const groupedPlants = (map: PlainsMap) => {
  const { layout, snowfall } = PLAINS[map];
  const frost = map === "outpost" || !!snowfall;
  const plants = plantsOn(layout.art).filter((plant, index) => !bakedPlant(map, index) && !isBlocked(layout, plant)).map((plant) => ({ ...plant, frost }));
  return Array.from({ length: PLANT_GROUPS }, (_, group) => ({ group, plants: plants.filter((_, index) => index % PLANT_GROUPS === group) }));
};
const BLADES = [-1, 0, 1] as const;

type Clock = SharedValue<number>;

/** A blade leans out by its side's fixed angle; the sway is its tuft's, one animated view a tuft instead of one a blade. */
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

const TuftArt = memo(function TuftArt({ k, plant, t }: { k: number; plant: Plant; t: Clock }) {
  const { phase } = plant;
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.sin(t.value * 1.6 + phase) * 7}deg` }] }));
  return (
    <Reanimated.View style={[styles.abs, { transformOrigin: "0px 0px" }, turn]}>
      {BLADES.map((side) => (
        <Blade key={side} k={k} plant={plant} side={side} />
      ))}
    </Reanimated.View>
  );
});

const FlowerArt = memo(function FlowerArt({ k, plant, t }: { k: number; plant: Plant; t: Clock }) {
  const stem = 0.36 * k * plant.size;
  const head = 0.16 * k * plant.size;
  const { phase } = plant;
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.sin(t.value * 1.3 + phase) * 9}deg` }] }));
  return (
    <Reanimated.View style={[styles.abs, { transformOrigin: "0px 0px" }, turn]}>
      <View style={[styles.abs, { left: -0.015 * k, top: -stem, width: 0.03 * k, height: stem, backgroundColor: plant.frost ? colours.frostTuft : colours.stem }]} />
      <View style={[styles.abs, styles.petals, { left: -head / 2, top: -stem - head / 2, width: head, height: head, borderRadius: head, backgroundColor: colours.petals[plant.tint] }]} />
      <View style={[styles.abs, { left: -head / 5, top: -stem - head / 5, width: head / 2.5, height: head / 2.5, borderRadius: head, backgroundColor: colours.flowerHeart }]} />
    </Reanimated.View>
  );
});

const PlantAt = memo(function PlantAt({ cam, plant, t }: { cam: PlainsCamera; plant: Plant; t: Clock }) {
  const quiet = useMood() !== null;
  const foot = cam.project([plant.x, 0, plant.z]);
  return (
    <View pointerEvents="none" style={[styles.abs, { left: foot.x, top: foot.y, zIndex: depthOf(plant.z) }, quiet ? styles.quiet : null]} testID="plains-plant">
      {plant.kind === "tuft" ? <TuftArt k={cam.k} plant={plant} t={t} /> : <FlowerArt k={cam.k} plant={plant} t={t} />}
    </View>
  );
});

const swayTime = (now: number, group: number) => (Math.floor((now + (group * SWAY_STEP_MS) / PLANT_GROUPS) / SWAY_STEP_MS) * SWAY_STEP_MS) / 1000;

const PlantGroup = memo(function PlantGroup({ cam, plants, sight, group, clock }: { cam: PlainsCamera; plants: readonly Plant[]; sight: Sight; group: number; clock: Ticking<{ now: number }> }) {
  const t = useTicked(clock, (frame) => swayTime(frame?.now ?? 0, group));
  return <>{plants.map((plant) => (inSight(sight, plant, PLANT_REACH, PLANT_REACH) ? <PlantAt key={plant.id} cam={cam} plant={plant} t={t} /> : null))}</>;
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

export const Plants = memo(function Plants({ map, cam, sight, clock }: { map: PlainsMap; cam: PlainsCamera; sight: Sight; clock: Ticking<{ now: number }> }) {
  const grouped = useMemo(() => groupedPlants(map), [map]);
  return (
    <>
      {grouped.map(({ group, plants }) => (
        <PlantGroup key={group} cam={cam} plants={plants} sight={sight} group={group} clock={clock} />
      ))}
    </>
  );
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

type SnowProps = { k: number; height: number; now: Clock; count: number };

// A 20.4-unit tile covers even the widest camera plus horizontal drift. The existing field clock freezes both in calm mode.
const SnowLayer = ({ k, height, now, count, near }: SnowProps & { near: boolean }) => {
  const tile = 10.2 * k;
  const rows = Math.ceil(height / tile) + 1;
  const fall = useAnimatedStyle(() => {
    const t = now.value / 1000;
    const speed = near ? 0.104 : 0.046;
    return { transform: [{ translateX: Math.sin(t * speed * 8) * 6 }, { translateY: ((t * speed) % 1 - 1) * tile }] };
  });
  return (
    <Reanimated.View style={[styles.abs, { left: -6, top: 0, width: tile * 2, height: rows * tile, opacity: Math.sqrt(count / 30) }, fall]}>
      {Array.from({ length: rows }, (_, i) => (
        <Image key={i} source={near ? NEAR : FAR} resizeMode="stretch" testID={near ? "plains-snow-near" : "plains-snow-far"} style={[styles.abs, { left: 0, top: i * tile, width: tile * 2, height: tile }]} />
      ))}
    </Reanimated.View>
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
