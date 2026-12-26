import Ionicons from "@expo/vector-icons/Ionicons";
import { type ReactNode, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  type FollowRow,
  type PeopleRow,
  type PeopleSortKey,
  type WeeklyBlock,
} from "../../../shared/weeklyInsightsView";
import { togglePicked } from "../../../shared/churches";
import { keyed } from "@/lib/listKeys";
import { CategoryPill, Panel, PersonRow, SectionLabel } from "@/components/attendance/InsightsRows";
import { TwigRoll } from "@/components/attendance/TwigRoll";
import { spokenState } from "@/components/ui/spokenState";
import { Avatar, Btn, ScrollCap, SearchField } from "@/components/ui";
import { radius, spacing, typography, useAppTheme } from "@/theme";

type Block<T extends WeeklyBlock["type"]> = Extract<WeeklyBlock, { type: T }>;

const PAGE = 40;

const LIST_HEIGHT = 380;

const SORT_DIRECTION: Record<PeopleSortKey, 1 | -1> = { pct: -1, name: 1, last: -1 };

function PeopleList({ block, onOpen }: { block: Block<"people">; onOpen?: (key: string, subgroup?: string) => void }) {
  const t = useAppTheme();
  const [search, setSearch] = useState("");
  const [chips, setChips] = useState<string[]>([]);
  const [sort, setSort] = useState<PeopleSortKey>(block.sorts[0]?.key ?? "pct");
  const [limit, setLimit] = useState(PAGE);
  const [all, setAll] = useState(false);

  const rank = useMemo(() => new Map(block.filters.map((f, i) => [f.key, i])), [block.filters]);
  const sections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = block.rows.filter(
      (r) =>
        (!q || r.name.toLowerCase().includes(q)) &&
        (chips.length === 0 || chips.some((chip) => r.tags.includes(chip)))
    );
    const value = (r: PeopleRow) => (sort === "name" ? r.name.toLowerCase() : sort === "pct" ? r.pct : r.last);
    const compare = (a: PeopleRow, b: PeopleRow) => {
      const byCategory = (rank.get(a.tags[0]) ?? 99) - (rank.get(b.tags[0]) ?? 99);
      if (byCategory) return byCategory;
      const va = value(a);
      const vb = value(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * SORT_DIRECTION[sort] || a.name.localeCompare(b.name);
    };
    return block.sections
      .map((s) => ({ ...s, rows: rows.filter((r) => r.section === s.key).sort(compare) }))
      .filter((s) => s.rows.length > 0);
  }, [block, search, chips, sort, rank]);

  const total = sections.reduce((n, s) => n + s.rows.length, 0);
  const max = all ? total : limit;
  const before = sections.map((_, i) => sections.slice(0, i).reduce((n, s) => n + s.rows.length, 0));
  const toggle = (key: string) => {
    setChips((current) => togglePicked(current, key));
    setLimit(PAGE);
  };
  const searchFor = (text: string) => {
    setSearch(text);
    setLimit(PAGE);
  };

  return (
    <Panel
      title={block.title}
      icon="people-outline"
      trailing={<Text style={[typography.caption, { color: t.muted }]}>{total}</Text>}
    >
      {block.subtitle ? <Text style={[typography.caption, { color: t.muted }]}>{block.subtitle}</Text> : null}
      <SearchField value={search} onChangeText={searchFor} placeholder="Search by name" />
      <View style={styles.chipRow}>
        {block.filters.map((f) => {
          const on = chips.includes(f.key);
          const colour = f.colour ?? t.warning;
          return (
            <Pressable
              key={f.key}
              accessibilityRole="button"
              {...spokenState({ pressed: on })}
              onPress={() => toggle(f.key)}
              style={[styles.chip, { borderColor: on ? colour : t.separator, backgroundColor: on ? `${colour}22` : t.card }]}
            >
              <View style={[styles.dot, { backgroundColor: colour }]} />
              <Text style={[typography.caption, { color: t.text, fontWeight: on ? "800" : "600" }]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.sortRow}>
        <Text style={[typography.caption, { color: t.muted }]}>Sort</Text>
        {block.sorts.map((s) => (
          <Pressable
            key={s.key}
            accessibilityRole="button"
            {...spokenState({ pressed: sort === s.key })}
            onPress={() => setSort(s.key)}
            style={[styles.sortChip, { backgroundColor: sort === s.key ? t.primarySoft : "transparent" }]}
          >
            <Text style={[typography.caption, { color: sort === s.key ? t.primary : t.muted, fontWeight: "700" }]}>
              {s.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {total === 0 ? (
        <Text style={[typography.caption, { color: t.muted, paddingVertical: spacing.md }]}>
          {block.rows.length === 0 ? block.emptyText : "Nobody matches."}
        </Text>
      ) : (
        <ScrollCap
          maxHeight={LIST_HEIGHT}
          count={total}
          onEndReached={() => setLimit((n) => (n < total ? n + PAGE : n))}
          onExpandedChange={setAll}
        >
          {sections.map((section, i) => {
            if (before[i] >= max) return null;
            const rows = section.rows.slice(0, max - before[i]);
            return (
              <View key={section.key}>
                <SectionLabel title={section.label} count={section.rows.length} />
                {rows.map((r) => (
                  <PersonRow
                    key={r.key}
                    name={r.name}
                    photo={r.photo}
                    pill={r.category}
                    badge={r.badge}
                    dimmed={r.dimmed}
                    lines={[r.secondary]}
                    trailing={r.primary}
                    warning={r.warning}
                    onPress={() => onOpen?.(r.key, r.subgroup)}
                  />
                ))}
              </View>
            );
          })}
        </ScrollCap>
      )}
    </Panel>
  );
}

function FollowUpGroups({
  block,
  onOpen,
}: {
  block: Block<"followUpGroups">;
  onOpen?: (key: string, subgroup?: string) => void;
}) {
  const t = useAppTheme();
  const total = block.groups.reduce((n, g) => n + g.people.length, 0);
  return (
      <Panel
        title={block.title}
        icon={block.icon}
        trailing={<Text style={[typography.caption, { color: t.muted }]}>{total}</Text>}
      >
        {total === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="checkmark-circle-outline" size={22} color={t.success} />
            <Text style={[typography.caption, { color: t.muted }]}>{block.emptyText}</Text>
          </View>
        ) : (
          <ScrollCap maxHeight={LIST_HEIGHT} count={total}>
            {block.groups.map((group) => (
              <View key={group.key}>
                <SectionLabel title={group.title} count={group.people.length} />
                {group.people.map((p: FollowRow) => (
                  <PersonRow
                    key={p.key}
                    name={p.name}
                    photo={p.photo}
                    pill={p.category}
                    lines={[p.reason, p.secondary]}
                    onPress={() => onOpen?.(p.key, p.subgroup)}
                  />
                ))}
              </View>
            ))}
          </ScrollCap>
        )}
      </Panel>
  );
}

export function renderWeeklyBlock(
  block: WeeklyBlock,
  key: string,
  ctx: {
    onOpenPerson?: (personKey: string, subgroup?: string) => void;
    onEditMember?: (memberId: string) => void;
    onOpenLink?: (link: string) => void;
    onInfo: (info: { title: string; body: string }) => void;
    width: number;
    colours: ReturnType<typeof useAppTheme>;
  }
): ReactNode {
  const t = ctx.colours;
  switch (block.type) {
    case "people":
      return <PeopleList key={key} block={block} onOpen={ctx.onOpenPerson} />;
    case "followUpGroups":
      return <FollowUpGroups key={key} block={block} onOpen={ctx.onOpenPerson} />;
    case "twigAbsences":
      return <TwigRoll key={key} block={block} width={ctx.width} onInfo={ctx.onInfo} onOpen={ctx.onOpenPerson} />;
    case "memberHeader":
      return (
        <View key={key} style={[styles.panel, styles.header, { backgroundColor: t.card }, t.surfaceEdge]}>
          <Avatar photo={block.photo ?? null} name={block.name} size={72} />
          <Text style={[typography.title, { color: t.text, textAlign: "center" }]}>{block.name}</Text>
          {block.lines.length ? (
            <Text style={[typography.body, { color: t.muted, textAlign: "center" }]}>{block.lines.join(", ")}</Text>
          ) : null}
          {block.category ? (
            <View style={{ alignSelf: "center" }}>
              <CategoryPill pill={block.category} />
            </View>
          ) : null}
          {block.reason ? (
            <Text style={[typography.caption, { color: t.text, textAlign: "center" }]}>{block.reason}</Text>
          ) : null}
          {block.memberId && ctx.onEditMember ? (
            <Btn title="Edit member" icon="create-outline" variant="ghost" onPress={() => ctx.onEditMember?.(block.memberId!)} />
          ) : null}
        </View>
      );
    case "keyValues":
      return (
        <Panel key={key} title={block.title} icon="id-card-outline">
          {block.rows.map((row) => {
            const link = row.link;
            return link && ctx.onOpenLink ? (
              <Pressable
                key={row.label}
                accessibilityRole="link"
                accessibilityLabel={`${row.label}: ${row.value}. Open`}
                onPress={() => ctx.onOpenLink?.(link)}
                style={({ pressed }) => [styles.kv, { borderTopColor: t.separator }, pressed && { opacity: 0.6 }]}
              >
                <Text style={[typography.caption, { color: t.muted, width: 120 }]}>{row.label}</Text>
                <Text style={[typography.body, { color: t.primary, flex: 1, fontWeight: "600" }]}>{row.value}</Text>
                <Ionicons name="chevron-forward" size={16} color={t.primary} />
              </Pressable>
            ) : (
              <View key={row.label} style={[styles.kv, { borderTopColor: t.separator }]}>
                <Text style={[typography.caption, { color: t.muted, width: 120 }]}>{row.label}</Text>
                <Text style={[typography.body, { color: t.text, flex: 1 }]} selectable>
                  {row.value}
                </Text>
              </View>
            );
          })}
        </Panel>
      );
    case "termHistory":
      return (
        <Panel key={key} title={block.title} icon="calendar-outline">
          {block.rows.map((row) => (
            <View key={row.key} style={[styles.kv, { borderTopColor: t.separator }]}>
              <Text style={[typography.headline, { color: t.text, width: 90 }]}>{row.label}</Text>
              <Text style={[typography.body, { color: t.text, flex: 1 }]}>{row.primary}</Text>
              <CategoryPill pill={row.category} />
            </View>
          ))}
        </Panel>
      );
    case "weekGrid":
      return (
        <Panel key={key} title={block.title} icon="grid-outline">
          {block.subtitle ? <Text style={[typography.caption, { color: t.muted }]}>{block.subtitle}</Text> : null}
          <View style={styles.grid}>
            {keyed(block.weeks, (w) => w.label).map(({ item: w, key: weekKey }) => (
              <View
                key={weekKey}
                accessibilityLabel={`${w.label}: ${w.came ? "came" : "missed"}`}
                style={[
                  styles.week,
                  { borderColor: w.came ? t.success : t.separator, backgroundColor: w.came ? t.success : "transparent" },
                ]}
              >
                <Text style={[typography.caption, { color: w.came ? t.card : t.muted, fontWeight: "800" }]}>{w.label}</Text>
              </View>
            ))}
          </View>
        </Panel>
      );
    case "eventList":
      return (
        <Panel key={key} title={block.title} icon="list-outline">
          {block.rows.length === 0 ? (
            <Text style={[typography.caption, { color: t.muted }]}>{block.emptyText}</Text>
          ) : (
            <ScrollCap maxHeight={LIST_HEIGHT} count={block.rows.length}>
              {keyed(block.rows, (row) => `${row.title}|${row.subtitle}`).map(({ item: row, key: rowKey }) => (
                <View key={rowKey} style={[styles.kv, { borderTopColor: t.separator }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[typography.body, { color: t.text }]} numberOfLines={1}>
                      {row.title}
                    </Text>
                    <Text style={[typography.caption, { color: t.muted }]}>{row.subtitle}</Text>
                  </View>
                  {row.tag ? <CategoryPill pill={{ label: row.tag, colour: t.success }} /> : null}
                </View>
              ))}
            </ScrollCap>
          )}
        </Panel>
      );
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  header: { alignItems: "center", gap: spacing.sm },
  dot: { width: 7, height: 7, borderRadius: 4 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  sortRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs, flexWrap: "wrap" },
  sortChip: { minHeight: 44, justifyContent: "center", paddingHorizontal: 10, borderRadius: radius.full },
  empty: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md },
  kv: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  week: {
    minWidth: 44,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    alignItems: "center",
  },
});
