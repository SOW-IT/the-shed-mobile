import { Pressable, StyleSheet, Text, View } from "react-native";
import { subgroupColour, subgroupLabel } from "../../../shared/rollcall";
import { CampusMark } from "@/components/CampusMark";
import { FadeInView, stagger } from "@/components/ui";
import { spokenState } from "@/components/ui/spokenState";
import { spacing, useAppTheme } from "@/theme";

const MARK = 40;
const FADED_OPACITY = 0.35;

export function SubgroupScopePicker({
  subgroups,
  isSelected,
  onToggle,
  allOption,
  disabled = false,
}: {
  subgroups: string[];
  isSelected: (subgroup: string) => boolean;
  onToggle: (subgroup: string) => void;
  allOption?: { selected: boolean; onSelect: () => void };
  disabled?: boolean;
}) {
  const t = useAppTheme();
  return (
    <View style={styles.row}>
      {allOption ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="All groups"
          {...spokenState({ pressed: allOption.selected, disabled })}
          disabled={disabled}
          onPress={allOption.onSelect}
          style={({ pressed }) => [styles.slot, pressed && { opacity: 0.7 }]}
        >
          <View
            style={[
              styles.ring,
              { borderColor: allOption.selected ? t.primary : "transparent" },
              !allOption.selected && { opacity: FADED_OPACITY },
            ]}
          >
            <View
              style={[
                styles.allCircle,
                { backgroundColor: t.ghost, borderColor: t.separator },
              ]}
            >
              <Text style={[styles.allText, { color: t.ghostText }]}>All</Text>
            </View>
          </View>
        </Pressable>
      ) : null}
      {subgroups.map((sg, i) => {
        const selected = isSelected(sg);
        const colour = subgroupColour(sg);
        return (
          <FadeInView key={sg} delay={stagger(i)}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={subgroupLabel(sg)}
              {...spokenState({ pressed: selected, disabled })}
              disabled={disabled}
              onPress={() => onToggle(sg)}
              style={({ pressed }) => [styles.slot, pressed && { opacity: 0.7 }]}
            >
              <View
                style={[
                  styles.ring,
                  { borderColor: selected ? colour : "transparent" },
                  !selected && { opacity: FADED_OPACITY },
                ]}
              >
                <CampusMark campus={sg} circleDiameter={MARK} />
              </View>
            </Pressable>
          </FadeInView>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
  slot: {
    alignItems: "center",
  },
  ring: {
    borderRadius: 999,
    borderWidth: 2.5,
    padding: 0,
  },
  allCircle: {
    width: MARK,
    height: MARK,
    borderRadius: MARK / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  allText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
});
