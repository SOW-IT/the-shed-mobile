import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { bibleGatewayUrl } from "@shared/bible";
import { openExternalLink } from "@/lib/openExternalLink";
import { radius, spacing, typography, useAppTheme } from "@/theme";

export const AssignedPassage = ({ passage, title, testID }: { passage: string; title: string; testID: string }) => {
  const t = useAppTheme();
  const ink = t.dark ? t.text : t.primary;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${title}: ${passage}. Read it on Bible Gateway`}
      testID={testID}
      onPress={() => void openExternalLink(bibleGatewayUrl(passage))}
      style={({ pressed }) => [styles.box, { backgroundColor: t.primarySoft }, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name="bookmark" size={18} color={ink} />
      <View style={styles.words}>
        <Text style={[typography.caption, { color: t.muted }]}>{title}</Text>
        <Text style={[typography.headline, { color: ink }]}>{passage.split("; ").join("\n")}</Text>
      </View>
      <Ionicons name="open-outline" size={16} color={ink} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 56, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  words: { flex: 1, gap: 2 },
});
