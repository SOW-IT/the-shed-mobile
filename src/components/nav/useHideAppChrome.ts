import { useScreenInFront } from "@/components/games/FocusedStatusBar";
import { useEffect } from "react";
import { holdAppChrome } from "./appChrome";

/**
 * Hides the app's chrome while `on`, this is mounted, and its screen is in
 * front: a route pushed over it (a link from chat, say) gets its sidebar
 * and drawer back while it covers the screen. Outside a navigator it
 * always counts.
 */
export const useHideAppChrome = (on: boolean) => {
  const hold = useScreenInFront() && on;
  useEffect(() => (hold ? holdAppChrome() : undefined), [hold]);
};
