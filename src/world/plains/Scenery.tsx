import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Reanimated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { MAP_ART } from "@shared/plains";
import { garden, plains as colours } from "../palette";
import { depthOf, flatPoint, inSight, type PlainsCamera, type Sight } from "./plainsCamera";
import { useTicked, type Ticking } from "./drawn";

const ART = { width: 1376, height: 768 };
const toWorld = (px: number, py: number) => ({
  x: MAP_ART.minX + (px / ART.width) * (MAP_ART.maxX - MAP_ART.minX),
  z: MAP_ART.minZ + (py / ART.height) * (MAP_ART.maxZ - MAP_ART.minZ),
});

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

const PLANTS: Plant[] = (() => {
  const random = seeded(42);
  const plants: Plant[] = [];
  MEADOWS.forEach((meadow, i) => {
    const count = Math.round((meadow.width * meadow.height) / 5200);
    for (let n = 0; n < count; n++) {
      const at = toWorld(meadow.left + random() * meadow.width, meadow.top + random() * meadow.height);
      const flower = (n + i) % 3 === 0;
      plants.push({ id: `${i}-${n}`, ...at, kind: flower ? "flower" : "tuft", tint: Math.floor(random() * 4), phase: random() * Math.PI * 2, size: 0.8 + random() * 0.4 });
    }
  });
  return plants;
})();

const BUTTERFLIES = [
  { id: "upper", ...toWorld(700, 240), tint: 0 },
  { id: "lower", ...toWorld(900, 600), tint: 1 },
  { id: "right", ...toWorld(1180, 430), tint: 2 },
  { id: "left", ...toWorld(220, 470), tint: 3 },
  { id: "corner", ...toWorld(260, 260), tint: 0 },
];

const CLOUDS = [
  { id: "far", z: -6, width: 7, depth: 3.2, speed: 0.35, start: 0 },
  { id: "middle", z: 2, width: 9, depth: 4, speed: 0.25, start: 14 },
  { id: "near", z: 7, width: 6, depth: 2.6, speed: 0.4, start: 27 },
];
const CLOUD_SPAN = 40;
const FLOCK = [0, 1, 2];

const SWAY_STEP_MS = 100;
const PLANT_GROUPS = 6;
const GROUPED = Array.from({ length: PLANT_GROUPS }, (_, group) => PLANTS.filter((_, index) => index % PLANT_GROUPS === group));
const BLADES = [-1, 0, 1] as const;

type Clock = SharedValue<number>;

const Blade = ({ k, plant, side, t }: { k: number; plant: Plant; side: (typeof BLADES)[number]; t: Clock }) => {
  const height = 0.32 * k * plant.size;
  const { phase } = plant;
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.sin(t.value * 1.6 + phase) * 7 + side * 18}deg` }] }), [phase, side]);
  return (
    <Reanimated.View
      style={[
        styles.blade,
        {
          left: side * 0.06 * k - 0.025 * k,
          top: -height * (side === 0 ? 1 : 0.8),
          width: 0.05 * k,
          height: height * (side === 0 ? 1 : 0.8),
          backgroundColor: side === 0 ? colours.tuftLight : colours.tuft,
          transformOrigin: "50% 100%",
        },
        turn,
      ]}
    />
  );
};

const TuftArt = memo(function TuftArt({ k, plant, t }: { k: number; plant: Plant; t: Clock }) {
  return (
    <>
      {BLADES.map((side) => (
        <Blade key={side} k={k} plant={plant} side={side} t={t} />
      ))}
    </>
  );
});

const FlowerArt = memo(function FlowerArt({ k, plant, t }: { k: number; plant: Plant; t: Clock }) {
  const stem = 0.36 * k * plant.size;
  const head = 0.16 * k * plant.size;
  const { phase } = plant;
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.sin(t.value * 1.3 + phase) * 9}deg` }] }), [phase]);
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
    <View pointerEvents="none" style={[styles.abs, { left: foot.x, top: foot.y, zIndex: depthOf(plant.z) }]}>
      {plant.kind === "tuft" ? <TuftArt k={cam.k} plant={plant} t={t} /> : <FlowerArt k={cam.k} plant={plant} t={t} />}
    </View>
  );
});

const swayTime = (now: number, group: number) => (Math.floor((now + (group * SWAY_STEP_MS) / PLANT_GROUPS) / SWAY_STEP_MS) * SWAY_STEP_MS) / 1000;

const PlantGroup = memo(function PlantGroup({ cam, plants, sight, group, clock }: { cam: PlainsCamera; plants: readonly Plant[]; sight: Sight; group: number; clock: Ticking<{ now: number }> }) {
  const t = useTicked(clock, (frame) => swayTime(frame?.now ?? 0, group));
  return <>{plants.map((plant) => (inSight(sight, plant, PLANT_REACH, PLANT_REACH) ? <PlantAt key={plant.id} cam={cam} plant={plant} t={t} /> : null))}</>;
});

const Cloud = ({ cam, cloud, now }: { cam: PlainsCamera; cloud: (typeof CLOUDS)[number]; now: Clock }) => {
  const k = cam.k;
  const origin = cam.project([0, 0, 0]).x;
  const near = cam.project([0, 0, cloud.z - cloud.depth / 2]).y;
  const far = cam.project([0, 0, cloud.z + cloud.depth / 2]).y;
  const { start, speed, width } = cloud;
  const minX = MAP_ART.minX;
  const drift = useAnimatedStyle(() => {
    const x = minX - 6 + ((start + (now.value / 1000) * speed) % CLOUD_SPAN);
    return { transform: [{ translateX: origin + (x - width / 2) * k }] };
  }, [minX, start, speed, origin, width, k]);
  return <Reanimated.View style={[styles.abs, { left: 0, top: near, width: width * k, height: far - near, borderRadius: 999, backgroundColor: colours.cloudShadow }, drift]} />;
};

export const Ground = memo(function Ground({ cam, now }: { cam: PlainsCamera; now: Clock }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {CLOUDS.map((cloud) => (
        <Cloud key={cloud.id} cam={cam} cloud={cloud} now={now} />
      ))}
    </View>
  );
});

const PLANT_REACH = 0.6;

export const Plants = memo(function Plants({ cam, sight, clock }: { cam: PlainsCamera; sight: Sight; clock: Ticking<{ now: number }> }) {
  return (
    <>
      {GROUPED.map((plants, group) => (
        <PlantGroup key={plants[0].id} cam={cam} plants={plants} sight={sight} group={group} clock={clock} />
      ))}
    </>
  );
});

const Butterfly = ({ cam, b, i, now }: { cam: PlainsCamera; b: (typeof BUTTERFLIES)[number]; i: number; now: Clock }) => {
  const k = cam.k;
  const { x: originX, y: originY } = cam.project([0, 0, 0]);
  const homeX = b.x;
  const homeZ = b.z;
  const wing = 0.13 * k;
  const flight = useAnimatedStyle(() => {
    const t = now.value / 1000;
    const x = homeX + Math.sin(t * 0.5 + i * 1.7) * 1.4 + Math.sin(t * 1.3 + i) * 0.3;
    const z = homeZ + Math.sin(t * 0.7 + i * 2.3) * 0.9;
    const y = 0.7 + Math.sin(t * 2.1 + i) * 0.18;
    const at = flatPoint(k, x, y, z);
    return { transform: [{ translateX: originX + at.x }, { translateY: originY + at.y }] };
  }, [homeX, homeZ, i, k, originX, originY]);
  const flap = useAnimatedStyle(() => ({ transform: [{ scaleX: 0.25 + 0.75 * Math.abs(Math.sin((now.value / 1000) * 13 + i)) }] }), [i]);
  const flapOther = useAnimatedStyle(() => ({ transform: [{ scaleX: 0.25 + 0.75 * Math.abs(Math.sin((now.value / 1000) * 13 + i)) }] }), [i]);
  return (
    <Reanimated.View style={[styles.abs, { left: 0, top: 0 }, flight]} testID="plains-butterfly">
      <Reanimated.View style={[styles.abs, styles.wing, { left: -wing, top: -wing / 2, width: wing, height: wing, backgroundColor: colours.wings[b.tint], transformOrigin: "100% 50%" }, flap]} />
      <Reanimated.View style={[styles.abs, styles.wing, { left: 0, top: -wing / 2, width: wing, height: wing, backgroundColor: colours.wings[b.tint], transformOrigin: "0% 50%" }, flapOther]} />
      <View style={[styles.abs, { left: -0.015 * k, top: -0.06 * k, width: 0.03 * k, height: 0.12 * k, borderRadius: k, backgroundColor: colours.body }]} />
    </Reanimated.View>
  );
};

export const Butterflies = memo(function Butterflies({ cam, now }: { cam: PlainsCamera; now: Clock }) {
  return (
    <>
      {BUTTERFLIES.map((b, i) => (
        <Butterfly key={b.id} cam={cam} b={b} i={i} now={now} />
      ))}
    </>
  );
});

const BIRD_LAP = 26;
const BIRD_CROSSING = 9;

const Bird = ({ n, width, height, now }: { n: number; width: number; height: number; now: Clock }) => {
  const flight = useAnimatedStyle(() => {
    const t = now.value / 1000;
    const lap = t % BIRD_LAP;
    return { transform: [{ translateX: -width * 0.1 + (lap / BIRD_CROSSING) * width * 1.2 - n * 26 }, { translateY: height * 0.12 + n * 14 + Math.sin(t * 3 + n) * 4 }] };
  }, [n, width, height]);
  const back = useAnimatedStyle(() => ({ transform: [{ rotate: `${18 + Math.sin((now.value / 1000) * 9 + n) * 18}deg` }] }), [n]);
  const front = useAnimatedStyle(() => ({ transform: [{ rotate: `${-18 - Math.sin((now.value / 1000) * 9 + n) * 18}deg` }] }), [n]);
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
