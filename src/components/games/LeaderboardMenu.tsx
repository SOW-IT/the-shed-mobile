import { useAppTheme } from "@/theme";
import { worldColours } from "@/worldColours";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSydneyToday } from "@/hooks/useMinuteTick";
import { GOLF_TITLE, type LeaderboardView } from "@/lib/games/leaderboardMenu";
import { GAME_INFO, type GameId } from "../../../shared/games";
import { FocusedStatusBar } from "./FocusedStatusBar";
import { GamesPanelHeader } from "./GamesMenu";
import { useSignedOut } from "@/hooks/useSignedOut";
import { GolfBoards } from "./GolfResults";
import { GuestBoard } from "./GuestSignIn";
import { LeaderboardBoards, LeaderboardHub, PlayButton } from "./Leaderboard";
import { OnlineBanner } from "./OnlineBanner";
import { webStyle } from "@/lib/webOnly";

const { glass } = worldColours;


/** The web blurs what's behind the glass. */
const blurBehind = webStyle(Platform.OS === "web" ? { backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } : {});

/**
 * The leaderboard as the World's arcade shows it, inside a glass panel: the
 * title bar (back, the game's name, Play, and whatever `extra` the host adds,
 * such as a close button), over the hub or a game's board on a sheet of the
 * app's background. The arcade, the Games screen, a game's own Leaderboard
 * button and a link to a board all show this one. Signed out there are no
 * boards: the same menu says to sign in, with your own best on this device.
 */
export const LeaderboardMenu = ({
  view,
  onView,
  onBack,
  backLabel,
  onPlay,
  onPlayGolf,
  extra = null,
  sheetTestID = "leaderboard-menu",
  backTestID,
}: {
  view: LeaderboardView;
  onView: (view: LeaderboardView) => void;
  onBack: () => void;
  backLabel: string;
  onPlay: (game: GameId) => void;
  onPlayGolf?: () => void;
  extra?: ReactNode;
  sheetTestID?: string;
  backTestID?: string;
}) => {
  const t = useAppTheme();
  const signedOut = useSignedOut();
  const today = useSydneyToday();
  const board = view !== "hub";
  return (
    <>
      <GamesPanelHeader title={view === "golf" ? GOLF_TITLE : board ? GAME_INFO[view].title : "Leaderboard"} onBack={onBack} backLabel={backLabel} titleTestID="leaderboard-title" backTestID={backTestID}>
        {view === "golf" ? (
          onPlayGolf ? <PlayButton title={GOLF_TITLE} onPlay={onPlayGolf} glassy /> : null
        ) : board ? (
          <PlayButton title={GAME_INFO[view].title} onPlay={() => onPlay(view)} glassy />
        ) : null}
        {extra}
      </GamesPanelHeader>
      {/* The leaderboard is drawn in the app's theme, so it sits on a sheet of the app's background inside the glass. */}
      <View style={[styles.sheet, { backgroundColor: t.background }, board && !signedOut && styles.fill]} testID={sheetTestID}>
        {signedOut ? (
          <GuestBoard game={board && view !== "golf" ? view : null} />
        ) : view === "golf" ? (
          <View style={styles.golf}>
            <GolfBoards today={today} from="daily" />
          </View>
        ) : board ? (
          <LeaderboardBoards game={view} onGame={onView} />
        ) : (
          <SharpScrollView style={styles.scroll} contentContainerStyle={styles.hub} showsVerticalScrollIndicator={false}>
            <LeaderboardHub onGame={onView} />
          </SharpScrollView>
        )}
      </View>
    </>
  );
};

/**
 * The leaderboard's menu on a screen of its own: the glass panel over the
 * Games screen's sky, filling it. The Games screen turns over to this, a game
 * shows it over itself, and a link to the leaderboard opens it.
 */
export const LeaderboardScreen = (props: Parameters<typeof LeaderboardMenu>[0]) => {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen} testID="leaderboard-screen">
      {/* The page is daylight in both themes, like the Games screen. */}
      <FocusedStatusBar style="dark" />
      <View style={styles.lawn} pointerEvents="none" />
      <View style={[styles.page, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
        <View style={[styles.panel, blurBehind]}>
          <LeaderboardMenu backTestID="leaderboard-back" {...props} />
        </View>
      </View>
      <OnlineBanner />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: worldColours.sky },
  lawn: { position: "absolute", left: 0, right: 0, bottom: 0, height: "32%", backgroundColor: worldColours.lawn, borderTopWidth: 3, borderTopColor: worldColours.stripe },
  page: { flex: 1, width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 14 },
  panel: { flex: 1, borderRadius: 24, backgroundColor: glass.panel, borderWidth: 1.5, borderColor: glass.edge, paddingTop: 12, overflow: "hidden" },
  fill: { flex: 1 },
  scroll: { flexGrow: 0 },
  sheet: { flexShrink: 1, marginHorizontal: 8, marginBottom: 8, borderRadius: 18, overflow: "hidden" },
  hub: { padding: 12 },
  golf: { flex: 1, paddingTop: 12 },
});
