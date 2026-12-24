import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { TAG_COLOUR_NAMES, tagColourHex, type TagColourName } from "@shared/attendanceTags";
import { typography, useAppTheme, fixedColours } from "@/theme";
import { spokenState } from "@/lib/spokenState";

const SWATCH = 32;

// The palette as a grid of dots, with the chosen one's name under it. With
// `none`, a first dot stands for no colour of its own (its hex is the colour
// that's worn instead).
export const ColourSwatches = ({
  value,
  onChange,
  none,
}: {
  value: TagColourName | null;
  onChange: (colour: TagColourName | null) => void;
  none?: { label: string; hex: string };
}) => {
  const t = useAppTheme();
  const dot = (key: string, hex: string, label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...spokenState({ pressed: selected })}
      onPress={onPress}
      style={({ pressed }) => [styles.target, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.ring, { borderColor: selected ? t.text : "transparent" }]}>
        <View style={[styles.dot, { backgroundColor: hex }]}>
          {selected ? <Ionicons name="checkmark" size={18} color={fixedColours.onColour} /> : null}
        </View>
      </View>
    </Pressable>
  );
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.grid}>
        {none ? dot("none", none.hex, none.label, value === null, () => onChange(null)) : null}
        {TAG_COLOUR_NAMES.map((colour) =>
          dot(colour, tagColourHex(colour), colour, value === colour, () => onChange(colour))
        )}
      </View>
      <Text style={[typography.caption, { color: t.muted }]}>
        {value === null ? (none?.label ?? "") : value[0].toUpperCase() + value.slice(1)}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  // Each dot's 44pt target touches the next, so the dots sit 44pt apart as
  // they did with a 4pt gap between 40pt rings (hitSlop is ignored on web);
  // the -2 margin keeps the rings where they were, and as many to a row.
  grid: { flexDirection: "row", flexWrap: "wrap", margin: -2 },
  target: { width: SWATCH + 12, height: SWATCH + 12, alignItems: "center", justifyContent: "center" },
  ring: {
    width: SWATCH + 8,
    height: SWATCH + 8,
    borderRadius: (SWATCH + 8) / 2,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    width: SWATCH,
    height: SWATCH,
    borderRadius: SWATCH / 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
