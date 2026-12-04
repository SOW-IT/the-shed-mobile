import { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { healPerTick, type Rest } from "@shared/plainsFountain";
import { hud, plains as colours } from "../palette";
import { useHealingHp } from "./useHealingHp";

export type FountainRest = Rest & { most: number; clock: () => number };

export const FountainHp = ({ x, y, rest }: { x: number; y: number; rest: FountainRest }) => {
  const hp = useHealingHp(rest, rest.most, rest.clock);
  return (
    <View pointerEvents="none" style={[styles.pill, { left: x - 60, top: y - 34 }]} accessible accessibilityLabel={`Resting at the fountain, ${hp} of ${rest.most} HP`} testID="fountain-hp">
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
  float: { position: "absolute", width: 80, textAlign: "center", color: colours.heal, fontSize: 20, fontWeight: "900", textShadowColor: colours.damageShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
});

/**
 * Healing at the fountain, drawn on you (Daniel, 4 Dec: "+4 that's green above
 * you that floats up … and a healing animation green aura/mist around you"):
 * a soft green glow at your feet while you heal, and each tick's "+N" rising
 * from your head and fading.
 */
export const FountainHeal = ({ foot, head, scale, rest }: { foot: { x: number; y: number }; head: { x: number; y: number }; scale: number; rest: FountainRest }) => {
  const hp = useHealingHp(rest, rest.most, rest.clock);
  const healing = hp < rest.most;
  const [floats, setFloats] = useState<{ id: number; amount: number }[]>([]);
  const last = useRef(hp);
  useEffect(() => {
    const gained = hp - last.current;
    last.current = hp;
    if (gained <= 0) return;
    const id = Date.now();
    setFloats((was) => [...was.slice(-2), { id, amount: gained }]);
    const timer = setTimeout(() => setFloats((was) => was.filter((f) => f.id !== id)), HEAL_FLOAT_MS);
    return () => clearTimeout(timer);
  }, [hp]);
  const [glow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!healing) return;
    const loop = Animated.loop(Animated.sequence([Animated.timing(glow, { toValue: 1, duration: 900, useNativeDriver: true }), Animated.timing(glow, { toValue: 0, duration: 900, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [glow, healing]);
  // `scale` is pixels per world unit: the glow is about a body wide (it was 70 units, so it filled the screen).
  const width = 0.95 * scale;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="fountain-heal">
      {healing ? (
        <Animated.View
          style={[
            styles.aura,
            { left: foot.x - width / 2, top: foot.y - width * 0.25, width, height: width * 0.5, borderRadius: width / 2 },
            { opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.55] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.1] }) }] },
          ]}
        />
      ) : null}
      {floats.map((f) => (
        <HealFloat key={f.id} x={head.x} y={head.y} amount={f.amount} />
      ))}
    </View>
  );
};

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
