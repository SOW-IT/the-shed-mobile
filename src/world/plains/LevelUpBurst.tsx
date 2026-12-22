import { StyleSheet, Text, View } from "react-native";
import { plains as colours } from "../palette";
import type { PlainsCamera } from "./plainsCamera";
import { EDGE_ONLY } from "./fxParts";

export const LEVEL_UP_MS = 1500;
const RAYS = 10;

const easeOut = (k: number) => 1 - (1 - k) ** 3;

export const LevelUpBurst = ({ cam, at, level, age }: { cam: PlainsCamera; at: { x: number; z: number }; level: number; age: number }) => {
  const k = cam.k;
  const t = Math.min(1, age / LEVEL_UP_MS);
  const grow = easeOut(Math.min(1, t * 1.6));
  const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
  const foot = cam.project([at.x, 0, at.z]);
  const chest = cam.project([at.x, 0.8, at.z]);
  const head = cam.project([at.x, 1.7, at.z]);
  const ring = (0.5 + 2.1 * grow) * k;
  const glow = (0.9 + 1.1 * grow) * k;
  const beam = { width: 0.9 * k * (1 - 0.4 * t), height: 2.6 * k };
  const ray = { length: (0.3 + 1.1 * grow) * k, thick: Math.max(2, 0.07 * k) };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-level-up">
      <View style={[styles.beam, { left: foot.x - beam.width / 2, top: foot.y - beam.height, width: beam.width, height: beam.height, borderRadius: beam.width / 2, opacity: 0.55 * fade }]} />
      <View style={[styles.glow, { left: chest.x - glow / 2, top: chest.y - glow / 2, width: glow, height: glow, borderRadius: glow / 2, opacity: 0.8 * fade }]} />
      <View style={[styles.core, { left: chest.x - 0.35 * k, top: chest.y - 0.35 * k, width: 0.7 * k, height: 0.7 * k, borderRadius: 0.35 * k, opacity: (1 - grow) * fade }]} />
      <View style={[styles.ring, { left: chest.x - ring / 2, top: chest.y - ring / 2, width: ring, height: ring, borderRadius: ring / 2, opacity: fade * (1 - 0.5 * t) }]} />
      {Array.from({ length: RAYS }, (_, n) => {
        const angle = (2 * Math.PI * n) / RAYS + t * 0.6;
        const from = (0.35 + 0.6 * grow) * k;
        const mid = from + ray.length / 2;
        return (
          <View
            key={n}
            style={[
              styles.ray,
              {
                left: chest.x + Math.cos(angle) * mid - ray.length / 2,
                top: chest.y + Math.sin(angle) * mid - ray.thick / 2,
                width: ray.length,
                height: ray.thick,
                borderRadius: ray.thick / 2,
                opacity: fade,
                transform: [{ rotate: `${angle}rad` }],
              },
            ]}
          />
        );
      })}
      <View style={[styles.label, { left: head.x - 100, top: head.y - 0.9 * k - 30 * easeOut(t), opacity: Math.min(1, fade * 1.5) }]}>
        <View style={styles.pill}>
          <Text style={styles.title}>Level up!</Text>
          <Text style={styles.level}>{`Lv. ${level}`}</Text>
        </View>
      </View>
    </View>
  );
};

const shadow = { textShadowColor: colours.textShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 3 };

const styles = StyleSheet.create({
  beam: { position: "absolute", backgroundColor: colours.burstGlow },
  glow: { position: "absolute", backgroundColor: colours.burstGlow },
  core: { position: "absolute", backgroundColor: colours.burstCore },
  ring: { ...EDGE_ONLY, position: "absolute", borderWidth: 3, borderColor: colours.burst },
  ray: { position: "absolute", backgroundColor: colours.burst },
  label: { position: "absolute", width: 200, alignItems: "center" },
  pill: { alignItems: "center", paddingHorizontal: 14, paddingVertical: 4, borderRadius: 14, backgroundColor: colours.textShadow },
  title: { color: colours.burst, fontSize: 20, fontWeight: "900", ...shadow },
  level: { color: colours.burstCore, fontSize: 14, fontWeight: "900", ...shadow },
});
