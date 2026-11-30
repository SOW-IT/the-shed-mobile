import { GameRows, GamesActions, GamesPanelHeader } from "@/components/games/GamesMenu";
import { LeaderboardBoards, LeaderboardHub, PlayButton } from "@/components/games/Leaderboard";
import { useAppTheme } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { GAME_IDS, GAME_INFO, type GameId } from "@shared/games";
import { useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { blurBehind, itemStyle, popStyle, useOverlayClock } from "./Overlays";
import { glass } from "./palette";

/**
 * The arcade's games as a panel over the World, like Settings. Nothing
 * covers the rest of the screen, so the World keeps going behind it: you can
 * still walk, chat and tap people. Picking a game goes into it. The trophy
 * turns the panel over to the leaderboard (the hub, then a game's board),
 * the same components as the leaderboard's screen, without leaving the World.
 */
export const ArcadePanel = ({
  open,
  top,
  bottom,
  coins,
  nameOf,
  onOpen,
  onClose,
}: {
  open: boolean;
  top: number;
  /** Whether to show your coins: not when the World's own chip is in sight above. */
  coins: boolean;
  /** How players' names show: the World's Names setting. */
  nameOf: (name: string) => string;
  /** Room kept free at the bottom, for the chat bar. */
  bottom: number;
  /** Goes into a game. */
  onOpen: (game: GameId) => void;
  onClose: () => void;
}) => {
  const overlay = useOverlayClock(open, GAME_IDS.length + 2);
  const { width, height } = useWindowDimensions();
  const t = useAppTheme();
  // The games, the leaderboard's hub, or one game's board.
  const [view, setView] = useState<"games" | "hub" | GameId>("games");
  // Each opening starts on the games; it changes on opening, not closing, so the panel doesn't flip as it leaves.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setView("games");
  }
  if (!overlay.mounted) return null;
  const room = Math.max(0, height - top - bottom);
  const board = view !== "games" && view !== "hub";
  const close = (
    <Pressable
      onPress={onClose}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Close the arcade"
      testID="world-arcade-close"
      style={({ pressed }) => [styles.close, pressed && styles.pressed]}
    >
      <Ionicons name="close" size={18} color={glass.text} />
    </Pressable>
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
            <SharpScrollView style={styles.scroll} contentContainerStyle={styles.rows}>
              <GameRows onOpen={onOpen} nameOf={nameOf} rowStyle={(i) => itemStyle(overlay, i + 1)} />
            </SharpScrollView>
          </>
        ) : (
          <>
            <GamesPanelHeader
              title={board ? GAME_INFO[view].title : "Leaderboard"}
              onBack={() => setView(board ? "hub" : "games")}
              backLabel={board ? "Back to the leaderboard" : "Back to the arcade"}
            >
              {board ? <PlayButton game={view} onPlay={onOpen} glassy /> : null}
              {close}
            </GamesPanelHeader>
            {/* The leaderboard is drawn in the app's theme, so it sits on a sheet of the app's background inside the glass. */}
            <View style={[styles.sheet, { backgroundColor: t.background }, board && styles.fill]} testID="world-arcade-leaderboard">
              {board ? (
                <LeaderboardBoards game={view} onGame={setView} />
              ) : (
                <SharpScrollView style={styles.scroll} contentContainerStyle={styles.hub}>
                  <LeaderboardHub onGame={setView} />
                </SharpScrollView>
              )}
            </View>
          </>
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
    paddingTop: 12,
    overflow: "hidden",
    transformOrigin: "top left",
  },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: glass.row },
  pressed: { opacity: 0.7 },
  scroll: { flexGrow: 0 },
  rows: { paddingBottom: 10 },
  fill: { flex: 1 },
  sheet: { flexShrink: 1, marginHorizontal: 8, marginBottom: 8, borderRadius: 18, overflow: "hidden" },
  hub: { padding: 12 },
});
