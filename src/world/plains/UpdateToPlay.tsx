import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import { garden, hud } from "../palette";

/**
 * The Update button of a map that has changed since this app was published (`outdated`). On the web the page loads
 * again; on a phone it fetches the over-the-air update and restarts into it, or opens the store when only the store
 * has the new version. `nothing yet`: a release reaches the room a few minutes before phones can fetch it.
 */
export const UpdateToPlay = () => {
  const update = useAppUpdate();
  const [asked, setAsked] = useState(false);
  const store = update.button === "store" || update.storeOnly;
  const press = () => {
    if (Platform.OS === "web") {
      window.location.reload();
      return;
    }
    setAsked(true);
    if (store) update.openStore();
    else update.restart();
  };
  const note = update.failed ? "The update didn't download. Check your connection and try again." : asked && !store && !update.restarting ? "The update isn't ready yet. Try again in a few minutes." : null;
  return (
    <>
      <Text style={styles.body}>This map has changed. Update to play it.</Text>
      <Pressable style={[styles.button, update.restarting && styles.busy]} accessibilityRole="button" accessibilityState={{ busy: update.restarting, disabled: update.restarting }} disabled={update.restarting} onPress={press} testID="plains-update">
        <Text style={styles.label}>{update.restarting ? "Updating…" : "Update"}</Text>
      </Pressable>
      {note ? <Text style={styles.body}>{note}</Text> : null}
    </>
  );
};

const styles = StyleSheet.create({
  body: { color: garden.ink, fontSize: 15, textAlign: "center" },
  button: { marginTop: 8, minHeight: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: hud.primary, alignItems: "center", justifyContent: "center" },
  busy: { opacity: 0.6 },
  label: { color: hud.card, fontSize: 15, fontWeight: "700" },
});
