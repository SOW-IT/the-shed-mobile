import { type Href, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  type ViewBlock,
  type ViewLegendItem,
} from "../../../shared/attendanceMetricsView";
import { type WeeklyBlock } from "../../../shared/weeklyInsightsView";
import { timeAgo as sharedTimeAgo } from "@shared/datetime";
import {
  BreakdownBars,
  ChartCard,
  MetricCard,
  MultiStackedBarChart,
} from "@/components/attendance/MetricsCharts";
import { renderWeeklyBlock } from "@/components/attendance/WeeklyBlocks";
import { EmptyState, FadeInView, Sheet, stagger } from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";

const DAY_MS = 24 * 60 * 60 * 1000;

const timeAgo = (ms: number): string => {
  const days = Math.floor((Date.now() - ms) / DAY_MS);
  return days < 7 ? sharedTimeAgo(ms) : `${days}d ago`;
};

const CHART_TYPES = new Set(["breakdown", "multiBars"]);
const CHART_MIN_WIDTH = 440;

const isCalendarYear = (at: number) => Number.isInteger(at) && at >= 1000 && at <= 9999;

const tooltipTitle = (p: { at: number; label: string }) => (isCalendarYear(p.at) ? String(p.at) : p.label);

export function InsightsBlocks({
  blocks,
  width,
  onOpenPerson,
  onEditMember,
  onPickPeriod,
}: {
  blocks: (ViewBlock | WeeklyBlock)[];
  width: number;
  onOpenPerson?: (personKey: string, subgroup?: string) => void;
  onEditMember?: (memberId: string) => void;
  onPickPeriod?: (period: string) => void;
}) {
  const t = useAppTheme();
  const router = useRouter();
  const [info, setInfo] = useState<{ title: string; body: string } | null>(null);

  const tokens: Record<string, string> = {
    text: t.text,
    primary: t.primary,
    accent: t.accent,
    success: t.success,
  };
  const paint = (c: string): string => (c.startsWith("#") ? c : (tokens[c] ?? t.primary));
  const legend = (items: ViewLegendItem[]) => items.map((l) => ({ ...l, colour: paint(l.colour) }));

  const renderChart = (block: ViewBlock | WeeklyBlock, key: string, chartWidth: number): ReactNode => {
    switch (block.type) {
      case "breakdown":
        return (
          <ChartCard key={key} title={block.title} width={chartWidth}>
            <BreakdownBars rows={block.rows} unit={block.unit} max={block.max} />
          </ChartCard>
        );
      case "multiBars": {
        const seriesLabel = new Map(block.legend.map((l) => [l.key, l.label]));
        const points = block.points.map((p) => ({
          ...p,
          segments: p.segments.map((s) => ({ ...s, colour: paint(s.colour), label: seriesLabel.get(s.key) ?? s.key })),
        }));
        const line = block.line
          ? {
              ...block.line,
              colour: paint(block.line.colour),
              label: seriesLabel.get(block.line.key) ?? block.line.key,
            }
          : undefined;
        const props = {
          points,
          tooltipLabel: tooltipTitle,
          stacked: block.stacked,
          axisMax: block.axisMax,
          keepZeros: block.keepZeros,
          hideTotals: block.hideTotals,
          line,
          unit: block.unit,
        };
        return (
          <ChartCard
            key={key}
            title={block.title}
            subtitle={block.subtitle}
            width={chartWidth}
            legendItems={legend(block.legend)}
            fullscreenContent={<MultiStackedBarChart {...props} fullscreen />}
          >
            <MultiStackedBarChart {...props} />
          </ChartCard>
        );
      }
      default:
        return null;
    }
  };

  const renderBlock = (block: ViewBlock | WeeklyBlock, key: string): ReactNode => {
    switch (block.type) {
      case "updated":
        return (
          <View key={key} style={styles.updated}>
            <Ionicons name="time-outline" size={14} color={t.faint} />
            <Text style={[typography.caption, { color: t.faint }]}>
              {`Updated ${timeAgo(block.computedAt)}`}
            </Text>
          </View>
        );
      case "label":
        return (
          <Text key={key} style={[typography.label, { color: t.muted }]}>
            {block.text}
          </Text>
        );
      case "heading":
        return (
          <Text key={key} style={[typography.headline, { color: t.text }]}>
            {block.text}
          </Text>
        );
      case "caption":
        return (
          <Text key={key} style={[typography.caption, { color: t.muted }]}>
            {block.text}
          </Text>
        );
      case "cards": {
        const grid = block.layout === "grid";
        const count = Math.max(1, block.cards.length);
        const cols = !grid ? count : width < 640 ? 2 : count <= 4 ? count : 3;
        const cardWidth = (width - spacing.sm * (cols - 1)) / cols;
        return (
          <View key={key} style={[styles.cardRow, grid && styles.wrap]}>
            {block.cards.map((card, j) => (
              <FadeInView key={card.label} delay={stagger(j)}>
                <MetricCard
                  label={card.label}
                  value={card.value}
                  delta={card.delta}
                  hint={card.hint}
                  width={cardWidth}
                  labelLines={grid ? 1 : 2}
                  hintSpace={block.cards.some((c) => c.hint)}
                  onPress={card.info ? () => setInfo(card.info ?? null) : undefined}
                />
              </FadeInView>
            ))}
          </View>
        );
      }
      case "empty":
        return (
          <EmptyState
            key={key}
            icon={
              block.icon in Ionicons.glyphMap
                ? (block.icon as keyof typeof Ionicons.glyphMap)
                : "information-circle-outline"
            }
            title={block.title}
            message={block.message}
            action={
              block.action && onPickPeriod
                ? { label: block.action.label, onPress: () => onPickPeriod(block.action!.period) }
                : undefined
            }
          />
        );
      default:
        return renderWeeklyBlock(block, key, {
          onOpenPerson,
          onInfo: setInfo,
          width,
          onEditMember,
          // An app link built by the backend; typed routes can't check it here.
          onOpenLink: (link) => router.push(link as Href),
          colours: t,
        });
    }
  };

  const rendered: ReactNode[] = [];
  for (let i = 0; i < blocks.length; ) {
    if (!CHART_TYPES.has(blocks[i].type)) {
      rendered.push(renderBlock(blocks[i], `b${i}`));
      i += 1;
      continue;
    }
    const start = i;
    while (i < blocks.length && CHART_TYPES.has(blocks[i].type)) i += 1;
    const group = blocks.slice(start, i);
    const cols = Math.max(1, Math.min(group.length, Math.floor(width / CHART_MIN_WIDTH)));
    const chartWidth = cols > 1 ? (width - spacing.sm * (cols - 1)) / cols : width;
    rendered.push(
      <View key={`g${start}`} style={[styles.cardRow, styles.wrap]}>
        {group.map((block, j) => (
          // eslint-disable-next-line react/no-array-index-key -- blocks have no id; the computed layout is the same every render
          <FadeInView key={j} delay={stagger(j)}>
            {renderChart(block, `c${start + j}`, chartWidth)}
          </FadeInView>
        ))}
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      {rendered}
      <Sheet visible={info !== null} onClose={() => setInfo(null)} title={info?.title}>
        <Text style={[typography.body, { color: t.text }]}>{info?.body}</Text>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  updated: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 5,
  },
  cardRow: { flexDirection: "row", gap: spacing.sm },
  wrap: { flexWrap: "wrap" },
});
