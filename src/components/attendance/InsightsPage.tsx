import { type ReactNode, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { type ViewBlock } from "../../../shared/attendanceMetricsView";
import { type WeeklyBlock } from "../../../shared/weeklyInsightsView";
import { InsightsBlocks } from "@/components/attendance/InsightsBlocks";
import { LoadingState } from "@/components/ui";
import { spacing } from "@/theme";

export function InsightsPage({
  view,
  viewKey,
  header,
  controls,
  onOpenPerson,
  onPickPeriod,
}: {
  view: { blocks: (ViewBlock | WeeklyBlock)[] } | null | undefined;
  viewKey?: string;
  header?: ReactNode;
  controls?: ReactNode;
  onOpenPerson?: (personKey: string, subgroup?: string) => void;
  onPickPeriod?: (period: string) => void;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(windowWidth);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.page}>
      {header}
      {controls ? <View style={styles.controls}>{controls}</View> : null}
      {view === undefined ? <LoadingState /> : null}
      {view ? (
        <InsightsBlocks
          key={viewKey}
          blocks={view.blocks}
          width={width}
          onOpenPerson={onOpenPerson}
          onPickPeriod={onPickPeriod}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.md, paddingBottom: spacing.xl },
  controls: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
});
