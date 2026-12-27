import { SignInPrompt } from "@/components/SignInPrompt";
import { LoadingState, Screen } from "@/components/ui";
import { useNoSwipeBack } from "@/hooks/useNoSwipeBack";
import { useRestartHold } from "@/hooks/useRestartHold";
import { backOr, leavesWithoutAsking } from "@/lib/goBack";
import { useConvexAuth } from "convex/react";
import { type Href, useFocusEffect, useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from "expo-router";
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from "react";

// Loaded when someone opens the garden, not at startup. On web it's its own
// chunk; on iOS it's in the bundle but isn't run until now.
const WorldScreen = lazy(() => import("@/world/worldLoad").then((m) => ({ default: m.WorldScreen })));

type AwayKind = "arcade" | "devotional" | "browse";

export default function World() {
  const router = useRouter();
  const navigation = useNavigation();
  // `?sheet=character` opens the character editor, `?sheet=poke` the list
  // of people to poke and `?sheet=arcade` the arcade's games.
  // `?preview=chat-older` scrolls the chat log back three pages and
  // `?preview=chat-start` to the start of the week, for the web sweep.
  // `?preview=arcade-crowd` puts made-up people at the Garden's arcade.
  // `?preview=garden-table` sits made-up people at the Garden's table.
  // `?preview=mahjong-turn` (or -pung, -melds, -watch) opens a made-up mahjong table over the World;
  // `-sideways` on the end turns the app to landscape for it too.
  const { sheet, poke, invite, preview } = useLocalSearchParams<{ sheet?: string; poke?: string; invite?: string; preview?: string }>();
  const arrival = useMemo(() => (poke || invite ? { poke: poke || undefined, invite: invite || undefined } : undefined), [poke, invite]);
  const { isAuthenticated, isLoading } = useConvexAuth();
  // Once the arcade link has opened the arcade, the route drops it, so the
  // same link opens the arcade again (the World only acts on a change).
  const forgetArcadeLink = useCallback(() => router.setParams({ sheet: undefined }), [router]);
  // Leave the garden while another screen (a game) covers it; come back on return.
  const [focused, setFocused] = useState(true);
  const [awayKind, setAwayKind] = useState<AwayKind | null>(null);
  const [linkedAway, setLinkedAway] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      setAwayKind(null);
      setLinkedAway(false);
      return () => setFocused(false);
    }, [])
  );
  useRestartHold(isAuthenticated && (focused || awayKind !== null));
  useNoSwipeBack(focused);
  const [asking, setAsking] = useState(false);
  const held = useRef<Parameters<typeof navigation.dispatch>[0] | null>(null);
  // There's no swipe back out of the World (see the root layout): you leave
  // from its menu. Android's back and the browser's back ask first.
  const letGo = usePreventRemove(isAuthenticated && !linkedAway, ({ data, repeat }) => {
    if (leavesWithoutAsking(data.action)) {
      setLinkedAway(true);
      return repeat();
    }
    held.current = data.action;
    setAsking(true);
  });
  const leave = () => {
    const action = held.current;
    held.current = null;
    setAsking(false);
    letGo();
    if (action) navigation.dispatch(action);
    else backOr(router, "/games");
  };
  const stay = () => {
    held.current = null;
    setAsking(false);
  };
  if (isLoading) return <LoadingState />;
  if (!isAuthenticated) {
    return (
      <Screen title="World" onBack={() => backOr(router, "/games")}>
        <SignInPrompt what="world" />
      </Screen>
    );
  }
  return (
    <Suspense fallback={<LoadingState />}>
      <WorldScreen
        active={focused || awayKind !== null}
        awayKind={awayKind && !focused ? awayKind : null}
        leaveAsked={asking}
        onStay={stay}
        onLeave={leave}
        arrival={arrival}
        opening={sheet === "character" || sheet === "poke" || sheet === "arcade" ? sheet : undefined}
        onOpeningUsed={forgetArcadeLink}
        chatPreview={preview === "chat-older" || preview === "chat-start" ? preview : undefined}
        crowdPreview={preview === "arcade-crowd"}
        tablePreview={preview === "garden-table"}
        mahjongPreview={preview}
        onGame={(target) => {
          setAwayKind("arcade");
          // A party game has its own screen (/games/guess, /games/spot-on), as from the Games list.
          router.push(`/games/${target}`);
        }}
        onCalendar={() => {
          setAwayKind("browse");
          router.push("/world-calendar");
        }}
        onPraise={() => {
          setAwayKind("browse");
          router.push("/world-praise");
        }}
        onOpenLink={(url) => {
          setAwayKind("browse");
          // A notification's stored link; typed routes can't check it here.
          router.push(url as Href);
        }}
        onDevotional={() => {
          setAwayKind("devotional");
          router.push("/world-devotionals");
        }}
      />
    </Suspense>
  );
}
