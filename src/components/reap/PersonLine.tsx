import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Avatar, Muted, Txt } from "@/components/ui";
import { spacing, useAppTheme } from "@/theme";

export const PersonLine = ({ name, note, children }: { name: string; note?: string; children?: ReactNode }) => {
  const t = useAppTheme();
  return (
    <View style={[styles.line, { borderBottomColor: t.separator }]} testID="reap-person">
      <Avatar photo={null} name={name} size={36} />
      <View style={styles.words}>
        <Txt style={{ fontWeight: "600" }}>{name}</Txt>
        {note ? <Muted>{note}</Muted> : null}
      </View>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 56, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  words: { flex: 1, minWidth: 0, gap: 2 },
});
