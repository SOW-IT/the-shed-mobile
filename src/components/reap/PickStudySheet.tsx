import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Btn, ErrorBanner, LoadingState, Muted, OptionRow, SearchField, Sheet } from "@/components/ui";
import { spacing } from "@/theme";
import { useAttempt } from "./useAttempt";

type Props = { groupId: Id<"reapGroups">; current: Id<"studies"> | null; onClose: () => void };

const Body = ({ groupId, current, onClose }: Props) => {
  const choices = useQuery(api.reapGroups.choices);
  const pick = useMutation(api.reapGroups.pickStudy);
  const { error, busy, attempt } = useAttempt();
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState(current);
  if (!choices) return <LoadingState />;
  const words = search.trim().toLowerCase();
  const found = choices.studies.filter(({ title, summary }) => `${title} ${summary}`.toLowerCase().includes(words));
  const save = async () => {
    if (picked && (await attempt(() => pick({ groupId, studyId: picked })))) onClose();
  };
  return (
    <View style={styles.sheet}>
      <Muted>Everyone in the group is told when you start a new study. They can still read the earlier ones.</Muted>
      <SearchField value={search} onChangeText={setSearch} placeholder="Search studies" />
      <ErrorBanner message={error} />
      {found.length === 0 ? <Muted>{choices.studies.length === 0 ? "No studies have been published yet." : "No studies match."}</Muted> : null}
      <View>
        {found.map(({ _id, title }) => (
          <OptionRow key={_id} label={title} selected={_id === picked} onPress={() => setPicked(_id)} />
        ))}
      </View>
      <Btn title="Start this study" loading={busy} disabled={!picked || picked === current} onPress={() => void save()} />
    </View>
  );
};

export const PickStudySheet = ({ visible, ...props }: Props & { visible: boolean }) => (
  <Sheet visible={visible} title="Pick a study" onClose={props.onClose}>
    {visible ? <Body {...props} /> : null}
  </Sheet>
);

const styles = StyleSheet.create({
  sheet: { gap: spacing.md },
});
