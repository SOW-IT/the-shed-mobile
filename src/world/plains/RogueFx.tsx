import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { ZONE_FADE_MS } from "./fieldEffects";
import { Disc } from "./fxParts";
import type { PlainsCamera } from "./plainsCamera";
import { GrandPicture } from "./GrandFx";

type Spot = { x: number; z: number };
type Zone = { cam: PlainsCamera; at: Spot; size: number; lasts: number; age: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut3 = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

const SMOKE_BURST_MS = 250;
/** Bottom to top, the back ones first. */
const SMOKE_PUFFS = [
  { angle: 3.14, reach: 0.42, height: 0.7, rise: 0.2, size: 0.9, period: 1540, phase: 2.3 },
  { angle: 2.2, reach: 0.6, height: 0.45, rise: 0.16, size: 0.85, period: 1480, phase: 1.4 },
  { angle: 4.1, reach: 0.6, height: 0.5, rise: 0.18, size: 0.85, period: 1380, phase: 4.5 },
  { angle: 0, reach: 0.05, height: 1, rise: 0.28, size: 1.05, period: 1680, phase: 0.9 },
  { angle: 1.1, reach: 0.62, height: 0.4, rise: 0.14, size: 0.9, period: 1420, phase: 3.1 },
  { angle: 5.2, reach: 0.62, height: 0.38, rise: 0.14, size: 0.9, period: 1510, phase: 5.2 },
  { angle: 0.1, reach: 0.5, height: 0.35, rise: 0.12, size: 1, period: 1600, phase: 0.2 },
] as const;

/**
 * Smoke Bomb: a cloud of grey smoke puffs where the Rogue vanished, bursting out then billowing for `lasts` before
 * thinning over ZONE_FADE_MS. Smoke Screen's (`thins`) stays, and thins as its time runs out.
 */
export const SmokeBombFx = ({ cam, at, size, lasts, age, thins = false, testID = "plains-zone-smokebomb" }: Zone & { thins?: boolean; testID?: string }) => {
  const burst = easeOut3(clamp01(age / SMOKE_BURST_MS));
  const drift = clamp01(age / Math.max(1, lasts + ZONE_FADE_MS));
  const fade = clamp01((lasts + ZONE_FADE_MS - age) / ZONE_FADE_MS) * (thins ? 1 - 0.55 * drift : 1);
  const grow = 0.32 + 0.68 * burst + 0.16 * drift;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID={testID}>
      {SMOKE_PUFFS.map((p) => {
        const reach = size * p.reach * grow;
        const swirl = p.angle + 0.14 * Math.sin(age / p.period + p.phase);
        // The smoke is smaller than its picture's box: drawn wider to fill the same cloud.
        const wide = 1.6 * p.size * size * (0.42 + 0.58 * burst + 0.18 * drift) * (1 + 0.05 * Math.sin(age / p.period + p.phase));
        const high = 0.3 + (p.height - 0.3) * burst + p.rise * drift;
        return <GrandPicture key={p.angle} cam={cam} item={{ key: `${p.angle}`, art: "billow", x: at.x + Math.sin(swirl) * reach, z: at.z + Math.cos(swirl) * reach, high, wide, opacity: 0.93, turn: 0.2 * Math.sin(age / p.period) }} />;
      })}
    </View>
  );
};

const PRIMED_MOTES = [
  { phase: 0, orbit: 0.34, size: 0.11, core: true },
  { phase: Math.PI / 2, orbit: 0.37, size: 0.09, core: false },
  { phase: Math.PI, orbit: 0.34, size: 0.11, core: true },
  { phase: (3 * Math.PI) / 2, orbit: 0.37, size: 0.09, core: false },
] as const;

/** Shadow Step's primed dagger: a pulsing violet glow with orbiting motes on the Rogue's hand (`hand`, screen points) for `left` ms. */
export const PrimedGlow = ({ cam, hand, now, left, stabs = 1 }: { cam: PlainsCamera; hand: { x: number; y: number }; now: number; left: number; /** Twin Shadows' two: a second glow up the blade, going out with the first stab. */ stabs?: number }) => {
  const fade = clamp01(left / 300);
  const box = 0.6 * cam.k;
  const center = { x: box / 2, y: box / 2 };
  const pulse = 0.5 + 0.5 * Math.sin(now / 110);
  const halo = box * (0.76 + 0.2 * pulse);
  const mid = box * (0.46 + 0.12 * pulse);
  const core = box * (0.24 + 0.08 * pulse);
  return (
    <View
      pointerEvents="none"
      testID="plains-primed-dagger"
      style={{ position: "absolute", left: hand.x - box / 2, top: hand.y - box / 2, width: box, height: box, opacity: fade }}
    >
      <Disc at={center} size={halo} colour={colours.primedGlow} opacity={0.62 + 0.28 * pulse} />
      <Disc at={center} size={mid} colour={colours.primedGlow} opacity={0.85} />
      <Disc at={center} size={core} colour={colours.primedCore} opacity={0.95} />
      {stabs > 1 ? (
        <View testID="plains-primed-second" style={StyleSheet.absoluteFill}>
          <Disc at={{ x: center.x + box * 0.3, y: center.y - box * 0.36 }} size={mid * 0.8} colour={colours.primedGlow} opacity={0.85} />
          <Disc at={{ x: center.x + box * 0.3, y: center.y - box * 0.36 }} size={core * 0.8} colour={colours.primedCore} opacity={0.95} />
        </View>
      ) : null}
      {PRIMED_MOTES.map((m) => {
        const theta = m.phase + now / 320;
        const reach = box * m.orbit;
        const at = { x: center.x + Math.cos(theta) * reach, y: center.y + Math.sin(theta) * reach * 0.85 };
        return <Disc key={m.phase} at={at} size={box * m.size} colour={m.core ? colours.primedCore : colours.primedGlow} opacity={0.7 + 0.3 * Math.sin(now / 150 + m.phase)} />;
      })}
    </View>
  );
};
