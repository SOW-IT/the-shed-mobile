import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Avatar, Muted, Txt } from "@/components/ui";
import { StatusPill, type Tone } from "@/components/ui/StatusPill";
import { spacing } from "@/theme";

type Status = { label: string; tone: Tone };

export const LEADS: Status = { label: "Group leader", tone: "info" };
export const INVITED: Status = { label: "Invited", tone: "waiting" };
export const IN_GROUP: Status = { label: "In the group", tone: "done" };

type Props = { name: string; note?: string; status?: Status; children?: ReactNode };

export const PersonLine = ({ name, note, status, children }: Props) => (
  <View style={styles.line} testID="reap-person">
    <Avatar photo={null} name={name} size={36} />
    <View style={styles.words}>
      <Txt style={{ fontWeight: "600" }}>{name}</Txt>
      {note ? <Muted>{note}</Muted> : null}
    </View>
    {status ? (
      <View>
        <StatusPill {...status} />
      </View>
    ) : null}
    {children}
  </View>
);

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 56, paddingVertical: spacing.sm },
  words: { flex: 1, minWidth: 0, gap: 2 },
});
