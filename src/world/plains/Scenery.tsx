import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { MAP_ART } from "@shared/plains";
import { garden, plains as colours } from "../palette";
import { depthOf, inSight, type PlainsCamera, type Sight } from "./plainsCamera";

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

const TuftArt = memo(function TuftArt({ k, plant, t }: { k: number; plant: Plant; t: number }) {
  const height = 0.32 * k * plant.size;
  const sway = Math.sin(t * 1.6 + plant.phase) * 7;
  return (
    <>
      {BLADES.map((side) => (
        <View
          key={side}
          style={[
            styles.blade,
            {
              left: side * 0.06 * k - 0.025 * k,
              top: -height * (side === 0 ? 1 : 0.8),
              width: 0.05 * k,
              height: height * (side === 0 ? 1 : 0.8),
              backgroundColor: side === 0 ? colours.tuftLight : colours.tuft,
              transformOrigin: "50% 100%",
              transform: [{ rotate: `${sway + side * 18}deg` }],
            },
          ]}
        />
      ))}
    </>
  );
});

const FlowerArt = memo(function FlowerArt({ k, plant, t }: { k: number; plant: Plant; t: number }) {
  const stem = 0.36 * k * plant.size;
  const head = 0.16 * k * plant.size;
  const sway = Math.sin(t * 1.3 + plant.phase) * 9;
  return (
    <View style={[styles.abs, { transformOrigin: "0px 0px", transform: [{ rotate: `${sway}deg` }] }]}>
      <View style={[styles.abs, { left: -0.015 * k, top: -stem, width: 0.03 * k, height: stem, backgroundColor: colours.stem }]} />
      <View style={[styles.abs, styles.petals, { left: -head / 2, top: -stem - head / 2, width: head, height: head, borderRadius: head, backgroundColor: colours.petals[plant.tint] }]} />
      <View style={[styles.abs, { left: -head / 5, top: -stem - head / 5, width: head / 2.5, height: head / 2.5, borderRadius: head, backgroundColor: colours.flowerHeart }]} />
    </View>
  );
});

const PlantAt = memo(function PlantAt({ cam, plant, t }: { cam: PlainsCamera; plant: Plant; t: number }) {
  const foot = cam.project([plant.x, 0, plant.z]);
  return (
    <View pointerEvents="none" style={[styles.abs, { left: foot.x, top: foot.y, zIndex: depthOf(plant.z) }]}>
      {plant.kind === "tuft" ? <TuftArt k={cam.k} plant={plant} t={t} /> : <FlowerArt k={cam.k} plant={plant} t={t} />}
    </View>
  );
});

const swayTime = (now: number, group: number) => (Math.floor((now + (group * SWAY_STEP_MS) / PLANT_GROUPS) / SWAY_STEP_MS) * SWAY_STEP_MS) / 1000;

const PlantGroup = memo(function PlantGroup({ cam, plants, sight, t }: { cam: PlainsCamera; plants: readonly Plant[]; sight: Sight; t: number }) {
  return <>{plants.map((plant) => (inSight(sight, plant, PLANT_REACH, PLANT_REACH) ? <PlantAt key={plant.id} cam={cam} plant={plant} t={t} /> : null))}</>;
});

export const Ground = memo(function Ground({ cam, now }: { cam: PlainsCamera; now: number }) {
  const t = now / 1000;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {CLOUDS.map((cloud) => {
        const x = MAP_ART.minX - 6 + ((cloud.start + t * cloud.speed) % CLOUD_SPAN);
        const corner = cam.project([x - cloud.width / 2, 0, cloud.z - cloud.depth / 2]);
        const far = cam.project([x + cloud.width / 2, 0, cloud.z + cloud.depth / 2]);
        return <View key={cloud.id} style={[styles.abs, { left: corner.x, top: corner.y, width: far.x - corner.x, height: far.y - corner.y, borderRadius: 999, backgroundColor: colours.cloudShadow }]} />;
      })}
    </View>
  );
});

const PLANT_REACH = 0.6;

export const Plants = ({ cam, sight, now }: { cam: PlainsCamera; sight: Sight; now: number }) => (
  <>
    {GROUPED.map((plants, group) => (
      <PlantGroup key={plants[0].id} cam={cam} plants={plants} sight={sight} t={swayTime(now, group)} />
    ))}
  </>
);

export const Butterflies = memo(function Butterflies({ cam, now }: { cam: PlainsCamera; now: number }) {
  const t = now / 1000;
  const k = cam.k;
  return (
    <>
      {BUTTERFLIES.map((b, i) => {
        const x = b.x + Math.sin(t * 0.5 + i * 1.7) * 1.4 + Math.sin(t * 1.3 + i) * 0.3;
        const z = b.z + Math.sin(t * 0.7 + i * 2.3) * 0.9;
        const y = 0.7 + Math.sin(t * 2.1 + i) * 0.18;
        const at = cam.project([x, y, z]);
        const flap = 0.25 + 0.75 * Math.abs(Math.sin(t * 13 + i));
        const wing = 0.13 * k;
        return (
          <View key={b.id} style={[styles.abs, { left: at.x, top: at.y }]} testID="plains-butterfly">
            <View style={[styles.abs, styles.wing, { left: -wing, top: -wing / 2, width: wing, height: wing, backgroundColor: colours.wings[b.tint], transformOrigin: "100% 50%", transform: [{ scaleX: flap }] }]} />
            <View style={[styles.abs, styles.wing, { left: 0, top: -wing / 2, width: wing, height: wing, backgroundColor: colours.wings[b.tint], transformOrigin: "0% 50%", transform: [{ scaleX: flap }] }]} />
            <View style={[styles.abs, { left: -0.015 * k, top: -0.06 * k, width: 0.03 * k, height: 0.12 * k, borderRadius: k, backgroundColor: colours.body }]} />
          </View>
        );
      })}
    </>
  );
});

const BIRD_LAP = 26;
const BIRD_CROSSING = 9;

const Flock = memo(function Flock({ width, height, now }: { width: number; height: number; now: number }) {
  const t = now / 1000;
  const lap = t % BIRD_LAP;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {FLOCK.map((n) => {
        const x = -width * 0.1 + (lap / BIRD_CROSSING) * width * 1.2 - n * 26;
        const y = height * 0.12 + n * 14 + Math.sin(t * 3 + n) * 4;
        const flap = Math.sin(t * 9 + n) * 18;
        return (
          <View key={n} style={[styles.abs, { left: x, top: y }]}>
            <View style={[styles.birdWing, { left: -10, transformOrigin: "100% 50%", transform: [{ rotate: `${18 + flap}deg` }] }]} />
            <View style={[styles.birdWing, { left: 0, transformOrigin: "0% 50%", transform: [{ rotate: `${-18 - flap}deg` }] }]} />
          </View>
        );
      })}
    </View>
  );
});

export const Birds = ({ width, height, now }: { width: number; height: number; now: number }) => ((now / 1000) % BIRD_LAP < BIRD_CROSSING ? <Flock width={width} height={height} now={now} /> : null);

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  blade: { position: "absolute", borderTopLeftRadius: 999, borderTopRightRadius: 999, borderWidth: 0.6, borderColor: garden.ink },
  petals: { borderWidth: 1, borderColor: garden.ink },
  wing: { borderRadius: 999, borderWidth: 0.8, borderColor: garden.ink },
  birdWing: { position: "absolute", top: 0, width: 10, height: 2.5, borderRadius: 2, backgroundColor: colours.bird },
});
