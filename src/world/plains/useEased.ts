import { useEffect, useState } from "react";
import { Animated } from "react-native";

/** Eases toward the opacity it's given, over a quarter of a second. */
export const useEased = (target: number) => {
  const [value] = useState(() => new Animated.Value(target));
  useEffect(() => {
    const easing = Animated.timing(value, { toValue: target, duration: 250, useNativeDriver: true });
    easing.start();
    return () => easing.stop();
  }, [target, value]);
  return value;
};
