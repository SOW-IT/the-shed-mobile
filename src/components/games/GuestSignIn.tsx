import { SignInMenu } from "@/components/nav/SignInMenu";
import { Btn } from "@/components/ui";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { useOffline } from "@/hooks/useOffline";
import { useBests } from "@/lib/games/gameStorage";
import { guestLine, menuPlace } from "@/lib/games/guestSignIn";
import { fonts, spacing, typography, useAppTheme } from "@/theme";
import { worldColours } from "@/worldColours";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from "react-native";
import { bestOnGame, type GameId } from "../../../shared/games";

const { hud } = worldColours;

/** Sign in, opening the app's sign-in menu under the button. */
const SignInButton = ({ tint }: { tint?: { bg: string; text: string; onDark: boolean } }) => {
  const button = useRef<ViewInstance>(null);
  const screen = useWindowDimensions();
  const [at, setAt] = useState({ x: 0, y: 0, width: 0, height: 0 });
  return (
    <SignInMenu anchor={(menuHeight) => menuPlace(at, screen, menuHeight)}>
      {(open) => (
        <View ref={button} collapsable={false} testID="guest-sign-in">
          <Btn
            title="Sign in"
            icon="log-in-outline"
            tint={tint}
            onPress={() =>
              button.current?.measureInWindow((x, y, width, height) => {
                setAt({ x, y, width, height });
                open();
              })
            }
          />
        </View>
      )}
    </SignInMenu>
  );
};

/** On the Games list signed out, where the coins and the leaderboard would be. */
export const GuestSignIn = () => {
  const offline = useOffline();
  return (
    <View style={styles.card} testID="games-guest">
      <Ionicons name="trophy" size={18} color={hud.accent} />
      <Text style={styles.cardText}>{guestLine("list", offline)}</Text>
      {offline ? null : <SignInButton tint={{ bg: hud.accent, text: hud.onAccent, onDark: true }} />}
    </View>
  );
};

/** In place of every board signed out; `game` is the board asked for, or null for the hub. */
export const GuestBoard = ({ game }: { game: GameId | null }) => {
  const t = useAppTheme();
  const offline = useOffline();
  const bests = useBests();
  const best = game ? bestOnGame(bests, game) : 0;
  return (
    <SharpScrollView style={styles.scroll} contentContainerStyle={styles.board} showsVerticalScrollIndicator={false}>
      <Ionicons name="trophy-outline" size={30} color={t.accent} />
      <Text style={[typography.body, styles.line, { color: t.text }]} testID="leaderboard-guest">
        {guestLine("board", offline)}
      </Text>
      {best > 0 ? (
        <Text style={[typography.label, styles.line, { color: t.muted }]} testID="leaderboard-guest-best">
          Your best on this device: {best.toLocaleString()}
        </Text>
      ) : null}
      {offline ? null : <SignInButton />}
    </SharpScrollView>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 10,
    borderRadius: 20,
    backgroundColor: hud.card,
    borderWidth: 2.5,
    borderColor: hud.forest,
  },
  cardText: { flex: 1, fontFamily: fonts.display, fontSize: 14, lineHeight: 18, color: hud.forest },
  scroll: { flexGrow: 0 },
  board: { alignItems: "center", gap: spacing.md, paddingVertical: spacing.xl, paddingHorizontal: spacing.lg },
  line: { textAlign: "center", maxWidth: 300 },
});
