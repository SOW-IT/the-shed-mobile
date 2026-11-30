import type { ReactNode } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fixedColours } from "@/theme";
import { useLandscape } from "./landscape";

/** Whether the main pointer is a finger (a phone or tablet browser). */
const touchScreen = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;

/**
 * Turns the phone to landscape while a sideways game is in front (`active`),
 * and says whether the game must still be drawn turned a quarter turn, with
 * the safe area in the game's own directions.
 *
 * On an iPhone the app turns to landscape for the game (`useLandscape`), so
 * the window is wide and the game is drawn as it is, inside the real
 * landscape safe area (the notch at one side, the home bar below). It's
 * drawn turned only while the window is still upright: for the moment the
 * phone takes to turn, or when the system won't turn it. Android stays
 * portrait, and a browser tab can't be turned by the page, so there, on a
 * phone held upright, the game is drawn turned: hold the phone sideways. A
 * desktop browser window that happens to be tall keeps the wide board.
 */
export const useSideways = (active: boolean) => {
  useLandscape(active);
  const screen = useWindowDimensions();
  const safe = useSafeAreaInsets();
  const turned = screen.height > screen.width && (Platform.OS !== "web" || touchScreen());
  // Turned a quarter turn clockwise: the notch is on the game's left.
  const insets = turned
    ? { top: safe.right, right: safe.bottom, bottom: safe.left, left: safe.top }
    : Platform.OS === "web"
      ? undefined
      : { top: safe.top, right: safe.right, bottom: safe.bottom, left: safe.left };
  return { turned, insets, screen };
};

/** The game's screen, turned a quarter turn when `turned`. */
export const Sideways = ({ turned, children }: { turned: boolean; children: ReactNode }) => {
  const screen = useWindowDimensions();
  if (!turned) return children;
  return (
    <View style={styles.fill}>
      {/* Turned about its top-left corner, not its middle: with an odd screen
          width the middle sits on half a point, which puts everything drawn
          inside half a pixel off the grid and blurs it (the cards most). */}
      <View
        style={{
          position: "absolute",
          width: screen.height,
          height: screen.width,
          left: screen.width,
          top: 0,
          transformOrigin: "top left",
          transform: [{ rotate: "90deg" }],
        }}
      >
        {children}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: "hidden", backgroundColor: fixedColours.games.letterbox },
});
