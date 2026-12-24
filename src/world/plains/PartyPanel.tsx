import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation } from "convex/react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { maxHp } from "@shared/plains";
import { PARTY_ASK_MS, PARTY_MAX, type PartyAskKind } from "@shared/plainsParty";
import type { SeenFighter } from "@shared/plainsRoom";
import { elsewhereTitle, isPlace } from "@shared/world";
import { garden, hud, plains as colours } from "../palette";
import { sameEntries, useFrame, type Frames } from "./frames";
import { PopIn } from "./PopIn";
import { TapBox } from "./TapBox";
import type { FieldView, PartyAskShown, PartyNote } from "./usePlainsRoom";

export type PartyShown = {
  id: string;
  leader: string;
  me: string;
  members: { userId: string; name: string; level: number; hp: number; maxHp: number; place?: string; away: boolean }[];
};

export const PARTY_PANEL_HEIGHT = 34;

type Live = Record<string, string>;

const liveOf = (view: FieldView | null): Live => {
  const live: Live = {};
  if (!view) return live;
  for (const f of [view.me, ...view.others]) live[f.id] = `${f.dead ? 0 : f.hp}:${f.level}:${maxHp(f.level, f.job)}`;
  return live;
};

const whereOf = (place: string | undefined) => (place === undefined ? "Away" : isPlace(place) ? elsewhereTitle(place) : "The Garden");

export const PartyPanel = ({ party, frames, onOpen }: { party: PartyShown; frames: Frames<FieldView>; onOpen: () => void }) => {
  const live = useFrame(frames, liveOf, sameEntries);
  return (
    <TapBox box={styles.panelBox} look={styles.panel} accessibilityRole="button" accessibilityLabel={`Party of ${party.members.length}`} onPress={onOpen} testID="plains-party">
      {party.members.map((m) => {
        const here = live[m.userId];
        const [hp, level, top] = here ? here.split(":").map(Number) : [m.hp, m.level, m.maxHp];
        return (
          <View key={m.userId} style={styles.chip} testID={`plains-party-member-${m.userId}`} accessible accessibilityLabel={`${m.name}, Lv. ${level}, ${hp} of ${top} HP${m.userId === party.leader ? ", leader" : ""}`}>
            <View style={styles.chipTop}>
              {m.userId === party.leader ? <Ionicons name="star" size={10} color={colours.leader} testID="plains-party-leader" /> : null}
              <Text style={[styles.chipName, !here && styles.elsewhere]} numberOfLines={1}>
                {m.userId === party.me ? "You" : m.name}
              </Text>
              <Text style={styles.chipLevel} numberOfLines={1}>{`Lv. ${level}`}</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.max(0, Math.min(100, (100 * hp) / Math.max(1, top)))}%` }]} />
            </View>
          </View>
        );
      })}
    </TapBox>
  );
};

export const PartyCard = ({ party, onKick, onLeave, onClose }: { party: PartyShown; onKick: (userId: string) => Promise<unknown>; onLeave: () => Promise<unknown>; onClose: () => void }) => {
  const [busy, setBusy] = useState(false);
  const lead = party.leader === party.me;
  const act = (run: () => Promise<unknown>) => {
    setBusy(true);
    void run().finally(() => setBusy(false));
  };
  return (
    <View style={styles.scrim} testID="plains-party-card">
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} />
      <PopIn style={styles.card}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">{`Party (${party.members.length} of ${PARTY_MAX})`}</Text>
          <TapBox box={styles.close} look={styles.closeIcon} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} testID="plains-party-close">
            <Ionicons name="close" size={20} color={garden.ink} />
          </TapBox>
        </View>
        {party.members.map((m) => (
          <View key={m.userId} style={styles.row} testID={`plains-party-row-${m.userId}`}>
            <View style={styles.rowText}>
              <View style={styles.rowName}>
                {m.userId === party.leader ? <Ionicons name="star" size={14} color={colours.leader} /> : null}
                <Text style={styles.name} numberOfLines={1}>
                  {m.userId === party.me ? `${m.name} (you)` : m.name}
                </Text>
                <Text style={styles.level}>{`Lv. ${m.level}`}</Text>
              </View>
              <Text style={styles.small}>{m.away ? "Reconnecting" : whereOf(m.place)}</Text>
            </View>
            {lead && m.userId !== party.me ? (
              <TapBox look={styles.kick} accessibilityRole="button" accessibilityLabel={`Kick ${m.name}`} disabled={busy} dim={busy} onPress={() => act(() => onKick(m.userId))} testID={`plains-party-kick-${m.userId}`}>
                <Text style={styles.kickText}>Kick</Text>
              </TapBox>
            ) : null}
          </View>
        ))}
        <TapBox box={styles.leaveBox} look={styles.leave} accessibilityRole="button" disabled={busy} dim={busy} onPress={() => act(onLeave)} testID="plains-party-leave">
          <Text style={styles.leaveText}>Leave party</Text>
        </TapBox>
      </PopIn>
    </View>
  );
};

const secondsLeft = (until: number) => Math.max(0, Math.ceil((until - Date.now()) / 1000));

export const PartyAskCard = ({ ask, onAnswer }: { ask: PartyAskShown; onAnswer: (accept: boolean) => void }) => {
  const [left, setLeft] = useState(() => secondsLeft(ask.until));
  useEffect(() => {
    const timer = setInterval(() => setLeft(secondsLeft(ask.until)), 500);
    return () => clearInterval(timer);
  }, [ask.until]);
  return (
    <View style={styles.askCard} testID="plains-party-ask">
      <Text style={styles.askText}>{ask.kind === "invite" ? `${ask.name} invites you to their party.` : `${ask.name} asks to join your party.`}</Text>
      <Text style={styles.small} testID="plains-party-ask-left">{`${left}s`}</Text>
      <View style={styles.askButtons}>
        <TapBox look={styles.decline} accessibilityRole="button" onPress={() => onAnswer(false)} testID="plains-party-decline">
          <Text style={styles.declineText}>Decline</Text>
        </TapBox>
        <TapBox look={styles.accept} accessibilityRole="button" onPress={() => onAnswer(true)} testID="plains-party-accept">
          <Text style={styles.acceptText}>Accept</Text>
        </TapBox>
      </View>
    </View>
  );
};

const messageOf = (error: unknown) => {
  const text = error instanceof Error ? error.message : "";
  const said = /ConvexError: ([^\n]*)/.exec(text)?.[1];
  return said ?? "That didn't work. Try again.";
};

export const usePartyControls = ({ askParty, refreshParty, partyNote }: { askParty: (to: string, kind: PartyAskKind) => void; refreshParty: () => void; partyNote: PartyNote | null }) => {
  const kickMember = useMutation(api.plainsParty.kick);
  const leaveParty = useMutation(api.plainsParty.leave);
  const [askedAt, setAskedAt] = useState<Record<string, number>>({});
  const [error, setError] = useState<PartyNote | null>(null);
  const ask = useCallback(
    (to: string, kind: PartyAskKind) => {
      const at = Date.now();
      setAskedAt((was) => ({ ...was, [to]: at }));
      setTimeout(() => setAskedAt((was) => (was[to] === at ? Object.fromEntries(Object.entries(was).filter(([id]) => id !== to)) : was)), PARTY_ASK_MS);
      askParty(to, kind);
    },
    [askParty]
  );
  const run = useCallback(
    async (job: () => Promise<unknown>) => {
      const done = await job().then(
        () => true,
        (failure: unknown) => {
          setError({ text: messageOf(failure), at: Date.now() });
          return false;
        }
      );
      refreshParty();
      return done;
    },
    [refreshParty]
  );
  const kick = useCallback((member: string) => run(() => kickMember({ member })), [run, kickMember]);
  const leave = useCallback(() => run(() => leaveParty({})), [run, leaveParty]);
  const asked = (id: string) => askedAt[id] !== undefined && !(partyNote?.with === id && partyNote.at >= askedAt[id]);
  const note = error && (!partyNote || error.at > partyNote.at) ? error : partyNote;
  return { ask, asked, kick, leave, note };
};

export type PartyAction = { label: string; onPress?: () => void; testID: string };

export const partyActionFor = (fighter: Pick<SeenFighter, "id" | "party" | "partyable">, party: PartyShown | null | undefined, asked: boolean, ask: (kind: "invite" | "join") => void): PartyAction | null => {
  if (party === undefined) return null;
  if (!fighter.partyable) return { label: "Their app needs an update for parties", testID: "fighter-card-party-old" };
  if (party && fighter.party === party.id) return { label: "In your party", testID: "fighter-card-party-same" };
  if (party && fighter.party) return { label: "In another party", testID: "fighter-card-party-other" };
  if (asked) return { label: "Asked", testID: "fighter-card-party-asked" };
  if (fighter.party) return { label: "Ask to join", onPress: () => ask("join"), testID: "fighter-card-party-join" };
  if (party && party.members.length >= PARTY_MAX) return { label: "Your party is full", testID: "fighter-card-party-full" };
  return { label: "Invite to party", onPress: () => ask("invite"), testID: "fighter-card-party-invite" };
};

const styles = StyleSheet.create({
  panelBox: { alignItems: "stretch" },
  panel: { flexDirection: "row", gap: 6, justifyContent: "center" },
  chip: { width: 90, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 8, backgroundColor: colours.pill, gap: 2 },
  chipTop: { flexDirection: "row", alignItems: "center", gap: 3 },
  chipName: { flexShrink: 1, color: hud.card, fontSize: 10, fontWeight: "800" },
  elsewhere: { opacity: 0.7 },
  chipLevel: { marginLeft: "auto", flexShrink: 0, color: hud.card, fontSize: 9, fontWeight: "700" },
  track: { height: 4, borderRadius: 2, backgroundColor: colours.track, overflow: "hidden" },
  fill: { height: 4, borderRadius: 2, backgroundColor: colours.hp },
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center", padding: 16 },
  card: { backgroundColor: hud.card, borderRadius: 20, padding: 16, gap: 6, width: "100%", maxWidth: 420, maxHeight: "92%" },
  header: { flexDirection: "row", alignItems: "center" },
  title: { color: garden.ink, fontSize: 17, fontWeight: "800", flexShrink: 1 },
  close: { marginLeft: "auto", marginRight: -10, marginTop: -8, marginBottom: -8 },
  closeIcon: { alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowText: { flex: 1, gap: 2 },
  rowName: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { color: garden.ink, fontSize: 14, fontWeight: "700", flexShrink: 1 },
  level: { color: hud.onAccent, backgroundColor: hud.accent, fontSize: 11, fontWeight: "800", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: "hidden" },
  small: { color: garden.ink, fontSize: 12, opacity: 0.75 },
  kick: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5, borderColor: hud.accent },
  kickText: { color: hud.accent, fontWeight: "800" },
  leaveBox: { alignSelf: "stretch", alignItems: "stretch", marginTop: 6 },
  leave: { alignItems: "center", justifyContent: "center", paddingVertical: 10, borderRadius: 999, backgroundColor: hud.primary },
  leaveText: { color: hud.card, fontWeight: "800" },
  askCard: { position: "absolute", alignSelf: "center", top: 70, backgroundColor: hud.card, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, gap: 4, alignItems: "center", maxWidth: 360 },
  askText: { color: garden.ink, fontSize: 14, fontWeight: "700", textAlign: "center" },
  askButtons: { flexDirection: "row", gap: 10 },
  decline: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, borderWidth: 1.5, borderColor: hud.primary },
  declineText: { color: hud.primary, fontWeight: "800" },
  accept: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999, backgroundColor: hud.primary },
  acceptText: { color: hud.card, fontWeight: "800" },
});
