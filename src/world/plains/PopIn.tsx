import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, type StyleProp, type ViewProps, type ViewStyle } from "react-native";
import { USE_NATIVE_DRIVER } from "@/theme";
import { presenceTiming } from "../overlayTiming";
import { useBatterySaver } from "../settings";

/** How far a card drops in from: a nudge, not a slide, so nothing a check or a thumb aims at is far off. */
export const POP_DROP = 8;

type Props = Omit<ViewProps, "style"> & { style?: StyleProp<ViewStyle>; children: ReactNode };

/**
 * A card or dialog that fades in when it opens, on the same clock as the Garden's panels
 * (`presenceTiming`), instead of appearing in one frame. With the battery saver or Reduce Motion
 * on it only fades, faster. Enter only: the parent still unmounts it at once on close.
 */
export const PopIn = ({ style, children, ...view }: Props) => {
  const calm = useBatterySaver();
  const [shown] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const run = Animated.timing(shown, { ...presenceTiming(true, calm), easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER });
    run.start();
    return () => run.stop();
  }, [shown, calm]);
  const drop = calm ? null : { transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [-POP_DROP, 0] }) }] };
  return (
    <Animated.View {...view} style={[style, { opacity: shown }, drop]}>
      {children}
    </Animated.View>
  );
};
