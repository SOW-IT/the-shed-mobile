import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector, type GestureTouchEvent } from "react-native-gesture-handler";
import { assignSlot, slotsFor, type Slots } from "@shared/plainsHud";
import { SKILLS, type Learned, type SkillId } from "@shared/plainsSkills";
import { castName, type CastSkill } from "@shared/plainsJobs";
import { RED_POTION } from "@shared/plainsPotions";
import { api } from "../../../convex/_generated/api";
import { garden, hud, plains as colours, ultimates as tint } from "../palette";
import { ULTIMATES, type UltimateId } from "@shared/plainsUltimates";
import { defaultSpots, fitSpots, HUD_PIECES, pieceSize, placeSpot, sameSpots, shownSpots, SKILL_ICON_SIZE, spotOf, type HudLayout, type HudPiece, type HudScreen } from "./hudLayout";
import { PotionIcon } from "./PotionIcon";
import { SKILL_ICONS } from "./skillIcons";
import { touchOf, unturnedTouches, type Touch } from "./touches";
import { keyLabel, SKILL_ACTIONS, type Bindings } from "../keyBindings";
import { useKeyBindings } from "../useKeyBindings";

type Chip = SkillId | "clear";

type Drag =
  | { kind: "piece"; piece: HudPiece; finger: number; grabX: number; grabY: number; x: number; y: number; moved: boolean }
  | { kind: "chip"; chip: Chip; finger: number; fromX: number; fromY: number; x: number; y: number; moved: boolean };

type Props = {
  screen: HudScreen;
  left: number;
  turned: boolean;
  learned: Learned;
  slots: Slots;
  /** A classed player's rings: their class skills in the order learned, shown as they are (only beginner skills are assigned here). */
  classSlots?: readonly (CastSkill | null)[];
  spots: HudLayout;
  ultimate?: UltimateId | null;
  onCancel: () => void;
  onSaved: () => void;
};

const TAP_SLOP = 10;
const DROP_SLOP = 8;
const CHIP = 44;
const CHIP_GAP = 8;
const PAD = 14;
const TITLE_HEIGHT = 24;
const PANEL_MAX = 320;

const slotName = (slot: number, bindings: Bindings) => (Platform.OS === "web" ? keyLabel(bindings[SKILL_ACTIONS[slot]]) : `${slot + 1}`);

export const HudEditor = ({ screen, left, turned, learned, slots, classSlots, spots, ultimate = null, onCancel, onSaved }: Props) => {
  const pieces = HUD_PIECES.filter((piece) => piece !== "ultimate" || ultimate !== null);
  const bindings = useKeyBindings();
  const save = useMutation(api.plains.saveHud);
  const [draft, setDraft] = useState({ slots, spots });
  const [picked, setPicked] = useState<Chip | null>(null);
  const [drag, setDragShown] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const setDrag = (next: Drag | null) => {
    dragRef.current = next;
    setDragShown(next);
  };
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const chips: Chip[] = classSlots ? [] : [...learned.map((s) => s.id), "clear"];
  const panelLeft = left;
  const panelTop = 14 + screen.insets.top;
  const panelWidth = Math.max(0, Math.min(PANEL_MAX, screen.width / 2 - panelLeft - 16));
  const chipAt = (i: number) => ({ x: panelLeft + PAD + i * (CHIP + CHIP_GAP), y: panelTop + PAD + TITLE_HEIGHT + 8 });
  const boxOf = (piece: HudPiece, at: HudLayout) => {
    const size = pieceSize(piece);
    const spot = spotOf(at, piece);
    return { x: screen.width - spot.right - size, y: screen.height - spot.bottom - size, size };
  };

  const pieceUnder = (touch: Touch, only?: "skills") => {
    for (const piece of pieces) {
      if (only === "skills" && typeof piece !== "number") continue;
      const box = boxOf(piece, draft.spots);
      const r = box.size / 2;
      if (Math.hypot(touch.x - (box.x + r), touch.y - (box.y + r)) <= r + DROP_SLOP) return piece;
    }
    return null;
  };
  const chipUnder = (touch: Touch) => {
    const index = chips.findIndex((_, i) => {
      const at = chipAt(i);
      return touch.x >= at.x - 4 && touch.x <= at.x + CHIP + 4 && touch.y >= at.y - 4 && touch.y <= at.y + CHIP + 4;
    });
    return index >= 0 ? chips[index] : null;
  };
  const putInSlot = (slot: number, chip: Chip) => setDraft((was) => ({ ...was, slots: assignSlot(was.slots, slot, chip === "clear" ? null : chip) }));

  const down = (event: GestureTouchEvent) => {
    if (dragRef.current) return;
    const { changed } = unturnedTouches(event, turned, screen.height);
    const touch = changed[0];
    if (!touch) return;
    const chip = chipUnder(touch);
    if (chip) {
      setDrag({ kind: "chip", chip, finger: touch.id, fromX: touch.x, fromY: touch.y, x: touch.x, y: touch.y, moved: false });
      return;
    }
    const piece = pieceUnder(touch);
    if (piece === null) return;
    const box = boxOf(piece, draft.spots);
    setDrag({ kind: "piece", piece, finger: touch.id, grabX: touch.x - box.x, grabY: touch.y - box.y, x: box.x, y: box.y, moved: false });
  };
  const move = (event: GestureTouchEvent) => {
    const held = dragRef.current;
    if (!held) return;
    const { all, changed } = unturnedTouches(event, turned, screen.height);
    const touch = touchOf([all, changed], held.finger);
    if (!touch) return;
    if (held.kind === "chip") {
      setDrag({ ...held, x: touch.x, y: touch.y, moved: held.moved || Math.hypot(touch.x - held.fromX, touch.y - held.fromY) > TAP_SLOP });
      return;
    }
    const x = touch.x - held.grabX;
    const y = touch.y - held.grabY;
    const box = boxOf(held.piece, draft.spots);
    setDrag({ ...held, x, y, moved: held.moved || Math.hypot(x - box.x, y - box.y) > TAP_SLOP });
  };
  const up = (event: GestureTouchEvent) => {
    const held = dragRef.current;
    if (!held) return;
    const { changed } = unturnedTouches(event, turned, screen.height);
    const touch = touchOf([changed], held.finger);
    if (!touch) return;
    setDrag(null);
    const chosen = picked;
    const now = screen;
    if (held.kind === "chip") {
      if (!held.moved) {
        setPicked(chosen === held.chip ? null : held.chip);
        return;
      }
      const slot = pieceUnder(touch, "skills");
      if (typeof slot === "number") putInSlot(slot, held.chip);
      setPicked(null);
      return;
    }
    if (!held.moved) {
      if (chosen && typeof held.piece === "number") {
        putInSlot(held.piece, chosen);
        setPicked(null);
      }
      return;
    }
    const size = pieceSize(held.piece);
    const want = { right: now.width - (touch.x - held.grabX) - size, bottom: now.height - (touch.y - held.grabY) - size };
    setDraft((was) => ({ ...was, spots: placeSpot(was.spots, held.piece, want, now, pieces) }));
  };

  const handlers = useRef({ down, move, up });
  useEffect(() => {
    handlers.current = { down, move, up };
  });
  /* eslint-disable react-hooks/refs -- the handlers read the refs only when a touch arrives, never while rendering */
  const gesture = useMemo(
    () =>
      Gesture.Manual()
        .runOnJS(true)
        .onTouchesDown((event, manager) => {
          manager.activate();
          handlers.current.down(event);
        })
        .onTouchesMove((event) => handlers.current.move(event))
        .onTouchesUp((event, manager) => {
          handlers.current.up(event);
          if (event.numberOfTouches === 0) manager.end();
        })
        .onTouchesCancelled((_event, manager) => {
          dragRef.current = null;
          setDragShown(null);
          manager.fail();
        }),
    []
  );
  /* eslint-enable react-hooks/refs */

  const reset = () => {
    setDraft({ slots: slotsFor(learned, undefined), spots: defaultSpots(screen) });
    setPicked(null);
  };
  const done = () => {
    setBusy(true);
    setProblem(null);
    const moved = !sameSpots(draft.spots, defaultSpots(screen));
    save({ slots: draft.slots, ...(moved ? { spots: shownSpots(fitSpots(draft.spots, screen), ultimate !== null) } : {}) })
      .then(onSaved)
      .catch((error: unknown) => setProblem(error instanceof ConvexError && typeof error.data === "string" ? error.data : "Couldn't save your HUD. Try again."))
      .finally(() => setBusy(false));
  };

  const chipLook = (chip: Chip, size: number) =>
    chip === "clear" ? <Ionicons name="close" size={size} color={hud.card} /> : <Ionicons name={SKILL_ICONS[chip]} size={size} color={hud.card} />;

  return (
    <View style={StyleSheet.absoluteFill} testID="plains-hud-editor">
      <GestureDetector gesture={gesture} touchAction="none">
        <View style={styles.scrim} accessibilityLabel={ultimate ? "Edit HUD. Drag the rings, the attack button, the potion slot and the Ultimate button to move them." : "Edit HUD. Drag the rings, the attack button and the potion slot to move them."} />
      </GestureDetector>
      {pieces.map((piece) => {
        const dragged = drag?.kind === "piece" && drag.piece === piece ? drag : null;
        const box = boxOf(piece, draft.spots);
        const skill: CastSkill | null = typeof piece === "number" ? ((classSlots ?? draft.slots)[piece] ?? null) : null;
        return (
          <View
            key={String(piece)}
            accessible
            pointerEvents="none"
            style={[styles.ring, piece === "attack" ? styles.attack : piece === "ultimate" ? styles.ultimate : null, { left: dragged ? dragged.x : box.x, top: dragged ? dragged.y : box.y, width: box.size, height: box.size, borderRadius: box.size / 2 }, dragged ? styles.ringHeld : null, picked && typeof piece === "number" ? styles.ringTarget : null]}
            accessibilityLabel={typeof piece === "number" ? `Slot ${slotName(piece, bindings)}: ${skill ? castName(skill) : "empty"}` : piece === "attack" ? "Attack" : piece === "ultimate" && ultimate ? ULTIMATES[ultimate].name : piece === "potion" ? "Potion slot" : undefined}
            testID={typeof piece === "number" ? `plains-hud-slot-${piece}` : `plains-hud-${piece}`}
          >
            {piece === "attack" ? <Ionicons name="flash" size={34} color={hud.card} /> : piece === "ultimate" && ultimate ? <Ionicons name={SKILL_ICONS[ultimate]} size={28} color={tint.meter} /> : piece === "potion" ? <PotionIcon potion={RED_POTION} size={24} /> : skill ? <Ionicons name={SKILL_ICONS[skill]} size={SKILL_ICON_SIZE} color={hud.card} /> : null}
            {typeof piece === "number" ? <Text style={styles.slotName}>{slotName(piece, bindings)}</Text> : null}
          </View>
        );
      })}
      <View pointerEvents="box-none" style={[styles.panel, { left: panelLeft, top: panelTop, width: panelWidth }]}>
        <Text style={styles.title} numberOfLines={1}>
          Edit HUD
        </Text>
        {/* Room for the skill chips, drawn over it (chipAt); a classed player has none, so no gap. */}
        {classSlots ? null : <View pointerEvents="none" style={styles.chipRow} testID="plains-hud-chip-row" />}
        <Text style={styles.hint}>
          {classSlots ? "Your class skills fill the rings in the order you learned them. " : learned.length === 0 ? "Learn skills in the Skills window to place them. " : "Drag a skill onto a ring, or tap a skill then a ring. "}
          {ultimate ? "Drag the rings, the attack button, the potion slot and the Ultimate button to move them." : "Drag the rings, the attack button and the potion slot to move them."}
        </Text>
        {problem ? <Text style={styles.problem}>{problem}</Text> : null}
        <View style={styles.buttons}>
          <Pressable style={({ pressed }) => [styles.quiet, pressed && styles.pressed]} accessibilityRole="button" onPress={reset} disabled={busy} testID="plains-hud-reset">
            <Text style={styles.quietText}>Reset to default</Text>
          </Pressable>
        </View>
        <View style={styles.buttons}>
          <Pressable style={({ pressed }) => [styles.quiet, pressed && styles.pressed]} accessibilityRole="button" onPress={onCancel} disabled={busy} testID="plains-hud-cancel">
            <Text style={styles.quietText}>Cancel</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [styles.primary, busy ? styles.dim : null, pressed && styles.pressed]} accessibilityRole="button" onPress={done} disabled={busy} testID="plains-hud-done">
            <Text style={styles.primaryText}>Done</Text>
          </Pressable>
        </View>
      </View>
      {chips.map((chip, i) => {
        const at = chipAt(i);
        const dragged = drag?.kind === "chip" && drag.chip === chip && drag.moved;
        return (
          <View
            key={chip}
            pointerEvents="none"
            accessibilityLabel={chip === "clear" ? "Empty a slot" : SKILLS[chip].name}
            style={[styles.chip, { left: at.x, top: at.y }, picked === chip ? styles.chipPicked : null, dragged ? styles.dim : null]}
            testID={`plains-hud-chip-${chip}`}
          >
            {chipLook(chip, 20)}
          </View>
        );
      })}
      {drag?.kind === "chip" && drag.moved ? (
        <View pointerEvents="none" style={[styles.chip, styles.chipPicked, { left: drag.x - CHIP / 2, top: drag.y - CHIP / 2 }]}>
          {chipLook(drag.chip, 20)}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim },
  attack: { backgroundColor: colours.attack, borderWidth: 2 },
  ultimate: { backgroundColor: tint.face, borderWidth: 5, borderColor: tint.meter },
  ring: { position: "absolute", borderWidth: 1.5, borderColor: colours.rim, backgroundColor: colours.glass, alignItems: "center", justifyContent: "center" },
  ringHeld: { borderColor: hud.accent, borderWidth: 2.5 },
  ringTarget: { borderColor: hud.accent },
  slotName: { position: "absolute", right: -4, bottom: -4, minWidth: 18, paddingHorizontal: 4, borderRadius: 9, overflow: "hidden", backgroundColor: hud.card, color: garden.ink, fontSize: 11, fontWeight: "800", textAlign: "center" },
  panel: { position: "absolute", backgroundColor: hud.card, borderRadius: 18, padding: PAD, gap: 8 },
  title: { color: garden.ink, fontSize: 17, fontWeight: "800", height: TITLE_HEIGHT },
  chipRow: { height: CHIP },
  hint: { color: garden.ink, fontSize: 13 },
  problem: { color: hud.accent, fontSize: 13, fontWeight: "700" },
  buttons: { flexDirection: "row", gap: 8 },
  quiet: { flex: 1, minHeight: 44, borderRadius: 22, borderWidth: 1.5, borderColor: hud.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  quietText: { color: hud.primary, fontSize: 14, fontWeight: "700" },
  primary: { flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: hud.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  primaryText: { color: hud.card, fontSize: 14, fontWeight: "700" },
  pressed: { opacity: 0.7 },
  dim: { opacity: 0.45 },
  chip: { position: "absolute", width: CHIP, height: CHIP, borderRadius: CHIP / 2, backgroundColor: hud.accent, alignItems: "center", justifyContent: "center" },
  chipPicked: { borderWidth: 3, borderColor: garden.ink },
});
