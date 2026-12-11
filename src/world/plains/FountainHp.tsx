import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { healPerTick, type Rest } from "@shared/plainsFountain";
import { hud, plains as colours } from "../palette";
import { useHealingHp } from "./useHealingHp";

export type FountainRest = Rest & { most: number; clock: () => number };

export const FountainHp = ({ x, y, rest, spot = "fountain" }: { x: number; y: number; rest: FountainRest; /** What you rest at, for the screen reader: the Garden's fountain or The Outpost's bonfire. */ spot?: "fountain" | "bonfire" }) => {
  const hp = useHealingHp(rest, rest.most, rest.clock);
  return (
    <View pointerEvents="none" style={[styles.pill, { left: x - 60, top: y - 34 }]} accessible accessibilityLabel={`Resting at the ${spot}, ${hp} of ${rest.most} HP`} testID="fountain-hp">
      <Text style={styles.heart}>♥</Text>
      <Text style={styles.text}>
        {hp} / {rest.most}
      </Text>
      {hp < rest.most ? <Text style={styles.plus}>{`+${healPerTick(rest.most)}`}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  pill: { position: "absolute", width: 120, height: 26, borderRadius: 13, backgroundColor: colours.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  heart: { color: colours.hurt, fontSize: 13, fontWeight: "900" },
  text: { color: hud.card, fontSize: 13, fontWeight: "800" },
  plus: { color: colours.heal, fontSize: 12, fontWeight: "900" },
  aura: { position: "absolute", backgroundColor: colours.heal },
  halo: { position: "absolute", borderWidth: 3, borderColor: colours.healRim, backgroundColor: colours.healMist },
  mote: { position: "absolute", backgroundColor: colours.healCore, borderWidth: 1.5, borderColor: colours.healRim },
  full: { position: "absolute", borderWidth: 2, borderColor: colours.fountainRingOn },
  float: { position: "absolute", width: 80, textAlign: "center", color: colours.heal, fontSize: 20, fontWeight: "900", textShadowColor: colours.damageShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
});

/**
 * Healing at the fountain, drawn on you (Daniel, 4 Dec: "+4 that's green above
 * you that floats up … and a healing animation green aura/mist around you"; 5 Dec:
 * "show more of like a glowing or like a pulsating aura … when they are being
 * healed versus when they are full health"). While you heal: a green glow at your
 * feet and a halo round your whole body, both pulsing, with motes of light rising
 * through it all the time, so the healing reads as steady between the ticks; and
 * each tick's "+N" rising from your head. At full HP: one calm ring at your feet,
 * no pulse. With Reduce Motion the healing glow holds still and the motes stop.
 */
export const FountainHeal = ({ foot, head, scale, rest, floats: floating = true }: { foot: { x: number; y: number }; head: { x: number; y: number }; scale: number; rest: FountainRest; /** Off where the room's heal events already float the "+N" (The Outpost's bonfire). */ floats?: boolean }) => {
  const hp = useHealingHp(rest, rest.most, rest.clock);
  // Resting starts once you get there: no aura on the walk over.
  const since = rest.restSince ?? 0;
  const [arrivedFor, setArrivedFor] = useState<number | null>(() => (rest.clock() >= since ? since : null));
  const arrived = arrivedFor === since;
  useEffect(() => {
    if (arrived) return;
    const timer = setTimeout(() => setArrivedFor(since), Math.max(0, since - rest.clock()));
    return () => clearTimeout(timer);
  }, [arrived, since, rest]);
  const healing = arrived && hp < rest.most;
  const still = useReducedMotion();
  const [floats, setFloats] = useState<{ id: number; amount: number }[]>([]);
  const last = useRef(hp);
  useEffect(() => {
    const gained = hp - last.current;
    last.current = hp;
    if (gained <= 0 || !floating) return;
    const id = Date.now();
    setFloats((was) => [...was.slice(-2), { id, amount: gained }]);
    const timer = setTimeout(() => setFloats((was) => was.filter((f) => f.id !== id)), HEAL_FLOAT_MS);
    return () => clearTimeout(timer);
  }, [hp, floating]);
  const [glow] = useState(() => new Animated.Value(0.5));
  const [rise] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!healing || still) {
      glow.setValue(0.5);
      return;
    }
    const pulse = Animated.loop(Animated.sequence([Animated.timing(glow, { toValue: 1, duration: 900, useNativeDriver: true }), Animated.timing(glow, { toValue: 0, duration: 900, useNativeDriver: true })]));
    const motes = Animated.loop(Animated.timing(rise, { toValue: 1, duration: MOTE_MS, easing: Easing.linear, useNativeDriver: true }));
    pulse.start();
    motes.start();
    return () => {
      pulse.stop();
      motes.stop();
    };
  }, [glow, rise, healing, still]);
  // `scale` is pixels per world unit: the glow is about a body wide (it was 70 units, so it filled the screen).
  const width = 0.95 * scale;
  const tall = Math.max(width, foot.y - head.y + 0.25 * scale);
  const halo = 1.1 * scale;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="fountain-heal">
      {healing ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={still ? "fountain-heal-aura-still" : "fountain-heal-aura"}>
          <Animated.View
            style={[
              styles.aura,
              { left: foot.x - width / 2, top: foot.y - width * 0.25, width, height: width * 0.5, borderRadius: width / 2 },
              { opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.6] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] }) }] },
            ]}
          />
          <Animated.View
            style={[
              styles.halo,
              { left: foot.x - halo / 2, top: foot.y - tall, width: halo, height: tall, borderRadius: halo / 2 },
              { opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.08] }) }] },
            ]}
          />
          {still
            ? null
            : MOTES.map((mote) => {
                const size = 0.13 * scale;
                const phase = Animated.modulo(Animated.add(rise, mote.offset), 1);
                return (
                  <Animated.View
                    key={mote.offset}
                    style={[
                      styles.mote,
                      { left: foot.x + mote.x * scale - size / 2, top: foot.y - size / 2, width: size, height: size, borderRadius: size },
                      { opacity: phase.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 0.95, 0.6, 0] }), transform: [{ translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [0, -tall] }) }] },
                    ]}
                  />
                );
              })}
        </View>
      ) : arrived ? (
        <View style={[styles.full, { left: foot.x - width / 2, top: foot.y - width * 0.25, width, height: width * 0.5, borderRadius: width / 2 }]} testID="fountain-heal-full" />
      ) : null}
      {floats.map((f) => (
        <HealFloat key={f.id} x={head.x} y={head.y} amount={f.amount} />
      ))}
    </View>
  );
};

/** One rise of the motes: slow enough to read as calm, fast enough that the halo is never empty. */
const MOTE_MS = 1600;
const MOTES = [
  { x: -0.32, offset: 0 },
  { x: 0.28, offset: 0.25 },
  { x: -0.12, offset: 0.5 },
  { x: 0.4, offset: 0.75 },
];

const HEAL_FLOAT_MS = 1400;

const HealFloat = ({ x, y, amount }: { x: number; y: number; amount: number }) => {
  const [rise] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(rise, { toValue: 1, duration: HEAL_FLOAT_MS, useNativeDriver: true }).start();
  }, [rise]);
  return (
    <Animated.Text
      style={[
        styles.float,
        { left: x - 40, top: y - 30 },
        { opacity: rise.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }), transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, -36] }) }] },
      ]}
      testID="fountain-heal-float"
    >
      {`+${amount}`}
    </Animated.Text>
  );
};
