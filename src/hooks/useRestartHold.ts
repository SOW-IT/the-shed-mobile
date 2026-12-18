import { useEffect } from "react";
import { holdRestart } from "@/lib/restartHold";

/**
 * Holds back an update's restart while `active`. `game`: an open game, which
 * keeps itself on the phone (useKeepGame), so after a long time away from
 * the app the update goes ahead and the game carries on after it.
 */
export function useRestartHold(active: boolean, { game = false }: { game?: boolean } = {}): void {
  useEffect(() => (active ? holdRestart({ game }) : undefined), [active, game]);
}
