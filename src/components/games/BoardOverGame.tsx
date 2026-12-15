import { fixedColours } from "@/theme";
import { worldColours } from "@/worldColours";
import { useEffect, useRef } from "react";
import { Platform, Pressable, StyleSheet, View, type ViewInstance } from "react-native";
import type { LeaderboardView } from "@/lib/games/leaderboardMenu";
import { domNode, webStyle } from "@/lib/webOnly";
import type { GameId } from "../../../shared/games";
import { LeaderboardMenu } from "./LeaderboardMenu";
import { useWebKeys } from "./useGameLoop";

const { glass } = worldColours;
const GAP = 14;

/** The web blurs what's behind the glass. */
const blurBehind = webStyle(Platform.OS === "web" ? { backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } : {});

/**
 * The leaderboard over a game, from the trophy at the top of its screen: the
 * leaderboard's glass panel on a dimmed game. Drawn in place rather than in
 * a modal, so a sideways game shows it the way the game is turned (a modal
 * is its own window, upright). Back, a tap beside the panel or Escape closes
 * it to the game where you were.
 */
export const BoardOverGame = ({
  view,
  onView,
  onClose,
  onPlay,
  insets,
}: {
  view: LeaderboardView;
  onView: (view: LeaderboardView) => void;
  onClose: () => void;
  onPlay: (game: GameId) => void;
  /** The screen's safe area, in the game's own directions: the panel keeps clear of the notch. */
  insets: { top: number; right: number; bottom: number; left: number };
}) => {
  useWebKeys((key, down, event) => {
    if (key !== "Escape" || !down) return;
    event.preventDefault();
    onClose();
  });
  // On the web, focus moves into the board: keys go to it, not to the trophy
  // behind (whose Space would open it again), and when the board closes focus
  // goes back to the page, so Space reaches the game.
  const panel = useRef<ViewInstance>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = domNode(panel.current);
    node?.setAttribute("tabindex", "-1");
    node?.focus({ preventScroll: true });
  }, []);
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.room,
        { paddingTop: insets.top + GAP, paddingRight: insets.right + GAP, paddingBottom: insets.bottom + GAP, paddingLeft: insets.left + GAP },
      ]}
      accessibilityViewIsModal
      role="dialog"
      aria-modal
      aria-label="Leaderboard"
      testID="game-leaderboard-panel"
    >
      <Pressable
        style={[StyleSheet.absoluteFill, styles.dim]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close the leaderboard"
        testID="game-leaderboard-dim"
      />
      <View ref={panel} style={[styles.panel, blurBehind]}>
        <LeaderboardMenu
          view={view}
          onView={onView}
          onBack={onClose}
          backLabel="Back to the game"
          backTestID="game-leaderboard-close"
          onPlay={onPlay}
          sheetTestID="game-leaderboard-sheet"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  room: { zIndex: 30, alignItems: "center", justifyContent: "center" },
  dim: { backgroundColor: fixedColours.games.scrim },
  panel: {
    flex: 1,
    width: "100%",
    maxWidth: 560,
    maxHeight: 720,
    borderRadius: 24,
    backgroundColor: glass.panel,
    borderWidth: 1.5,
    borderColor: glass.edge,
    paddingTop: 12,
    overflow: "hidden",
  },
});
