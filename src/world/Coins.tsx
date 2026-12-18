import { fixedColours, fonts } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { ordinal, PLACE_COINS } from "@shared/coins";
import { FARMER, NPC } from "@shared/world";
import { useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { api } from "../../convex/_generated/api";
import { GoldCoin } from "@/components/games/GoldCoin";
import { Bust } from "./Overlays";
import { GoodThumb } from "./Animals";
import { CropThumb } from "./Farm";
import { FurnitureThumb } from "./Thumb";
import { gold, hud } from "./palette";
import { TapBox } from "./plains/TapBox";
import { popShadow } from "./popShadow";
import { useBatterySaver } from "./settings";

const NATIVE = Platform.OS !== "web";
const JOSH = FARMER.name.split(" ")[0];
const SIJIN = NPC.name.split(" ")[0];
const podium = fixedColours.games.podium;
/** 2nd, 1st, 3rd, left to right, as on a podium. */
const PODIUM_ORDER = [1, 0, 2] as const;
const STEP_HEIGHTS = [44, 32, 22];

const Arrow = () => <Ionicons name="arrow-forward" size={16} color={hud.primary} />;

/** A coin and how many: "+30", or just the coin when it depends. */
const Earn = ({ coins }: { coins: number | null }) => (
  <View style={styles.earn}>
    <GoldCoin size={18} />
    {coins !== null ? <Text style={styles.earnText}>+{coins}</Text> : null}
  </View>
);

export const useCoins = () => useQuery(api.coins.mine, {});

const CLOSE_MS = 200;
const SPIN_MS = 1400;
const SPARKS = [
  { x: -46, y: -18, size: 14, delay: 0 },
  { x: 44, y: -26, size: 11, delay: 0.3 },
  { x: 50, y: 18, size: 13, delay: 0.55 },
  { x: -40, y: 24, size: 10, delay: 0.8 },
];

export const CoinsPanel = ({
  open,
  top,
  balance,
  onClose,
}: {
  open: boolean;
  top: number;
  balance: number | undefined;
  onClose: () => void;
}) => {
  const reduce = useBatterySaver();
  const { width, height } = useWindowDimensions();
  const [mounted, setMounted] = useState(open);
  const [shown] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (!mounted) return;
    const run =
      open && !reduce
        ? Animated.spring(shown, { toValue: 1, friction: 6, tension: 120, useNativeDriver: NATIVE })
        : Animated.timing(shown, { toValue: open ? 1 : 0, duration: reduce ? 0 : CLOSE_MS, easing: Easing.in(Easing.cubic), useNativeDriver: NATIVE });
    run.start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
    return () => run.stop();
  }, [open, mounted, reduce, shown]);
  useEffect(() => {
    if (!mounted || reduce) return;
    spin.setValue(0);
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: SPIN_MS, easing: Easing.linear, useNativeDriver: NATIVE }));
    loop.start();
    return () => loop.stop();
  }, [mounted, reduce, spin]);
  if (!mounted) return null;
  const scale = shown.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const turn = spin.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [1, 0.12, -1, 0.12, 1] });
  const coinScale = spin.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.06, 1] });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? "box-none" : "none"}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close coins" testID="world-coins-scrim">
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: shown.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }) }]} />
      </Pressable>
      <Animated.View
        style={[styles.card, { top, width: Math.min(340, width - 32), maxHeight: Math.max(320, height - top - 24), opacity: shown.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }), transform: [{ scale }] }]}
        testID="world-coins-panel"
        accessibilityViewIsModal
      >
        <SharpScrollView style={styles.scroll} contentContainerStyle={styles.scrollBody}>
        <View style={styles.hero}>
          {SPARKS.map((spark) => (
            <Animated.Text
              key={`${spark.x},${spark.y}`}
              style={[
                styles.spark,
                {
                  fontSize: spark.size,
                  transform: [{ translateX: spark.x }, { translateY: spark.y }],
                  opacity: reduce
                    ? 0.8
                    : spin.interpolate({
                        inputRange: [0, spark.delay * 0.5 + 0.01, spark.delay * 0.5 + 0.25, spark.delay * 0.5 + 0.5, 1],
                        outputRange: [0.15, 0.15, 1, 0.15, 0.15],
                      }),
                },
              ]}
            >
              ✦
            </Animated.Text>
          ))}
          <Animated.View style={{ transform: [{ scaleX: reduce ? 1 : turn }, { scale: reduce ? 1 : coinScale }] }}>
            <GoldCoin size={64} />
          </Animated.View>
        </View>
        <Text style={styles.balance} accessibilityRole="header" accessibilityLabel={balance === undefined ? "SOW coins" : `${balance.toLocaleString()} SOW coins`}>
          {balance === undefined ? "…" : balance.toLocaleString()}
        </Text>
        {/* How coins come and go, as pictures: the words are for screen readers. */}
        <View
          style={styles.podium}
          accessible
          accessibilityLabel={`Make the top 3 of an arcade game's leaderboard: ${PLACE_COINS.map((coins, i) => `${ordinal(i + 1)} place ${coins} coins`).join(", ")}. Each place pays once per game. Climb higher and you get the difference.`}
          testID="world-coins-podium"
        >
          <View style={styles.podiumIcon}>
            <Ionicons name="game-controller" size={18} color={hud.forest} />
          </View>
          {PODIUM_ORDER.map((i) => (
            <View key={i} style={styles.podiumColumn} testID={`world-coins-place-${i + 1}`}>
              <Earn coins={PLACE_COINS[i]} />
              <View style={[styles.step, { height: STEP_HEIGHTS[i], backgroundColor: podium.steps[i], borderColor: podium.edges[i] }]}>
                <Text style={styles.stepNumber}>{i + 1}</Text>
              </View>
            </View>
          ))}
        </View>
        <View accessible accessibilityLabel={`Grow crops in your backyard and sell them to ${JOSH}`} testID="world-coins-crops" style={styles.trade}>
          <CropThumb crop="tomato" size={32} />
          <Arrow />
          <Bust look={FARMER.look} size={34} />
          <Arrow />
          <Earn coins={null} />
        </View>
        <View accessible accessibilityLabel={`Keep hens and cows and sell their eggs and milk to ${JOSH}`} testID="world-coins-animals" style={styles.trade}>
          <View style={styles.goods}>
            <GoodThumb good="egg" size={30} />
            <View style={styles.second}>
              <GoodThumb good="milk" size={30} />
            </View>
          </View>
          <Arrow />
          <Bust look={FARMER.look} size={34} />
          <Arrow />
          <Earn coins={null} />
        </View>
        <View accessible accessibilityLabel={`${SIJIN} in the Café sells furniture for your home`} testID="world-coins-furniture" style={[styles.trade, styles.spend]}>
          <GoldCoin size={26} />
          <Arrow />
          <Bust look={NPC.look} size={34} />
          <Arrow />
          <FurnitureThumb item="sofa" size={40} />
        </View>
        </SharpScrollView>
        <TapBox onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="world-coins-close" look={styles.close} box={styles.closeTap}>
          <Ionicons name="close" size={18} color={hud.forest} />
        </TapBox>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  scrim: { backgroundColor: hud.scrim },
  scroll: { alignSelf: "stretch", flexGrow: 0 },
  scrollBody: { alignItems: "center" },
  card: {
    position: "absolute",
    alignSelf: "center",
    alignItems: "center",
    paddingTop: 14,
    paddingBottom: 16,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: hud.card,
    borderWidth: 3,
    borderColor: hud.forest,
    ...popShadow(5),
  },
  // A 44pt tap box around the 30pt circle, which still sits 10pt in from the corner.
  closeTap: { position: "absolute", top: 3, right: 3, borderRadius: 22 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: hud.primarySoft },
  hero: { width: 120, height: 76, alignItems: "center", justifyContent: "center" },
  spark: { position: "absolute", color: gold.text },
  balance: { fontFamily: fonts.display, fontSize: 30, color: hud.forest, marginTop: 2 },
  podium: { alignSelf: "stretch", flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 6, marginTop: 12, marginBottom: 8, paddingTop: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: hud.primarySoft, overflow: "hidden" },
  podiumIcon: { position: "absolute", left: 10, top: 10, width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: hud.card },
  podiumColumn: { width: 58, alignItems: "center", gap: 4 },
  step: { alignSelf: "stretch", borderTopLeftRadius: 8, borderTopRightRadius: 8, borderWidth: 2, borderBottomWidth: 0, alignItems: "center", justifyContent: "center" },
  stepNumber: { fontFamily: fonts.display, fontSize: 16, color: podium.number },
  earn: { flexDirection: "row", alignItems: "center", gap: 3 },
  earnText: { fontFamily: fonts.display, fontSize: 14, color: gold.text },
  trade: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "space-evenly", minHeight: 52, paddingHorizontal: 10, marginBottom: 8, borderRadius: 16, backgroundColor: hud.primarySoft },
  spend: { backgroundColor: hud.accentSoft, marginBottom: 0 },
  goods: { flexDirection: "row", width: 44 },
  second: { marginLeft: -16 },
});
