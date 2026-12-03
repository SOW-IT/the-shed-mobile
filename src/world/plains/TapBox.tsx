import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

type Props = Omit<PressableProps, "style" | "children" | "hitSlop"> & { look: StyleProp<ViewStyle>; box?: StyleProp<ViewStyle>; dim?: boolean; children: ReactNode };

export const TapBox = ({ look, box, dim = false, children, ...press }: Props) => (
  <Pressable {...press} style={({ pressed }) => [styles.box, box, dim && styles.dim, pressed && styles.pressed]}>
    <View style={look}>{children}</View>
  </Pressable>
);

const styles = StyleSheet.create({
  box: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
});
