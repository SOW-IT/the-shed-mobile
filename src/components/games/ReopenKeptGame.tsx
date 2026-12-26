import { type Href, useGlobalSearchParams, usePathname, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { gameToReopen, keptRoute, plainStart, saveId } from "@/lib/games/keptGame";
import { allKept, noteReopened, reopenedSave } from "@/lib/games/keptGameStore";

/**
 * On a cold start, opens the game the app closed in (an update's restart, iOS
 * closing it in the background, a crash), so the player lands back in it,
 * paused, instead of on the home screen. Only when the app starts where it
 * always does: a link or a notification opens what it was for, and a game a
 * link opens carries on by itself.
 */
export const ReopenKeptGame = () => {
  const router = useRouter();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const [plain] = useState(() => plainStart(pathname, params));
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (!plain) return;
    const kept = gameToReopen(allKept(), Date.now(), reopenedSave());
    if (!kept) return;
    noteReopened(saveId(kept));
    router.push(keptRoute(kept.kind) as Href);
  }, [plain, router]);
  return null;
};
