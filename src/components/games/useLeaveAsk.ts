import { useEffect, useEffectEvent, useState } from "react";
import { Platform } from "react-native";

/**
 * A back from outside the screen (the browser's back, the iOS swipe) that
 * the route held. Each one bumps `asks`; `onStay` lets it go unanswered.
 */
export type BackGuard = { asks: number; onStay: () => void };

/**
 * Every way back out of Café Games or Guess! asks first, in the picker,
 * mid-game and after a game alike: the back button, Escape on web, and
 * whatever back the route holds (`guard`). Leave then does what that back
 * would have: out of a game to the picker, out of the picker to wherever it
 * was opened from.
 */
/** `askedAtStart`: opened on the question, as a game carried on after the app closed is (keptGame.ts). */
export const useLeaveAsk = (guard: BackGuard | undefined, askedAtStart = false) => {
  const asks = guard?.asks ?? 0;
  const [askedHere, setAskedHere] = useState(askedAtStart);
  const [answered, setAnswered] = useState(asks);
  const asking = askedHere || asks !== answered;
  const ask = () => setAskedHere(true);
  const stay = () => {
    setAskedHere(false);
    setAnswered(asks);
    guard?.onStay();
  };
  // On web, Escape is a back too: it asks, and while the question is up it
  // answers Stay. It's taken before any modal sees it, both the dialog's and
  // the one around the screen offline, which would otherwise close too.
  const onEscape = useEffectEvent(() => (asking ? stay() : ask()));
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onEscape();
    };
    window.addEventListener("keyup", onKey, true);
    return () => window.removeEventListener("keyup", onKey, true);
  }, []);
  return { asking, ask, stay };
};

