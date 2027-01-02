import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { memo, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Reanimated, { useAnimatedStyle } from "react-native-reanimated";
import { api } from "../../../convex/_generated/api";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { sydneyDayKey } from "@shared/calendar";
import { PLAINS } from "@shared/plains";
import { dungeonRefusal, DUNGEON_SPECS, otherRooms, REVIVE_REACH, type DungeonReward } from "@shared/plainsDungeon";
import { DUNGEON_COPY, offCopy, readyTitle, refusalCopy, wonCopy, type DungeonCopy } from "@shared/plainsDungeonCopy";
import { GEAR } from "@shared/plainsGear";
import type { DungeonPlace } from "@shared/world";
import { useWebFocusTrap } from "../Overlays";
import { garden, glass, hud, plains as colours } from "../palette";
import { useEasedFrame } from "./drawn";
import { useFrame, type Frames } from "./frames";
import { GearThumb } from "./GearThumb";
import { TILT, type PlainsCamera } from "./plainsCamera";
import { PopIn } from "./PopIn";
import { TapBox } from "./TapBox";
import { downIn, sameDown, sameSign, templeSign } from "./templeSign";
import type { FieldView } from "./usePlainsRoom";

const GROUND_DEPTH = -100_000;

const DAY_CHECK_MS = 30_000;

const useTemple = (dungeon: DungeonPlace) => {
  const [day, setDay] = useState(() => sydneyDayKey(Date.now()));
  useEffect(() => {
    const timer = setInterval(() => setDay(sydneyDayKey(Date.now())), DAY_CHECK_MS);
    return () => clearInterval(timer);
  }, []);
  return useQuery(api.plainsDungeon.mine, { day, dungeon });
};

const failure = (e: unknown) => (e instanceof ConvexError ? String(e.data) : "That didn't go through. Try again.");

const useSending = () => {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (work: () => Promise<unknown>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(failure(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return { busy, error, send };
};

export const TempleTab = ({ dungeon, onAsked }: { dungeon: DungeonPlace; onAsked: () => void }) => {
  const copy = DUNGEON_COPY[dungeon];
  const prize = DUNGEON_SPECS[dungeon].prize?.item;
  const party = useQuery(api.plainsParty.mine, {});
  const temple = useTemple(dungeon);
  const ask = useMutation(api.plainsDungeon.ask);
  const { busy, error, send } = useSending();
  const waiting = party === undefined || temple === undefined;
  const refused = waiting ? null : dungeonRefusal(party?.me ?? "", party?.leader ?? null, party?.members ?? [], dungeon);
  const off = busy || waiting || refused !== null;
  return (
    <>
      <SharpScrollView style={styles.scroll} contentContainerStyle={styles.body} testID="temple-tab">
        <Text style={styles.heading}>{copy.title}</Text>
        <Text style={styles.text}>{copy.intro}</Text>
        {temple ? (
          <View style={styles.reward} testID={temple.fullReward ? "temple-reward-full" : "temple-reward-less"}>
            {prize ? <GearThumb item={prize} size={34} /> : null}
            <View style={styles.grow}>
              <Text style={styles.rewardText}>{temple.fullReward ? copy.rewardFull : copy.rewardLess}</Text>
              {temple.fullReward ? <Text style={styles.small}>{copy.rewardLossNote}</Text> : null}
            </View>
          </View>
        ) : null}
        <Text style={styles.text}>{copy.howItGoes}</Text>
        <Text style={styles.text}>{copy.downRule}</Text>
      </SharpScrollView>
      <View style={styles.bar}>
        <Text style={[styles.barText, error ? styles.error : null]} testID="temple-refusal">
          {error ?? (refused ? refusalCopy(refused, dungeon) : "")}
        </Text>
        <TapBox look={styles.start} dim={off} disabled={off} accessibilityRole="button" onPress={() => void send(() => ask({ dungeon }).then(onAsked))} testID="temple-start">
          <Text style={styles.startText}>{copy.start}</Text>
        </TapBox>
      </View>
    </>
  );
};

const secondsLeft = (until: number) => Math.max(0, Math.ceil((until - Date.now()) / 1000));

const Countdown = ({ until }: { until: number }) => {
  const [left, setLeft] = useState(() => secondsLeft(until));
  useEffect(() => {
    const timer = setInterval(() => setLeft(secondsLeft(until)), 500);
    return () => clearInterval(timer);
  }, [until]);
  return <Text style={styles.count} testID="temple-ready-left">{`${left}s`}</Text>;
};

export const TempleRun = ({ dungeon, entering, onEnter }: { dungeon: DungeonPlace; entering: boolean; onEnter: () => void }) => {
  const copy = DUNGEON_COPY[dungeon];
  const run = useTemple(dungeon)?.run ?? null;
  const answer = useMutation(api.plainsDungeon.answer);
  const { busy, error, send } = useSending();
  const enterRef = useRef(onEnter);
  useEffect(() => {
    enterRef.current = onEnter;
  });
  const goingTo = run?.status === "running" ? run.id : null;
  useEffect(() => {
    if (goingTo) enterRef.current();
  }, [goingTo]);
  if (!run || run.status === "over") return null;
  const mine = run.members.find((member) => member.userId === run.me);
  const leader = run.members.find((member) => member.userId === run.leaderId);
  const reply = (ready: boolean) => void send(() => answer({ run: run.id, ready }));
  if (run.status === "off")
    return run.off ? (
      <View pointerEvents="none" style={styles.note} testID="temple-off">
        <Text style={styles.noteText}>{offCopy(run.off)}</Text>
      </View>
    ) : null;
  return (
    <View pointerEvents="box-none" style={styles.over}>
      <PopIn style={styles.card} testID="temple-ready">
        <Text style={styles.title}>{run.status === "running" || run.me === run.leaderId ? copy.title : readyTitle(leader?.name ?? "Your leader")}</Text>
        <Text style={styles.cardText}>{run.status === "running" ? copy.allReady : mine?.ready ? copy.waiting : copy.readyBody}</Text>
        <Text style={styles.cardSmall}>{copy.readyRule}</Text>
        <View style={styles.members}>
          {run.members.map((member) => (
            <View key={member.userId} style={[styles.member, member.ready || run.status === "running" ? styles.memberReady : null]} accessible accessibilityLabel={`${member.name}, ${member.ready ? "ready" : "not ready yet"}`}>
              <Text style={styles.memberText}>{member.ready ? `✓ ${member.name}` : member.name}</Text>
            </View>
          ))}
        </View>
        {run.status === "asking" ? <Countdown until={run.expiresAt} /> : null}
        {error ? <Text style={styles.cardError}>{error}</Text> : null}
        <View style={styles.buttons}>
          {run.status === "asking" ? (
            <TapBox look={styles.quiet} accessibilityRole="button" disabled={busy} onPress={() => reply(false)} testID="temple-not-now">
              <Text style={styles.quietText}>{copy.readyNo}</Text>
            </TapBox>
          ) : null}
          {(run.status === "asking" && !mine?.ready) || (run.status === "running" && !entering) ? (
            <TapBox look={styles.go} accessibilityRole="button" disabled={busy} onPress={() => (run.status === "running" ? onEnter() : reply(true))} testID="temple-ready-yes">
              <Text style={styles.goText}>{run.status === "running" ? copy.enter : copy.readyYes}</Text>
            </TapBox>
          ) : null}
        </View>
      </PopIn>
    </View>
  );
};

const REVIVE_STEPS = 24;

export const OtherRooms = memo(function OtherRooms({ frames, cam, dungeon, colour }: { frames: Frames<FieldView>; cam: PlainsCamera; dungeon: DungeonPlace; colour: string }) {
  const chamber = useFrame(frames, (view) => view?.dungeon?.chamber ?? null);
  const ground = PLAINS[dungeon].dungeon;
  if (chamber === null || !ground) return null;
  return (
    <>
      {otherRooms({ chamber }, ground).map((room) => {
        const from = cam.project([room.minX, 0, room.minZ]);
        const to = cam.project([room.maxX, 0, room.maxZ]);
        return <View key={`${room.minX},${room.minZ}`} pointerEvents="none" style={{ position: "absolute", zIndex: GROUND_DEPTH + 1, left: from.x, top: from.y, width: to.x - from.x, height: to.y - from.y, backgroundColor: colour }} testID="temple-other-room" />;
      })}
    </>
  );
});

export const DownRings = memo(function DownRings({ frames, cam }: { frames: Frames<FieldView>; cam: PlainsCamera }) {
  const down = useFrame(frames, (view) => downIn(view, REVIVE_STEPS), sameDown);
  return (
    <>
      {down.map(({ id, x, z, share }) => {
        const at = cam.project([x, 0, z]);
        const width = 2 * REVIVE_REACH * cam.k;
        const filled = width * Math.max(0.12, share);
        return (
          <View key={id} pointerEvents="none" style={[styles.ring, { zIndex: GROUND_DEPTH + 2, left: at.x - width / 2, top: at.y - width / 2, width, height: width, borderRadius: width / 2, transform: [{ scaleY: TILT }] }]} testID={share > 0 ? "temple-reviving" : "temple-down-ring"}>
            <View style={[styles.ringFill, { width: filled, height: filled, borderRadius: filled / 2 }]} />
          </View>
        );
      })}
    </>
  );
});

const Result = ({ copy, title, reward, line, leaving, onLeave, testID }: { copy: DungeonCopy; title: string; reward: DungeonReward | null; line: string | null; leaving: boolean; onLeave: () => void; testID: string }) => {
  const box = useWebFocusTrap(true);
  return (
    <View style={styles.scrim} testID={testID}>
      <PopIn>
        <View ref={box} style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          {reward ? <Text style={styles.cardText} testID="temple-exp">{wonCopy(reward.exp, reward.first)}</Text> : null}
          {line ? <Text style={styles.cardText}>{line}</Text> : null}
          {reward?.gear.map((item) => (
            <View key={item} style={styles.found} testID={`temple-gear-${item}`}>
              <GearThumb item={item} size={34} />
              <Text style={styles.foundText}>{GEAR[item].name}</Text>
            </View>
          ))}
          {reward && reward.gear.length === 0 ? <Text style={styles.cardText}>{copy.noDrop}</Text> : null}
          <TapBox look={styles.go} accessibilityRole="button" disabled={leaving} onPress={onLeave} testID="temple-leave">
            <Text style={styles.goText}>{copy.leave}</Text>
          </TapBox>
        </View>
      </PopIn>
    </View>
  );
};

export const TempleHud = ({ dungeon, frames, fade, at, reward, leaving, onLeave }: { dungeon: DungeonPlace; frames: Frames<FieldView>; fade: (view: FieldView, box: { left: number; top: number; width: number; height: number }) => number; at: { left: number; top: number; width: number }; reward: DungeonReward | null; leaving: boolean; onLeave: () => void }) => {
  const sign = useFrame(frames, templeSign, sameSign);
  const copy = DUNGEON_COPY[dungeon];
  const temple = useTemple(dungeon);
  const [height, setHeight] = useState(0);
  const opacity = useEasedFrame(frames, (view) => (view && height > 0 ? fade(view, { ...at, height }) : 1));
  const faded = useAnimatedStyle(() => ({ opacity: opacity.value }));
  if (!sign) return null;
  if (sign.stage === "won") return <Result copy={copy} testID="temple-won" title={copy.won} reward={reward} line={null} leaving={leaving} onLeave={onLeave} />;
  if (sign.stage === "lost") return <Result copy={copy} testID="temple-lost" title={copy.lostTitle} reward={null} line={temple?.fullReward === false ? copy.lostLess : copy.lostFull} leaving={leaving} onLeave={onLeave} />;
  return (
    <>
      <Reanimated.View pointerEvents="none" style={[styles.pill, { left: at.left, top: at.top, maxWidth: at.width }, faded]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)} testID="temple-hud">
        <Text style={styles.pillTitle}>{sign.title}</Text>
        {sign.count ? (
          <Text style={styles.pillCount} testID="temple-count">
            {sign.count}
          </Text>
        ) : null}
        {sign.hint ? <Text style={styles.pillHint}>{sign.hint}</Text> : null}
      </Reanimated.View>
      {sign.down ? (
        <View pointerEvents="none" style={styles.overTop} testID="temple-you-down">
          <View style={styles.downCard}>
            <Text style={styles.downTitle}>{copy.downTitle}</Text>
            <Text style={styles.downBody}>{copy.downBody}</Text>
          </View>
        </View>
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: 8, paddingHorizontal: 14, paddingBottom: 12 },
  heading: { color: glass.text, fontSize: 17, fontWeight: "800" },
  text: { color: glass.text, fontSize: 14, lineHeight: 20 },
  reward: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 16, backgroundColor: glass.row },
  grow: { flex: 1, gap: 4 },
  rewardText: { color: glass.text, fontSize: 13.5, fontWeight: "700", lineHeight: 19 },
  small: { color: glass.muted, fontSize: 12.5, fontWeight: "600" },
  bar: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderTopWidth: 1, borderTopColor: glass.edge },
  barText: { flex: 1, color: glass.text, fontSize: 13, fontWeight: "600" },
  error: { color: glass.error },
  start: { height: 44, paddingHorizontal: 18, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  startText: { color: hud.onAccent, fontWeight: "800", fontSize: 15 },
  over: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  overTop: { ...StyleSheet.absoluteFill, alignItems: "center" },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: hud.card, borderRadius: 20, paddingVertical: 18, paddingHorizontal: 22, alignItems: "center", gap: 8, minWidth: 260, maxWidth: 400 },
  title: { color: garden.ink, fontSize: 18, fontWeight: "800", textAlign: "center" },
  cardText: { color: garden.ink, fontSize: 14.5, lineHeight: 20, textAlign: "center" },
  cardSmall: { color: garden.ink, fontSize: 13, lineHeight: 18, textAlign: "center" },
  cardError: { color: colours.hp, fontSize: 13, fontWeight: "700", textAlign: "center" },
  members: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 },
  member: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1.5, borderColor: hud.primary },
  memberReady: { backgroundColor: colours.fountainRingOn },
  memberText: { color: garden.ink, fontSize: 13, fontWeight: "700" },
  count: { color: garden.ink, fontSize: 13, fontWeight: "800" },
  buttons: { flexDirection: "row", gap: 10 },
  quiet: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1.5, borderColor: hud.primary, alignItems: "center", justifyContent: "center" },
  quietText: { color: hud.primary, fontSize: 15, fontWeight: "700" },
  go: { minHeight: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: hud.primary, alignItems: "center", justifyContent: "center" },
  goText: { color: hud.card, fontSize: 15, fontWeight: "700" },
  found: { flexDirection: "row", alignItems: "center", gap: 8 },
  foundText: { color: garden.ink, fontSize: 15, fontWeight: "800" },
  note: { position: "absolute", alignSelf: "center", top: 70, maxWidth: 360, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: hud.card },
  noteText: { color: garden.ink, fontSize: 14, fontWeight: "700", textAlign: "center" },
  ring: { position: "absolute", borderWidth: 3, borderColor: colours.healRim, backgroundColor: colours.fountainRing, alignItems: "center", justifyContent: "center" },
  ringFill: { backgroundColor: colours.healRim, opacity: 0.55 },
  pill: { position: "absolute", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, backgroundColor: colours.pill },
  pillTitle: { color: hud.card, fontSize: 14, fontWeight: "900" },
  pillCount: { color: colours.exp, fontSize: 13, fontWeight: "800" },
  pillHint: { color: hud.card, fontSize: 12.5, fontWeight: "600" },
  downBody: { color: hud.card, fontSize: 12.5, fontWeight: "600", textAlign: "center" },
  downCard: { marginTop: 100, alignItems: "center", gap: 2, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 16, maxWidth: 330, backgroundColor: colours.pill },
  downTitle: { color: colours.hurt, fontSize: 17, fontWeight: "900" },
});
