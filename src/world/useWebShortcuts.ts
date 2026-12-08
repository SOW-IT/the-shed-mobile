import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { keyCapturing } from "./keyBindings";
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
      if (event.repeat || event.defaultPrevented || keyCapturing() || escapeHeld() || typingIn(event.target)) return;
      const shortcut = shortcutOf(event, where);
      if (!shortcut || !latest.current(shortcut)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [on, where]);
};
