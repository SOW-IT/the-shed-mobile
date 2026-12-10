import { useEffect, useRef, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import Reanimated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { plains as colours } from "../palette";
import { SKILL_BOX_SIZE, SKILL_RING_SIZE } from "./hudLayout";
import { COOLING_ICON_OPACITY, FADE_MS, flashAt, flashes, FLASH_MS, STILL_FLASH_MS, stillFlashAt } from "./skillReady";

const RING_BORDER = 1.5;

export const useReadyFlash = (cooling: boolean, rejoins: number, still: boolean) => {
  const flash = useSharedValue(1);
  const fade = useSharedValue(cooling ? COOLING_ICON_OPACITY : 1);
  const last = useRef({ cooling, rejoins });
  useEffect(() => {
    const was = last.current;
    last.current = { cooling, rejoins };
    if (cooling) {
      if (was.cooling) return;
      cancelAnimation(flash);
      flash.value = 1;
      fade.value = still ? COOLING_ICON_OPACITY : withTiming(COOLING_ICON_OPACITY, { duration: FADE_MS, reduceMotion: ReduceMotion.Never });
      return;
    }
    if (!was.cooling) return;
    fade.value = 1;
    if (!flashes(was.cooling, cooling, rejoins !== was.rejoins)) return;
    flash.value = 0;
    flash.value = withTiming(1, { duration: still ? STILL_FLASH_MS : FLASH_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
  }, [cooling, rejoins, still, fade, flash]);
  useEffect(
    () => () => {
      cancelAnimation(flash);
      cancelAnimation(fade);
    },
    [flash, fade]
  );
  return { flash, fade };
};

export const ReadyHalo = ({ flash, still }: { flash: SharedValue<number>; still: boolean }) => {
  const look = useAnimatedStyle(() => {
    const at = flashAt(flash.value);
    return { opacity: at.haloOpacity, transform: [{ scale: at.halo }] };
  });
  if (still) return null;
  return <Reanimated.View pointerEvents="none" style={[styles.halo, look]} testID="plains-skill-halo" />;
};

export const ReadyBorder = ({ flash, still }: { flash: SharedValue<number>; still: boolean }) => {
  const look = useAnimatedStyle(() => {
    const at = still ? stillFlashAt(flash.value) : flashAt(flash.value);
    return { opacity: at.gold };
  }, [still]);
  return <Reanimated.View pointerEvents="none" style={[styles.border, look]} testID="plains-skill-ready-border" />;
};

export const ReadyIcon = ({ flash, fade, still, children }: { flash: SharedValue<number>; fade: SharedValue<number>; still: boolean; children: ReactNode }) => {
  const look = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ scale: still ? 1 : flashAt(flash.value).icon }] }), [still]);
  return (
    <Reanimated.View style={look} testID="plains-skill-icon">
      {children}
    </Reanimated.View>
  );
};

const styles = StyleSheet.create({
  halo: {
    position: "absolute",
    left: (SKILL_BOX_SIZE - SKILL_RING_SIZE) / 2,
    top: (SKILL_BOX_SIZE - SKILL_RING_SIZE) / 2,
    width: SKILL_RING_SIZE,
    height: SKILL_RING_SIZE,
    borderRadius: SKILL_RING_SIZE / 2,
    borderWidth: 3,
    borderColor: colours.skillReady,
    opacity: 0,
  },
  border: {
    position: "absolute",
    left: -RING_BORDER,
    top: -RING_BORDER,
    width: SKILL_RING_SIZE,
    height: SKILL_RING_SIZE,
    borderRadius: SKILL_RING_SIZE / 2,
    borderWidth: 2.5,
    borderColor: colours.skillReady,
    opacity: 0,
  },
});
