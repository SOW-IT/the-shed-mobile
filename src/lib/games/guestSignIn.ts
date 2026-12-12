// What the games say to someone signed out, where the leaderboard would be.

/** On the Games list, or where a board would be. Offline there's no signing in, so it says when. */
export const guestLine = (where: "list" | "board", offline: boolean): string => {
  const then = where === "list" ? "to put your scores on the leaderboard." : "to see the leaderboard and put your scores on it.";
  return offline ? `Sign in when you're back online ${then}` : `Sign in ${then}`;
};

/** The sign-in menu's widest. Its height depends on the phone's text size, so it's measured. */
const MENU_WIDTH = 300;
const GAP = 8;

type Box = { x: number; y: number; width: number; height: number };

/** The sign-in menu's top left: under the button, moved in to stay on the screen. */
export const menuPlace = (button: Box, screen: { width: number; height: number }, menuHeight: number): { top: number; left: number } => ({
  top: Math.max(GAP, Math.min(button.y + button.height + GAP, screen.height - menuHeight - GAP)),
  left: Math.max(GAP, Math.min(button.x, screen.width - MENU_WIDTH - GAP)),
});
