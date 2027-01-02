import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { REAP_LIMITS } from "@shared/reapGroups";
import { Btn, Card, Checkbox, ConfirmDialog, ErrorBanner, Field, Muted, SectionTitle, Txt } from "@/components/ui";
import { useAccountId } from "@/hooks/useAccountId";
import { useUnsentNote } from "@/lib/sendNotes";
import type { NotePlace } from "@/lib/unsentNotes";
import { spacing, typography, useAppTheme } from "@/theme";
import { useAttempt } from "./useAttempt";
import { useSavedNote } from "./useSavedNote";

type Note = NonNullable<FunctionReturnType<typeof api.studyNotes.onQuestion>>["merged"][number];
type Reading = { groupId: Id<"reapGroups">; studyId: Id<"studies">; title: string; ended: boolean };

const NO_NOTE = { text: "", shared: false };
const NO_NOTES = { mine: null, merged: [], answers: [] };

const MyNote = ({ place, study, stored }: { place: NotePlace; study: string; stored: Note | null }) => {
  const { note, state, error, change, saveAgain } = useSavedNote(place, study, stored ?? NO_NOTE);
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
        testID={`note-${place.questionId}`}
      />
      <Muted>{[note.shared ? "Your group can see this." : "Only you can see this.", state].filter(Boolean).join(" ")}</Muted>
      {written ? <Checkbox checked={note.shared} label="Share with the group" onToggle={() => change({ ...note, shared: !note.shared }, true)} /> : null}
      <ErrorBanner message={error} />
      {error ? <Btn title="Save again" variant="tonal" onPress={saveAgain} /> : null}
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

const MergedNote = ({ note, ended }: { note: Note; ended: boolean }) => {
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

const AccountNotes = ({ place, reading }: { place: NotePlace; reading: Reading }) => {
  const { groupId, studyId, questionId } = place;
  const { ended, title } = reading;
  const loaded = useQuery(api.studyNotes.onQuestion, { groupId, studyId, questionId });
  const unsent = useUnsentNote(place);
  const notes = loaded === undefined && unsent ? NO_NOTES : loaded;
  if (!notes) return null;
  const { mine, merged, answers } = notes;
  return (
    <View style={styles.notes}>
      {!ended ? <MyNote place={place} study={title} stored={mine} /> : mine ? <Written who="Your note" text={mine.text} /> : null}
      {merged.map((note) => (
        <MergedNote key={note._id} note={note} ended={ended} />
      ))}
      {answers.map(({ _id, name, text }) => (
        <Written key={_id} who={name} text={text} />
      ))}
    </View>
  );
};

export const QuestionNotes = ({ reading, questionId }: { reading: Reading; questionId: string }) => {
  const owner = useAccountId();
  const { groupId, studyId } = reading;
  return owner ? <AccountNotes key={owner} place={{ owner, groupId, studyId, questionId }} reading={reading} /> : null;
};

export const RemovedQuestions = ({ reading, here }: { reading: Reading; here: (partId: string) => boolean }) => {
  const { groupId, studyId } = reading;
  const removed = useQuery(api.studyNotes.removedQuestions, { groupId, studyId })?.filter(({ partId }) => here(partId)) ?? [];
  if (removed.length === 0) return null;
  return (
    <>
      <SectionTitle>Removed questions</SectionTitle>
      {removed.map(({ questionId, question }) => (
        <Card key={questionId} style={styles.notes}>
          <Txt style={{ fontWeight: "600" }}>{question}</Txt>
          <QuestionNotes reading={reading} questionId={questionId} />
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
