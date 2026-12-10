import { useEffect } from "react";
import { Platform } from "react-native";

let escapesHeld = 0;

export const escapeHeld = () => escapesHeld > 0;

/** On the web, Escape calls `onEscape` (closing a popup or a dialog); elsewhere it does nothing. */
export const useEscape = (onEscape: () => void) => {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onEscape();
    };
    escapesHeld += 1;
    window.addEventListener("keydown", onKey);
    return () => {
      escapesHeld -= 1;
      window.removeEventListener("keydown", onKey);
    };
  }, [onEscape]);
};
