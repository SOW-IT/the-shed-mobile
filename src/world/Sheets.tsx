import Ionicons from "@expo/vector-icons/Ionicons";
import { Btn, Field, Muted, Sheet } from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Look } from "@shared/world";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useWorldName } from "./settings";
import type { WorldMember } from "./useWorld";
import { CafeStats, HeadToHead } from "./CafeGames";
import { Bust } from "./Overlays";
import { PlainsFighter } from "./plains/FighterGear";
import type { VisitButton } from "./visitAsk";

export const problem = (e: unknown) => (e instanceof ConvexError ? String(e.data) : "That didn't work. Try again.");

/**
 * Someone's profile in the World, from More or the People list: their
 * character drawn large, where they are, their Plains fighter, your games
 * against them and their Café record; then asking to visit their home, inviting them to yours,
 * playing, and muting, blocking or reporting them.
 */
export const PersonSheet = ({
  person,
  where,
  visit,
  onVisit,
  onInvite,
  onWalkOver,
  safetyOnly = false,
  muted,
  onToggleMute,
  onWave,
  onHighFive,
  onDuel,
  onPlay,
  onSpectate,
  onClose,
  onDone,
  onBlocked,
}: {
  person: (Pick<WorldMember, "memberId" | "name"> & { look?: Look }) | null;
  /** Where they are, e.g. "🌳 The Garden". */
  where?: string | null;
  /** The door button's words for them, or null when there's no door to ask at. */
  visit?: VisitButton | null;
  onVisit?: (to: Id<"worldMembers">, name: string) => void;
  onInvite?: (to: Id<"worldMembers">, name: string) => void;
  /** Only for someone in your room. */
  onWalkOver?: (to: Id<"worldMembers">) => void;
  safetyOnly?: boolean;
  muted: boolean;
  onToggleMute: (memberId: string) => void;
  onWave: () => void;
  onHighFive: (to: Id<"worldMembers">) => void;
  onDuel: (to: Id<"worldMembers">) => void;
  onPlay?: (to: Id<"worldMembers">) => void;
  onSpectate?: () => void;
  onClose: () => void;
  onDone: (note: string) => void;
  /** After a block goes through: the chat log's older pages, already fetched, still hold their lines. */
  onBlocked?: () => void;
}) => {
  const t = useAppTheme();
  const block = useMutation(api.world.block);
  const report = useMutation(api.world.report);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const worldName = useWorldName();
  const close = () => {
    setReporting(false);
    setReason("");
    setError(null);
    onClose();
  };
  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      close();
      onDone(done);
    } catch (e) {
      setError(problem(e));
    } finally {
      setBusy(false);
    }
  };
  const visible = person !== null;
  const name = person ? worldName(person.name) : "";
  return (
    <Sheet visible={visible} onClose={close} title={reporting ? name : "Profile"}>
      {reporting ? (
        <View style={styles.stack}>
          <Muted>
            Tell the leaders what happened. Your report keeps the garden&apos;s last few lines, so they can see them
            after the chat is cleared. {name} won&apos;t see who reported them.
          </Muted>
          <Field label="What happened" value={reason} onChangeText={setReason} multiline maxLength={500} autoCapitalize="sentences" testID="world-report-reason" />
          {error ? <Text style={[typography.caption, { color: t.danger }]}>{error}</Text> : null}
          <Btn
            title="Send report"
            variant="danger"
            loading={busy}
            disabled={!reason.trim()}
            onPress={() => void run(() => report({ memberId: person!.memberId, reason }), "Report sent. Thank you.")}
          />
          <Btn title="Cancel" variant="ghost" onPress={() => setReporting(false)} />
        </View>
      ) : (
        <View style={styles.stack}>
          <View style={styles.hero} testID="world-profile">
            {person?.look ? <Bust look={person.look} size={128} /> : null}
            <Text style={[typography.title, { color: t.text, textAlign: "center" }]} testID="world-profile-name">
              {name}
            </Text>
            {where ? <Muted>{where}</Muted> : null}
          </View>
          {person && (visit || onInvite || onWalkOver) ? (
            <View style={styles.actions}>
              {visit && onVisit ? (
                <ProfileAction icon="home-outline" label={visit.label} hint={visit.hint} testID="world-profile-visit" onPress={() => onVisit(person.memberId, person.name)} />
              ) : null}
              {onInvite ? (
                <ProfileAction icon="mail-outline" label="Invite" hint={`Invite ${name} to your home`} testID="world-profile-invite" onPress={() => onInvite(person.memberId, person.name)} />
              ) : null}
              {onWalkOver ? (
                <ProfileAction icon="walk-outline" label="Walk over" hint={`Walk over to ${name}`} testID="world-profile-walk" onPress={() => onWalkOver(person.memberId)} />
              ) : null}
            </View>
          ) : null}
          {person ? <PlainsFighter who={{ memberId: person.memberId }} name={name} /> : null}
          {person ? <HeadToHead who={{ memberId: person.memberId }} name={name} testID="world-person-h2h" /> : null}
          {person ? <CafeStats who={{ memberId: person.memberId }} name={name} testID="world-person-record" /> : null}
          {onSpectate ? (
            <Btn title="Spectate" icon="eye-outline" onPress={onSpectate} />
          ) : onPlay ? (
            <Btn
              title="Play a game"
              icon="dice-outline"
              onPress={() => onPlay(person!.memberId)}
            />
          ) : null}
          {safetyOnly ? null : (
            <>
            <Btn
              title="High five"
              icon="hand-right-outline"
              onPress={() => {
                onHighFive(person!.memberId);
                close();
              }}
            />
            <Btn
              title="Scissors paper rock"
              icon="game-controller-outline"
              variant="tonal"
              onPress={() => {
                onDuel(person!.memberId);
                close();
              }}
            />
            <Muted>If they&apos;re not beside you, you walk over first.</Muted>
            <Btn
              title={`Wave at ${name.split(" ")[0]}`}
              icon="hand-left-outline"
              variant="tonal"
              onPress={() => {
                onWave();
                close();
              }}
            />
            </>
          )}
          <Btn
            title={muted ? "Unmute" : "Mute"}
            icon={muted ? "volume-high-outline" : "volume-mute-outline"}
            variant="tonal"
            onPress={() => {
              onToggleMute(person!.memberId);
              close();
            }}
          />
          <Muted>Muting hides their bubbles until you leave the garden.</Muted>
          <Btn
            title="Block"
            icon="ban-outline"
            variant="danger"
            loading={busy}
            onPress={() => void run(() => block({ memberId: person!.memberId }).then(() => onBlocked?.()), `${name} is blocked.`)}
          />
          <Muted>Blocking hides you from each other in the garden, every visit. You can unblock from People here.</Muted>
          <Btn title="Report" icon="flag-outline" variant="danger" onPress={() => setReporting(true)} />
          {error ? <Text style={[typography.caption, { color: t.danger }]}>{error}</Text> : null}
        </View>
      )}
    </Sheet>
  );
};

/** Someone from People's In the app or Not here right now lists. */
export type AwayPerson = { profileId: Id<"staffProfiles">; name: string; look: Look; where: string; seen?: string };

/**
 * The profile of someone who isn't in the World: their character, where they
 * are instead, their Plains fighter, your head to head and their Café record. Visiting, inviting,
 * playing and the rest need them in a room; People's own Poke and invite
 * buttons call them in.
 */
export const AwayProfileSheet = ({ person, onClose }: { person: AwayPerson | null; onClose: () => void }) => {
  const t = useAppTheme();
  const worldName = useWorldName();
  const name = person ? worldName(person.name) : "";
  return (
    <Sheet visible={person !== null} onClose={onClose} title="Profile">
      {person ? (
        <View style={styles.stack}>
          <View style={styles.hero} testID="world-profile">
            <Bust look={person.look} size={128} />
            <Text style={[typography.title, { color: t.text, textAlign: "center" }]} testID="world-profile-name">
              {name}
            </Text>
            <View testID="world-profile-away">
              <Muted>{person.where}</Muted>
            </View>
            {person.seen ? <Muted>{person.seen}</Muted> : null}
          </View>
          <PlainsFighter who={{ profileId: person.profileId }} name={name} />
          <HeadToHead who={{ profileId: person.profileId }} name={name} testID="world-person-h2h" />
          <CafeStats who={{ profileId: person.profileId }} name={name} testID="world-person-record" />
        </View>
      ) : null}
    </Sheet>
  );
};

/** One of the profile's big square buttons, the HUD's actions at sheet size. */
const ProfileAction = ({ icon, label, hint, testID, onPress }: { icon: "home-outline" | "mail-outline" | "walk-outline"; label: string; hint: string; testID: string; onPress: () => void }) => {
  const t = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={hint}
      testID={testID}
      style={({ pressed }) => [styles.action, { backgroundColor: t.primarySoft }, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icon} size={22} color={t.dark ? t.text : t.primary} />
      <Text style={[typography.caption, { color: t.dark ? t.text : t.primary, fontWeight: "700" }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  stack: { gap: spacing.md, paddingBottom: spacing.lg },
  hero: { alignItems: "center", gap: spacing.sm },
  actions: { flexDirection: "row", gap: spacing.sm },
  action: { flex: 1, minHeight: 64, borderRadius: 16, alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 6 },
});
