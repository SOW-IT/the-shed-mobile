import { memo, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Reanimated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { isBlocked } from "@shared/plainsGround";
import type { MapBox, MapLayout } from "@shared/plainsLayout";
import { garden, plains as colours } from "../palette";
import { depthOf, flatPoint, inSight, type PlainsCamera, type Sight } from "./plainsCamera";
import { BUTTERFLY_WING, butterfliesInSight, butterfliesOn, butterflyAt, type Butterfly as ButterflyHome, toWorld } from "./butterflies";
import { useTicked, type Ticking } from "./drawn";


const MEADOWS = [
  { left: 560, top: 150, width: 280, height: 190 },
  { left: 150, top: 200, width: 200, height: 120 },
  { left: 620, top: 500, width: 560, height: 220 },
  { left: 1080, top: 320, width: 200, height: 220 },
  { left: 60, top: 420, width: 260, height: 120 },
  { left: 560, top: 600, width: 260, height: 150 },
];

const seeded = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

type Plant = { id: string; x: number; z: number; kind: "tuft" | "flower"; tint: number; phase: number; size: number };

const plantsOn = (art: MapBox): Plant[] => {
  const random = seeded(42);
  const plants: Plant[] = [];
  MEADOWS.forEach((meadow, i) => {
    const count = Math.round((meadow.width * meadow.height) / 5200);
    for (let n = 0; n < count; n++) {
      const at = toWorld(meadow.left + random() * meadow.width, meadow.top + random() * meadow.height, art);
      const flower = (n + i) % 3 === 0;
      plants.push({ id: `${i}-${n}`, ...at, kind: flower ? "flower" : "tuft", tint: Math.floor(random() * 4), phase: random() * Math.PI * 2, size: 0.8 + random() * 0.4 });
    }
  });
  return plants;
};


const CLOUDS = [
  { id: "far", z: -6, width: 7, depth: 3.2, speed: 0.35, start: 0 },
  { id: "middle", z: 2, width: 9, depth: 4, speed: 0.25, start: 14 },
  { id: "near", z: 7, width: 6, depth: 2.6, speed: 0.4, start: 27 },
];
/** How far past either side of the map the clouds' shadows drift before they come round again. */
const CLOUD_PAST = { before: 6, both: 16 };
const FLOCK = [0, 1, 2];

const SWAY_STEP_MS = 100;
const PLANT_GROUPS = 6;
const groupedPlants = (layout: MapLayout) => {
  const plants = plantsOn(layout.art).filter((plant) => !isBlocked(layout, plant));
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
          backgroundColor: side === 0 ? colours.tuftLight : colours.tuft,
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
      <View style={[styles.abs, { left: -0.015 * k, top: -stem, width: 0.03 * k, height: stem, backgroundColor: colours.stem }]} />
      <View style={[styles.abs, styles.petals, { left: -head / 2, top: -stem - head / 2, width: head, height: head, borderRadius: head, backgroundColor: colours.petals[plant.tint] }]} />
      <View style={[styles.abs, { left: -head / 5, top: -stem - head / 5, width: head / 2.5, height: head / 2.5, borderRadius: head, backgroundColor: colours.flowerHeart }]} />
    </Reanimated.View>
  );
});

const PlantAt = memo(function PlantAt({ cam, plant, t }: { cam: PlainsCamera; plant: Plant; t: Clock }) {
  const foot = cam.project([plant.x, 0, plant.z]);
  return (
    <View pointerEvents="none" style={[styles.abs, { left: foot.x, top: foot.y, zIndex: depthOf(plant.z) }]} testID="plains-plant">
      {plant.kind === "tuft" ? <TuftArt k={cam.k} plant={plant} t={t} /> : <FlowerArt k={cam.k} plant={plant} t={t} />}
    </View>
  );
});

const swayTime = (now: number, group: number) => (Math.floor((now + (group * SWAY_STEP_MS) / PLANT_GROUPS) / SWAY_STEP_MS) * SWAY_STEP_MS) / 1000;

const PlantGroup = memo(function PlantGroup({ cam, plants, sight, group, clock }: { cam: PlainsCamera; plants: readonly Plant[]; sight: Sight; group: number; clock: Ticking<{ now: number }> }) {
  const t = useTicked(clock, (frame) => swayTime(frame?.now ?? 0, group));
  return <>{plants.map((plant) => (inSight(sight, plant, PLANT_REACH, PLANT_REACH) ? <PlantAt key={plant.id} cam={cam} plant={plant} t={t} /> : null))}</>;
});

const Cloud = ({ cam, art, cloud, now }: { cam: PlainsCamera; art: MapBox; cloud: (typeof CLOUDS)[number]; now: Clock }) => {
  const k = cam.k;
  const origin = cam.project([0, 0, 0]).x;
  const near = cam.project([0, 0, cloud.z - cloud.depth / 2]).y;
  const far = cam.project([0, 0, cloud.z + cloud.depth / 2]).y;
  const { start, speed, width } = cloud;
  const from = art.minX - CLOUD_PAST.before;
  const span = art.maxX - art.minX + CLOUD_PAST.both;
  const drift = useAnimatedStyle(() => {
    const x = from + ((start + (now.value / 1000) * speed) % span);
    return { transform: [{ translateX: origin + (x - width / 2) * k }] };
  });
  return <Reanimated.View style={[styles.abs, { left: 0, top: near, width: width * k, height: far - near, borderRadius: 999, backgroundColor: colours.cloudShadow }, drift]} testID="plains-cloud" />;
};

export const Ground = memo(function Ground({ cam, art, now }: { cam: PlainsCamera; art: MapBox; now: Clock }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {CLOUDS.map((cloud) => (
        <Cloud key={cloud.id} cam={cam} art={art} cloud={cloud} now={now} />
      ))}
    </View>
  );
});

const PLANT_REACH = 0.6;

export const Plants = memo(function Plants({ cam, layout, sight, clock }: { cam: PlainsCamera; layout: MapLayout; sight: Sight; clock: Ticking<{ now: number }> }) {
  const grouped = useMemo(() => groupedPlants(layout), [layout]);
  return (
    <>
      {grouped.map(({ group, plants }) => (
        <PlantGroup key={group} cam={cam} plants={plants} sight={sight} group={group} clock={clock} />
      ))}
    </>
  );
});


const Butterfly = ({ cam, b, i, now }: { cam: PlainsCamera; b: ButterflyHome; i: number; now: Clock }) => {
  const k = cam.k;
  const { x: originX, y: originY } = cam.project([0, 0, 0]);
  const homeX = b.x;
  const homeZ = b.z;
  const wing = BUTTERFLY_WING * k;
  const flight = useAnimatedStyle(() => {
    const { x, y, z } = butterflyAt(homeX, homeZ, i, now.value / 1000);
    const at = flatPoint(k, x, y, z);
    return { transform: [{ translateX: originX + at.x }, { translateY: originY + at.y }] };
  });
  // Both wings beat alike about the body's centre line, so one animated view carries the pair.
  const flap = useAnimatedStyle(() => ({ transform: [{ scaleX: 0.25 + 0.75 * Math.abs(Math.sin((now.value / 1000) * 13 + i)) }] }));
  return (
    <Reanimated.View style={[styles.abs, { left: 0, top: 0 }, flight]} testID="plains-butterfly">
      <Reanimated.View style={[styles.abs, { left: 0, top: 0, transformOrigin: "0px 0px" }, flap]}>
        <View style={[styles.abs, styles.wing, { left: -wing, top: -wing / 2, width: wing, height: wing, backgroundColor: colours.wings[b.tint] }]} />
        <View style={[styles.abs, styles.wing, { left: 0, top: -wing / 2, width: wing, height: wing, backgroundColor: colours.wings[b.tint] }]} />
      </Reanimated.View>
      <View style={[styles.abs, { left: -0.015 * k, top: -0.06 * k, width: 0.03 * k, height: 0.12 * k, borderRadius: k, backgroundColor: colours.body }]} />
    </Reanimated.View>
  );
};


export const Butterflies = memo(function Butterflies({ cam, art, sight, now }: { cam: PlainsCamera; art: MapBox; sight: Sight; now: Clock }) {
  const homes = useMemo(() => butterfliesOn(art), [art]);
  return (
    <>
      {butterfliesInSight(homes, sight).map(({ b, i }) => (
        <Butterfly key={b.id} cam={cam} b={b} i={i} now={now} />
      ))}
    </>
  );
});

/** A snowflake's home on a screen-sized tile: across and down as shares of the screen, its size and how much it sways. */
type Flake = { id: number; x: number; y: number; size: number; sway: number };
const FLAKE_FALL = 0.09;
const flakesFor = (count: number): Flake[] => {
  const random = seeded(7);
  return Array.from({ length: count }, (_, id) => ({ id, x: random(), y: random(), size: 2 + random() * 3, sway: random() * Math.PI * 2 }));
};

/**
 * Snow falling over the screen (The Mountains). Cheap on purpose: the flakes are plain Views laid out once on two
 * screen-sized tiles, one above the other, and one animated style slides the pair down and sways it, so a frame costs
 * one transform however many flakes fall. Still while the field is calm (`now` stays 0).
 */
export const Snowfall = memo(function Snowfall({ width, height, now, count }: { width: number; height: number; now: Clock; count: number }) {
  const flakes = flakesFor(count);
  const fall = useAnimatedStyle(() => {
    const t = now.value / 1000;
    return { transform: [{ translateX: Math.sin(t * 0.7) * 6 }, { translateY: ((t * FLAKE_FALL * height) % height) - height }] };
  });
  const tile = (top: number) =>
    flakes.map((f) => (
      <View key={`${top}-${f.id}`} style={[styles.abs, { left: f.x * width + Math.sin(f.sway) * 8, top: top + f.y * height, width: f.size, height: f.size, borderRadius: f.size / 2, backgroundColor: colours.flake }]} />
    ));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]} testID="plains-snowfall">
      <Reanimated.View style={[styles.abs, { left: 0, top: 0, width, height: height * 2 }, fall]}>
        {tile(0)}
        {tile(height)}
      </Reanimated.View>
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
  petals: { borderWidth: 1, borderColor: garden.ink },
  wing: { borderRadius: 999, borderWidth: 0.8, borderColor: garden.ink },
  birdWing: { position: "absolute", top: 0, width: 10, height: 2.5, borderRadius: 2, backgroundColor: colours.bird },
});
