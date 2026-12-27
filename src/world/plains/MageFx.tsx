import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { Dot, EDGE_ONLY, GroundRing } from "./fxParts";
import { TILT, type PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };

const easeOut2 = (t: number) => 1 - (1 - t) * (1 - t);
const wrap = (n: number) => ((n % 1) + 1) % 1;

const BUBBLE_EDGE = 2;
const SHIELD_MOTES = [
  { phase: 0.2, speed: 780, size: 0.11 },
  { phase: 2.3, speed: 940, size: 0.09 },
  { phase: 4.4, speed: 850, size: 0.1 },
];

/** Guardian Light's shield on a fighter: a warm translucent bubble round them while it still has HP left to soak up. */
export const ShieldBubble = ({ cam, at, now, left }: { cam: PlainsCamera; at: Spot; now: number; left: number }) => {
  const centre = cam.project([at.x, 0.8, at.z]);
  const pulse = 1 + 0.025 * Math.sin(now / 180);
  const width = 1.54 * cam.k * pulse;
  const height = 2.04 * cam.k * (1 + 0.015 * Math.cos(now / 180));
  // Its last second blinks, so you see it about to go.
  const ending = left < 1000 ? 0.45 + 0.55 * Math.abs(Math.sin(now / 90)) : 1;
  const shine = 0.34 * cam.k;
  return (
    <View pointerEvents="none" testID="plains-shield" style={[styles.bubble, { left: centre.x - width / 2, top: centre.y - height / 2, width, height, borderRadius: width / 2, opacity: ending }]}>
      <View style={[styles.bubbleEdge, { width, height, borderRadius: width / 2 }]} />
      <View style={[styles.shieldAura, { left: BUBBLE_EDGE - width * 0.07, top: BUBBLE_EDGE - height * 0.05, width: width * 1.14, height: height * 1.1, borderRadius: (width * 1.14) / 2 }]} />
      <View style={[styles.shieldInner, { left: 2 * BUBBLE_EDGE, top: 2 * BUBBLE_EDGE, width: width - 4, height: height - 4, borderRadius: (width - 4) / 2 }]} />
      <View style={[styles.shine, { left: BUBBLE_EDGE + width * 0.16, top: BUBBLE_EDGE + height * 0.1, width: shine, height: shine * 1.7, borderRadius: shine / 2 }]} />
      <View style={[styles.shieldGleam, { left: BUBBLE_EDGE + width * 0.34, top: BUBBLE_EDGE + height * 0.07, width: shine * 0.48, height: shine * 0.48, borderRadius: shine * 0.24 }]} />
      <View style={[styles.shine, { left: BUBBLE_EDGE + width * 0.72, top: BUBBLE_EDGE + height * 0.72, width: shine * 0.55, height: shine * 0.9, borderRadius: shine * 0.28, opacity: 0.45 }]} />
      {SHIELD_MOTES.map((m) => {
        const theta = m.phase + now / m.speed;
        const mx = BUBBLE_EDGE + width * 0.5 + Math.cos(theta) * width * 0.42;
        const my = BUBBLE_EDGE + height * 0.5 + Math.sin(theta * 1.3) * height * 0.36;
        const moteSize = m.size * cam.k;
        return (
          <View
            key={m.phase}
            style={[styles.shieldMote, { left: mx - moteSize / 2, top: my - moteSize / 2, width: moteSize, height: moteSize, borderRadius: moteSize / 2, opacity: 0.65 + 0.3 * Math.sin(now / 220 + m.phase) }]}
          />
        );
      })}
    </View>
  );
};

const AIM_TICKS = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];

/** Where a held Sanctuary will be laid: its circle, on the spot the stick aims at. */
export const SanctuaryAim = ({ cam, at, radius, now }: { cam: PlainsCamera; at: Spot; radius: number; now: number }) => {
  const centre = cam.project([at.x, 0.02, at.z]);
  const cross = 0.42 * cam.k;
  const pulse = 1 + 0.022 * Math.sin(now / 140);
  const ripple = wrap(now / 1300);
  const corePip = 0.14 * cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-sanctuary-aim">
      <GroundRing cam={cam} at={at} radius={radius * pulse + 2 / Math.max(1, cam.k)} fill="transparent" edge={colours.healMist} opacity={0.75} width={5} />
      <GroundRing cam={cam} at={at} radius={radius * pulse} fill={colours.sanctuaryFill} edge={colours.healRing} opacity={0.95} width={2.5} />
      <GroundRing cam={cam} at={at} radius={radius * 0.62} fill="transparent" edge={colours.healRim} opacity={0.4} width={1} />
      <GroundRing cam={cam} at={at} radius={radius * (0.18 + 0.82 * easeOut2(ripple))} fill="transparent" edge={colours.healCore} opacity={0.55 * (1 - ripple)} width={1.5} />
      {AIM_TICKS.map((angle) => {
        const theta = angle + now / 1800;
        const tickReach = radius * pulse;
        return (
          <Dot
            key={angle}
            cam={cam}
            at={{ x: at.x + Math.sin(theta) * tickReach, z: at.z + Math.cos(theta) * tickReach }}
            height={0.03}
            size={0.14}
            colour={colours.healCore}
            opacity={0.9}
          />
        );
      })}
      <View style={[styles.aimMist, { left: centre.x - corePip, top: centre.y - corePip * TILT, width: corePip * 2, height: corePip * 2 * TILT, borderRadius: corePip }]} />
      <View style={[styles.cross, { left: centre.x - cross / 2, top: centre.y - 1, width: cross, height: 2 }]} />
      <View style={[styles.cross, { left: centre.x - 1, top: centre.y - (cross * TILT) / 2, width: 2, height: cross * TILT }]} />
      <View style={[styles.aimCore, { left: centre.x - 3, top: centre.y - 3 * TILT, width: 6, height: 6 * TILT, borderRadius: 3 }]} />
    </View>
  );
};

const styles = StyleSheet.create({
  bubble: { position: "absolute", backgroundColor: colours.shieldGlow },
  bubbleEdge: { ...EDGE_ONLY, position: "absolute", left: 0, top: 0, borderWidth: BUBBLE_EDGE, borderColor: colours.shieldEdge },
  shieldAura: { position: "absolute", backgroundColor: colours.shieldGlow, opacity: 0.55 },
  shieldInner: { ...EDGE_ONLY, position: "absolute", borderWidth: 1, borderColor: colours.burstCore, opacity: 0.45 },
  shine: { position: "absolute", backgroundColor: colours.shieldShine, transform: [{ rotate: "24deg" }] },
  shieldGleam: { position: "absolute", backgroundColor: colours.burstCore, opacity: 0.75 },
  shieldMote: { position: "absolute", backgroundColor: colours.burstCore },
  aimMist: { position: "absolute", backgroundColor: colours.healMist },
  aimCore: { position: "absolute", backgroundColor: colours.healCore },
  cross: { position: "absolute", borderRadius: 1, backgroundColor: colours.healCore },
});
