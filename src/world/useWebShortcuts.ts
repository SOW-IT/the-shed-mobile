import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { escapeHeld } from "./useEscape";
import { shortcutOf, typingIn, type KeysPlace, type Shortcut } from "./webKeys";

export const useWebShortcuts = (on: boolean, where: KeysPlace, onShortcut: (shortcut: Shortcut) => boolean) => {
  const latest = useRef(onShortcut);
  useEffect(() => {
    latest.current = onShortcut;
  });
  useEffect(() => {
    if (!on || Platform.OS !== "web" || typeof window === "undefined") return;
    const down = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || escapeHeld() || typingIn(event.target)) return;
      const shortcut = shortcutOf(event, where);
      if (shortcut && latest.current(shortcut)) event.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [on, where]);
};
