import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { Disc } from "./fxParts";
import type { PlainsCamera } from "./plainsCamera";


const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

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
