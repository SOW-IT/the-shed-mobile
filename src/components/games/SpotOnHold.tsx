import Ionicons from "@expo/vector-icons/Ionicons";
import { fonts } from "@/theme";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, type GestureResponderEvent, type LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { webStyle } from "@/lib/webOnly";
import { spotOnColours as c } from "./spotOnColours";

/** How long Lock it in is held (Daniel, 15 Dec 2026: "they need to hold it for 3 seconds"). */
const HOLD_MS = 3000;
/** How long "Locked in!" shows at least before the turn moves on (and on, until the finger is lifted). */
const LOCKED_MS = 500;
/** How long "Too quick!" stays up after an early let-go. */
const EARLY_MS = 2000;

type Phase = "idle" | "holding" | "early" | "done";

/** On the web, no text selection or callout over a held button. */
const noSelect = webStyle(Platform.OS === "web" ? { userSelect: "none", WebkitTouchCallout: "none" } : {});

/** The web's long press: nothing to do, but having one keeps the hold through the browser's contextmenu. */
const keepHolding = () => undefined;

const haptic = (kind: "tick" | "done" | "early") => {
  if (Platform.OS === "web") return;
  const felt =
    kind === "tick"
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      : Haptics.notificationAsync(kind === "done" ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
  felt.catch(() => undefined);
};

/**
 * Lock it in, held for HOLD_MS: a bar fills left to right and counts down
 * the seconds, with a tap of haptics each second and a buzz at the end; let
 * go early and it drains ("Too quick!"). `progress` is shared with the dial,
 * whose rim fills gold with it, where the finger doesn't cover it.
 * `onHolding` says when a hold starts and stops, so the dial can stay still
 * under it. VoiceOver's activate locks at once (holding is awkward with it),
 * unless `canActivate` says the step has only just opened, and on the web
 * Space or Enter can be held instead, while nothing else has the focus.
 */
export const SpotOnHold = ({
  progress,
  onLock,
  onHolding,
  keys = true,
  canActivate = () => true,
}: {
  progress: Animated.Value;
  onLock: () => void;
  onHolding: (holding: boolean) => void;
  /** Whether the web's Space and Enter hold it (not while a question is up over it: one held as it opens is let go). */
  keys?: boolean;
  /** Whether VoiceOver's activate may lock it now: a second tap on Hide it lands here. */
  canActivate?: () => boolean;
}) => {
  const [phase, setPhase] = useState<Phase>("idle");
  const [left, setLeft] = useState(3);
  const [width, setWidth] = useState(0);
  const phaseRef = useRef<Phase>("idle");
  // Whether a finger (or the web's key) is on it now, and whether "Locked in!" has shown long enough.
  const pressed = useRef(false);
  const shown = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const go = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  // The seconds left, from how far the bar has filled; a tap of haptics as each one passes.
  useEffect(() => {
    const id = progress.addListener(({ value }) => {
      if (phaseRef.current !== "holding") return;
      const seconds = Math.max(1, Math.ceil((1 - value) * (HOLD_MS / 1000) - 1e-6));
      setLeft((was) => {
        if (seconds < was) haptic("tick");
        return seconds;
      });
    });
    return () => progress.removeListener(id);
  }, [progress]);
  useEffect(
    () => () => {
      for (const timer of timers.current) clearTimeout(timer);
      progress.stopAnimation();
    },
    [progress]
  );

  // The turn moves on once "Locked in!" has shown for LOCKED_MS and the finger
  // is off: the reveal takes this button away, and on iOS a button taken away
  // under a finger left the next tap (on Next, where this was) unanswered.
  const locked = useRef(false);
  const lockOnce = () => {
    if (locked.current) return;
    locked.current = true;
    onLock();
  };
  const finish = () => {
    if (phaseRef.current === "done") return;
    progress.stopAnimation();
    progress.setValue(1);
    go("done");
    // The dial stays still from here, however it was locked (VoiceOver's or a screen reader's activate holds nothing): a turn made in the half second before the reveal would be lost.
    onHolding(true);
    haptic("done");
    timers.current.push(
      setTimeout(() => {
        shown.current = true;
        if (!pressed.current) lockOnce();
      }, LOCKED_MS)
    );
  };

  // Whether a finger, mouse or key started a press since the web's last click: a click with none is a screen reader's.
  const pressedSinceClick = useRef(false);
  const start = () => {
    pressed.current = true;
    pressedSinceClick.current = true;
    if (phaseRef.current === "holding" || phaseRef.current === "done") return;
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
    go("holding");
    setLeft(3);
    onHolding(true);
    haptic("tick");
    // Every hold is the whole 3 seconds, from empty: one started again during the let-go's rewind doesn't carry on from where it was.
    progress.stopAnimation();
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
      if (finished) finish();
    });
  };

  const release = () => {
    pressed.current = false;
    if (phaseRef.current === "done" && shown.current) lockOnce();
    if (phaseRef.current !== "holding") return;
    progress.stopAnimation();
    go("early");
    onHolding(false);
    haptic("early");
    Animated.timing(progress, { toValue: 0, duration: 250, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
    timers.current.push(
      setTimeout(() => {
        if (phaseRef.current === "early") go("idle");
      }, EARLY_MS)
    );
  };

  // The web: Space or Enter held down holds it, when the focus is on it or on
  // nothing (Enter on the close chip is the chip's). The keys reach the latest
  // start and release through a ref. A hold whose key-up can't arrive is let
  // go: the leave question opening over it, or the window losing the focus.
  const handlers = useRef({ start, release });
  useEffect(() => {
    handlers.current = { start, release };
  });
  useEffect(() => {
    if (!keys) {
      handlers.current.release();
      return;
    }
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    // Which key is holding it: its key-up lets go wherever the focus has moved to since (Tab while holding).
    let heldKey: string | null = null;
    const isHoldKey = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return false;
      const focus = document.activeElement;
      return !focus || focus === document.body || focus.getAttribute("data-testid") === "spot-on-lock";
    };
    const down = (event: KeyboardEvent) => {
      if (!isHoldKey(event)) return;
      event.preventDefault();
      if (event.repeat) return;
      heldKey = event.key;
      handlers.current.start();
    };
    const up = (event: KeyboardEvent) => {
      if (event.key !== heldKey && !isHoldKey(event)) return;
      if (event.key === heldKey) heldKey = null;
      event.preventDefault();
      handlers.current.release();
    };
    const blur = () => handlers.current.release();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [keys]);

  // The web: a screen reader's activate is a click with nothing held (its
  // detail 0), and locks at once, as VoiceOver's does in the app. A finger's
  // or the mouse's own click after a hold does nothing: the hold has run.
  const webClick = (event: GestureResponderEvent) => {
    const native: unknown = event.nativeEvent;
    const bare = typeof MouseEvent !== "undefined" && native instanceof MouseEvent && native.type === "click" && (native.detail === 0 || !pressedSinceClick.current);
    pressedSinceClick.current = false;
    if (bare && canActivate()) finish();
  };

  const label =
    phase === "done" ? "Locked in!" : phase === "early" ? "Too quick! Hold for 3 seconds" : phase === "holding" ? `Keep holding… ${left}` : "Hold for 3 seconds to lock it in";
  const fill = progress.interpolate({ inputRange: [0, 1], outputRange: [0, width], extrapolate: "clamp" });
  const content = (colour: string) => (
    <View style={[styles.content, { width }]}>
      {phase === "idle" ? <Ionicons name="lock-closed" size={20} color={colour === c.word ? c.button : colour} /> : null}
      {phase === "done" ? <Ionicons name="checkmark" size={24} color={colour} /> : null}
      <Text style={[styles.label, { color: colour }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
        {label}
      </Text>
    </View>
  );
  return (
    <Pressable
      onPressIn={start}
      onPressOut={release}
      onPress={Platform.OS === "web" ? webClick : undefined}
      // On the web a long press fires contextmenu (Chrome on Android, Windows
      // touch), which ends the press, so every hold said "Too quick!". With an
      // onLongPress react-native-web keeps the press and stops the menu.
      onLongPress={Platform.OS === "web" ? keepHolding : undefined}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      accessibilityRole="button"
      // The button's label is the only text VoiceOver (and the iOS check) reads in it, so it carries the state.
      accessibilityLabel={phase === "idle" ? "Lock it in" : `Lock it in: ${label}`}
      accessibilityHint="Hold for 3 seconds to lock in the guess"
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === "activate" && canActivate()) finish();
      }}
      testID="spot-on-lock"
      // On the web, no text selection over a held button.
      style={[styles.hold, phase === "done" && styles.holdDone, phase === "early" && styles.holdEarly, noSelect]}
    >
      {phase === "done" ? null : <Animated.View style={[styles.fill, { width: fill }, phase === "early" && styles.fillEarly]} />}
      {content(c.word)}
      {/* The label again, dark, over the filled part only: readable on both. */}
      {phase === "holding" ? (
        <Animated.View style={[styles.over, { width: fill }]} pointerEvents="none">
          {content(c.onButton)}
        </Animated.View>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  hold: { height: 64, borderRadius: 32, borderWidth: 2, borderColor: c.holdEdge, backgroundColor: c.card, overflow: "hidden", justifyContent: "center" },
  holdDone: { backgroundColor: c.got, borderColor: c.right },
  holdEarly: { borderColor: c.early },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: c.button },
  fillEarly: { opacity: 0.55 },
  over: { position: "absolute", left: 0, top: 0, bottom: 0, overflow: "hidden" },
  content: { position: "absolute", left: 0, top: 0, bottom: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 16 },
  label: { flexShrink: 1, fontFamily: fonts.display, fontSize: 19, textAlign: "center" },
});
