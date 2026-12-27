import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { GoldCoin } from "@/components/games/GoldCoin";
import { glass, gold, hud, tiles } from "../palette";
import { STAT_ICONS } from "./skillStats";

const GAP = 8;
const MIN_TILE = 104;

export const TileGrid = ({ min = MIN_TILE, children, testID }: { min?: number; children: (width: number) => ReactNode; testID?: string }) => {
  const [width, setWidth] = useState(0);
  const columns = width > 0 ? Math.max(2, Math.floor((width + GAP) / (min + GAP))) : 0;
  const tile = columns > 0 ? Math.floor((width - GAP * (columns - 1)) / columns) : 0;
  return (
    <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} testID={testID}>
      {tile > 0 ? children(tile) : null}
    </View>
  );
};

type TileLook = "plain" | "on" | "locked";

type TileProps = {
  width: number;
  art: ReactNode;
  name: string;
  look?: TileLook;
  corner?: ReactNode;
  badge?: ReactNode;
  stat?: ReactNode;
  footer?: ReactNode;
  testID?: string;
  label?: string;
  lines?: number;
};

export const ItemTile = ({ width, art, name, look = "plain", corner, badge, stat, footer, testID, label, lines = 1 }: TileProps) => (
  <View style={[styles.tile, { width }, look === "on" ? styles.tileOn : look === "locked" ? styles.tileLocked : null]} testID={testID} accessible={label !== undefined} accessibilityLabel={label}>
    <View style={[styles.art, look === "locked" ? styles.faded : null]}>{art}</View>
    <Text style={[styles.name, lines > 1 ? { minHeight: lines * 14 } : null]} numberOfLines={lines}>
      {name}
    </Text>
    {stat ?? null}
    {footer ? <View style={styles.footer}>{footer}</View> : null}
    {corner ? <View style={styles.corner}>{corner}</View> : null}
    {badge ? <View style={styles.badgeSpot}>{badge}</View> : null}
  </View>
);

type Tone = "dark" | "gold" | "low" | "on";

export const Pill = ({ icon, text, label, tone = "dark", testID }: { icon?: keyof typeof Ionicons.glyphMap; text?: string; label?: string; tone?: Tone; testID?: string }) => (
  <View style={[styles.pill, tone === "gold" ? styles.pillGold : tone === "low" ? styles.pillLow : tone === "on" ? styles.pillOn : null]} accessible={label !== undefined} accessibilityRole={label ? "image" : undefined} accessibilityLabel={label}>
    {icon ? <Ionicons name={icon} size={10} color={tone === "gold" ? tiles.badge : tone === "low" ? tiles.down : tone === "on" ? tiles.on : hud.cream} /> : null}
    {text ? (
      <Text style={[styles.pillText, tone === "gold" ? styles.pillTextGold : tone === "low" ? styles.pillTextLow : null]} testID={testID}>
        {text}
      </Text>
    ) : null}
  </View>
);

export const CountBadge = ({ count, testID }: { count: string; testID?: string }) => (
  <View style={styles.count}>
    <Text style={styles.countText} testID={testID}>
      {count}
    </Text>
  </View>
);

export const StatChip = ({ icon, value, trend = "same" }: { icon: keyof typeof Ionicons.glyphMap; value: string; trend?: "up" | "down" | "same" }) => (
  <View style={styles.stat}>
    <Ionicons name={icon} size={11} color={glass.muted} />
    <Text style={styles.statText}>{value}</Text>
    {trend === "same" ? null : <Ionicons name={trend === "up" ? "caret-up" : "caret-down"} size={10} color={trend === "up" ? tiles.up : tiles.down} />}
  </View>
);

export const CoinText = ({ amount, size = 12, style }: { amount: number | string; size?: number; style?: StyleProp<ViewStyle> }) => (
  <View style={[styles.coin, style]}>
    <GoldCoin size={size} />
    <Text style={[styles.coinText, { fontSize: size + 1 }]}>{amount}</Text>
  </View>
);

export const restoreIcon = (restores: "hp" | "mp"): keyof typeof Ionicons.glyphMap => (restores === "hp" ? STAT_ICONS.hp : "water");

export const statIcon = (damage: boolean): keyof typeof Ionicons.glyphMap => (damage ? STAT_ICONS.damage : STAT_ICONS.guard);

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
  tile: { alignItems: "center", gap: 4, paddingTop: 24, paddingBottom: 6, paddingHorizontal: 6, borderRadius: 14, backgroundColor: tiles.tile, borderWidth: 2, borderColor: tiles.edge },
  tileOn: { backgroundColor: tiles.tileOn, borderColor: gold.light },
  tileLocked: { backgroundColor: tiles.tileLocked, borderColor: tiles.tileLocked },
  art: { height: 48, justifyContent: "center", alignItems: "center" },
  faded: { opacity: 0.5 },
  name: { color: glass.text, fontWeight: "800", fontSize: 12, lineHeight: 14, textAlign: "center", alignSelf: "stretch" },
  footer: { alignSelf: "stretch", alignItems: "stretch" },
  corner: { position: "absolute", top: 5, left: 5 },
  badgeSpot: { position: "absolute", top: 5, right: 5 },
  pill: { flexDirection: "row", alignItems: "center", gap: 3, height: 18, paddingHorizontal: 6, borderRadius: 9, backgroundColor: tiles.badge, borderWidth: 1, borderColor: tiles.line },
  pillGold: { backgroundColor: gold.light, borderColor: gold.light },
  pillLow: { backgroundColor: tiles.badgeLow, borderColor: tiles.down },
  pillOn: { borderColor: tiles.on },
  pillText: { color: hud.cream, fontSize: 10, fontWeight: "900", fontVariant: ["tabular-nums"] },
  pillTextGold: { color: tiles.badge },
  pillTextLow: { color: tiles.down },
  count: { minWidth: 22, height: 18, paddingHorizontal: 5, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: tiles.badge, borderWidth: 1, borderColor: tiles.line },
  countText: { color: hud.cream, fontSize: 10, fontWeight: "900", fontVariant: ["tabular-nums"] },
  stat: { flexDirection: "row", alignItems: "center", gap: 3, height: 20, paddingHorizontal: 7, borderRadius: 10, backgroundColor: tiles.track },
  statText: { color: glass.text, fontSize: 11, fontWeight: "800", fontVariant: ["tabular-nums"] },
  coin: { flexDirection: "row", alignItems: "center", gap: 3 },
  coinText: { color: gold.light, fontWeight: "900", fontVariant: ["tabular-nums"] },
});
