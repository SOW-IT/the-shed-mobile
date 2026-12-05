import { StyleSheet, Text, View } from "react-native";
import { PIERCE_CHARGE_MS, PIERCE_DISTANCE } from "@shared/plains";
import { flatQuad } from "../Shapes";
import { hud, plains as colours } from "../palette";
import type { PlainsCamera } from "./plainsCamera";
import type { TrailSkill } from "./usePlainsRoom";

const TRAIL_COLOURS: Record<TrailSkill, { glow: string; core: string }> = {
  dash: { glow: colours.dash, core: colours.dashCore },
  pierce: { glow: colours.pierce, core: colours.pierceCore },
  twinstab: { glow: colours.pierce, core: colours.pierceCore },
  rush: { glow: colours.heavyTrail, core: colours.pierceCore },
  blink: { glow: colours.blink, core: colours.blinkCore },
  dodge: { glow: colours.dodge, core: colours.dodgeCore },
  rollshot: { glow: colours.dodge, core: colours.dodgeCore },
};

export const TRAIL_MS = 520;
const GHOSTS = 7;

type Spot = { x: number; z: number };

export const SkillTrail = ({ cam, from, to, age, skill }: { cam: PlainsCamera; from: Spot; to: Spot; age: number; skill: TrailSkill }) => {
  const t = Math.min(1, age / TRAIL_MS);
  const { glow, core } = TRAIL_COLOURS[skill];
  const a = cam.project([from.x, 0.75, from.z]);
  const b = cam.project([to.x, 0.75, to.z]);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const thick = Math.max(3, 0.34 * cam.k * (1 - 0.5 * t));
  const size = 0.62 * cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={`plains-trail-${skill}`}>
      {length > 1 ? (
        <View
          style={{
            position: "absolute",
            left: (a.x + b.x) / 2 - length / 2,
            top: (a.y + b.y) / 2 - thick / 2,
            width: length,
            height: thick,
            borderRadius: thick / 2,
            backgroundColor: glow,
            opacity: 0.55 * (1 - t),
            transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
          }}
        />
      ) : null}
      {Array.from({ length: GHOSTS }, (_, n) => {
        const share = n / (GHOSTS - 1);
        const fade = Math.max(0, 1 - t * 1.4 - (1 - share) * 0.5);
        const at = { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
        const ghost = size * (0.55 + 0.45 * share);
        return (
          <View
            key={n}
            style={[styles.ghost, { left: at.x - ghost / 2, top: at.y - ghost / 2, width: ghost, height: ghost, borderRadius: ghost / 2, backgroundColor: n === GHOSTS - 1 ? core : glow, opacity: fade * 0.7 }]}
          />
        );
      })}
    </View>
  );
};

export const ChargeGlow = ({ cam, at, since, now, fullMs = PIERCE_CHARGE_MS }: { cam: PlainsCamera; at: Spot; since: number; now: number; fullMs?: number }) => {
  const share = Math.min(1, Math.max(0, (now - since) / fullMs));
  const foot = cam.project([at.x, 0, at.z]);
  const full = share >= 1;
  const width = (0.5 + 0.9 * share) * cam.k * (full ? 1 + 0.06 * Math.sin(now / 70) : 1);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={full ? "plains-charge-full" : "plains-charge"}>
      <View style={[styles.charge, { left: foot.x - width / 2, top: foot.y - width * 0.2, width, height: width * 0.4, borderRadius: width, opacity: full ? 0.95 : 0.4 + 0.5 * share, borderWidth: full ? 3 : 2 }]} />
    </View>
  );
};

const AIM_SHAFT = 0.42;
const AIM_HEAD = 0.95;
const AIM_HEAD_LENGTH = 0.7;

/**
 * Pierce's aim while you charge, on the ground from under you, like a League
 * of Legends skillshot (Daniel, 4 Dec): it grows with the charge to the full
 * lunge, then stops and brightens. Only your own phone draws it.
 */
export const PierceAim = ({ cam, at, heading, since, now, fullMs = PIERCE_CHARGE_MS, distance = PIERCE_DISTANCE }: { cam: PlainsCamera; at: Spot; heading: number; since: number; now: number; fullMs?: number; distance?: number }) => {
  const share = Math.min(1, Math.max(0, (now - since) / fullMs));
  const full = share >= 1;
  const length = 0.4 + (distance - 0.4) * share;
  const dir = { x: Math.sin(heading), z: Math.cos(heading) };
  const side = { x: dir.z, z: -dir.x };
  const ground = (along: number, across: number) => cam.project([at.x + dir.x * along + side.x * across, 0.02, at.z + dir.z * along + side.z * across]);
  const start = 0.25;
  const head = Math.min(AIM_HEAD_LENGTH, length * 0.5);
  const neck = start + length - head;
  const tip = start + length;
  const shaft = [ground(start, -AIM_SHAFT / 2), ground(neck, -AIM_SHAFT / 2), ground(neck, AIM_SHAFT / 2), ground(start, AIM_SHAFT / 2)];
  const arrow = [ground(neck, -AIM_HEAD / 2), ground(tip, 0), ground(tip, 0), ground(neck, AIM_HEAD / 2)];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: full ? 0.7 : 0.28 + 0.22 * share }]} testID={full ? "plains-pierce-aim-full" : "plains-pierce-aim"}>
      {flatQuad(shaft, full ? colours.pierceCore : colours.pierce, "shaft")}
      {flatQuad(arrow, full ? colours.pierceCore : colours.pierce, "head")}
    </View>
  );
};

export const CooldownPie = ({ size, share, seconds }: { size: number; share: number; seconds: number | null }) => {
  const turn = 360 * Math.min(1, Math.max(0, share));
  const half = size / 2;
  const disc = { width: half, height: size, backgroundColor: colours.cooldown };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pie, { borderRadius: half }]} testID="plains-skill-cooldown">
      <View style={{ position: "absolute", left: half, top: 0, width: half, height: size, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: -half, top: 0, width: size, height: size, transform: [{ rotate: `${Math.min(turn, 180)}deg` }] }}>
          <View style={[disc, { borderTopLeftRadius: half, borderBottomLeftRadius: half }]} />
        </View>
      </View>
      <View style={{ position: "absolute", left: 0, top: 0, width: half, height: size, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: 0, top: 0, width: size, height: size, transform: [{ rotate: `${Math.max(0, turn - 180)}deg` }] }}>
          <View style={[disc, { marginLeft: half, borderTopRightRadius: half, borderBottomRightRadius: half }]} />
        </View>
      </View>
      {seconds === null ? null : <Text style={styles.seconds}>{seconds}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  ghost: { position: "absolute" },
  charge: { position: "absolute", borderColor: colours.charge, backgroundColor: colours.burstGlow },
  pie: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
  seconds: { color: hud.card, fontSize: 13, fontWeight: "900" },
});
