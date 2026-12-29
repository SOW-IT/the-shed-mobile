import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import * as DocumentPicker from "expo-document-picker";
import { useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  emptyStudyBlock,
  emptyStudyPart,
  isEmptyPart,
  partName,
  STUDY_BLOCK_LABELS,
  STUDY_LIMITS,
  type StudyBlock,
  type StudyBlockType,
  type StudyPart,
} from "@shared/studies";
import { PassagePicker } from "@/components/devotionals/PassagePicker";
import { StudyPartView } from "@/components/studies/StudyPartView";
import {
  Btn,
  Card,
  ConfirmDialog,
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
  WarningBanner,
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
  canAttach,
}: {
  part: StudyPart;
  onChange: (part: StudyPart) => void;
  onAttach: () => void;
  attaching: boolean;
  canAttach: boolean;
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
          disabled={!canAttach || part.files.length >= STUDY_LIMITS.files}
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

const Editor = ({ opened, live, onSaved, onLeave }: { opened: Study; live: Study | null; onSaved: () => void; onLeave: () => void }) => {
  const navigation = useNavigation();
  const save = useMutation(api.studies.save);
  const generateUploadUrl = useMutation(api.studies.generateUploadUrl);
  const addUpload = useMutation(api.studies.addUpload);
  const discardUploads = useMutation(api.studies.discardUploads);
  const [draft, setDraft] = useState<Draft>({ title: opened.title, summary: opened.summary, tagIds: opened.tagIds, parts: opened.parts });
  const [uploadUrls, setUploadUrls] = useState<ReadonlyMap<string, string | null>>(new Map());
  const uploaded = useRef<Id<"_storage">[]>([]);
  const closed = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState("edit");
  const [saving, setSaving] = useState(false);
  const [attachingTo, setAttachingTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [overwriting, setOverwriting] = useState(false);
  const [removingPart, setRemovingPart] = useState<string | null>(null);
  useRestartHold(dirty || saving || attachingTo !== null);

  const heldAction = useRef<Parameters<typeof navigation.dispatch>[0] | null>(null);
  const letGo = usePreventRemove(dirty, ({ data }) => {
    if (saving) return;
    heldAction.current = data.action;
    setLeaving(true);
  });

  useEffect(() => {
    const files = uploaded.current;
    closed.current = false;
    return () => {
      closed.current = true;
      if (files.length > 0) void discardUploads({ files }).catch(() => undefined);
    };
  }, [discardUploads]);

  const canSave = live?.canEdit === true;
  const { tagChoices } = canSave ? live : opened;
  const savedByOther = canSave && live.revision !== opened.revision;

  const change = (patch: (draft: Draft) => Partial<Draft>) => {
    if (saving) return;
    setDraft((before) => ({ ...before, ...patch(before) }));
    setDirty(true);
  };
  const changePart = (partId: string, next: (part: StudyPart) => StudyPart) =>
    change(({ parts }) => ({ parts: parts.map((part) => (part.id === partId ? next(part) : part)) }));

  const attach = (partId: string) => withRestartHeld(async () => {
    setError(null);
    setAttachingTo(partId);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
      if (result.canceled) return;
      const [picked] = result.assets;
      if ((await getLocalFileSizeBytes(picked.uri)) > STUDY_LIMITS.fileBytes) {
        setError(`A PDF can be at most ${STUDY_LIMITS.fileBytes / (1024 * 1024)} MB.`);
        return;
      }
      const storageId = await uploadLocalFileToUrl(await generateUploadUrl({}), { uri: picked.uri, mimeType: "application/pdf" });
      const added = await addUpload({ studyId: opened._id, storageId });
      if (!added.attached) {
        setError(added.why);
        return;
      }
      if (closed.current) {
        await discardUploads({ files: [storageId] });
        return;
      }
      uploaded.current.push(storageId);
      setUploadUrls((before) => new Map(before).set(storageId, added.url));
      changePart(partId, (part) => ({ ...part, files: [...part.files, { storageId, name: picked.name.slice(0, STUDY_LIMITS.fileName) }] }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setAttachingTo(null);
    }
  });

  const saveOver = async (baseRevision: number) => {
    Keyboard.dismiss();
    setSaving(true);
    setError(null);
    try {
      await save({ studyId: opened._id, ...draft, baseRevision });
      letGo();
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };
  const onSave = () => (savedByOther ? setOverwriting(true) : void saveOver(opened.revision));
  const leave = () => {
    if (saving) return;
    heldAction.current = null;
    if (dirty) setLeaving(true);
    else onLeave();
  };
  const discard = () => {
    const action = heldAction.current;
    setLeaving(false);
    letGo();
    if (action) navigation.dispatch(action);
    else onLeave();
  };
  const removePart = (partId: string) => change(({ parts }) => ({ parts: parts.filter((other) => other.id !== partId) }));
  const urls = new Map([...opened.fileUrls.map((file) => [file.storageId, file.url] as const), ...uploadUrls]);

  return (
    <Screen
      title="Edit study"
      onBack={leave}
      maxWidth={720}
      footer={
        <FooterAction
          title={saving ? "Saving…" : "Save"}
          onPress={onSave}
          disabled={saving || !dirty || !canSave || attachingTo !== null}
          cancel={{ onPress: leave, disabled: saving }}
        />
      }
    >
      <View
        style={[styles.page, saving && styles.locked]}
        pointerEvents={saving ? "none" : "auto"}
        aria-busy={saving}
      >
        {opened.status === "draft" ? null : <Muted>Every group using this study sees your changes as soon as you save.</Muted>}
        <WarningBanner
          message={
            !canSave
              ? "This study was deleted, or you can't edit it any more. Copy anything you need before you close it."
              : savedByOther
                ? `${live.savedBy ?? "Someone else"} saved this study while you were editing. Saving replaces their changes.`
                : null
          }
        />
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
            {tagChoices.length > 0 ? (
              <MultiSelect
                label="Tags"
                values={draft.tagIds}
                options={tagChoices.map((tag) => ({ label: tag.name, value: tag._id }))}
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
                  onRemove={() => (isEmptyPart(part) ? removePart(part.id) : setRemovingPart(part.id))}
                />
                <PartEditor
                  part={part}
                  onChange={(next) => changePart(part.id, () => next)}
                  onAttach={() => void attach(part.id)}
                  attaching={attachingTo === part.id}
                  canAttach={attachingTo === null && !saving}
                />
              </View>
            ))}
            <Btn title="Add part" icon="add" onPress={() => change(({ parts }) => ({ parts: [...parts, emptyStudyPart(newId())] }))} />
          </>
        )}
      </View>
      <DiscardDialog visible={leaving} message="You have unsaved changes to this study." onDiscard={discard} onKeep={() => setLeaving(false)} />
      <ConfirmDialog
        visible={overwriting}
        title="Replace their changes?"
        message="Someone else saved this study while you were editing. Saving puts yours in place of theirs."
        confirmLabel="Replace"
        onConfirm={() => {
          if (live) void saveOver(live.revision);
        }}
        onClose={() => setOverwriting(false)}
      />
      <ConfirmDialog
        visible={removingPart !== null}
        title="Remove this part?"
        message="Its sections and PDFs go with it."
        confirmLabel="Remove part"
        onConfirm={() => {
          if (removingPart) removePart(removingPart);
        }}
        onClose={() => setRemovingPart(null)}
      />
    </Screen>
  );
};

export default function EditStudyScreen() {
  const { id, added } = useLocalSearchParams<{ id: string; added?: string }>();
  const router = useRouter();
  const study = useQuery(api.studies.get, { studyId: String(id) });
  const [opened, setOpened] = useState<Study | null>(null);
  if (!opened && study?.canEdit) setOpened(study);
  const back = () => backOr(router, "/reap");
  if (opened) {
    const openStudy = () => router.replace({ pathname: "/reap/study/[id]", params: { id: opened._id } });
    return <Editor opened={opened} live={study === undefined ? opened : study} onSaved={added ? openStudy : back} onLeave={back} />;
  }
  if (study === undefined) return <LoadingState />;
  return (
    <Screen title="Edit study" onBack={back}>
      {study === null ? (
        <EmptyState icon="reader-outline" title="We couldn't open this study" message="It may have been deleted, or it isn't published yet." />
      ) : (
        <EmptyState icon="lock-closed-outline" title="You can't edit this study" message="Only admins and the study team can." />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.md },
  locked: { opacity: 0.5 },
  part: { gap: spacing.md },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  mover: { flexDirection: "row", alignItems: "center" },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
