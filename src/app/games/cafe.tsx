import { useCafeTableGames } from "@/components/games/gameLoads";
import { LoadingState } from "@/components/ui";
import { backOr } from "@/lib/goBack";
import { useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from "expo-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

export default function CafeGamesScreen() {
  const router = useRouter();
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const navigation = useNavigation();
  // No swipe back from the screen's left edge, as from the arcade games: the
  // back button is the way out (Daniel, 15 Dec 2026). Set here rather than in
  // the root layout, which every screen shares.
  useLayoutEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
  }, [navigation]);
  // The browser's back is held, always, and asked
  // about in the screen's own dialog, the same as its back button.
  const [asks, setAsks] = useState(0);
  const held = useRef<Parameters<typeof navigation.dispatch>[0] | null>(null);
  const letGo = usePreventRemove(true, ({ data }) => {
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
  const cafe = useCafeTableGames();
  if (!cafe) return <LoadingState />;
  // Keyed on the preview: a link to another preview while this screen is open
  // (the iOS checks open one after another) starts that game afresh.
  return <cafe.CafeTableGames key={preview ?? ""} onExit={exit} guard={{ asks, onStay }} preview={preview} />;
}
