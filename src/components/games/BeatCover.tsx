import { Btn } from "@/components/ui";
import { spacing, typography } from "@/theme";
import { domNode, webStyle } from "@/lib/webOnly";
import { worldColours } from "@/worldColours";
import { useEffect, useRef, type ComponentRef, type ReactNode } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useWebKeys } from "./useGameLoop";

const c = worldColours.beat;
const NO_OUTLINE = webStyle(Platform.OS === "web" ? { outlineStyle: "none" } : {});

/** On web, the keyboard stays in the cover: the game behind is inert, and closing gives focus back to the button that opened it. */
const useKeyboardInside = () => {
  const cover = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const node = domNode(cover.current);
    if (!node) return;
    const opener = domNode(document.activeElement);
    const behind = [...(node.parentElement?.children ?? [])].filter((one) => one !== node && !one.hasAttribute("inert"));
    behind.forEach((one) => one.setAttribute("inert", ""));
    node.focus({ preventScroll: true });
    return () => {
      behind.forEach((one) => one.removeAttribute("inert"));
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return cover;
};

export const BeatCover = ({ title, testID, onDone, children }: { title: string; testID: string; onDone: () => void; children: ReactNode }) => {
  const insets = useSafeAreaInsets();
  const cover = useKeyboardInside();
  useWebKeys((key, down, event) => {
    if (down && !event.repeat && key === "Escape") onDone();
  });
  return (
    <View ref={cover} tabIndex={Platform.OS === "web" ? -1 : undefined} style={[StyleSheet.absoluteFill, styles.screen, NO_OUTLINE]} testID={testID} accessibilityViewIsModal>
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
