import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import {
  CAMPUS_FIELD_KEY,
  LEGACY_NOTES_FIELD_KEY,
  metadataFieldAllowsCustomOptions,
  OTHER_INFO_FIELD_KEY,
  partitionSelectOptions,
  ROLE_FIELD_KEY,
} from "../../../shared/attendanceMemberMeta";
import { subgroupColour, subgroupLabel } from "../../../shared/rollcall";
import { typedMatches } from "../../../shared/typedConfirm";
import { toggleInSet } from "../../../shared/churches";
import { CampusMark } from "@/components/CampusMark";
import { ReorderableList } from "@/components/ReorderableList";
import { SubgroupScopePicker } from "@/components/attendance/SubgroupScopePicker";
import {
  Btn,
  Card,
  errorMessage,
  Field,
  LoadingState,
  Muted,
  Select,
  Sheet,
  Txt,
} from "@/components/ui";
import { clashNote, nextOptionId } from "@/components/ui/keepEdits";
import { spokenState } from "@/components/ui/spokenState";
import { useDraftOver } from "@/components/ui/useDraftOver";
import { useRestartHold } from "@/hooks/useRestartHold";
import { spacing, typography, useAppTheme } from "@/theme";

type FieldDraft = {
  id?: Id<"attendanceMetadata">;
  draftKey?: string;
  key: string;
  type: "select" | "input";
  values?: Record<string, string>;
  subgroup?: string;
  lockedValues?: string[];
};

const LOCKED_FIELD_KEYS = new Set(["Year", "Gender", "Campus", "Role"]);
const GLOBAL_ONLY_FIELD_KEYS = new Set([
  "Year",
  "Gender",
  "Campus",
  "Role",
  LEGACY_NOTES_FIELD_KEY,
  OTHER_INFO_FIELD_KEY,
]);

const typeLabel = (type: FieldDraft["type"]) =>
  type === "select" ? "Select" : "Text input";

const rowKey = (field: FieldDraft) => field.id ?? field.draftKey ?? field.key;

const normalizeField = ({ id, draftKey, key, type, values, subgroup, lockedValues }: FieldDraft) => ({
  id,
  draftKey,
  key: key.trim(),
  type,
  values: type === "select" ? (values ?? {}) : {},
  subgroup,
  lockedValues: lockedValues ?? [],
});

const sameField = (a: FieldDraft, b: FieldDraft) =>
  JSON.stringify(normalizeField(a)) === JSON.stringify(normalizeField(b));

const fieldsEqual = (a: FieldDraft[], b: FieldDraft[]) =>
  a.length === b.length && a.every((field, i) => sameField(field, b[i]));

const addSelectOption = (values: Record<string, string> = {}) => ({ ...values, [nextOptionId(values)]: "" });

const renderSelectOptionEditor = (
  editField: (change: (field: FieldDraft) => FieldDraft) => void,
  valueId: string,
  label: string,
  locked: boolean
) => (
  <View key={valueId} style={{ gap: 4 }}>
    <Field
      label={locked ? label || `Option ${valueId}` : `Option ${valueId}`}
      value={label}
      disabled={locked}
      onChangeText={(v) => editField((x) => ({ ...x, values: { ...x.values, [valueId]: v } }))}
    />
    {!locked ? (
      <Btn
        title="Remove option"
        variant="ghost"
        onPress={() =>
          editField((x) => {
            const next = { ...x.values };
            delete next[valueId];
            return { ...x, values: next };
          })
        }
      />
    ) : null}
  </View>
);

export type SaveControls = {
  dirty: boolean;
  saving: boolean;
  save: () => void;
  revert: () => void;
  error?: string | null;
  /** What someone else changed too, for beside the Save button. */
  clash?: string | null;
};

export function MetadataTab({
  subgroups,
  defaultSubgroup,
  onSaveStateChange,
  readOnly = false,
}: {
  subgroups: string[];
  defaultSubgroup?: string | null;
  onSaveStateChange?: (controls: SaveControls) => void;
  readOnly?: boolean;
}) {
  const t = useAppTheme();
  const metadata = useQuery(api.attendanceMetadata.list, {});
  const ensureDefaults = useMutation(api.attendanceMetadata.ensureDefaults);
  const saveMetadata = useMutation(api.attendanceMetadata.saveAll);

  const savedFields = useMemo(
    () =>
      (metadata ?? []).map(
        (f): FieldDraft => ({
          id: f._id,
          key: f.key,
          type: f.type,
          values: f.values,
          subgroup: f.subgroup,
          lockedValues: f.lockedValues,
        })
      ),
    [metadata]
  );
  const {
    draft: metaDrafts,
    setDraft: setMetaDrafts,
    discard: discardMetaDrafts,
    clashing,
  } = useDraftOver(savedFields, sameField);
  const [metaDeletes, setMetaDeletes] = useState<Id<"attendanceMetadata">[]>([]);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const [scopeKey, setScopeKey] = useState<string | null>(null);
  const [deleteKey, setDeleteKey] = useState<string | null>(null);
  const [deleteText, setDeleteText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void ensureDefaults({}).catch(() => {});
  }, [ensureDefaults]);

  const toggleExpanded = (key: string) => {
    setExpandedKeys((prev) => toggleInSet(prev, key));
  };

  // By key and not place in the list, which moves when someone else adds or removes a field.
  const editField = (key: string | null, change: (field: FieldDraft) => FieldDraft) =>
    setMetaDrafts((prev) => prev.map((field) => (rowKey(field) === key ? change(field) : field)));
  const scoping = metaDrafts.find((field) => rowKey(field) === scopeKey);
  const deleting = metaDrafts.find((field) => rowKey(field) === deleteKey);

  const clash = clashNote(clashing.map((field) => field.key.trim() || "a field"));
  const metadataChanged =
    metaDeletes.length > 0 || !fieldsEqual(metaDrafts, savedFields);
  useRestartHold(metadataChanged);

  const saveMetaNow = async () => {
    setSaving(true);
    setError(null);
    const nextFields = metaDrafts.map((field, order) => {
      const persisted = { ...field, order };
      delete persisted.draftKey;
      return persisted;
    });
    try {
      await saveMetadata({ fields: nextFields, deleteIds: metaDeletes });
      discardMetaDrafts();
      setMetaDeletes([]);
      setExpandedKeys(new Set());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const revertMeta = () => {
    discardMetaDrafts();
    setMetaDeletes([]);
    setExpandedKeys(new Set());
    setError(null);
  };

  useEffect(() => {
    onSaveStateChange?.({
      dirty: metadataChanged,
      saving,
      save: () => void saveMetaNow(),
      revert: revertMeta,
      error,
      clash,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reports when the draft changes; the parent's callback and the save and revert closures are not watched
  }, [metadataChanged, saving, metaDrafts, metaDeletes, savedFields, error, clash]);

  if (metadata === undefined) return <LoadingState />;

  return (
    <>
      <ReorderableList
        items={metaDrafts}
        keyExtractor={(field) => rowKey(field)}
        reorderEnabled={!saving && !readOnly}
        onReorder={setMetaDrafts}
        renderItem={(field, _, { dragHandle, dragging }) => {
          const fieldLocked = readOnly || LOCKED_FIELD_KEYS.has(field.key);
          const key = rowKey(field);
          const expanded = expandedKeys.has(key);

          return (
            <Card
              style={[
                {
                  marginBottom: 0,
                  borderWidth: field.subgroup ? 2 : StyleSheet.hairlineWidth,
                  borderColor: field.subgroup ? subgroupColour(field.subgroup) : t.separator,
                },
                dragging && { shadowOpacity: 0.2, elevation: 4 },
              ]}
            >
              <View style={styles.fieldHeader}>
                {readOnly ? null : dragHandle}
                <Pressable
                  accessibilityRole="button"
                  {...spokenState({ expanded })}
                  accessibilityLabel={`${field.key || "New field"}, ${typeLabel(field.type)}, ${
                    field.subgroup ? subgroupLabel(field.subgroup) : "all groups"
                  }`}
                  onPress={() => toggleExpanded(key)}
                  style={({ pressed }) => [
                    styles.fieldHeaderMain,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[typography.headline, { color: t.text }]}>
                      {field.key.trim() || "New field"}
                    </Text>
                    <View style={styles.fieldMeta}>
                      <Ionicons
                        name={field.type === "select" ? "list-outline" : "text-outline"}
                        size={16}
                        color={t.muted}
                      />
                      {field.subgroup ? (
                        <CampusMark campus={field.subgroup} circleDiameter={20} />
                      ) : (
                        <View style={[styles.allChip, { backgroundColor: t.ghost }]}>
                          <Text style={[styles.allChipText, { color: t.ghostText }]}>All</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  <Ionicons
                    name={expanded ? "chevron-up" : "chevron-down"}
                    size={20}
                    color={t.muted}
                  />
                </Pressable>
              </View>

              {expanded ? (
                <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
                  <Field
                    label="Field name"
                    value={field.key}
                    disabled={fieldLocked}
                    onChangeText={(name) => editField(key, (x) => ({ ...x, key: name }))}
                  />
                  <Select
                    label="Type"
                    value={field.type}
                    disabled={fieldLocked}
                    options={[
                      { label: "Select", value: "select" },
                      { label: "Text input", value: "input" },
                    ]}
                    onSelect={(type) =>
                      editField(key, (x) => ({
                        ...x,
                        type: type as "select" | "input",
                        values: type === "select" ? (x.values ?? { "1": "" }) : undefined,
                      }))
                    }
                  />
                  <Btn
                    title={
                      field.subgroup
                        ? `Group: ${subgroupLabel(field.subgroup)}`
                        : "Group: all groups"
                    }
                    variant="ghost"
                    disabled={readOnly || GLOBAL_ONLY_FIELD_KEYS.has(field.key)}
                    onPress={() => setScopeKey(key)}
                  />
                  {field.type === "select"
                    ? (() => {
                        const { locked, custom } = partitionSelectOptions(
                          field.values,
                          field.lockedValues
                        );
                        const showSections =
                          field.key === CAMPUS_FIELD_KEY ||
                          field.key === ROLE_FIELD_KEY;
                        return (
                          <>
                            {field.key === ROLE_FIELD_KEY ? (
                              <View style={{ marginTop: spacing.xs }}>
                                <Muted>Only Visitor and Alumni can be set by hand.</Muted>
                              </View>
                            ) : null}
                            {showSections && locked.length > 0 ? (
                              <View style={{ marginTop: spacing.xs }}>
                                <Muted>
                                  {field.key === ROLE_FIELD_KEY ? "Built in" : "From org structure"}
                                </Muted>
                              </View>
                            ) : null}
                            {locked.map(({ id, label }) =>
                              renderSelectOptionEditor((change) => editField(key, change), id, label, true)
                            )}
                            {showSections && custom.length > 0 ? (
                              <View style={{ marginTop: spacing.sm }}>
                                <Muted>Additional options</Muted>
                              </View>
                            ) : null}
                            {custom.map(({ id, label }) =>
                              renderSelectOptionEditor((change) => editField(key, change), id, label, readOnly)
                            )}
                          </>
                        );
                      })()
                    : null}
                  {!readOnly &&
                  field.type === "select" &&
                  metadataFieldAllowsCustomOptions(field.key, fieldLocked) ? (
                    <Btn
                      title="Add option"
                      variant="ghost"
                      onPress={() => editField(key, (x) => ({ ...x, values: addSelectOption(x.values) }))}
                    />
                  ) : null}
                  {readOnly ? null : field.draftKey ? (
                    <Btn
                      title="Remove field"
                      variant="ghost"
                      onPress={() => setMetaDrafts((prev) => prev.filter((other) => rowKey(other) !== key))}
                    />
                  ) : field.id && !fieldLocked ? (
                    <Btn
                      title="Delete field"
                      variant="danger"
                      onPress={() => {
                        setDeleteKey(key);
                        setDeleteText("");
                      }}
                    />
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        }}
      />

      {readOnly ? null : (
        <Btn
          title="Add field"
          variant="ghost"
          onPress={() => {
            const draftKey = `new-${Date.now()}-${Math.random().toString(36).slice(2)}`;
            setMetaDrafts((prev) => [
              ...prev,
              { draftKey, key: "", type: "input", subgroup: defaultSubgroup ?? undefined },
            ]);
            setExpandedKeys((prev) => new Set(prev).add(draftKey));
          }}
        />
      )}

      {error ? (
        <Txt style={[typography.caption, { color: t.danger, marginTop: spacing.sm }]}>
          {error}
        </Txt>
      ) : null}
      <Sheet
        visible={scoping !== undefined}
        onClose={() => setScopeKey(null)}
        title="Metadata group"
      >
        <SubgroupScopePicker
          subgroups={subgroups}
          isSelected={(subgroup) => scoping?.subgroup === subgroup}
          allOption={{
            selected: !scoping?.subgroup,
            onSelect: () => {
              editField(scopeKey, (x) => ({ ...x, subgroup: undefined }));
              setScopeKey(null);
            },
          }}
          onToggle={(subgroup) => {
            editField(scopeKey, (x) => ({ ...x, subgroup }));
            setScopeKey(null);
          }}
        />
      </Sheet>
      <Sheet
        visible={deleting !== undefined}
        onClose={() => setDeleteKey(null)}
        title="Delete metadata"
        footer={
          <Btn
            title="Delete metadata"
            variant="danger"
            disabled={!deleting || !typedMatches(deleteText, deleting.key)}
            onPress={() => {
              const id = deleting?.id;
              if (id) setMetaDeletes((d) => [...d, id]);
              setMetaDrafts((prev) => prev.filter((field) => rowKey(field) !== deleteKey));
              setDeleteKey(null);
            }}
          />
        }
      >
        <Muted>
          This deletes this metadata field and removes its saved value from every member
          that has it. Type{" "}
          <Text style={{ fontWeight: "800" }}>
            {deleting?.key.trim()}
          </Text>{" "}
          to confirm.
        </Muted>
        <Field
          label="Metadata name"
          value={deleteText}
          onChangeText={setDeleteText}
          placeholder={deleting?.key}
        />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  fieldHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  fieldHeaderMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  fieldMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: 2,
  },
  allChip: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  allChipText: { fontSize: 11, fontWeight: "700" },
});
