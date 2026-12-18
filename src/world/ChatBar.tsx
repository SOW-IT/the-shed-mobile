import Ionicons from "@expo/vector-icons/Ionicons";
import { EMOTE_TRAY, EMOTES, MAX_SAY_LENGTH, TYPING_REFRESH_MS } from "@shared/world";
import { useEffect, useRef, useState } from "react";
import { Animated, Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, type TextInputInstance, View } from "react-native";
import { itemStyle, popStyle, useOverlayClock } from "./Overlays";
import { hud } from "./palette";
import { popShadow } from "./popShadow";

export const CHAT_BAR_HEIGHT = 54;

const EmoteTray = ({ open, onEmote }: { open: boolean; onEmote: (id: string) => void }) => {
  const overlay = useOverlayClock(open, EMOTE_TRAY.length);
  if (!overlay.mounted) return null;
  return (
    <Animated.View style={[styles.tray, popStyle(overlay)]} pointerEvents={open ? "auto" : "none"} testID="world-emote-tray">
      {EMOTE_TRAY.map((id, i) => (
        <Animated.View key={id} style={[styles.trayCell, itemStyle(overlay, i)]}>
          <Pressable
            onPress={() => onEmote(id)}
            accessibilityRole="button"
            accessibilityLabel={`Emote: ${EMOTES[id].label}`}
            testID={`world-emote-${id}`}
            style={({ pressed }) => [styles.trayItem, pressed && styles.pressed]}
          >
            <Text style={styles.trayEmoji}>{EMOTES[id].icon}</Text>
          </Pressable>
        </Animated.View>
      ))}
    </Animated.View>
  );
};

export const ChatBar = ({
  keyboardOpen,
  tray,
  onTray,
  onEmote,
  say,
  typing,
  onTypingAt,
  serverNow,
  onNote,
  savedDraft,
  keepDraft,
  onFocusChat,
  onBlurChat,
  autoFocus,
  focusAsked = 0,
  onClose,
}: {
  keyboardOpen: boolean;
  tray: boolean;
  onTray: (open: boolean) => void;
  onEmote: (id: string) => void;
  say: (text: string) => Promise<string | null>;
  typing: (on: boolean) => void;
  onTypingAt: (at: number | null) => void;
  serverNow: () => number;
  onNote: (note: string) => void;
  savedDraft: () => string;
  keepDraft: (text: string, onlyIfEmpty?: boolean) => void;
  /** The chat box took focus, which on a phone brings up the keyboard (web doesn't report that keyboard). */
  onFocusChat?: () => void;
  onBlurChat?: () => void;
  /** Focus the box as soon as the bar shows (the bar was hidden behind a button). */
  autoFocus?: boolean;
  focusAsked?: number;
  onClose?: () => void;
}) => {
  const [draft, setDraftState] = useState(savedDraft);
  const setDraft = (text: string) => {
    setDraftState(text);
    keepDraft(text);
  };
  const shownAt = useRef<number | null>(null);
  const input = useRef<TextInputInstance>(null);
  const focusSeen = useRef(focusAsked);
  useEffect(() => {
    if (focusAsked === focusSeen.current) return;
    focusSeen.current = focusAsked;
    input.current?.focus();
  }, [focusAsked]);
  const close = () => {
    input.current?.blur();
    onClose?.();
  };

  const hideTyping = () => {
    if (shownAt.current !== null) onTypingAt(null);
    shownAt.current = null;
  };

  const markTyping = (on: boolean) => {
    typing(on);
    if (!on) {
      hideTyping();
      return;
    }
    const at = serverNow();
    if (shownAt.current !== null && at - shownAt.current < TYPING_REFRESH_MS) return;
    shownAt.current = at;
    onTypingAt(at);
  };

  const editDraft = (text: string) => {
    setDraft(text);
    markTyping(text.trim() !== "");
  };

  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    hideTyping();
    const problem = await say(text);
    if (problem) {
      onNote(problem);
      keepDraft(text, true);
      setDraftState((current) => (current === "" ? text : current));
    }
  };

  const remaining = MAX_SAY_LENGTH - draft.length;
  const showCount = remaining <= 20;

  return (
    <>
      <EmoteTray
        open={tray}
        onEmote={(id) => {
          onTray(false);
          onEmote(id);
        }}
      />
      <View style={styles.chat}>
        {keyboardOpen ? (
          <Pressable
            onPress={Keyboard.dismiss}
            accessibilityRole="button"
            accessibilityLabel="Hide keyboard"
            testID="world-keyboard-close"
            style={({ pressed }) => [styles.emoTap, pressed && styles.pressed]}
          >
            <View style={styles.emo}><Ionicons name="close" size={20} color={hud.forest} /></View>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => onTray(!tray)}
            accessibilityRole="button"
            accessibilityLabel="Emotes"
            testID="world-emotes"
            style={({ pressed }) => [styles.emoTap, pressed && styles.pressed]}
          >
            <View style={styles.emo}><Text style={styles.emoText}>🌸</Text></View>
          </Pressable>
        )}
        <TextInput
          ref={input}
          value={draft}
          onChangeText={editDraft}
          autoFocus={autoFocus}
          onFocus={() => {
            onTray(false);
            onFocusChat?.();
            if (draft.trim()) markTyping(true);
          }}
          onBlur={() => {
            markTyping(false);
            onBlurChat?.();
          }}
          placeholder="Talk to everyone in the World…"
          placeholderTextColor={hud.placeholder}
          maxLength={MAX_SAY_LENGTH}
          returnKeyType="send"
          onSubmitEditing={() => (draft.trim() || Platform.OS !== "web" ? void send() : close())}
          onKeyPress={(e) => {
            if (e.nativeEvent.key === "Escape") close();
          }}
          submitBehavior="submit"
          style={styles.input}
          accessibilityLabel="Talk to everyone in the World"
          testID="world-chat-input"
        />
        {showCount ? (
          <Text style={[styles.count, remaining <= 0 && styles.countAtLimit]} accessibilityLabel={`${Math.max(0, remaining)} characters left`}>
            {Math.max(0, remaining)}
          </Text>
        ) : null}
        <Pressable
          onPress={() => void send()}
          accessibilityRole="button"
          accessibilityLabel="Send"
          testID="world-send"
          style={({ pressed }) => [styles.sendTap, pressed && styles.pressed]}
        >
          <View style={styles.send}>
            <Ionicons name="arrow-up" size={20} color={hud.onAccent} />
          </View>
        </Pressable>
      </View>
    </>
  );
};

const ink = { borderWidth: 2.5, borderColor: hud.forest };
const pop = popShadow();

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  tray: {
    flexDirection: "row",
    gap: 6,
    backgroundColor: hud.card,
    borderRadius: 22,
    padding: 8,
    transformOrigin: "bottom left",
    ...ink,
    ...pop,
  },
  trayCell: { flex: 1 },
  trayItem: { height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: hud.accentSoft },
  trayEmoji: { fontSize: 28 },
  chat: {
    height: CHAT_BAR_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: hud.card,
    borderRadius: 27,
    paddingHorizontal: 6,
    ...ink,
    ...pop,
    shadowOffset: { width: 0, height: 4 },
  },
  emo: { width: 38, height: 38, borderRadius: 19, backgroundColor: hud.accentSoft, alignItems: "center", justifyContent: "center" },
  // The bar's round buttons take a 44pt tap (the web has no hitSlop); the margins give back what the box adds, so nothing moves.
  emoTap: { width: 44, height: 44, borderRadius: 22, marginHorizontal: -3, alignItems: "center", justifyContent: "center" },
  sendTap: { width: 44, height: 44, borderRadius: 22, marginHorizontal: -2, alignItems: "center", justifyContent: "center" },
  emoText: { fontSize: 20 },
  input: { flex: 1, minHeight: 44, fontSize: 15.5, color: hud.forest, paddingVertical: 8 },
  count: { fontSize: 11.5, fontWeight: "700", color: hud.placeholder, fontVariant: ["tabular-nums"] },
  countAtLimit: { color: hud.accent },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: hud.accent,
    alignItems: "center",
    justifyContent: "center",
    ...ink,
  },
});
