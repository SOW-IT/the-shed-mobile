import { useMutation } from "convex/react";
import { useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { STUDY_LIMITS } from "@shared/studies";
import { Btn, ConfirmDialog, ErrorBanner, errorMessage, Field, Muted, Sheet, Txt } from "@/components/ui";
import { spacing } from "@/theme";

type Tag = { _id: Id<"studyTags">; name: string };

export const StudyTagsSheet = ({ visible, tags, onClose }: { visible: boolean; tags: readonly Tag[]; onClose: () => void }) => {
  const saveTag = useMutation(api.studies.saveTag);
  const removeTag = useMutation(api.studies.removeTag);
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<Tag | null>(null);
  const [removing, setRemoving] = useState<Tag | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const close = () => {
    if (busy) return;
    setName("");
    setRenaming(null);
    setError(null);
    onClose();
  };
  const run = async (change: () => Promise<unknown>) => {
    Keyboard.dismiss();
    setError(null);
    setBusy(true);
    try {
      await change();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const saveName = () =>
    run(async () => {
      await saveTag({ name, ...(renaming ? { tagId: renaming._id } : {}) });
      setName("");
      setRenaming(null);
    });
  const removeOne = ({ _id }: Tag) =>
    run(async () => {
      await removeTag({ tagId: _id });
      if (renaming?._id !== _id) return;
      setName("");
      setRenaming(null);
    });
  return (
    <Sheet visible={visible} title="Tags" onClose={close} unsaved={name.trim() !== (renaming?.name ?? "")}>
      <View style={[styles.sheet, busy && styles.locked]} pointerEvents={busy ? "none" : "auto"} aria-busy={busy}>
        <ErrorBanner message={error} />
        {tags.length === 0 ? <Muted>No tags yet. Try a topic, or apologetics.</Muted> : null}
        {tags.map((tag) => (
          <View key={tag._id} style={styles.row}>
            <Txt style={{ flex: 1 }}>{tag.name}</Txt>
            <Btn
              title="Rename"
              variant="ghost"
              disabled={busy}
              onPress={() => {
                setRenaming(tag);
                setName(tag.name);
              }}
            />
            <Btn title="Remove" variant="ghost" disabled={busy} onPress={() => setRemoving(tag)} />
          </View>
        ))}
        <Field
          label={renaming ? `Rename ${renaming.name}` : "New tag"}
          value={name}
          onChangeText={(typed) => {
            if (!busy) setName(typed);
          }}
          autoCapitalize="sentences"
          maxLength={STUDY_LIMITS.tagName}
          testID="study-tag-name"
        />
        <Btn
          title={renaming ? "Save name" : "Add tag"}
          variant="tonal"
          loading={busy}
          disabled={busy || !name.trim()}
          onPress={() => void saveName()}
        />
      </View>
      <ConfirmDialog
        visible={removing !== null}
        title={`Remove ${removing?.name ?? "this tag"}?`}
        message="It comes off every study that has it. The studies stay."
        confirmLabel="Remove tag"
        onConfirm={() => {
          if (removing) void removeOne(removing);
          setRemoving(null);
        }}
        onClose={() => setRemoving(null)}
      />
    </Sheet>
  );
};

const styles = StyleSheet.create({
  sheet: { gap: spacing.md },
  locked: { opacity: 0.5 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
