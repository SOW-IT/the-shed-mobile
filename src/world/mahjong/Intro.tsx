import { fonts } from "@/theme";
import { type ReactNode, useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { mahjong as m } from "../palette";
import { INTRO, introElapsed, tumblingFace } from "./tableWords";
import { dealPackets } from "./wall";


const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]],
  5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2]],
};

const Die = ({ value, size }: { value: number; size: number }) => {
  const pip = size * 0.18;
  return (
    <View style={[styles.die, { width: size, height: size, borderRadius: size * 0.2 }]}>
      {PIPS[value].map(([r, c]) => (
        <View
          key={`${r}${c}`}
          style={[styles.pip, { width: pip, height: pip, borderRadius: pip, top: size * 0.14 + r * size * 0.27, left: size * 0.14 + c * size * 0.27, backgroundColor: value === 1 || value === 4 ? m.characters : m.honour }]}
        />
      ))}
    </View>
  );
};

/** A die that tumbles (spinning, showing other faces) until it lands on its value. */
const Tumbling = ({ value, landed, index, calm }: { value: number; landed: boolean; index: number; calm: boolean }) => {
  const spin = useSharedValue(0);
  useEffect(() => {
    if (calm || landed) {
      cancelAnimation(spin);
      spin.set(calm ? 0 : withTiming(Math.round(spin.get() / 360) * 360 + 360, { duration: 260, easing: Easing.out(Easing.back(1.6)) }));
      return;
    }
    spin.set(withRepeat(withTiming(spin.get() + 360, { duration: 380 + index * 60, easing: Easing.linear }), -1));
  }, [landed, calm, index, spin]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.get()}deg` }, { translateY: landed || calm ? 0 : -6 * Math.abs(Math.sin((spin.get() * Math.PI) / 180)) }] }));
  return (
    <Reanimated.View style={style}>
      <Die value={value} size={26} />
    </Reanimated.View>
  );
};

/** How long a packet of the deal takes from the wall to its seat. */
const PACKET_MS = 260;
/** Where each seat is from the middle, seen from yours: you below, the next seat right, across above, the last left. */
const TOWARDS = [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }] as const;

/** A packet of the deal leaving the wall: tile backs flying out to the seat they're dealt to, and gone. */
const Packet = ({ place, tiles, reach }: { place: number; tiles: number; reach: number }) => {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: PACKET_MS, easing: Easing.out(Easing.quad) }));
  }, [t]);
  const to = TOWARDS[place];
  const flying = useAnimatedStyle(() => ({ opacity: t.get() < 0.7 ? 1 : (1 - t.get()) / 0.3, transform: [{ translateX: to.x * reach * t.get() }, { translateY: to.y * reach * t.get() }] }));
  return (
    <Reanimated.View pointerEvents="none" style={[styles.packet, flying]} testID="mahjong-deal-packet">
      {Array.from({ length: Math.min(tiles, 4) }, (_, i) => (
        <View key={i} style={styles.back} />
      ))}
    </Reanimated.View>
  );
};

/**
 * The start of a hand: the dice tumble and land (on the first hand they
 * pick the dealer), the wall (`wall`, the table's own, drawn big) breaks
 * where they say, and the tiles are dealt: each packet flies from the wall
 * to its seat as the wall empties (your hand fills in fours below; see
 * `dealtCount`).
 */
export const Intro = ({ dice, dealer, dealerName, viewer, wall, until, now, calm }: { dice: number[]; dealer: number; dealerName: string; viewer: number; wall: (size: number) => ReactNode; until: number; now: number; calm: boolean }) => {
  const elapsed = introElapsed(until, now);
  // The packets of the deal in flight now: one leaves every ~106 ms and each flies for PACKET_MS, so a few overlap. None with less animation.
  const inFlight = calm
    ? []
    : dealPackets(dealer).flatMap((p, i) => {
        const leaves = INTRO.deal + p.at * (INTRO.dealt - INTRO.deal);
        return elapsed >= leaves && elapsed < leaves + PACKET_MS ? [{ ...p, i }] : [];
      });
  const landed = calm || elapsed >= INTRO.diceLand;
  const total = dice.reduce((a, b) => a + b, 0);
  return (
    <View style={styles.intro} testID="mahjong-intro" accessibilityLiveRegion="polite">
      {elapsed >= INTRO.wall || calm ? <View style={styles.wall}>{wall(WALL_BOX)}</View> : null}
      {inFlight.map((p) => (
        <Packet key={p.i} place={(p.seat - viewer + 4) % 4} tiles={p.tiles} reach={WALL_BOX * 0.9} />
      ))}
      <View style={styles.dice} testID="mahjong-dice">
        {dice.map((value, i) => (
          // The three dice never change places, so their order is their key.
          // eslint-disable-next-line react/no-array-index-key -- fixed positions, never reordered
          <Tumbling key={i} value={landed ? value : tumblingFace(value, elapsed, i)} landed={landed} index={i} calm={calm} />
        ))}
      </View>
      {landed ? (
        <View style={styles.introWords} accessible accessibilityLabel={`The dice say ${total}. ${dealerName} ${dealerName === "You" ? "deal" : "deals"}.`}>
          <Text style={styles.introTotal}>{`${total}`}</Text>
          <Text style={styles.introText}>{`${dealerName} ${dealerName === "You" ? "deal" : "deals"}`}</Text>
        </View>
      ) : null}
    </View>
  );
};

const WALL_BOX = 150;
const styles = StyleSheet.create({
  intro: { width: 150, height: 150, alignItems: "center", justifyContent: "center" },
  dice: { flexDirection: "row", gap: 8, zIndex: 2 },
  die: { backgroundColor: m.tile, borderWidth: 1, borderColor: m.tileEdge, borderBottomWidth: 3, borderBottomColor: m.tileSide },
  pip: { position: "absolute" },
  introWords: { marginTop: 8, alignItems: "center", zIndex: 2 },
  introTotal: { fontFamily: fonts.display, fontSize: 20, color: m.text, textAlign: "center", fontVariant: ["tabular-nums"] },
  introText: { fontFamily: fonts.display, fontSize: 13, color: m.text, textAlign: "center" },
  wall: { position: "absolute", left: 0, top: 0, width: WALL_BOX, height: WALL_BOX },
  packet: { position: "absolute", flexDirection: "row", gap: 1, zIndex: 3 },
  back: { width: 9, height: 12, borderRadius: 2, backgroundColor: m.back, borderBottomWidth: 2, borderBottomColor: m.backEdge },
});
