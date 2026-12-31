import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { sydneyDayKey } from "@shared/calendar";
import { DateInput } from "@/components/DateInputs";
import { Btn, Checkbox, ConfirmDialog, EmptyState, ErrorBanner, LoadingState, Muted, SectionTitle, Select, Sheet, useUnsavedInSheet } from "@/components/ui";
import { spacing } from "@/theme";
import { useAttempt } from "./useAttempt";

type Saved = NonNullable<FunctionReturnType<typeof api.reapMeetings.form>>;
type Props = { groupId: Id<"reapGroups">; meetingId: Id<"reapMeetings"> | null; onClose: () => void };

const NO_PART = "";

const Form = ({ saved, groupId, meetingId, onClose }: Props & { saved: Saved }) => {
  const save = useMutation(api.reapMeetings.save);
  const remove = useMutation(api.reapMeetings.remove);
  const { error, busy, attempt } = useAttempt();
  const [today] = useState(() => sydneyDayKey(Date.now()));
  const [date, setDate] = useState(saved.date ?? today);
  const parts = saved.studies.flatMap(({ studyId, title, parts }) => parts.map(({ partId, part }) => ({ value: `${studyId} ${partId}`, label: `${title}, ${part}`, covered: { studyId, partId } })));
  const [startPart] = useState(saved.covered ? `${saved.covered.studyId} ${saved.covered.partId}` : NO_PART);
  const [part, setPart] = useState(startPart);
  const [startCame] = useState(() => new Set(saved.people.filter(({ came }) => came).map(({ memberId }) => memberId)));
  const [came, setCame] = useState<ReadonlySet<Id<"attendanceMembers">>>(startCame);
  const [deleting, setDeleting] = useState(false);
  useUnsavedInSheet(date !== (saved.date ?? today) || part !== startPart || came.size !== startCame.size || [...came].some((memberId) => !startCame.has(memberId)));
  const unlessSaving =
    <T,>(change: (value: T) => void) =>
    (value: T) => {
      if (!busy) change(value);
    };
  const toggle = (memberId: Id<"attendanceMembers">) => {
    const next = new Set(came);
    if (!next.delete(memberId)) next.add(memberId);
    setCame(next);
  };
  const submit = async () => {
    const covered = parts.find(({ value }) => value === part)?.covered ?? null;
    if (await attempt(() => save({ groupId, meetingId, date, covered, came: [...came] }))) onClose();
  };
  return (
    <View style={styles.form}>
      <ErrorBanner message={error} />
      <DateInput label="Day" value={date} max={today} onChange={unlessSaving(setDate)} />
      {parts.length > 0 ? <Select label="What you covered" value={part} options={[{ value: NO_PART, label: "None of the study" }, ...parts]} onSelect={unlessSaving(setPart)} /> : null}
      <SectionTitle>Who came</SectionTitle>
      <View>
        {saved.people.map(({ memberId, name }) => (
          <Checkbox key={memberId} label={name} checked={came.has(memberId)} onToggle={() => unlessSaving(toggle)(memberId)} />
        ))}
      </View>
      <Muted>Meetings show on the profiles of those who came, and not on the calendar or in Insights.</Muted>
      <Btn title={meetingId ? "Save" : "Add meeting"} loading={busy} onPress={() => void submit()} />
      {meetingId ? <Btn title="Delete meeting" variant="ghost" disabled={busy} onPress={() => setDeleting(true)} /> : null}
      <ConfirmDialog
        visible={deleting}
        title="Delete this meeting?"
        message="It comes off everyone's profile."
        onConfirm={() => {
          setDeleting(false);
          if (meetingId) void attempt(() => remove({ groupId, meetingId })).then((done) => done && onClose());
        }}
        onClose={() => setDeleting(false)}
      />
    </View>
  );
};

const Body = (props: Props) => {
  const live = useQuery(api.reapMeetings.form, { groupId: props.groupId, meetingId: props.meetingId });
  const [opened, setOpened] = useState<Saved | null>(null);
  if (live && !opened) setOpened(live);
  if (live === null && !opened) return <EmptyState icon="calendar-outline" title="This meeting isn't here any more" message="Someone may have just deleted it." />;
  return opened ? <Form {...props} saved={opened} /> : <LoadingState />;
};

export const MeetingSheet = ({ visible, ...props }: Props & { visible: boolean }) => (
  <Sheet visible={visible} title={props.meetingId ? "Change meeting" : "Add a meeting"} onClose={props.onClose}>
    {visible ? <Body key={props.meetingId ?? "new"} {...props} /> : null}
  </Sheet>
);

const styles = StyleSheet.create({
  form: { gap: spacing.md },
});
