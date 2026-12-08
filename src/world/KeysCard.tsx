import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { fonts } from "@/theme";
import { capturedKey, currentBindings, DEFAULT_BINDINGS, keyLabel, rebind, setBindings, setKeyCapturing, type KeyAction } from "./keyBindings";
import { glass, hud } from "./palette";
import { TapBox } from "./plains/TapBox";
import { useKeyBindings } from "./useKeyBindings";
import { allKeys, type KeysPlace } from "./webKeys";

const REFUSED_MS = 1500;

const useKeyCapture = (action: KeyAction | null, onDone: () => void, onRefused: () => void) => {
  useEffect(() => {
    if (action === null || Platform.OS !== "web" || typeof window === "undefined") return;
    setKeyCapturing(true);
    const down = (event: KeyboardEvent) => {
      const caught = capturedKey(event);
      if (caught.kind === "ignore") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (caught.kind === "refuse") return onRefused();
      if (caught.kind === "key") setBindings(rebind(currentBindings(), action, caught.key));
      onDone();
    };
    window.addEventListener("keydown", down, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      setKeyCapturing(false);
    };
  }, [action, onDone, onRefused]);
};

export const KeysCard = ({ where, onClose }: { where: KeysPlace; onClose: () => void }) => {
  const bindings = useKeyBindings();
  const [waiting, setWaiting] = useState<KeyAction | null>(null);
  const [refused, setRefused] = useState<number | null>(null);
  const done = useCallback(() => setWaiting(null), []);
  const refuse = useCallback(() => setRefused(Date.now()), []);
  useKeyCapture(waiting, done, refuse);
  useEffect(() => {
    if (refused === null) return;
    const timer = setTimeout(() => setRefused(null), REFUSED_MS);
    return () => clearTimeout(timer);
  }, [refused]);
  return (
    <View style={styles.scrim} testID="world-keys-card">
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close the keys" onPress={onClose} />
      <View style={styles.card} accessibilityViewIsModal>
        <View style={styles.header}>
          <View style={styles.icon}>
            <Ionicons name="keypad" size={18} color={hud.onAccent} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            Keys
          </Text>
          <View style={styles.grow} />
          <TapBox onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" look={styles.close} testID="world-keys-close">
            <Ionicons name="close" size={18} color={glass.text} />
          </TapBox>
        </View>
        <Text style={styles.hint}>{waiting ? (refused ? "That key can't be used. Press another, or Esc to cancel." : "Press a key, or Esc to cancel.") : "Click a key to change it."}</Text>
        <SharpScrollView style={styles.scroll}>
          {allKeys(bindings).map((row) => (
            <View key={row.does} style={styles.row} testID="world-keys-row">
              <View style={styles.keys}>
                {row.action === null ? (
                  <Text style={styles.fixed}>{row.shown}</Text>
                ) : (
                  <>
                    {row.extra && row.extraFirst ? <Text style={styles.fixed}>{`${row.extra} or`}</Text> : null}
                    <Pressable
                      onPress={() => setWaiting((was) => (was === row.action ? null : row.action))}
                      accessibilityRole="button"
                      accessibilityLabel={`${row.does}: ${keyLabel(bindings[row.action])}. Change`}
                      style={[styles.keyButton, waiting === row.action ? styles.keyWaiting : null]}
                      testID={`world-keys-bind-${row.action}`}
                    >
                      <Text style={styles.keyText}>{waiting === row.action ? "Press a key" : keyLabel(bindings[row.action])}</Text>
                    </Pressable>
                    {row.extra && !row.extraFirst ? <Text style={styles.fixed}>{`or ${row.extra}`}</Text> : null}
                  </>
                )}
              </View>
              <Text style={styles.does}>{row.does}</Text>
              {row.where.includes(where) ? null : <Text style={styles.elsewhere}>In the Plains</Text>}
            </View>
          ))}
          <Pressable
            onPress={() => {
              setWaiting(null);
              setBindings(DEFAULT_BINDINGS);
            }}
            accessibilityRole="button"
            style={styles.reset}
            testID="world-keys-reset"
          >
            <Text style={styles.resetText}>Reset to defaults</Text>
          </Pressable>
        </SharpScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 16 },
  card: { width: "100%", maxWidth: 440, maxHeight: "100%", borderRadius: 24, backgroundColor: glass.panel, borderWidth: 1.5, borderColor: glass.edge, paddingTop: 12, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingBottom: 6 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  title: { fontFamily: fonts.display, fontSize: 19, color: glass.text },
  grow: { flex: 1 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: glass.row },
  hint: { paddingHorizontal: 12, paddingBottom: 8, fontSize: 12.5, color: glass.text, opacity: 0.8 },
  scroll: { flexGrow: 0, flexShrink: 1, paddingHorizontal: 12, paddingBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: glass.edge },
  keys: { minWidth: 150, flexDirection: "row", alignItems: "center", gap: 6 },
  fixed: { fontSize: 13.5, fontWeight: "800", color: glass.text },
  keyButton: { minWidth: 34, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: glass.edge, backgroundColor: glass.row, alignItems: "center" },
  keyWaiting: { borderColor: hud.accent },
  keyText: { fontSize: 13.5, fontWeight: "800", color: glass.text },
  does: { flex: 1, fontSize: 13.5, color: glass.text },
  elsewhere: { fontSize: 11, fontWeight: "700", color: glass.text, opacity: 0.7, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: glass.row },
  reset: { alignSelf: "flex-start", marginTop: 10, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, backgroundColor: glass.row },
  resetText: { fontSize: 13, fontWeight: "700", color: glass.text },
});
