import { backOr } from "@/lib/goBack";
import { useNavigation, usePreventRemove, useRouter } from "expo-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

export const useAskBeforeLeaving = (holding: boolean) => {
  const router = useRouter();
  const navigation = useNavigation();
  // No swipe back from the screen's left edge, as from the arcade games: the
  // back button is the way out (Daniel, 15 Dec 2026). Set here rather than in
  // the root layout, which every screen shares.
  useLayoutEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
  }, [navigation]);
  // The browser's back is held, and asked about in
  // the screen's own dialog, the same as its back button.
  const [asks, setAsks] = useState(0);
  const held = useRef<Parameters<typeof navigation.dispatch>[0] | null>(null);
  const letGo = usePreventRemove(holding, ({ data }) => {
    held.current = data.action;
    setAsks((n) => n + 1);
  });
  const exit = () => {
    const action = held.current;
    held.current = null;
    letGo();
    if (action) navigation.dispatch(action);
    else backOr(router, "/games");
  };
  const onStay = useCallback(() => {
    held.current = null;
  }, []);
  return { exit, guard: { asks, onStay } };
};
