import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { GroundRing, Streak } from "./fxParts";
import type { PlainsCamera } from "./plainsCamera";

// The Warrior's layer 3 (docs/plains/plans/skills-layer3.md, section 3, "On screen"). Stagger Blow, Juggernaut, Battering
// Ram and Rallying Cry draw with their upgrade's effects (`WarriorFx`); what is new is here: Tempest's rings while it is
// held, Juggernaut's glow on the greatsword, Thornwall's spikes and the flash of a thorn, Rallying Cry's banner, and the
// shattered ring of a move Stagger Blow broke.

type Spot = { x: number; z: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** How long a Tempest hit's ring spreads, a thorn's flash shows, and a broken move's ring flies apart. */
const SPIN_RING_MS = 260;
export const THORN_MS = 260;
export const STAGGER_MS = 420;

/** Tempest, held: a faint ring at its reach, and an orange ring spreading out from the Warrior at each hit. */
export const TempestRings = ({ cam, at, radius, held, everyMs, hits }: { cam: PlainsCamera; at: Spot; radius: number; held: number; everyMs: number; hits: number }) => {
  const rings = Array.from({ length: hits }, (_, nth) => nth * everyMs).filter((t) => held >= t && held - t < SPIN_RING_MS);
  const spinning = held < (hits - 1) * everyMs + SPIN_RING_MS;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-tempest">
      {spinning ? <GroundRing cam={cam} at={at} radius={radius} fill={colours.tempestGlow} edge={colours.tempestRing} opacity={0.45} width={1.5} /> : null}
      {rings.map((t) => {
        const u = (held - t) / SPIN_RING_MS;
        return <GroundRing key={t} cam={cam} at={at} radius={Math.max(0.05, radius * (0.35 + 0.65 * u))} fill="transparent" edge={colours.tempestRing} opacity={0.9 * (1 - u)} width={3} />;
      })}
    </View>
  );
};

/** Juggernaut: the greatsword glows gold until the sure swing, `left` ms to go. */
export const SureSwingGlow = ({ cam, hand, now, left }: { cam: PlainsCamera; hand: { x: number; y: number }; now: number; left: number }) => {
  const box = 0.7 * cam.k;
  const pulse = 0.5 + 0.5 * Math.sin(now / 90);
  const halo = box * (0.7 + 0.25 * pulse);
  const core = box * 0.3;
  return (
    <View pointerEvents="none" testID="plains-sure-swing" style={{ position: "absolute", left: hand.x - box / 2, top: hand.y - box / 2, width: box, height: box, opacity: clamp01(left / 300) }}>
      <View style={[styles.disc, { left: (box - halo) / 2, top: (box - halo) / 2, width: halo, height: halo, borderRadius: halo / 2, backgroundColor: colours.sureGlow, opacity: 0.6 + 0.3 * pulse }]} />
      <View style={[styles.disc, { left: (box - core) / 2, top: (box - core) / 2, width: core, height: core, borderRadius: core / 2, backgroundColor: colours.sureCore }]} />
    </View>
  );
};

/** Thornwall: spikes standing out all round Fortress's shell. */
export const ThornSpikes = ({ cam, at, now }: { cam: PlainsCamera; at: Spot; now: number }) => {
  const spikes = 10;
  const lift = 0.04 * Math.sin(now / 200);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-thornwall">
      {Array.from({ length: spikes }, (_, nth) => {
        const angle = (nth / spikes) * Math.PI * 2;
        const height = 0.35 + 0.9 * ((nth * 7) % spikes) / spikes;
        const base = cam.project([at.x + Math.sin(angle) * 0.62, height, at.z + Math.cos(angle) * 0.62]);
        const tip = cam.project([at.x + Math.sin(angle) * (0.95 + lift), height + 0.08, at.z + Math.cos(angle) * (0.95 + lift)]);
        return <Streak key={nth} a={base} b={tip} thick={Math.max(2, 0.08 * cam.k)} colour={colours.thornSpike} opacity={0.9} />;
      })}
    </View>
  );
};

/** A thorn back on a monster that hurt a Thornwall: a small red flash, `rise` up it. */
export const ThornFlash = ({ cam, at, rise, age }: { cam: PlainsCamera; at: Spot; rise: number; age: number }) => {
  const u = clamp01(age / THORN_MS);
  const centre = cam.project([at.x, rise, at.z]);
  const reach = Math.max(10, 0.32 * cam.k) * (0.5 + 0.5 * u);
  const thick = Math.max(2, 0.08 * cam.k);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 1 - u }]} testID="plains-thorn-flash">
      {[0, 1, 2, 3].map((nth) => {
        const angle = (nth / 4) * Math.PI + Math.PI / 8;
        return <Streak key={nth} a={{ x: centre.x - Math.cos(angle) * reach, y: centre.y - Math.sin(angle) * reach }} b={{ x: centre.x + Math.cos(angle) * reach, y: centre.y + Math.sin(angle) * reach }} thick={thick} colour={colours.thornFlash} opacity={0.95} />;
      })}
    </View>
  );
};

/** Rallying Cry: a red banner on a pole over the head of a player it lifts, fading as it runs out (`left` ms to go). */
export const RallyBanner = ({ cam, at, left }: { cam: PlainsCamera; at: Spot; left: number }) => {
  const foot = cam.project([at.x + 0.35, 2.05, at.z]);
  const top = cam.project([at.x + 0.35, 2.6, at.z]);
  const width = Math.max(10, 0.32 * cam.k);
  const height = Math.max(7, 0.22 * cam.k);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: clamp01(left / 400) }]} testID="plains-rallied">
      <Streak a={foot} b={top} thick={Math.max(1.5, 0.05 * cam.k)} colour={colours.rallyPole} opacity={1} />
      <View style={[styles.flag, { left: top.x, top: top.y, width, height, backgroundColor: colours.rallyBanner }]} />
    </View>
  );
};

/** Stagger Blow broke a monster's move: its wind-up ring flies apart in pieces, `rise` up it. */
export const ShatterRing = ({ cam, at, rise, age }: { cam: PlainsCamera; at: Spot; rise: number; age: number }) => {
  const u = clamp01(age / STAGGER_MS);
  const centre = cam.project([at.x, rise, at.z]);
  const out = Math.max(14, 0.55 * cam.k) * (0.6 + 0.9 * u);
  const piece = Math.max(6, 0.2 * cam.k);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 1 - u }]} testID="plains-stagger">
      {[0, 1, 2, 3, 4, 5].map((nth) => {
        const angle = (nth / 6) * Math.PI * 2;
        const from = { x: centre.x + Math.cos(angle) * out, y: centre.y + Math.sin(angle) * out * 0.55 };
        const to = { x: from.x + Math.cos(angle + Math.PI / 2) * piece, y: from.y + Math.sin(angle + Math.PI / 2) * piece * 0.55 };
        return <Streak key={nth} a={from} b={to} thick={Math.max(2, 0.07 * cam.k)} colour={colours.staggerShard} opacity={0.95} />;
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  disc: { position: "absolute" },
  flag: { position: "absolute", borderTopRightRadius: 2, borderBottomRightRadius: 2 },
});
