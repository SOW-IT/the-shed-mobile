import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, type StyleProp, type ViewProps, type ViewStyle } from "react-native";
import { USE_NATIVE_DRIVER } from "@/theme";
import { presenceTiming } from "../overlayTiming";
import { useBatterySaver } from "../settings";

/** How far a card drops in from: a nudge, not a slide, so nothing a check or a thumb aims at is far off. */
const POP_DROP = 8;

/** `still`: fade only, with no drop, for something that fills the screen (the World map): dropped, its top 8 points
 * went off screen and the field showed through below it as it came in. */
type Props = Omit<ViewProps, "style"> & { style?: StyleProp<ViewStyle>; still?: boolean; children: ReactNode };

/**
 * A card or dialog that fades in when it opens, on the same clock as the Garden's panels
 * (`presenceTiming`), instead of appearing in one frame. With the battery saver or Reduce Motion
 * on it only fades, faster. Enter only: the parent still unmounts it at once on close.
 */
export const PopIn = ({ style, still = false, children, ...view }: Props) => {
  const calm = useBatterySaver();
  const [shown] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const run = Animated.timing(shown, { ...presenceTiming(true, calm), easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER });
    run.start();
    return () => run.stop();
  }, [shown, calm]);
  const drop = calm || still ? null : { transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [-POP_DROP, 0] }) }] };
  return (
    <Animated.View {...view} style={[style, { opacity: shown }, drop]}>
      {children}
    </Animated.View>
  );
};
