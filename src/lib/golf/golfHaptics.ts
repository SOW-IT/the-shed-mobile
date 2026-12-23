import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import type { GolfEvent } from "./golfEffects";
import { bumpFor, type Bump } from "./golfBumps";

const DONE: Record<Bump, () => Promise<void>> = {
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  medium: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  heavy: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
  good: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  bad: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
};

export const bump = (event: GolfEvent) => {
  const felt = bumpFor(event);
  if (felt && Platform.OS !== "web") void DONE[felt]().catch(() => undefined);
};
