import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { REAP_LIMITS } from "@shared/reapGroups";
import { Btn, Card, Checkbox, ConfirmDialog, ErrorBanner, Field, Muted, SectionTitle, Txt } from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";
import { useAttempt } from "./useAttempt";
import { useSavedNote } from "./useSavedNote";

type Notes = NonNullable<FunctionReturnType<typeof api.studyNotes.mine>>;
type Reading = { groupId: Id<"reapGroups">; studyId: Id<"studies">; ended: boolean };

const SHOWN_STATE = { idle: null, saving: "Saving…", saved: "Saved", failed: null };
const NO_NOTE = { text: "", shared: false };

const MyNote = ({ reading, questionId, stored }: { reading: Reading; questionId: string; stored: Notes["notes"][number] | undefined }) => {
  const save = useMutation(api.studyNotes.save);
  const { note, state, error, change, saveNow } = useSavedNote(stored ? { text: stored.text, shared: stored.shared } : NO_NOTE, (next) =>
    save({ groupId: reading.groupId, studyId: reading.studyId, questionId, ...next })
  );
  const written = note.text.trim() !== "";
  return (
    <View style={styles.mine}>
      <Field
        label="Your note"
        value={note.text}
        onChangeText={(text) => change({ text, shared: note.shared && text.trim() !== "" })}
        multiline
        autoCapitalize="sentences"
        maxLength={REAP_LIMITS.note}
        testID={`note-${questionId}`}
      />
      <Muted>{[note.shared ? "Your group can see this." : "Only you can see this.", SHOWN_STATE[state]].filter(Boolean).join(" ")}</Muted>
      {written ? <Checkbox checked={note.shared} label="Share with the group" onToggle={() => change({ ...note, shared: !note.shared }, true)} /> : null}
      <ErrorBanner message={error} />
      {state === "failed" ? <Btn title="Save again" variant="tonal" onPress={saveNow} /> : null}
    </View>
  );
};

const Written = ({ who, text }: { who: string; text: string }) => {
  const t = useAppTheme();
  return (
    <View style={styles.answer}>
      <Text style={[typography.label, { color: t.muted }]}>{who}</Text>
      <Txt selectable>{text}</Txt>
    </View>
  );
};

const MergedNote = ({ note, ended }: { note: Notes["notes"][number]; ended: boolean }) => {
  const remove = useMutation(api.studyNotes.removeMerged);
  const { error, busy, attempt } = useAttempt();
  const [asking, setAsking] = useState(false);
  return (
    <View style={styles.answer}>
      <Written who={note.shared ? "Another note of yours, shared with the group" : "Another note of yours"} text={note.text} />
      <ErrorBanner message={error} />
      {ended ? null : (
        <View style={styles.actions}>
          <Btn title="Delete note" variant="ghost" disabled={busy} onPress={() => setAsking(true)} />
        </View>
      )}
      <ConfirmDialog
        visible={asking}
        title="Delete this note?"
        message="It's deleted for good. Your other note stays."
        onConfirm={() => {
          setAsking(false);
          void attempt(() => remove({ noteId: note._id }));
        }}
        onClose={() => setAsking(false)}
      />
    </View>
  );
};

export const QuestionNotes = ({ reading, notes, questionId }: { reading: Reading; notes: Notes; questionId: string }) => {
  const { groupId, studyId, ended } = reading;
  const answers = useQuery(api.studyNotes.answers, { groupId, studyId, questionId });
  const own = notes.notes.filter((note) => note.questionId === questionId);
  const stored = own.find(({ fromMerge }) => !fromMerge);
  return (
    <View style={styles.notes}>
      {!ended ? <MyNote reading={reading} questionId={questionId} stored={stored} /> : stored ? <Written who="Your note" text={stored.text} /> : null}
      {own.map((note) => (note.fromMerge ? <MergedNote key={note._id} note={note} ended={ended} /> : null))}
      {answers?.map(({ _id, name, text }) => (
        <Written key={_id} who={name} text={text} />
      ))}
    </View>
  );
};

export const RemovedQuestions = ({ reading, notes, here }: { reading: Reading; notes: Notes; here: (partId: string) => boolean }) => {
  const removed = notes.removed.filter(({ partId }) => here(partId));
  if (removed.length === 0) return null;
  return (
    <>
      <SectionTitle>Removed questions</SectionTitle>
      {removed.map(({ questionId, question }) => (
        <Card key={questionId} style={styles.notes}>
          <Txt style={{ fontWeight: "600" }}>{question}</Txt>
          <QuestionNotes reading={reading} notes={notes} questionId={questionId} />
        </Card>
      ))}
    </>
  );
};

const styles = StyleSheet.create({
  notes: { gap: spacing.md },
  mine: { gap: spacing.xs },
  answer: { gap: spacing.xs },
  actions: { flexDirection: "row" },
});
