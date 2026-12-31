import Ionicons from "@expo/vector-icons/Ionicons";
import { type Href, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Card, Muted, Txt } from "@/components/ui";
import { spacing, useAppTheme } from "@/theme";

export const LinkCard = ({
  title,
  note,
  label,
  href,
  testID,
  children,
}: {
  title: string;
  note?: string;
  label?: string;
  href: Href;
  testID?: string;
  children?: ReactNode;
}) => {
  const t = useAppTheme();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label ?? [title, note].filter(Boolean).join(", ")}
      onPress={() => router.push(href)}
      style={({ pressed }) => pressed && { opacity: 0.85 }}
      testID={testID}
    >
      <Card style={styles.card}>
        <View style={styles.words}>
          <Txt style={{ fontWeight: "700" }}>{title}</Txt>
          {note ? <Muted>{note}</Muted> : null}
          {children}
        </View>
        <Ionicons name="chevron-forward" size={18} color={t.primary} />
      </Card>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  words: { flex: 1, gap: spacing.xs },
});
