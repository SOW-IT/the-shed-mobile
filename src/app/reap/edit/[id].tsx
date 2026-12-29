import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import * as DocumentPicker from "expo-document-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  emptyStudyBlock,
  emptyStudyPart,
  partName,
  STUDY_BLOCK_LABELS,
  STUDY_LIMITS,
  type StudyBlock,
  type StudyBlockType,
  type StudyFile,
  type StudyPart,
} from "@shared/studies";
import { PassagePicker } from "@/components/devotionals/PassagePicker";
import { StudyPartView } from "@/components/studies/StudyPartView";
import {
  Btn,
  Card,
  DiscardDialog,
  EmptyState,
  ErrorBanner,
  errorMessage,
  Field,
  FooterAction,
  LoadingState,
  Muted,
  MultiSelect,
  OptionRow,
  OptionSheet,
  Screen,
  SectionTitle,
  Segmented,
  Txt,
} from "@/components/ui";
import { useRestartHold } from "@/hooks/useRestartHold";
import { backOr } from "@/lib/goBack";
import { newId } from "@/lib/newId";
import { withRestartHeld } from "@/lib/restartHold";
import { getLocalFileSizeBytes, uploadLocalFileToUrl } from "@/lib/uploadLocalFile";
import { spacing, typography, useAppTheme } from "@/theme";

type Study = NonNullable<FunctionReturnType<typeof api.studies.get>>;
type Draft = { title: string; summary: string; tagIds: Id<"studyTags">[]; parts: StudyPart[] };

const ADDABLE: StudyBlockType[] = ["passage", "question", "text", "heading"];

const swapped = <T,>(list: readonly T[], index: number, by: number): T[] => {
  const next = [...list];
  [next[index], next[index + by]] = [next[index + by], next[index]];
  return next;
};

const IconBtn = ({ name, label, onPress, disabled }: { name: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) => {
  const t = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.icon, { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 }]}
    >
      <Ionicons name={name} size={18} color={t.text} />
    </Pressable>
  );
};

const Mover = ({ label, index, count, onMove, onRemove }: { label: string; index: number; count: number; onMove: (by: number) => void; onRemove: () => void }) => {
  const t = useAppTheme();
  return (
    <View style={styles.mover}>
      <Text style={[typography.label, { color: t.muted, flex: 1 }]}>{label}</Text>
      <IconBtn name="arrow-up" label={`Move ${label} up`} disabled={index === 0} onPress={() => onMove(-1)} />
      <IconBtn name="arrow-down" label={`Move ${label} down`} disabled={index === count - 1} onPress={() => onMove(1)} />
      <IconBtn name="trash-outline" label={`Remove ${label}`} onPress={onRemove} />
    </View>
  );
};

const BlockFields = ({ block, onChange }: { block: StudyBlock; onChange: (block: StudyBlock) => void }) =>
  block.type === "passage" ? (
    <PassagePicker passage={block.reference} onChange={(reference) => onChange({ ...block, reference })} editable invalid={false} />
  ) : (
    <Field
      accessibilityLabel={STUDY_BLOCK_LABELS[block.type]}
      value={block.text}
      autoCapitalize="sentences"
      autoCorrect
      multiline={block.type !== "heading"}
      maxLength={STUDY_LIMITS[block.type]}
      onChangeText={(text) => onChange({ ...block, text })}
      testID={`study-${block.type}`}
    />
  );

const PartEditor = ({
  part,
  onChange,
  onAttach,
  attaching,
}: {
  part: StudyPart;
  onChange: (part: StudyPart) => void;
  onAttach: () => void;
  attaching: boolean;
}) => {
  const [adding, setAdding] = useState(false);
  const setBlocks = (blocks: StudyBlock[]) => onChange({ ...part, blocks });
  return (
    <View style={styles.part}>
      <Field
        label="Part title (optional)"
        value={part.title}
        autoCapitalize="sentences"
        maxLength={STUDY_LIMITS.title}
        onChangeText={(title) => onChange({ ...part, title })}
        testID="study-part-title"
      />
      {part.blocks.map((block, index) => (
        <Card key={block.id}>
          <Mover
            label={`${index + 1}. ${STUDY_BLOCK_LABELS[block.type]}`}
            index={index}
            count={part.blocks.length}
            onMove={(by) => setBlocks(swapped(part.blocks, index, by))}
            onRemove={() => setBlocks(part.blocks.filter((other) => other.id !== block.id))}
          />
          <BlockFields block={block} onChange={(next) => setBlocks(part.blocks.map((other) => (other.id === block.id ? next : other)))} />
        </Card>
      ))}
      {part.files.map((file, index) => (
        <Card key={file.storageId}>
          <Mover
            label={file.name}
            index={index}
            count={part.files.length}
            onMove={(by) => onChange({ ...part, files: swapped(part.files, index, by) })}
            onRemove={() => onChange({ ...part, files: part.files.filter((other) => other.storageId !== file.storageId) })}
          />
        </Card>
      ))}
      <View style={styles.actions}>
        <Btn title="Add section" icon="add" variant="tonal" onPress={() => setAdding(true)} />
        <Btn
          title="Attach PDF"
          icon="document-attach-outline"
          variant="ghost"
          loading={attaching}
          disabled={part.files.length >= STUDY_LIMITS.files}
          onPress={onAttach}
        />
      </View>
      <OptionSheet visible={adding} title="Add section" onClose={() => setAdding(false)}>
        {ADDABLE.map((type) => (
          <OptionRow
            key={type}
            label={STUDY_BLOCK_LABELS[type]}
            selected={false}
            onPress={() => {
              setBlocks([...part.blocks, emptyStudyBlock(type, newId())]);
              setAdding(false);
            }}
          />
        ))}
      </OptionSheet>
    </View>
  );
};

const Editor = ({ study, tags, onSaved, onLeave }: { study: Study; tags: readonly { _id: Id<"studyTags">; name: string }[]; onSaved: () => void; onLeave: () => void }) => {
  const save = useMutation(api.studies.save);
  const generateUploadUrl = useMutation(api.studies.generateUploadUrl);
  const discardUploads = useMutation(api.studies.discardUploads);
  const [draft, setDraft] = useState<Draft>({ title: study.title, summary: study.summary, tagIds: study.tagIds, parts: study.parts });
  const [baseRevision] = useState(study.revision);
  const uploaded = useRef<StudyFile[]>([]);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState("edit");
  const [saving, setSaving] = useState(false);
  const [attachingTo, setAttachingTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  useRestartHold(dirty);

  const change = (patch: (draft: Draft) => Partial<Draft>) => {
    setDraft((before) => ({ ...before, ...patch(before) }));
    setDirty(true);
  };
  const changePart = (partId: string, next: (part: StudyPart) => StudyPart) =>
    change(({ parts }) => ({ parts: parts.map((part) => (part.id === partId ? next(part) : part)) }));

  const attach = async (partId: string) => {
    setError(null);
    try {
      const result = await withRestartHeld(() => DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true }));
      if (result.canceled) return;
      setAttachingTo(partId);
      const [picked] = result.assets;
      if ((await getLocalFileSizeBytes(picked.uri)) > STUDY_LIMITS.fileBytes) {
        setError(`A PDF can be at most ${STUDY_LIMITS.fileBytes / (1024 * 1024)} MB.`);
        return;
      }
      const storageId = await uploadLocalFileToUrl(await generateUploadUrl({}), { uri: picked.uri, mimeType: "application/pdf" });
      const file = { storageId, name: picked.name.slice(0, STUDY_LIMITS.fileName) };
      uploaded.current.push(file);
      changePart(partId, (part) => ({ ...part, files: [...part.files, file] }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setAttachingTo(null);
    }
  };

  const clearUnusedUploads = () => {
    if (uploaded.current.length > 0) void discardUploads({ studyId: study._id, files: uploaded.current }).catch(() => undefined);
  };
  const onSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await save({ studyId: study._id, ...draft, baseRevision });
      clearUnusedUploads();
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };
  const leave = () => (dirty ? setLeaving(true) : onLeave());
  const urls = new Map<string, string | null>(study.fileUrls.map((file) => [file.storageId, file.url]));

  return (
    <Screen
      title="Edit study"
      onBack={leave}
      maxWidth={720}
      footer={
        <FooterAction
          title={saving ? "Saving…" : "Save"}
          onPress={() => void onSave()}
          disabled={saving || !dirty || attachingTo !== null}
          cancel={{ onPress: leave, disabled: saving }}
        />
      }
    >
      <View style={styles.page}>
        {study.status === "published" ? <Muted>This study is published, so every group using it sees your changes as soon as you save.</Muted> : null}
        <Segmented
          segments={[
            { key: "edit", label: "Edit" },
            { key: "preview", label: "Preview" },
          ]}
          active={mode}
          onChange={setMode}
        />
        <ErrorBanner message={error} />
        {mode === "preview" ? (
          <>
            <SectionTitle>{draft.title || "Untitled"}</SectionTitle>
            {draft.summary ? <Txt>{draft.summary}</Txt> : null}
            {draft.parts.map((part, index) => (
              <View key={part.id} style={styles.part}>
                <SectionTitle>{partName(part, index)}</SectionTitle>
                <StudyPartView part={part} urlOf={(storageId) => urls.get(storageId) ?? null} />
              </View>
            ))}
          </>
        ) : (
          <>
            <Field label="Title" value={draft.title} autoCapitalize="sentences" maxLength={STUDY_LIMITS.title} onChangeText={(title) => change(() => ({ title }))} testID="study-title" />
            <Field label="Summary (optional)" value={draft.summary} autoCapitalize="sentences" multiline maxLength={STUDY_LIMITS.summary} onChangeText={(summary) => change(() => ({ summary }))} testID="study-summary" />
            {tags.length > 0 ? (
              <MultiSelect
                label="Tags"
                values={draft.tagIds}
                options={tags.map((tag) => ({ label: tag.name, value: tag._id }))}
                placeholder="None"
                onSelect={(tagIds) => change(() => ({ tagIds: tagIds as Id<"studyTags">[] }))}
              />
            ) : null}
            {draft.parts.map((part, index) => (
              <View key={part.id} style={styles.part}>
                <Mover
                  label={`Part ${index + 1}`}
                  index={index}
                  count={draft.parts.length}
                  onMove={(by) => change(({ parts }) => ({ parts: swapped(parts, index, by) }))}
                  onRemove={() => change(({ parts }) => ({ parts: parts.filter((other) => other.id !== part.id) }))}
                />
                <PartEditor
                  part={part}
                  onChange={(next) => changePart(part.id, () => next)}
                  onAttach={() => void attach(part.id)}
                  attaching={attachingTo === part.id}
                />
              </View>
            ))}
            <Btn title="Add part" icon="add" onPress={() => change(({ parts }) => ({ parts: [...parts, emptyStudyPart(newId())] }))} />
          </>
        )}
      </View>
      <DiscardDialog
        visible={leaving}
        message="You have unsaved changes to this study."
        onDiscard={() => {
          setLeaving(false);
          clearUnusedUploads();
          onLeave();
        }}
        onKeep={() => setLeaving(false)}
      />
    </Screen>
  );
};

export default function EditStudyScreen() {
  const { id, added } = useLocalSearchParams<{ id: string; added?: string }>();
  const router = useRouter();
  const study = useQuery(api.studies.get, { studyId: String(id) });
  const library = useQuery(api.studies.library);
  const back = () => backOr(router, "/reap");
  if (study === undefined || library === undefined) return <LoadingState />;
  if (!study?.canEdit || !library) {
    return (
      <Screen title="Edit study" onBack={back}>
        <EmptyState icon="lock-closed-outline" title="You can't edit this study" message="Only admins and the study team can." />
      </Screen>
    );
  }
  const openStudy = () => router.replace({ pathname: "/reap/study/[id]", params: { id: study._id } });
  return <Editor key={study._id} study={study} tags={library.tags} onSaved={added ? openStudy : back} onLeave={back} />;
}

const styles = StyleSheet.create({
  page: { gap: spacing.md },
  part: { gap: spacing.md },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  mover: { flexDirection: "row", alignItems: "center" },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
