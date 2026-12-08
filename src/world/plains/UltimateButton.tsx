import Ionicons from "@expo/vector-icons/Ionicons";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Reanimated, { useAnimatedStyle } from "react-native-reanimated";
import { meterFull, ULTIMATES, type UltimateId } from "@shared/plainsUltimates";
import { hud, plains as colours, ultimates as tint } from "../palette";
import { useFrame, type Frames } from "./frames";
import { useTicked } from "./drawn";
import { ULTIMATE_SIZE } from "./hudLayout";
import { keyLabel } from "../keyBindings";
import { useKeyBindings } from "../useKeyBindings";
import { SKILL_ICONS } from "./skillIcons";
import { COOLING_ICON_OPACITY } from "./skillReady";
import { CooldownPie } from "./SkillFx";
import type { FieldView } from "./usePlainsRoom";

const RING = 6;
const GLOW = 6;
const PULSE_MS = 900;

type MeterState = "filling" | "full" | "on";

const stateOf = (view: FieldView | null): MeterState => {
  const on = view?.me.ultimate;
  if (on && view.now < on.until) return "on";
  return view && meterFull(view.me.ult ?? 0) ? "full" : "filling";
};

const ringShare = (view: FieldView | null) => {
  if (!view) return 0;
  const on = view.me.ultimate;
  if (on && view.now < on.until) return Math.max(0, (on.until - view.now) / Math.max(1, on.until - on.at));
  return Math.min(1, Math.max(0, view.me.ult ?? 0));
};

type Props = {
  ultimate: UltimateId;
  frames: Frames<FieldView>;
  spot: { right: number; bottom: number };
  gesture: ReturnType<typeof Gesture.Manual>;
  hidden: boolean;
  held: boolean;
  off: boolean;
  still: boolean;
  onAccessibilityTap: () => void;
};

export const UltimateButton = ({ ultimate, frames, spot, gesture, hidden, held, off, still, onAccessibilityTap }: Props) => {
  const state = useFrame(frames, stateOf);
  const bindings = useKeyBindings();
  const percent = useFrame(frames, (view) => Math.floor(100 * Math.min(1, view?.me.ult ?? 0)));
  const share = useTicked(frames, ringShare);
  const pulse = useTicked(frames, (view) => (view && stateOf(view) === "full" ? (still ? 1 : 0.55 + 0.45 * Math.sin((2 * Math.PI * view.now) / PULSE_MS)) : 0));
  const glow = useAnimatedStyle(() => ({ opacity: pulse.value, transform: [{ scale: 1 + 0.12 * pulse.value }] }));
  const name = ULTIMATES[ultimate].name;
  const label = state === "on" ? `${name}, active` : state === "full" ? `${name}, ready` : `${name}, ${percent}% charged`;
  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.box, { right: spot.right, bottom: spot.bottom }, hidden ? styles.hidden : null]} testID="plains-ultimate">
        <Reanimated.View pointerEvents="none" style={[styles.glow, glow]} />
        <View
          style={[styles.track, off ? styles.cancelling : null]}
          accessible
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={ULTIMATES[ultimate].charge ? "Activate to start aiming, and again to let go" : undefined}
          accessibilityState={{ disabled: state !== "full" }}
          onAccessibilityTap={onAccessibilityTap}
          testID={`plains-ultimate-${state}`}
        >
          <CooldownPie size={ULTIMATE_SIZE} share={share} colour={state === "on" ? tint.meterOn : tint.meter} />
          <View style={[styles.face, state === "full" ? styles.faceFull : state === "on" ? styles.faceOn : null]}>
            <View style={state === "filling" ? styles.resting : null}>
              <Ionicons name={SKILL_ICONS[ultimate]} size={28} color={state === "full" ? tint.meter : hud.card} />
            </View>
          </View>
          {held || off ? <View pointerEvents="none" style={[styles.rim, off ? styles.rimOff : null]} /> : null}
        </View>
        {Platform.OS === "web" ? <Text style={styles.key}>{keyLabel(bindings.ultimate)}</Text> : null}
      </View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  box: { position: "absolute", width: ULTIMATE_SIZE, height: ULTIMATE_SIZE },
  hidden: { opacity: 0 },
  glow: { position: "absolute", left: -GLOW, top: -GLOW, width: ULTIMATE_SIZE + 2 * GLOW, height: ULTIMATE_SIZE + 2 * GLOW, borderRadius: ULTIMATE_SIZE / 2 + GLOW, backgroundColor: tint.meterGlow },
  track: { position: "absolute", left: 0, top: 0, width: ULTIMATE_SIZE, height: ULTIMATE_SIZE, borderRadius: ULTIMATE_SIZE / 2, backgroundColor: tint.meterTrack, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  rim: { position: "absolute", left: 0, top: 0, width: ULTIMATE_SIZE, height: ULTIMATE_SIZE, borderRadius: ULTIMATE_SIZE / 2, borderWidth: 2.5, borderColor: hud.accent },
  rimOff: { borderColor: colours.cancelRim },
  cancelling: { backgroundColor: colours.cancelFill },
  face: { position: "absolute", left: RING, top: RING, width: ULTIMATE_SIZE - 2 * RING, height: ULTIMATE_SIZE - 2 * RING, borderRadius: ULTIMATE_SIZE / 2 - RING, backgroundColor: tint.face, borderWidth: 1.5, borderColor: colours.rim, alignItems: "center", justifyContent: "center" },
  faceFull: { backgroundColor: tint.faceFull, borderColor: tint.meter, borderWidth: 2 },
  faceOn: { borderColor: tint.meterOn, borderWidth: 2 },
  resting: { opacity: COOLING_ICON_OPACITY },
  key: { position: "absolute", left: -4, top: -4, minWidth: 18, paddingHorizontal: 3, borderRadius: 9, overflow: "hidden", backgroundColor: colours.pill, color: hud.card, fontSize: 11, fontWeight: "800", textAlign: "center" },
});
