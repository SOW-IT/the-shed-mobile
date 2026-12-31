import { useQuery } from "convex/react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { REAP_LIMITS } from "@shared/reapGroups";
import { Btn, ErrorBanner, Field, LoadingState, Select, Sheet, useUnsavedInSheet } from "@/components/ui";
import { spacing } from "@/theme";
import { useAttempt } from "./useAttempt";

const NO_CAMPUS = "";
const NO_STUDY = "";

type GroupDetails = { name: string; campus: string | null; studyId: Id<"studies"> | null };

type Saved = { name: string; campus: string | null; campusLabel: string | null };

const Body = ({ saved, onSave, onClose }: { saved: Saved | null; onSave: (details: GroupDetails) => Promise<unknown>; onClose: () => void }) => {
  const choices = useQuery(api.reapGroups.choices);
  const { error, busy, attempt } = useAttempt();
  const [name, setName] = useState(saved?.name ?? "");
  const [picked, setPicked] = useState<string | null>(saved ? (saved.campus ?? NO_CAMPUS) : null);
  const [study, setStudy] = useState<string>(NO_STUDY);
  useUnsavedInSheet(name.trim() !== (saved?.name ?? "") || (saved !== null && picked !== (saved.campus ?? NO_CAMPUS)));
  if (!choices) return <LoadingState />;
  const campus = picked ?? choices.ownCampus ?? NO_CAMPUS;
  const campuses = [{ value: NO_CAMPUS, label: "No campus" }, ...choices.campuses];
  if (saved?.campus && !campuses.some(({ value }) => value === saved.campus)) {
    campuses.push({ value: saved.campus, label: saved.campusLabel ?? saved.campus });
  }
  const save = async () => {
    const studyId = choices.studies.find(({ _id }) => _id === study)?._id ?? null;
    if (await attempt(() => onSave({ name, campus: campus || null, studyId }))) onClose();
  };
  return (
    <View style={styles.form}>
      <ErrorBanner message={error} />
      <Field label="Group name" value={name} onChangeText={setName} placeholder="e.g. Monday night REAP" autoCapitalize="words" maxLength={REAP_LIMITS.name} testID="reap-group-name" />
      <Select label="Campus" value={campus} options={campuses} onSelect={setPicked} />
      {saved ? null : (
        <Select
          label="Study"
          value={study}
          options={[{ value: NO_STUDY, label: "Pick one later" }, ...choices.studies.map(({ _id, title }) => ({ value: _id, label: title }))]}
          onSelect={setStudy}
        />
      )}
      <Btn title={saved ? "Save" : "Start group"} loading={busy} disabled={!name.trim()} onPress={() => void save()} />
    </View>
  );
};

export const GroupDetailsSheet = ({
  visible,
  saved = null,
  onSave,
  onClose,
}: {
  visible: boolean;
  saved?: Saved | null;
  onSave: (details: GroupDetails) => Promise<unknown>;
  onClose: () => void;
}) => (
  <Sheet visible={visible} title={saved ? "Edit group" : "Start a REAP group"} onClose={onClose}>
    {visible ? <Body saved={saved} onSave={onSave} onClose={onClose} /> : null}
  </Sheet>
);

const styles = StyleSheet.create({
  form: { gap: spacing.md },
});
