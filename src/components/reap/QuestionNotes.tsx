import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { StyleSheet, Text, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { REAP_LIMITS } from "@shared/reapGroups";
import { Btn, Card, Checkbox, ErrorBanner, Field, Muted, SectionTitle, Txt } from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";
import { useSavedNote } from "./useSavedNote";

type Notes = NonNullable<FunctionReturnType<typeof api.studyNotes.forStudy>>;
type Reading = { groupId: Id<"reapGroups">; studyId: Id<"studies">; ended: boolean };

const SHOWN_STATE = { idle: null, saving: "Saving…", saved: "Saved", failed: null };
const NO_NOTE = { text: "", shared: false };

const MyNote = ({ reading, questionId, stored }: { reading: Reading; questionId: string; stored: Notes["mine"][number] | undefined }) => {
  const save = useMutation(api.studyNotes.save);
  const { note, state, error, change, saveNow } = useSavedNote(stored ?? NO_NOTE, (next) =>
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

export const QuestionNotes = ({ reading, notes, questionId }: { reading: Reading; notes: Notes; questionId: string }) => {
  const stored = notes.mine.find((note) => note.questionId === questionId);
  const answers = notes.shared.filter((note) => note.questionId === questionId);
  return (
    <View style={styles.notes}>
      {!reading.ended ? <MyNote reading={reading} questionId={questionId} stored={stored} /> : stored ? <Written who="Your note" text={stored.text} /> : null}
      {answers.map(({ _id, name, text }) => (
        <Written key={_id} who={name} text={text} />
      ))}
    </View>
  );
};

export const RemovedQuestions = ({ reading, notes, asked, here }: { reading: Reading; notes: Notes; asked: ReadonlySet<string>; here: (partId: string) => boolean }) => {
  const removed = new Map([...notes.shared, ...notes.mine].flatMap((note) => (asked.has(note.questionId) || !here(note.partId) ? [] : [[note.questionId, note.question]])));
  if (removed.size === 0) return null;
  return (
    <>
      <SectionTitle>Removed questions</SectionTitle>
      {[...removed].map(([questionId, question]) => (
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
});
