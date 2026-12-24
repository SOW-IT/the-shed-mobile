import { Btn } from "@/components/ui";
import { spacing, typography } from "@/theme";
import { worldColours } from "@/worldColours";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useWebKeys } from "./useGameLoop";

const c = worldColours.beat;

export const BeatCover = ({ title, testID, onDone, children }: { title: string; testID: string; onDone: () => void; children: ReactNode }) => {
  const insets = useSafeAreaInsets();
  useWebKeys((key, down, event) => {
    if (down && !event.repeat && key === "Escape") onDone();
  });
  return (
    <View style={[StyleSheet.absoluteFill, styles.screen]} testID={testID} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {children}
        <View testID={`${testID}-done`}>
          <Btn title="Done" icon="checkmark" tint={c.goBack} onPress={onDone} />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { backgroundColor: c.sky, zIndex: 30 },
  page: { flexGrow: 1, width: "100%", maxWidth: 420, alignSelf: "center", justifyContent: "center", gap: spacing.lg, paddingHorizontal: spacing.xl },
  title: { ...typography.title, color: c.text, textAlign: "center" },
});
