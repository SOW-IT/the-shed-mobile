import { GameRows, GamesActions, GamesPanelHeader, type PartyGame } from "@/components/games/GamesMenu";
import { LeaderboardMenu } from "@/components/games/LeaderboardMenu";
import { menuBack } from "@/lib/games/leaderboardMenu";
import Ionicons from "@expo/vector-icons/Ionicons";
import { GAME_IDS, type GameId } from "@shared/games";
import { useRef, type RefObject } from "react";
import { Animated, Platform, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { blurBehind, itemStyle, popStyle, useOverlayClock } from "./Overlays";
import { garden, glass } from "./palette";
import { TapBox } from "./plains/TapBox";

/**
 * The arcade's games as a panel over the World, like Settings. Nothing
 * covers the rest of the screen, so the World keeps going behind it: you can
 * still walk, chat and tap people. Picking a game (a party game too) goes into
 * it, and the panel waits under the game, so leaving it comes back here as you
 * left it. The trophy
 * turns the panel over to the leaderboard (the hub, then a game's board),
 * the same components as the leaderboard's screen, without leaving the World.
 * The World keeps which page it's on and how far the games are scrolled: it
 * draws nothing while a game covers it, so the panel is new when you're back.
 */
export type ArcadeView = "games" | "hub" | "golf" | GameId;

export const ArcadePanel = ({
  open,
  top,
  bottom,
  coins,
  nameOf,
  onOpen,
  onClose,
  view,
  onView,
  scrollRef,
  opening,
}: {
  open: boolean;
  /** The games, the leaderboard's hub, or one game's board. */
  view: ArcadeView;
  onView: (view: ArcadeView) => void;
  /** How far the games are scrolled, and in which opening: kept by the World across a game. */
  scrollRef: RefObject<{ y: number; opening: number }>;
  /** Counts the panel's openings: a scroll from an earlier one isn't restored. */
  opening: number;
  top: number;
  /** Whether to show your coins: not when the World's own chip is in sight above. */
  coins: boolean;
  /** How players' names show: the World's Names setting. */
  nameOf: (name: string) => string;
  /** Room kept free at the bottom, for the chat bar. */
  bottom: number;
  /** Goes into a game: an arcade game, or a party game (Guess!, Spot On). */
  onOpen: (game: GameId | "golf" | PartyGame) => void;
  onClose: () => void;
}) => {
  const overlay = useOverlayClock(open, GAME_IDS.length + 4);
  const { width, height } = useWindowDimensions();
  const setView = onView;
  // The games go back to where they were scrolled, once, when their size is known.
  const grid = useRef<ScrollViewInstance | null>(null);
  const restored = useRef(false);
  if (!overlay.mounted) return null;
  const room = Math.max(0, height - top - bottom);
  const board = view !== "games" && view !== "hub";
  const close = (
    <TapBox
      onPress={onClose}
      accessibilityRole="button"
      accessibilityLabel="Close the arcade"
      testID="world-arcade-close"
      look={styles.close}
      box={styles.closeTap}
    >
      <Ionicons name="close" size={18} color={glass.text} />
    </TapBox>
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        style={[
          styles.panel,
          blurBehind,
          { top, width: Math.min(380, width - 28), maxHeight: room },
          // A board's pages swipe sideways, which needs a height of its own rather than its content's.
          board && { height: Math.min(room, BOARD_HEIGHT) },
          popStyle(overlay),
        ]}
        pointerEvents={open ? "auto" : "none"}
        testID="world-arcade"
      >
        {view === "games" ? (
          <>
            <GamesPanelHeader title="Arcade" style={itemStyle(overlay, 0)}>
              <GamesActions onLeaderboard={() => setView("hub")} coins={coins} glassy />
              {close}
            </GamesPanelHeader>
            <SharpScrollView
              ref={(node) => {
                grid.current = node;
                if (!node) restored.current = false;
              }}
              style={styles.scroll}
              contentContainerStyle={styles.rows}
              scrollEventThrottle={100}
              onScroll={(e) => {
                scrollRef.current = { y: e.nativeEvent.contentOffset.y, opening };
              }}
              onContentSizeChange={() => {
                if (restored.current) return;
                restored.current = true;
                const kept = scrollRef.current;
                if (kept.opening === opening && kept.y > 0) grid.current?.scrollTo({ y: kept.y, animated: false });
              }}
            >
              <GameRows onOpen={onOpen} onGolf={() => onOpen("golf")} onParty={onOpen} nameOf={nameOf} rowStyle={(i) => itemStyle(overlay, i + 1)} />
            </SharpScrollView>
          </>
        ) : (
          <LeaderboardMenu
            view={view}
            onView={setView}
            onBack={() => {
              const back = menuBack(view);
              setView(back === "out" ? "games" : back);
            }}
            backLabel={board ? "Back to the leaderboard" : "Back to the arcade"}
            onPlay={onOpen}
            onPlayGolf={() => onOpen("golf")}
            extra={close}
            sheetTestID="world-arcade-leaderboard"
          />
        )}
      </Animated.View>
    </View>
  );
};

/** A board's height in the panel where the screen has more room than that. */
const BOARD_HEIGHT = 640;

const styles = StyleSheet.create({
  panel: {
    position: "absolute",
    left: 14,
    borderRadius: 24,
    // The web blurs the World behind the glass; a phone can't, so the panel
    // is solid there and the World's labels don't show through its text.
    backgroundColor: Platform.OS === "web" ? glass.panel : glass.panelSolid,
    borderWidth: 1.5,
    borderColor: glass.edge,
    borderTopColor: garden.arcadeScreen,
    paddingTop: 12,
    overflow: "hidden",
    transformOrigin: "top left",
  },
  // The 30pt circle in a 44pt tap box; the margins hand back what the box adds, so the header keeps its height.
  closeTap: { margin: -7, borderRadius: 22 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: glass.row },
  scroll: { flexGrow: 0 },
  rows: { paddingBottom: 10 },
});
