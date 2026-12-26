import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { togglePicked } from "../../../shared/churches";
import { type FollowRow, type WeeklyBlock } from "../../../shared/weeklyInsightsView";
import { Panel, PersonRow } from "@/components/attendance/InsightsRows";
import { spokenState } from "@/components/ui/spokenState";
import { radius, spacing, typography, useAppTheme } from "@/theme";

type Block = Extract<WeeklyBlock, { type: "twigAbsences" }>;
type Twig = Block["twigs"][number];
type Group = Twig["groups"][number];
type OpenPerson = (key: string, subgroup?: string) => void;

const NAMES_SHOWN = 8;
const EARLIER_SHOWN = 3;
const NAME_COLUMN_WIDTH = 340;
const CLOSED_GROUP = "approved";

const columnsFor = (width: number) => Math.max(1, Math.min(3, Math.floor(width / NAME_COLUMN_WIDTH)));

const spokenCounts = (twig: Twig) =>
  (twig.segments ?? []).map((segment) => `${segment.label} ${segment.value}`).join(", ");

const everyoneCame = (twig: Twig) => twig.groups.every((group) => group.people.length === 0);

const personKeyOf = (row: FollowRow) => row.key.slice(0, row.key.lastIndexOf(":"));

function SegmentBar({ segments, height }: { segments: NonNullable<Twig["segments"]>; height: number }) {
  const t = useAppTheme();
  return (
    <View style={[styles.bar, { height, backgroundColor: t.separator }]}>
      {segments
        .filter((segment) => segment.value > 0)
        .map((segment) => (
          <View key={segment.key} style={{ flex: segment.value, backgroundColor: segment.colour }} />
        ))}
    </View>
  );
}

function ShowAll({ all, count, onToggle }: { all: boolean; count: number; onToggle: () => void }) {
  const t = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onToggle}
      style={({ pressed }) => [styles.more, { backgroundColor: t.ghost }, pressed && styles.pressed]}
    >
      <Text style={[typography.caption, { color: t.ghostText, fontWeight: "700" }]}>
        {all ? "Show fewer" : `Show all ${count}`}
      </Text>
    </Pressable>
  );
}

function NobodyAway({ expected }: { expected: number | undefined }) {
  const t = useAppTheme();
  if (expected === 0) {
    return <Text style={[typography.body, { color: t.muted }]}>No campus leaders are listed for this year.</Text>;
  }
  return (
    <View style={styles.row}>
      <Ionicons name="checkmark-circle-outline" size={22} color={t.success} />
      <Text style={[typography.body, { color: t.text }]}>Every campus leader came</Text>
    </View>
  );
}

function NameGroup({
  group,
  startOpen,
  columns,
  onOpen,
}: {
  group: Group;
  startOpen: boolean;
  columns: number;
  onOpen?: OpenPerson;
}) {
  const t = useAppTheme();
  const [open, setOpen] = useState(startOpen);
  const [all, setAll] = useState(false);
  if (group.people.length === 0) return null;
  const cap = NAMES_SHOWN * columns;
  const shown = all ? group.people : group.people.slice(0, cap);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${group.title}, ${group.people.length}`}
        {...spokenState({ expanded: open })}
        onPress={() => setOpen((value) => !value)}
        style={({ pressed }) => [styles.groupHeader, pressed && styles.pressed]}
      >
        <Text style={[typography.headline, { color: t.text, flex: 1 }]}>{group.title}</Text>
        <Text style={[typography.headline, { color: t.text }]}>{group.people.length}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={t.faint} />
      </Pressable>
      {open ? (
        <View style={styles.names}>
          {shown.map((row) => (
            <View key={row.key} style={{ width: `${100 / columns}%` }}>
              <PersonRow
                name={row.name}
                photo={row.photo}
                pill={row.category}
                lines={[row.reason === group.title ? "" : row.reason, row.secondary]}
                onPress={() => onOpen?.(personKeyOf(row), row.subgroup)}
              />
            </View>
          ))}
        </View>
      ) : null}
      {open && group.people.length > cap ? (
        <ShowAll all={all} count={group.people.length} onToggle={() => setAll((value) => !value)} />
      ) : null}
    </View>
  );
}

function LatestTwig({
  twig,
  columns,
  onInfo,
  onOpen,
}: {
  twig: Twig;
  columns: number;
  onInfo?: () => void;
  onOpen?: OpenPerson;
}) {
  const t = useAppTheme();
  const segments = twig.segments ?? [];
  return (
    <View style={[styles.card, { backgroundColor: t.card }, t.surfaceEdge]}>
      <View style={styles.row}>
        <Text style={[typography.headline, { color: t.text, flexShrink: 1 }]} numberOfLines={1}>
          {twig.name}
        </Text>
        <Text style={[typography.caption, { color: t.muted, flex: 1 }]}>{twig.date}</Text>
        {onInfo ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Who is counted"
            onPress={onInfo}
            style={({ pressed }) => [styles.info, pressed && styles.pressed]}
          >
            <Ionicons name="information-circle-outline" size={18} color={t.faint} />
          </Pressable>
        ) : null}
      </View>
      <View accessible accessibilityLabel={spokenCounts(twig)} style={{ gap: spacing.sm }}>
        <View style={styles.count}>
          <Text style={[typography.amount, styles.came, { color: t.text }]}>{twig.came}</Text>
          <Text style={[typography.body, { color: t.muted }]}>{`of ${twig.expected} came`}</Text>
        </View>
        <SegmentBar segments={segments} height={12} />
        <View style={styles.legend}>
          {segments.map((segment) => (
            <View key={segment.key} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: segment.colour }]} />
              <Text style={[typography.caption, { color: t.muted }]}>{segment.label}</Text>
              <Text style={[typography.caption, { color: t.text, fontWeight: "800" }]}>{segment.value}</Text>
            </View>
          ))}
        </View>
      </View>
      {everyoneCame(twig) ? (
        <NobodyAway expected={twig.expected} />
      ) : (
        twig.groups.map((group) => (
          <NameGroup
            key={group.key}
            group={group}
            startOpen={group.key !== CLOSED_GROUP}
            columns={columns}
            onOpen={onOpen}
          />
        ))
      )}
    </View>
  );
}

function EarlierTwig({
  twig,
  expanded,
  columns,
  onToggle,
  onOpen,
}: {
  twig: Twig;
  expanded: boolean;
  columns: number;
  onToggle: () => void;
  onOpen?: OpenPerson;
}) {
  const t = useAppTheme();
  return (
    <View style={[styles.earlier, { borderTopColor: t.separator }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${twig.title}: ${spokenCounts(twig)}`}
        {...spokenState({ expanded })}
        onPress={onToggle}
        style={({ pressed }) => [styles.earlierHeader, pressed && styles.pressed]}
      >
        <View style={styles.earlierName}>
          <Text style={[typography.body, { color: t.text, fontWeight: "700" }]} numberOfLines={1}>
            {twig.name}
          </Text>
          <Text style={[typography.caption, { color: t.muted }]}>{twig.date}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <SegmentBar segments={twig.segments ?? []} height={8} />
        </View>
        <Text style={[typography.caption, styles.earlierCount, { color: t.text }]}>
          {`${twig.came} of ${twig.expected}`}
        </Text>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={t.faint} />
      </Pressable>
      {expanded && everyoneCame(twig) ? <NobodyAway expected={twig.expected} /> : null}
      {expanded
        ? twig.groups.map((group) => (
            <NameGroup key={group.key} group={group} startOpen columns={columns} onOpen={onOpen} />
          ))
        : null}
    </View>
  );
}

export function TwigRoll({
  block,
  width,
  onInfo,
  onOpen,
}: {
  block: Block;
  width: number;
  onInfo: (info: { title: string; body: string }) => void;
  onOpen?: OpenPerson;
}) {
  const [open, setOpen] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [latest, ...earlier] = block.twigs;
  if (!latest) return null;
  const { info } = block;
  const columns = columnsFor(width);
  return (
    <View style={{ gap: spacing.md }}>
      <LatestTwig twig={latest} columns={columns} onInfo={info ? () => onInfo(info) : undefined} onOpen={onOpen} />
      {earlier.length > 0 ? (
        <Panel title="Earlier TWIGs" icon={block.icon}>
          <View>
            {(all ? earlier : earlier.slice(0, EARLIER_SHOWN)).map((twig) => (
              <EarlierTwig
                key={twig.key}
                twig={twig}
                expanded={open.includes(twig.key)}
                columns={columns}
                onToggle={() => setOpen((keys) => togglePicked(keys, twig.key))}
                onOpen={onOpen}
              />
            ))}
          </View>
          {earlier.length > EARLIER_SHOWN ? (
            <ShowAll all={all} count={earlier.length} onToggle={() => setAll((value) => !value)} />
          ) : null}
        </Panel>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  info: { width: 44, height: 44, margin: -12, alignItems: "center", justifyContent: "center" },
  count: { flexDirection: "row", alignItems: "baseline", gap: spacing.xs },
  came: { fontSize: 40, lineHeight: 46 },
  bar: { flexDirection: "row", gap: 2, borderRadius: radius.full, overflow: "hidden" },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md, rowGap: spacing.xs },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  groupHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
  names: { flexDirection: "row", flexWrap: "wrap" },
  more: { minHeight: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  earlier: { borderTopWidth: StyleSheet.hairlineWidth },
  earlierHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 56 },
  earlierName: { width: 112 },
  earlierCount: { fontWeight: "800", minWidth: 52, textAlign: "right" },
  pressed: { opacity: 0.7 },
});
