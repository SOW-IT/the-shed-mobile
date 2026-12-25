import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import { isTagColour, tagColourHex } from "../../../shared/attendanceTags";
import { isOrgWideSubgroup, isWeekliesTagName, tagListOf, tagScope, type TagList } from "../../../shared/rollcall";
import { AttendanceTagPill } from "@/components/attendance/AttendanceTagPill";
import type { SaveControls } from "@/components/attendance/MetadataTab";
import { typedMatches } from "../../../shared/typedConfirm";
import { toggleInSet } from "../../../shared/churches";
import { SubgroupScopePicker } from "@/components/attendance/SubgroupScopePicker";
import {
  Btn,
  Card,
  ColourSwatches,
  errorMessage,
  Field,
  IconButton,
  LoadingState,
  Muted,
  Segmented,
  Sheet,
  Txt,
} from "@/components/ui";
import { changedRows, clashNote } from "@/components/ui/keepEdits";
import { spokenState } from "@/components/ui/spokenState";
import { useDraftOver } from "@/components/ui/useDraftOver";
import { useRestartHold } from "@/hooks/useRestartHold";
import { radius, spacing, typography, useAppTheme } from "@/theme";

type TagDraft = {
  id?: Id<"attendanceTags">;
  /** Stands for the id of a tag that isn't saved yet. */
  draftKey?: string;
  name: string;
  colour?: string;
  subgroups?: string[];
  list: TagList;
};

// A tag with no colour, or one no longer in the palette, wears blue.
const tagColourName = (colour: string | undefined) => (isTagColour(colour) ? colour : "blue");

const withList = (draft: TagDraft, list: TagList): TagDraft =>
  list === "weeklies" ? { ...draft, list, subgroups: tagScope(list, draft.subgroups) } : { ...draft, list };

const LISTS: { list: TagList; title: string; hint: string }[] = [
  { list: "weeklies", title: "Weeklies", hint: "Labels for a weekly, like BAM or PPN." },
  { list: "events", title: "Other events", hint: "For every other kind of event." },
];

const normalizeTag = (tag: TagDraft) => ({
  id: tag.id,
  name: tag.name.trim(),
  colour: tag.colour ?? "",
  subgroups: [...(tag.subgroups ?? [])].sort(),
  list: tag.list,
});

const sameTag = (a: TagDraft, b: TagDraft) => JSON.stringify(normalizeTag(a)) === JSON.stringify(normalizeTag(b));

const tagsEqual = (a: TagDraft[], b: TagDraft[]) =>
  a.length === b.length && a.every((tag, i) => sameTag(tag, b[i]));

const rowKey = (tag: TagDraft) => tag.id ?? tag.draftKey ?? "";

export function SettingsTab({
  subgroups,
  onSaveStateChange,
  readOnly = false,
}: {
  subgroups: string[];
  onSaveStateChange?: (controls: SaveControls) => void;
  readOnly?: boolean;
}) {
  const t = useAppTheme();
  const allTags = useQuery(api.attendanceTags.list, {});
  const saveTags = useMutation(api.attendanceTags.saveAll);

  const savedTags = useMemo(
    () =>
      (allTags ?? [])
        .filter((tag) => !isWeekliesTagName(tag.name))
        .map(
          (tag): TagDraft => ({
            id: tag._id,
            name: tag.name,
            colour: tag.colour,
            subgroups: tag.subgroups,
            list: tagListOf(tag),
          })
        ),
    [allTags]
  );
  const {
    draft: tagDrafts,
    setDraft: setTagDrafts,
    discard: discardTagDrafts,
    clashing,
  } = useDraftOver(savedTags, sameTag);
  const [tagDeletes, setTagDeletes] = useState<Id<"attendanceTags">[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteKey, setDeleteKey] = useState<string | null>(null);
  const [deleteText, setDeleteText] = useState("");
  const [colourKey, setColourKey] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggleExpanded = (key: string) =>
    setExpanded((prev) => toggleInSet(prev, key));
  const [activeList, setActiveList] = useState<TagList>("weeklies");

  // By key and not place in the list, which moves when someone else adds or removes a tag.
  const editTag = (key: string | null, change: (tag: TagDraft) => TagDraft) =>
    setTagDrafts((prev) => prev.map((tag) => (rowKey(tag) === key ? change(tag) : tag)));
  const deleting = tagDrafts.find((tag) => rowKey(tag) === deleteKey);
  const colouring = tagDrafts.find((tag) => rowKey(tag) === colourKey);

  const clash = clashNote(clashing.map((tag) => tag.name.trim() || "a tag"));
  const tagsChanged =
    tagDeletes.length > 0 || !tagsEqual(tagDrafts, savedTags);
  useRestartHold(tagsChanged);

  const saveTagsNow = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveTags({ tags: changedRows(tagDrafts, savedTags, sameTag).map((draft) => {
          const tag = withList(draft, draft.list);
          delete tag.draftKey;
          return tag;
        }), deleteIds: tagDeletes });
      discardTagDrafts();
      setTagDeletes([]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const revertTags = () => {
    discardTagDrafts();
    setTagDeletes([]);
    setError(null);
  };

  useEffect(() => {
    onSaveStateChange?.({
      dirty: tagsChanged,
      saving,
      save: () => void saveTagsNow(),
      revert: revertTags,
      error,
      clash,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reports when the draft changes; the parent's callback and the save and revert closures are not watched
  }, [tagsChanged, saving, tagDrafts, tagDeletes, error, clash]);

  if (allTags === undefined) return <LoadingState />;

  const scopeFor = (list: TagList) =>
    list === "weeklies" ? subgroups.filter((subgroup) => !isOrgWideSubgroup(subgroup)) : subgroups;

  const addTag = (list: TagList) =>
    setTagDrafts((prev) => [
      ...prev,
      {
        draftKey: `new-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: "",
        colour: "blue",
        subgroups: [...scopeFor(list)],
        list,
      },
    ]);

  const section = LISTS.find((l) => l.list === activeList) ?? LISTS[0];
  const shown = tagDrafts.filter((tag) => tag.list === section.list);

  return (
    <>
      <Segmented
        segments={LISTS.map((l) => ({ key: l.list, label: l.title }))}
        active={section.list}
        onChange={(key) => setActiveList(key as TagList)}
      />
      <View style={{ marginTop: spacing.md, marginBottom: spacing.md }}>
        <Muted>{section.hint}</Muted>
        <View style={{ height: spacing.sm }} />
        {shown.length === 0 ? (
          <View style={{ marginBottom: spacing.md }}>
            <Muted>{section.list === "weeklies" ? "No weekly tags yet." : "No event tags yet."}</Muted>
          </View>
        ) : null}
        {shown.map((tag) => {
          const key = rowKey(tag);
          const open = !tag.id || expanded.has(key);
          const name = tag.name.trim() || "New tag";
          return (
          <Card
            key={key}
            style={[
              styles.tagCard,
              {
                borderColor: tag.colour ? tagColourHex(tag.colour) : t.separator,
              },
            ]}
          >
            <View style={styles.cardHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={open ? `${name}, hide details` : `${name}, show details`}
                {...spokenState({ expanded: open, disabled: !tag.id })}
                disabled={!tag.id}
                onPress={() => toggleExpanded(key)}
                hitSlop={8}
                style={({ pressed }) => [styles.cardToggle, pressed && { opacity: 0.7 }]}
              >
                <AttendanceTagPill name={name} colour={tag.colour} />
                {tag.id ? (
                  <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={t.ghostText} />
                ) : null}
              </Pressable>
              {readOnly ? null : (
                <IconButton
                  name={tag.id ? "trash-outline" : "close"}
                  size={32}
                  color={tag.id ? t.danger : t.ghostText}
                  bg={tag.id ? t.dangerSoft : t.ghost}
                  accessibilityLabel={tag.id ? "Remove tag" : "Discard tag"}
                  onPress={() => {
                    if (tag.id) {
                      setDeleteKey(key);
                      setDeleteText("");
                    } else {
                      setTagDrafts((prev) => prev.filter((other) => rowKey(other) !== key));
                    }
                  }}
                />
              )}
            </View>

            {open ? (
              <>
                <Field
                  label="Name"
                  value={tag.name}
                  disabled={readOnly}
                  onChangeText={(name) => editTag(key, (x) => ({ ...x, name }))}
                />

                <View style={{ gap: spacing.xs }}>
                  <Muted>Colour</Muted>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Choose colour, currently ${tag.colour ?? "blue"}`}
                    accessibilityState={{ disabled: readOnly }}
                    disabled={readOnly}
                    onPress={() => setColourKey(key)}
                    style={({ pressed }) => [
                      styles.colourPickerButton,
                      { borderColor: t.border, backgroundColor: t.card },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View style={styles.colourPickerValue}>
                      <View
                        style={[
                          styles.colourDot,
                          { backgroundColor: tagColourHex(tag.colour ?? "blue") },
                        ]}
                      />
                      <Text style={[typography.body, { color: t.text, fontWeight: "700" }]}>
                        {tag.colour ?? "blue"}
                      </Text>
                    </View>
                    <Ionicons
                      name={readOnly ? "lock-closed-outline" : "chevron-down"}
                      size={readOnly ? 16 : 18}
                      color={readOnly ? t.faint : t.ghostText}
                    />
                  </Pressable>
                </View>

                {readOnly ? null : (
                  <View style={{ gap: spacing.xs }}>
                    <Muted>Used on</Muted>
                    <Segmented
                      segments={LISTS.map((l) => ({ key: l.list, label: l.title }))}
                      active={tag.list}
                      onChange={(list) => {
                        editTag(key, (x) => withList(x, list as TagList));
                        setActiveList(list as TagList);
                      }}
                    />
                  </View>
                )}

                <View style={{ gap: spacing.xs }}>
                  <Muted>Applies to</Muted>
                  <SubgroupScopePicker
                    disabled={readOnly}
                    subgroups={scopeFor(tag.list)}
                    isSelected={(subgroup) =>
                      tag.subgroups?.length ? tag.subgroups.includes(subgroup) : true
                    }
                    onToggle={(subgroup) =>
                      editTag(key, (x) => {
                        const set = new Set(x.subgroups?.length ? x.subgroups : scopeFor(x.list));
                        if (set.has(subgroup)) set.delete(subgroup);
                        else set.add(subgroup);
                        if (set.size === 0) return x;
                        return { ...x, subgroups: [...set] };
                      })
                    }
                  />
                </View>
              </>
            ) : null}
          </Card>
          );
        })}
        {readOnly ? null : (
          <Btn
            title={section.list === "weeklies" ? "Add weekly tag" : "Add event tag"}
            variant="ghost"
            onPress={() => addTag(section.list)}
          />
        )}
      </View>

      {error ? (
        <Txt style={[typography.caption, { color: t.danger, marginTop: spacing.sm }]}>
          {error}
        </Txt>
      ) : null}
      <Sheet
        visible={deleting !== undefined}
        onClose={() => setDeleteKey(null)}
        title="Delete tag"
        footer={
          <Btn
            title="Delete tag"
            variant="danger"
            disabled={!deleting || !typedMatches(deleteText, deleting.name)}
            onPress={() => {
              const id = deleting?.id;
              if (id) setTagDeletes((d) => [...d, id]);
              setTagDrafts((prev) => prev.filter((tag) => rowKey(tag) !== deleteKey));
              setDeleteKey(null);
            }}
          />
        }
      >
        <Muted>
          This removes the tag from all events that use it. Type{" "}
          <Text style={{ fontWeight: "800" }}>
            {deleting?.name.trim()}
          </Text>{" "}
          to confirm.
        </Muted>
        <Field
          label="Tag name"
          value={deleteText}
          onChangeText={setDeleteText}
          placeholder={deleting?.name}
        />
      </Sheet>
      <Sheet
        visible={colouring !== undefined}
        onClose={() => setColourKey(null)}
        title="Choose tag colour"
      >
        <ColourSwatches
          value={colouring ? tagColourName(colouring.colour) : null}
          onChange={(colour) => {
            if (colour === null) return;
            editTag(colourKey, (x) => ({ ...x, colour }));
            setColourKey(null);
          }}
        />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  tagCard: {
    marginBottom: spacing.sm,
    gap: spacing.sm,
    borderWidth: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  cardToggle: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 32,
  },
  colourPickerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  colourPickerValue: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  colourDot: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
  },
});
