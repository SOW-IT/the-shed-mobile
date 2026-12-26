import Ionicons from "@expo/vector-icons/Ionicons";
import { ReactNode, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Sheet } from "@/components/ui";
import { spokenState } from "@/components/ui/spokenState";
import { subgroupLabel } from "../../../shared/rollcall";
import { radius, spacing, typography, useAppTheme } from "@/theme";

const ALL_CAMPUSES = "All campuses";

function SelectorChip({
  label,
  sheetTitle,
  children,
}: {
  label: string;
  sheetTitle: string;
  children: (close: () => void) => ReactNode;
}) {
  const t = useAppTheme();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${sheetTitle}: ${label}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.chip,
          t.surfaceEdge,
          { backgroundColor: t.card, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Text style={[typography.caption, { color: t.text, fontWeight: "800" }]}>{label}</Text>
        <Ionicons name="chevron-down" size={16} color={t.muted} />
      </Pressable>
      <Sheet visible={open} onClose={close} title={sheetTitle}>
        {children(close)}
      </Sheet>
    </>
  );
}

function OptionRow({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      {...spokenState({ pressed: selected })}
      onPress={onPress}
      style={({ pressed }) => [
        styles.optionRow,
        {
          backgroundColor: selected ? t.primarySoft : t.ghost,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text style={[typography.body, { color: t.text, flex: 1 }]}>{label}</Text>
      {selected ? <Ionicons name="checkmark" size={18} color={t.primary} /> : null}
    </Pressable>
  );
}

type PickerPeriod = {
  key: string;
  label: string;
  group?: string;
  short?: string;
  kind?: "term" | "year";
  slot?: number;
};

export function PeriodChip({
  periods,
  value,
  onChange,
  sheetTitle = "Term or year",
  placeholder = "Term",
}: {
  periods: PickerPeriod[];
  value: string | null;
  onChange: (key: string) => void;
  sheetTitle?: string;
  placeholder?: string;
}) {
  const t = useAppTheme();
  const label = periods.find((p) => p.key === value)?.label ?? placeholder;
  const grouped = periods.length > 0 && periods.every((p) => p.group && p.short && p.kind);
  const years = [...new Set(periods.map((p) => p.group!))];
  const columns = Math.max(0, ...periods.map((p) => p.slot ?? 0));
  return (
    <SelectorChip label={label} sheetTitle={sheetTitle}>
      {(close) => {
        const pick = (key: string) => {
          onChange(key);
          close();
        };
        if (!grouped) {
          return (
            <View style={{ gap: spacing.sm }}>
              {periods.map((period) => (
                <OptionRow
                  key={period.key}
                  label={period.label}
                  selected={period.key === value}
                  onPress={() => pick(period.key)}
                />
              ))}
            </View>
          );
        }
        return (
          <View style={{ gap: spacing.md }}>
            {years.map((year) => {
              const inYear = periods.filter((p) => p.group === year);
              const cells: (PickerPeriod | null)[] = [
                ...Array.from({ length: columns }, (_, i) => inYear.find((p) => p.kind === "term" && p.slot === i + 1) ?? null),
                inYear.find((p) => p.kind === "year") ?? null,
              ];
              return (
                <View key={year} style={{ gap: 6 }}>
                  <Text style={[typography.headline, { color: t.text }]}>{year}</Text>
                  <View style={[styles.periodRow, { backgroundColor: t.ghost }]}>
                    {cells.map((cell, i) => {
                      if (!cell) return <View key={i < columns ? `term-${i + 1}` : "year"} style={styles.periodCell} />;
                      const selected = cell.key === value;
                      return (
                        <Pressable
                          key={cell.key}
                          accessibilityRole="button"
                          accessibilityLabel={cell.label}
                          {...spokenState({ pressed: selected })}
                          onPress={() => pick(cell.key)}
                          style={({ pressed }) => [
                            styles.periodCell,
                            styles.periodButton,
                            selected && [{ backgroundColor: t.primary }, t.surfaceEdge],
                            pressed && !selected && { backgroundColor: t.card },
                          ]}
                        >
                          <Text
                            style={[
                              typography.body,
                              { color: selected ? t.onPrimary : t.text, fontWeight: selected ? "800" : "600" },
                            ]}
                            numberOfLines={1}
                          >
                            {cell.short}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        );
      }}
    </SelectorChip>
  );
}

export function CampusChip({
  campuses,
  value,
  onChange,
}: {
  campuses: string[];
  value: string | null;
  onChange: (campus: string | null) => void;
}) {
  return (
    <SelectorChip label={value ? subgroupLabel(value) : ALL_CAMPUSES} sheetTitle="Campus">
      {(close) => (
        <View style={{ gap: spacing.sm }}>
          {[null, ...campuses].map((campus) => (
            <OptionRow
              key={campus ?? "all"}
              label={campus ?? ALL_CAMPUSES}
              selected={campus === value}
              onPress={() => {
                onChange(campus);
                close();
              }}
            />
          ))}
        </View>
      )}
    </SelectorChip>
  );
}

export type GeneralScope = number | null | "all";

export function GeneralScopeChip({
  years,
  value,
  onChange,
  recentYears,
}: {
  years: number[];
  value: GeneralScope;
  onChange: (value: GeneralScope) => void;
  recentYears: number;
}) {
  const label =
    value === null
      ? `Last ${recentYears} years`
      : value === "all"
        ? "All history"
        : String(value);
  return (
    <SelectorChip label={label} sheetTitle="Compare">
      {(close) => (
        <View style={{ gap: spacing.sm }}>
          <OptionRow
            label={`Last ${recentYears} years`}
            selected={value === null}
            onPress={() => {
              onChange(null);
              close();
            }}
          />
          <OptionRow
            label="All history"
            selected={value === "all"}
            onPress={() => {
              onChange("all");
              close();
            }}
          />
          {[...years].reverse().map((year) => {
            const idx = years.indexOf(year);
            const prev = idx > 0 ? years[idx - 1] : null;
            return (
              <OptionRow
                key={year}
                label={prev !== null ? `${year} vs ${prev}` : String(year)}
                selected={value === year}
                onPress={() => {
                  onChange(year);
                  close();
                }}
              />
            );
          })}
        </View>
      )}
    </SelectorChip>
  );
}

const styles = StyleSheet.create({
  periodRow: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
    borderRadius: radius.md,
  },
  periodCell: { flex: 1, minHeight: 44 },
  periodButton: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    paddingHorizontal: 4,
  },
  chip: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    borderRadius: radius.full,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
  },
});
