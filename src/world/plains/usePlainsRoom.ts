import { useAuthToken } from "@convex-dev/auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { PLAINS_ROOM_URL } from "@/env";
import { appVersion } from "@/hooks/useReportAppVersion";
import { newFrames, type Frames } from "./frames";
import {
  AWAY_MS,
  basicTargets,
  BUMP_GUARD_MS,
  castKnockback,
  castLasts,
  castRoots,
  castWaitMs,
  chargeNeeds,
  dashPush,
  HEAVY_HIT_MS,
  HEAVY_MS,
  heavyTargets,
  hitAtMs,
  HIT_STOP_MS,
  jobMotion,
  outOfReach,
  KNOCKBACK,
  knockFor,
  lungeMs,
  lungePush,
  maxHp,
  pierceTarget,
  pushEnd,
  PIERCE_MS,
  rainSpot,
  skillAim,
  stickPushed,
  portalAt,
  spawning,
  swingMs,
  TOUCH_RANGE,
  type Cast,
  type FieldEvent,
  type MonsterKind,
  type Push,
  type PlainsMap,
  type QuestId,
  type SpoilId,
  TELEPORT_CALM_MS,
} from "../../../shared/plains";
import { flashedBy, holdOver, keptAfterShown, keptWhileHeld, leadFor, splitEarly, splitLandings, type Unlanded } from "./earlyHits";
import { addGuess, answeredAhead, holdsGround, notStruck, ownsStrike, pendingAfter, ruledOut, splitDue, type Guess, type Pending } from "./guesses";
import { laggedLine, traceFrame } from "./lagSim";
import { freshAsks, pausedAsks, type SkillAsk } from "./skillQueue";
import { bumpProof, heardOwn, hpWhileDrinking, moveOwn, nextAttackFacing, nextLocalSwing, pushOwn, safeAfterCast, shownOwn, shownSwingAt, startOwn, type AttackFacing, type LocalSwing, type Own, type Press } from "./predict";
import { behindFor, drawnBehind, drawnLater, glide, keepLate, keepSnapshot, placedFor, playout, sampleAt, serverAhead, startStrike, stepStrike, type Snapshot, type Strike } from "./smooth";
import type { GearId } from "../../../shared/plainsGear";
import { DRINK_GAP_MS, POTIONS, type PotionId, type Potions } from "../../../shared/plainsPotions";
import type { Learned } from "../../../shared/plainsSkills";
import { castCooldownOf, castLevelOf, isChargeSkill, isJobSkillId, jobReach, jobSkillLevel, type CastSkill, type LearnedJobSkills } from "../../../shared/plainsJobs";
import { killsAfterEvents, killsAfterSave, NO_KILLS, type KillCount } from "./killCount";
import { lootAfter, lootSaved, NO_LOOT, type Loot } from "./unsavedLoot";
import { MAX_COPY, roomPath, type ClientMessage, type Profile, type SeenFighter, type SeenMonster, type ServerMessage, type Stick } from "../../../shared/plainsRoom";
import { ARROW_FLIGHT_MS, effectsOf, fliesAsArrow, keptFor, shotOf } from "./fieldEffects";
import { timeShots, type ShotTime, type Volleys } from "./shotTiming";
import { afterStall, firstCopy, linkStalled, retryWait, roomStalled, STALL_MS, withProfiles } from "./roomWire";

const EFFECT_MS = 1600;
export const BANNER_MS = 5000;
const LEAVE_WAIT_MS = 2000;
const CLAIM_WAIT_MS = 5000;
const CLAIM_LEVEL_DELAY_MS = 600;
const STICK_ANGLES = 32;
const STICK_LEVELS = 4;
const PING_MS = 1000;
const LOCK_WAIT_MS = 1000;
const ROUND_TRIP_MS = 150;
const ROUND_TRIPS = 5;
const DRINK_WAIT_MS = 1000;
/** The longest a knockback is drawn here before the snapshots that carry it are: past this the snail goes back to where the room has it. */
const STRIKE_KEEP_MS = 1000;
/** How much longer than a round trip a guessed hit waits for the room's word before the snail goes back. */
const ACK_SLACK_MS = 300;
const DIM_MS = 250;
const AWAIT_MS = 2000;
const GONE_MS = 3000;
const NOTHING_UNLANDED: Unlanded = { sword: false, heavy: false };
const FLASH_KEEP_MS = 2000;


export type Effect =
  | { id: number; kind: "damage"; x: number; z: number; text: string; at: number; mine: boolean; crit?: boolean }
  | { id: number; kind: "label"; text: string; at: number; tone: "gold" | "plain" }
  | { id: number; kind: "spoil"; item: SpoilId; x: number; z: number; at: number }
  | { id: number; kind: "drop"; item: GearId; to: string; x: number; z: number; at: number }
  | { id: number; kind: "corpse"; monster: MonsterKind; x: number; z: number; at: number; of?: number; to?: { x: number; z: number }; wait?: number }
  | { id: number; kind: "exp"; amount: number; x: number; z: number; at: number }
  | { id: number; kind: "heal"; fighter: string; amount: number; at: number; potion?: PotionId }
  | { id: number; kind: "levelup"; fighter: string; level: number; at: number }
  | { id: number; kind: "claimReward"; coins: number; exp: number; at: number }
  | { id: number; kind: "trail"; skill: TrailSkill; from: { x: number; z: number }; to: { x: number; z: number }; at: number }
  | { id: number; kind: "shot"; shot: "claw" | "arrow"; from: { x: number; z: number }; to: { x: number; z: number }; at: number; by: string; nth?: number; monster?: number; rolled?: true }
  | { id: number; kind: "zone"; skill: ZoneSkill; x: number; z: number; heading: number; size: number; lasts: number; at: number }
  | { id: number; kind: "banner"; text: string; at: number }
  | { id: number; kind: "stomp"; x: number; z: number; radius: number; at: number };

export type TrailSkill = "dash" | "pierce" | "blink" | "dodge" | "rollshot" | "twinstab" | "rush";
export type ZoneSkill = "groupheal" | "arrowrain" | "fanofknives" | "cleave";

type ChargeAim = { heading: number; spot: { x: number; z: number } | null };

export type SkillsView = { learned: Learned; jobLearned: LearnedJobSkills; readyAt: Partial<Record<CastSkill, number>>; rejoins: number; charging: number | null; charged: CastSkill | null; aim: ChargeAim | null };

/**
 * `stalled`: the room has gone quiet (STALL_MS), so the snails are where they were last heard and nothing new is
 * shown as happening. `dim`: 0 to 1, how far the snails are faded for it, eased so they come back up in their new
 * places when the room is heard again.
 */
export type FieldView = { now: number; shownAt: number; stalled: boolean; dim: number; me: SeenFighter; others: SeenFighter[]; monsters: SeenMonster[]; effects: Effect[]; bag: number; unsavedExp: number; potions: Potions; drinkReady: boolean; skills: SkillsView };

type PlainsRoomState = {
  frames: Frames<FieldView>;
  status: "connecting" | "in" | "denied" | "offline" | "unavailable" | "replaced";
  defeated: { lost: number } | null;
  kills: KillCount;
  loot: Loot;
  setStick: (stick: Stick | null) => void;
  setAttack: (on: boolean) => void;
  lockOnto: (monster: number | null) => void;
  drink: (potion: PotionId) => void;
  pressSkill: (skill: CastSkill) => void;
  releaseSkill: (skill: CastSkill, drop?: boolean) => void;
  relearn: () => void;
  regear: () => void;
  claimQuest: (quest: QuestId) => Promise<boolean>;
  flush: () => Promise<void>;
  attacked: () => boolean;
  teleport: (to: "garden" | PlainsMap) => Promise<boolean | "offline" | "level" | "failed">;
  rejoin: () => void;
};

const quantizeStick = (stick: Stick | null): Stick | null => {
  if (!stick) return null;
  const length = Math.min(1, Math.hypot(stick.x, stick.z));
  const level = Math.round(length * STICK_LEVELS) / STICK_LEVELS;
  if (level === 0) return null;
  const step = (2 * Math.PI) / STICK_ANGLES;
  const angle = Math.round(Math.atan2(stick.z, stick.x) / step) * step;
  return { x: Math.round(Math.cos(angle) * level * 1000) / 1000, z: Math.round(Math.sin(angle) * level * 1000) / 1000 };
};

const chargeAim = (skill: CastSkill, stick: Stick | null, me: { x: number; z: number; heading: number }, locked: { x: number; z: number; bornAt: number } | undefined, jobLearned: LearnedJobSkills, now: number): ChargeAim => {
  const aim = skillAim(skill, stick, me, locked);
  const heading = Math.atan2(aim.x, aim.z);
  const landsOn = locked && !spawning({ now }, locked) ? locked : undefined;
  return { heading, spot: skill === "arrowrain" ? rainSpot(me, heading, landsOn, jobReach("arrowrain", jobSkillLevel(jobLearned, "arrowrain")), stickPushed(stick)) : null };
};

const sameStick = (a: Stick | null, b: Stick | null) => (a === null || b === null ? a === b : a.x === b.x && a.z === b.z);



export const usePlainsRoom = (map: PlainsMap, onPortal: (to: string) => void, autoLock: boolean, from: string | null = null, instance?: number): PlainsRoomState => {
  const token = useAuthToken();
  const [frames] = useState(() => newFrames<FieldView>());
  const [status, setStatus] = useState<PlainsRoomState["status"]>("connecting");
  const [defeated, setDefeated] = useState<{ lost: number } | null>(null);
  const [kills, setKills] = useState<KillCount>(NO_KILLS);
  const [loot, setLoot] = useState<Loot>(NO_LOOT);
  const socket = useRef<WebSocket | null>(null);
  const sentStick = useRef<Stick | null>(null);
  const sentAttack = useRef(false);
  /** What the attack button is doing; `sentAttack` is what the room was told, which is "not attacking" while the link is stalled. */
  const wantAttack = useRef(false);
  /** When attack was last pressed, by this phone's clock: one press is one swing, here and in the room (PRESS_KEEP_MS). */
  const pressRef = useRef<number | null>(null);
  const stalledRef = useRef(false);
  const tokenRef = useRef(token);
  const portalRef = useRef(onPortal);
  const fromRef = useRef(from);
  const autoLockRef = useRef(autoLock);
  const leaving = useRef<(() => void) | null>(null);
  /** Local time a snail last hurt you, for the map's "you're being attacked" notice before asking the room. */
  const hurtAt = useRef<number | null>(null);
  const teleportAnswer = useRef<((ok: boolean, why?: "level") => void) | null>(null);
  const claimAnswers = useRef<Map<string, (ok: boolean) => void>>(new Map());
  const claimsOut = useRef<Map<QuestId, Promise<boolean>>>(new Map());
  const stopWalkRef = useRef(false);
  const lockRef = useRef<{ monster: number | null; at: number } | null>(null);
  const drinkRef = useRef<{ potion: PotionId; at: number } | null>(null);
  const heldRef = useRef<Potions>({});
  const readyRef = useRef(0);
  const hpRef = useRef<{ hp: number; top: number; dead: boolean } | null>(null);
  const asksRef = useRef<SkillAsk[]>([]);
  const chargedRef = useRef<CastSkill>("pierce");
  useEffect(() => {
    tokenRef.current = token;
    portalRef.current = onPortal;
  });

  const sendRef = useRef<(message: ClientMessage) => void>(() => undefined);
  const connectRef = useRef<() => void>(() => undefined);
  const send = useCallback((message: ClientMessage) => sendRef.current(message), []);

  const hasToken = token !== null;
  useEffect(() => {
    if (!hasToken || !PLAINS_ROOM_URL) return;
    let copy = firstCopy(instance);
    let closed = false;
    let you: string | null = null;
    let snapshots: Snapshot[] = [];
    let ahead: number | null = null;
    let strikes = new Map<number, Strike>();
    let guesses: Guess[] = [];
    let pending: Pending[] = [];
    // Which guess set each snail's strike: an older guess on the same snail mustn't confirm or undo a newer one's.
    let owners = new Map<number, Guess>();
    // The Heavy attack (its cast time) whose result the room already showed before the phone's hit frame.
    let heavyShown: number | null = null;
    // When each swing of yours passed its impact frame with no word from the room yet.
    let awaiting: number[] = [];
    // When the room's word on a swing of yours came before the phone's impact frame for it.
    let wordAhead: number | null = null;
    // The snails as last drawn: a hit the room reports is played from where you see the snail.
    let lastShown = new Map<number, SeenMonster>();
    let lungeUntil = 0;
    // Whether this phone has been in this room: a reconnect asks for its place back.
    let wasIn = false;
    // When the last state in step with the room came, and since when a backlog after a stall has been coming in.
    let freshAt: number | null = null;
    let catchingFrom: number | null = null;
    // Pings sent before this were answered across a stall: their round trips say nothing about the link now.
    let pingsFrom = 0;
    let dim = 0;
    let dropNow: (() => void) | null = null;
    // Snails the room said it killed, hidden until their spot in the snapshots catches up.
    let gone = new Map<number, number>();
    const midKnock = new Map<number, { x: number; z: number; to: { x: number; z: number }; wait: number }>();
    // Where you stand and face on this phone, sent with attack so the room swings from where you saw yourself.
    let aimFrom: { x: number; z: number; heading: number } | null = null;
    let flashes = new Map<number, { server: number; local: number; at: number }>();
    let landedSwing: number | null = null;
    let stopFrom: { swing: number; at: number } | null = null;
    let localGuard = 0;
    let effects: Effect[] = [];
    let bag = 0;
    let unsavedExp = 0;
    let nextId = 1;
    let raf = 0;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let tries = 0;
    let away = AppState.currentState === "background";
    let profiles = new Map<string, Profile>();
    let latestAck: number | null = null;
    let own: Own | null = null;
    let heardAt: number | null = null;
    let shownAhead: number | null = null;
    let shownBehind: number | null = null;
    let late: number[] = [];
    let roundTrips: number[] = [];
    let lastFrame: number | null = null;
    let ping: ReturnType<typeof setInterval> | null = null;
    // When this connection was welcomed, last heard a state, and last drew the field: a stall rejoins (roomStalled).
    let seen: { welcomedAt: number | null; stateAt: number | null; drawnAt: number | null } = { welcomedAt: null, stateAt: null, drawnAt: null };
    const roundTrip = () => (roundTrips.length === 0 ? ROUND_TRIP_MS : [...roundTrips].sort((a, b) => a - b)[Math.floor(roundTrips.length / 2)]);
    let localSwing: LocalSwing = { at: null, lastEnd: 0 };
    let learned: Learned = [];
    let jobLearned: LearnedJobSkills = [];
    let readyAt: Partial<Record<CastSkill, number>> = {};
    let rejoins = 0;
    let localCast: Cast | null = null;
    let safeUntil = 0;
    let localCharge: number | null = null;
    let localCharged: CastSkill | null = null;
    const charge = (skill: CastSkill | null, at: number | null) => {
      localCharge = at;
      localCharged = skill;
      if (skill) chargedRef.current = skill;
    };
    let attackFacing: AttackFacing = null;
    let claimLevelAfter = 0;
    const id = () => nextId++;
    const outbound = laggedLine();
    const inbound = laggedLine();
    const rewind = () => Math.round(roundTrip() + (shownBehind ?? 0));
    const timing = () => ({ rewind: rewind(), lead: leadFor(roundTrip()) });
    /** `kept`: each struck snail as it was before the held hits, shown until they're released, so its bar doesn't drop and a killed one doesn't vanish before its number (Greptile and CodeRabbit on #765). */
    /** `stale`: from a state skipped after a stall (`afterStall`), so its hits play no knockback (Greptile on #774). */
    let heldBack: { events: FieldEvent[]; stamp: number; fighters: SeenFighter[]; waits: Unlanded; at: number; landsAt: number | null; kept: SeenMonster[]; stale: boolean }[] = [];
    let hpKnown = new Map<number, { hp: number; at: number }>();
    let hitShown = new Map<number, number>();
    const volleys: Volleys = new Map();
    const shotTimes = new WeakMap<FieldEvent, ShotTime>();
    const unlanded = (): Unlanded => ({
      sword: localSwing.at !== null && landedSwing !== localSwing.at && awaiting.length === 0,
      heavy: localCast !== null && localCast.skill === "heavy" && !localCast.landed,
    });
    /** `stale`: these events come from a backlog the field skipped, so a hit in them keeps its number and rewards but plays no knockback or flash from where the snail was drawn seconds ago (Greptile on #774). */
    const applyEvents = (events: readonly FieldEvent[], stamp: number, fighters: readonly SeenFighter[], effectAt: number, stale = false, flown = false) => {
      const me = you;
      if (!me || events.length === 0) return;
      const local = Date.now();
      const now = local + (shownAhead ?? ahead ?? 0);
      /**
       * Your own swing, Heavy attack and Pierce knock the snail back here first, when they land on the phone: the
       * impact frame, an arrow's arrival or the end of Pierce's lunge (Daniel, 4 Dec: "show the knockback on the client
       * first"; #774 had made them wait for the room). The room's hit confirms the guess and flashes it from when it
       * was shown; its word on a swing sends back what it didn't confirm (a miss, or another snail), and a fizzle
       * does the same for a skill. A hit with no guess (a class skill, or one the phone didn't see) knocks back now.
       */
      const land = (monster: number, push?: Push) => {
        if (stale) return;
        const target = lastShown.get(monster);
        if (target && aimFrom) strikes.set(monster, { ...startStrike(aimFrom, target, now, STRIKE_KEEP_MS + (push?.wait ?? 0), push), ackAt: stamp });
        owners.delete(monster);
      };
      /** True when this hit was guessed: it keeps the knockback already shown, now confirmed. */
      const confirm = (monster: number, skill: CastSkill | null) => {
        const guess = guesses.find((g) => g.monster === monster && g.skill === skill);
        if (!guess) return false;
        guesses = guesses.filter((g) => g !== guess);
        if (stale || !ownsStrike(owners, guess)) return true;
        const strike = strikes.get(monster);
        if (strike) strikes.set(monster, { ...strike, ackAt: stamp });
        flashes.set(monster, { server: stamp, local: strike?.at ?? now, at: local });
        return true;
      };
      const unpush = (wrong: readonly Guess[]) => {
        for (const guess of wrong) {
          if (!ownsStrike(owners, guess)) continue;
          owners.delete(guess.monster);
          const strike = strikes.get(guess.monster);
          if (strike && strike.ackAt === null) strikes.set(guess.monster, { ...strike, expires: 0 });
        }
        guesses = guesses.filter((g) => !wrong.includes(g));
      };
      // The swing the room's word in these events answers (its impact frame here); undefined if it came first.
      let answered: number | undefined | null = null;
      // The snails each of your skills struck in these events: its other guesses were wrong (CodeRabbit on #788).
      const struckBy = new Map<CastSkill, Set<number>>();
      if (!stale) for (const monster of flashedBy(events, me, flown)) flashes.set(monster, { server: stamp, local: now, at: local });
      for (const event of events) {
        // A held hit released late is older than a hit already shown: keep the newer record (CodeRabbit on #765).
        const known = event.kind === "hit" ? hpKnown.get(event.monster) : undefined;
        if (event.kind === "hit" && event.left !== undefined && (!known || stamp >= known.at)) hpKnown.set(event.monster, { hp: event.left, at: stamp });
        if (event.kind === "hit") hitShown.set(event.monster, Math.max(stamp, hitShown.get(event.monster) ?? stamp));
        if (event.kind === "hit" && event.by === me && event.skill) {
          const target = lastShown.get(event.monster);
          const heading = localCast?.skill === event.skill ? localCast.heading : (aimFrom?.heading ?? 0);
          const lunged = event.skill === "pierce" || event.skill === "twinstab" || event.skill === "rush";
          struckBy.set(event.skill, (struckBy.get(event.skill) ?? new Set()).add(event.monster));
          if (event.skill === "heavy" && localCast?.skill === "heavy" && !localCast.landed) heavyShown = localCast.at;
          if (confirm(event.monster, event.skill)) continue;
          pending = pending.filter((p) => p.monster !== event.monster || p.skill !== event.skill);
          if (!target || !aimFrom) land(event.monster);
          else land(event.monster, knockFor(aimFrom, target, heading, castKnockback(event.skill), lunged ? Math.max(0, lungeUntil - now) : HIT_STOP_MS));
        } else if (event.kind === "fizzle" && event.fighter === me) {
          readyAt = { ...readyAt, [event.skill]: 0 };
          unpush(guesses.filter((g) => g.skill === event.skill));
          pending = pending.filter((p) => p.skill !== event.skill);
          if (localCast?.skill === event.skill) localCast = null;
          if (event.skill === "dodge") safeUntil = 0;
          if (localCharged === event.skill || (localCharged === null && event.skill === "pierce")) charge(null, null);
        } else if ((event.kind === "hit" && event.by === me) || (event.kind === "miss" && event.fighter === me)) {
          // One swing's word can be several hits (the warrior's arc), all in one state: it answers one swing.
          if (answered === null) answered = awaiting.shift();
          if (event.kind === "hit" && !confirm(event.monster, null)) {
            land(event.monster);
            if (localSwing.at !== null && !flown) stopFrom = { swing: localSwing.at, at: now };
          }
        }
        if (event.kind === "kill") {
          gone.set(event.monster, local + GONE_MS);
          // Already knocking it back here: the corpse carries on from where it's drawn, not from the room's spot.
          const strike = strikes.get(event.monster);
          if (strike) midKnock.set(event.monster, { x: strike.x, z: strike.z, to: pushEnd(strike, strike.push, map), wait: strike.push?.wait ?? 0 });
          strikes.delete(event.monster);
          owners.delete(event.monster);
          hpKnown.delete(event.monster);
          hitShown.delete(event.monster);
        }
      }
      for (const event of events) if (event.kind === "cast" && event.fighter === me && event.skill === "pierce" && event.target !== undefined) struckBy.set("pierce", new Set(event.target === null ? [] : [event.target]));
      for (const [skill, struck] of struckBy) {
        unpush(notStruck(guesses, skill, struck));
        const missed = notStruck(pending, skill, struck);
        pending = pending.filter((p) => !missed.includes(p));
      }
      if (answered !== null) {
        unpush(ruledOut(guesses, answered));
        pending = pendingAfter(pending, answered);
        if (answered === undefined) wordAhead = local;
      }
      const where = (fighter: string) => fighters.find((f) => f.id === fighter) ?? null;
      effects = [
        ...effects,
        ...effectsOf(events, me, where, id, effectAt, { stamp, behind: shownBehind ?? 0 }, (event) => shotTimes.get(event)).flatMap((e): Effect[] => {
          if (flown && e.kind === "shot") return [];
          if (e.kind === "corpse" && e.of !== undefined && midKnock.has(e.of)) return [{ ...e, ...midKnock.get(e.of) }];
          if (e.kind === "levelup" && e.fighter === me && claimLevelAfter > effectAt) return [{ ...e, at: claimLevelAfter }];
          return [e];
        }),
      ];
      midKnock.clear();
      if (events.some((event) => event.kind === "hurt" && event.fighter === me)) hurtAt.current = local;
      for (const event of events) {
        if (event.kind === "died" && event.fighter === me) setDefeated({ lost: event.lost });
        if (event.kind === "drink" && event.fighter === me) {
          heldRef.current = { ...heldRef.current, [event.potion]: event.left };
          if (drinkRef.current?.potion === event.potion) drinkRef.current = null;
        }
        // Only when the room has you on a portal in this same message: a
        // stale event from an older connection's fighter (Plains QA on
        // #750, finding 9) never sends a fresh arrival home.
        const here = event.kind === "portal" && event.fighter === me ? where(me) : null;
        if (event.kind === "portal" && here && portalAt(map, here)) portalRef.current(event.to);
      }
    };
    const loose = (events: readonly FieldEvent[], stamp: number, fighters: SeenFighter[], kept: readonly SeenMonster[], effectAt: number, local: number, stale: boolean) => {
      const me = you;
      if (!me) return;
      const hold = (held: FieldEvent[], landsAt: number, shownFirst: readonly FieldEvent[]) => {
        const struck = new Set(held.flatMap((event) => (event.kind === "hit" ? [event.monster] : [])));
        heldBack = [...heldBack, { events: held, stamp, fighters, waits: NOTHING_UNLANDED, at: local, landsAt, kept: keptAfterShown(kept.filter((m) => struck.has(m.id)), shownFirst, stamp), stale }];
      };
      const jobOf = (fighter: string) => fighters.find((f) => f.id === fighter)?.job;
      const where = (fighter: string) => fighters.find((f) => f.id === fighter) ?? null;
      const lungeLeft = lungeUntil - effectAt;
      const lunging = (hit: Extract<FieldEvent, { kind: "hit" }>) => lungeLeft > 0 && hit.by === me && (hit.skill === "pierce" || hit.skill === "twinstab" || hit.skill === "rush");
      const landsIn = (hit: Extract<FieldEvent, { kind: "hit" }>) => (lunging(hit) ? lungeLeft : (shotTimes.get(hit)?.wait ?? 0) + (fliesAsArrow(hit, jobOf(hit.by)) ? ARROW_FLIGHT_MS : 0));
      const { shown, landing } = splitLandings(events, me, landsIn);
      for (const { wait, events: held } of landing) {
        hold(held, local + wait, shown);
        effects = [...effects, ...effectsOf(held.filter((event) => event.kind === "hit"), me, where, id, effectAt, undefined, (event) => shotTimes.get(event)).filter((e) => e.kind === "shot")];
      }
      applyEvents(shown, stamp, fighters, effectAt, stale);
    };
    /**
     * EXP, kills and spoils count the moment the room's message arrives, held
     * hits included: a save that comes back while a kill is held then takes
     * off what was really added (Greptile on #765). Only the look waits.
     */
    const countEvents = (events: readonly FieldEvent[], stamp: number) => {
      const me = you;
      if (!me || events.length === 0) return;
      const mine = events.some((event) => event.kind === "kill" && event.exp[me] !== undefined);
      for (const event of events) if (event.kind === "kill") unsavedExp += event.exp[me] ?? 0;
      if (mine) setKills((was) => killsAfterEvents(was, events, me, stamp));
      if (events.some((event) => (event.kind === "spoil" || event.kind === "gear") && event.to === me)) setLoot((was) => lootAfter(was, events, me));
    };
    const put = (ws: WebSocket, message: ClientMessage) => {
      const text = JSON.stringify(message);
      outbound(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(text);
      });
    };
    sendRef.current = (message) => {
      const ws = socket.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const moving = message.t === "input" || message.t === "walk" || message.t === "lock" ? { ...message, at: Date.now() } : message;
      const aimed = moving.t === "input" && moving.attack && aimFrom ? { ...moving, from: aimFrom } : moving;
      put(ws, "attack" in aimed ? { ...aimed, ...timing() } : aimed);
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const latest = snapshots.at(-1);
      if (!you || !latest || ahead === null) return;
      const local = Date.now();
      const elapsed = lastFrame === null ? 0 : local - lastFrame;
      lastFrame = local;
      const stalled = linkStalled(freshAt, local);
      const quietFor = freshAt === null ? 0 : local - freshAt;
      dim = Math.max(0, Math.min(1, dim + ((stalled ? 1 : -1) * elapsed) / DIM_MS));
      if (stalled !== stalledRef.current) {
        stalledRef.current = stalled;
        // Nothing you press while the room is quiet is sent as a swing: it would land whenever the link came back.
        const attack = wantAttack.current && !stalled;
        // Back from a stall, the room is told the stick and attack as they are now, changed or not: it stopped your
        // fighter while it couldn't hear you (Greptile on #774).
        if (attack !== sentAttack.current || !stalled) {
          sentAttack.current = attack;
          sendRef.current({ t: "input", stick: sentStick.current, attack });
        }
      }
      shownAhead = glide(shownAhead, ahead, elapsed);
      shownBehind = playout(shownBehind, behindFor(late), elapsed, latest.at - (local + shownAhead - (shownBehind ?? 0)));
      const serverNow = local + shownAhead;
      const shownAt = serverNow - shownBehind;
      const seenMe = sampleAt(snapshots, (s) => s.fighters, serverNow).find((f) => f.id === you);
      const newest = latest.fighters.find((f) => f.id === you);
      if (!seenMe || !newest) return;
      const now = serverNow;
      const myJob = seenMe.job;
      const swingDuration = swingMs(myJob);
      const hitAt = hitAtMs(myJob);
      const castingNow = localCharge !== null || (localCast !== null && now < localCast.at + castLasts(localCast.skill));
      const heavyNow = localCast !== null && localCast.skill === "heavy" && now < localCast.at + HEAVY_MS ? localCast : null;
      const pressedAt = pressRef.current;
      const press: Press | null = pressedAt === null || castingNow || stalled ? null : { id: pressedAt, ago: local - pressedAt };
      localSwing = nextLocalSwing(localSwing, sentAttack.current && !castingNow, seenMe.dead, now, press, swingDuration);
      const swingAt = shownSwingAt(localSwing, seenMe.swingAt, now, swingDuration);
      if (!own) own = startOwn(newest, local);
      if (heardAt !== latest.at) {
        own = heardOwn(own, newest, latestAck ?? latest.at - shownAhead - roundTrip(), local);
        heardAt = latest.at;
      }
      if (stopWalkRef.current) own = { ...own, walkTo: null };
      stopWalkRef.current = false;
      // The room stops your fighter once it hasn't heard from this phone for AWAY_MS, so the phone stops it then too.
      const rootedNow = localCast !== null && castRoots(localCast.skill) && now < localCast.at + castLasts(localCast.skill);
      own = moveOwn(own, { map, stick: seenMe.dead || quietFor >= AWAY_MS ? null : sentStick.current, walkTo: null, swinging: (swingAt !== null && now < swingAt + swingDuration) || localCharge !== null || rootedNow, job: myJob }, local);
      const dt = Math.min(0.1, elapsed / 1000);
      for (const [monster, until] of gone) if (local > until) gone.delete(monster);
      for (const [monster, flash] of flashes) if (local - flash.at > FLASH_KEEP_MS) flashes.delete(monster);
      for (const [monster, known] of hpKnown) if (shownAt >= known.at) hpKnown.delete(monster);
      awaiting = awaiting.filter((at) => local - at < AWAIT_MS);
      guesses = guesses.filter((g) => local - g.at < AWAIT_MS);
      const behind = now - shownAt;
      if (heldBack.length === 0) hitShown.clear();
      const seenMonsters = keptWhileHeld(sampleAt(snapshots, (s) => s.monsters, shownAt), heldBack, hitShown).filter((m) => !gone.has(m.id));
      const seenById = new Map(seenMonsters.map((m) => [m.id, m]));
      for (const [monster, strike] of strikes) {
        const next = stepStrike(strike, seenById.get(monster), shownAt, now, dt, map);
        if (next) strikes.set(monster, next);
        else strikes.delete(monster);
      }
      const shownMonsters = seenMonsters.map((m) => {
        const flash = flashes.get(m.id);
        const hitAt = flash && flash.server === m.hitAt ? flash.local : m.hitAt + behind;
        const strike = strikes.get(m.id);
        const placed = placedFor(m, strike, now);
        const known = hpKnown.get(m.id);
        const hp = known && shownAt < known.at ? Math.min(m.hp, known.hp) : m.hp;
        return { ...placed, hp, hitAt: strike ? Math.max(hitAt, strike.at) : hitAt, bornAt: m.bornAt + behind, ...(m.stompAt !== undefined && m.stompAt !== null ? { stompAt: m.stompAt + behind } : {}), ...(m.move ? { move: { ...m.move, at: m.move.at + behind } } : {}), ...(m.aloftSince !== undefined && m.aloftSince !== null ? { aloftSince: m.aloftSince + behind } : {}), ...(m.lowUntil !== undefined ? { lowUntil: m.lowUntil + behind } : {}), moving: stalled ? false : placed.moving };
      });
      const reachable = shownMonsters.filter((m) => !outOfReach(m, now));
      lastShown = new Map(shownMonsters.map((m) => [m.id, m]));
      const asked = lockRef.current;
      if (asked && (asked.monster === seenMe.lockedOn || local - asked.at > LOCK_WAIT_MS)) lockRef.current = null;
      const lockedOn = lockRef.current ? lockRef.current.monster : seenMe.lockedOn;
      const lockTarget = lockedOn === null || seenMe.dead ? undefined : shownMonsters.find((m) => m.id === lockedOn);
      const aimLock = lockTarget && !outOfReach(lockTarget, now) ? lockTarget : undefined;
      const shown = shownOwn(own, seenMe);
      // Your own heavy blow and Pierce draw from the phone's cast, so the thrust shows for you at once too (Greptile on #771).
      const pierceNow = localCast !== null && localCast.skill === "pierce" && now < localCast.at + PIERCE_MS ? localCast : null;
      const castNow = heavyNow ?? pierceNow;
      const lockHeading = lockTarget && Math.hypot(lockTarget.x - shown.x, lockTarget.z - shown.z) > 1e-3 ? Math.atan2(lockTarget.x - shown.x, lockTarget.z - shown.z) : null;
      if (lockHeading !== null && !sentStick.current && !seenMe.dead) own = { ...own, heading: lockHeading };
      // A class cast (Cleave and the rest) holds the heading it was released at, as the room does, until it ends.
      const classNow = localCast !== null && isJobSkillId(localCast.skill) && now < localCast.at + castLasts(localCast.skill) ? localCast : null;
      const facingCast = castNow ?? classNow;
      const activeAttack = seenMe.dead
        ? null
        : facingCast
          ? { key: `${facingCast.skill}:${facingCast.at}`, heading: facingCast.heading }
          : swingAt !== null && now < swingAt + swingDuration
            ? { key: `swing:${swingAt}` }
            : null;
      const faced = nextAttackFacing(attackFacing, activeAttack, lockHeading, seenMe.dead ? shown.heading : own.heading);
      attackFacing = faced.held;
      const facing = faced.heading;
      aimFrom = { x: shown.x, z: shown.z, heading: facing };
      const guardUntil = Math.max(localGuard, newest.guardUntil);
      const stopped = stopFrom && stopFrom.swing === swingAt ? Math.min(HIT_STOP_MS, Math.max(0, now - stopFrom.at)) : 0;
      const asking = drinkRef.current;
      if (asking && local - asking.at > DRINK_WAIT_MS) drinkRef.current = null;
      const sipping = drinkRef.current;
      const hp = hpWhileDrinking(shown, sipping?.potion ?? null);
      hpRef.current = { hp, top: maxHp(shown.level, shown.job), dead: shown.dead };
      const castShown = castNow ?? classNow;
      const shownCast = castShown ? { skill: castShown.skill, at: castShown.at, heading: castShown.heading, ...(castShown.moveMs === undefined ? {} : { moveMs: castShown.moveMs }) } : null;
      const me = { ...shown, heading: facing, lockedOn, swingAt: swingAt === null ? null : swingAt + stopped, guardUntil, hp, cast: shownCast, charging: localCharge, ...(localCharge !== null && localCharged !== null && localCharged !== "pierce" ? { charged: localCharged } : { charged: undefined }) };
      const held = heldRef.current;
      const potions = sipping ? { ...held, [sipping.potion]: Math.max(0, (held[sipping.potion] ?? 0) - 1) } : held;
      const ws0 = socket.current;
      const guess = (skill: CastSkill | null, target: SeenMonster, push: Push, at = local) => {
        // The room won't push a monster mid-move or a boss mid-stomp, so neither does the phone (#787).
        if (holdsGround(target)) return;
        const made = { at, monster: target.id, skill };
        guesses = addGuess(guesses, made);
        owners.set(target.id, made);
        strikes.set(target.id, startStrike(me, target, now, roundTrip() + behind + ACK_SLACK_MS + push.wait, push));
      };
      const swingStart = localSwing.at;
      if (swingStart !== null && swingStart !== landedSwing && now >= swingStart + hitAt) {
        // The impact frame: the snails this swing reaches here are knocked back now, and whatever the room has said
        // about it (the held events below) confirms them or sends them back.
        landedSwing = swingStart;
        // The room's word on this swing came first and is already shown: there is nothing to guess or wait for.
        if (!answeredAhead(wordAhead, local, swingDuration)) {
          awaiting = [...awaiting, local];
          const { targets, knock } = basicTargets(now, me, reachable, myJob);
          // An arrow pushes its snail when it arrives, as the room's hit is shown (#786); the bow doesn't hit-stop.
          const flies = shotOf(undefined, myJob) === "arrow";
          for (const target of targets) {
            if (flies) pending = [...pending, { due: local + ARROW_FLIGHT_MS, swing: local, monster: target.id, skill: null, heading: me.heading, knock, wait: HIT_STOP_MS }];
            else guess(null, target, knockFor(me, target, me.heading, knock, HIT_STOP_MS));
          }
          if (targets.length > 0 && !flies) stopFrom = { swing: swingStart, at: now };
        }
        wordAhead = null;
      }
      // While the room is quiet no cast starts, and a charge you let go of is dropped, not thrust.
      const asks = freshAsks(asksRef.current, Date.now(), castWaitMs(myJob)).flatMap((ask): SkillAsk[] => (!stalled ? [ask] : ask.phase === "press" ? [] : [{ ...ask, phase: "drop" }]));
      asksRef.current = [];
      let kept: typeof asks = [];
      for (const ask of asks) {
        const level = castLevelOf({ job: myJob, skills: learned, jobSkills: jobLearned }, ask.skill);
        if (level < 1 && ask.phase !== "press" && localCharge !== null && (localCharged ?? "pierce") === ask.skill) {
          // A class change took this charged skill away: let go of the charge here and in the room, or nothing can cast again.
          charge(null, null);
          if (ws0) put(ws0, { t: "skill", skill: ask.skill, phase: "cancel", ...timing(), at: Date.now() });
          continue;
        }
        if (level < 1 || seenMe.dead || !ws0) continue;
        const stick = sentStick.current;
        const aim = skillAim(ask.skill, stick, me, aimLock);
        const heading = Math.atan2(aim.x, aim.z);
        const skill = ask.skill;
        if (ask.phase !== "press") {
          if (!isChargeSkill(skill)) continue;
          if (localCharge === null || (localCharged ?? "pierce") !== skill) {
            kept = kept.filter((waiting) => waiting.skill !== skill);
            continue;
          }
          const held = now - localCharge;
          charge(null, null);
          if (held < chargeNeeds(skill) || ask.phase === "drop") {
            put(ws0, { t: "skill", skill, phase: "cancel", ...timing(), at: Date.now() });
            continue;
          }
          readyAt = { ...readyAt, [skill]: now + castCooldownOf(skill, level) };
          const stab = skill === "twinstab" ? jobMotion(skill, level, { ...me, lockedOn }, heading, now, reachable) : null;
          const pierce = skill === "pierce" ? pierceTarget(now, me, heading, reachable) : null;
          localCast = { skill, at: now, heading, level, landed: true, ...(stab ? { moveMs: stab.moveMs } : {}) };
          if (skill === "pierce" || skill === "twinstab") {
            const lunge = stab ? stab.push : lungePush(heading, pierce?.distance ?? 0);
            if (lunge) own = pushOwn(own, lunge);
            lungeUntil = now + (stab ? stab.moveMs : lungeMs(lunge?.left ?? 0));
            effects = [...effects, { id: id(), kind: "trail", skill, from: { x: me.x, z: me.z }, to: pushEnd(me, lunge, map), at: now }];
          }
          // Pierce's snail is pushed when your lunge reaches it, when the room's hit is shown too (#786).
          if (pierce?.target) pending = [...pending, { due: local + Math.max(0, lungeUntil - now), swing: null, monster: pierce.target.id, skill: "pierce", heading, knock: castKnockback("pierce"), wait: 0 }];
          put(ws0, { t: "skill", skill, phase: "release", aim, ...(stickPushed(stick) ? { steered: true } : {}), ...timing(), at: Date.now() });
          continue;
        }
        const swingBusy = localSwing.at !== null && now < localSwing.at + hitAt;
        const castBusy = localCast !== null && now < localCast.at + castLasts(localCast.skill);
        if (swingBusy || castBusy || localCharge !== null) {
          kept.push(ask);
          continue;
        }
        if (now < (readyAt[skill] ?? 0)) continue;
        if (isChargeSkill(skill)) {
          charge(skill, now);
          put(ws0, { t: "skill", skill, phase: "charge", ...timing(), at: Date.now() });
          continue;
        }
        const motion = isJobSkillId(skill) ? jobMotion(skill, level, { ...me, lockedOn }, heading, now, reachable) : null;
        if (skill === "twinclaw" && !motion?.target) continue;
        const castHeading = motion ? motion.heading : heading;
        localSwing = { at: null, lastEnd: now };
        readyAt = { ...readyAt, [skill]: now + castCooldownOf(skill, level) };
        localCast = { skill, at: now, heading: castHeading, level, landed: skill !== "heavy", ...(motion && skill === "rush" ? { moveMs: motion.moveMs } : {}) };
        safeUntil = safeAfterCast(skill, level, now, safeUntil);
        const push = skill === "dash" ? dashPush(heading) : (motion?.push ?? null);
        if (push && skill === "blink") {
          const landed = pushEnd(me, push, map);
          own = { ...own, x: landed.x, z: landed.z, push: null, walkTo: null };
          effects = [...effects, { id: id(), kind: "trail", skill, from: { x: me.x, z: me.z }, to: landed, at: now }];
        } else if (push) {
          own = pushOwn(own, push);
          if (skill === "rush") lungeUntil = now + (motion?.moveMs ?? 0);
          if (skill === "dash" || skill === "dodge" || skill === "rollshot" || skill === "rush") effects = [...effects, { id: id(), kind: "trail", skill, from: { x: me.x, z: me.z }, to: pushEnd(me, push, map), at: now }];
        }
        put(ws0, { t: "skill", skill, phase: "cast", aim, ...timing(), at: Date.now() });
      }
      asksRef.current = [...kept, ...asksRef.current];
      if (localCast && !localCast.landed && now >= localCast.at + HEAVY_HIT_MS) {
        localCast = { ...localCast, landed: true };
        const cast = localCast;
        // An early result the room already showed for this Heavy attack is its knockback: nothing to guess (CodeRabbit on #788).
        if (cast.skill === "heavy" && heavyShown !== cast.at) for (const target of heavyTargets(now, { x: me.x, z: me.z, heading: cast.heading }, reachable)) guess("heavy", target, knockFor(me, target, cast.heading, castKnockback("heavy"), HIT_STOP_MS));
      }
      if (localCast && now >= localCast.at + castLasts(localCast.skill) + 50) localCast = null;
      const landing = splitDue(pending, local);
      pending = landing.rest;
      for (const arrived of landing.due) {
        const target = shownMonsters.find((m) => m.id === arrived.monster);
        if (target) guess(arrived.skill, target, knockFor(me, target, arrived.heading, arrived.knock, arrived.wait), arrived.swing ?? local);
      }
      const waiting = unlanded();
      const due = heldBack.filter((batch) => holdOver(batch.waits, waiting, local - batch.at) && local >= (batch.landsAt ?? local));
      if (due.length > 0) {
        heldBack = heldBack.filter((batch) => !due.includes(batch));
        for (const batch of due) {
          if (batch.landsAt === null) loose(batch.events, batch.stamp, batch.fighters, batch.kept, now, local, batch.stale);
          else applyEvents(batch.events, batch.stamp, batch.fighters, now, batch.stale, true);
        }
      }
      const ws = socket.current;
      // Pierce's lunge takes no bump in the room, so the phone neither bounces you back nor reports one (Greptile on #771).
      const lunging = bumpProof(localCast, safeUntil, now);
      if (!stalled && !seenMe.dead && now >= guardUntil && ws && !lunging) {
        // A monster mid-move doesn't hurt on touch in the room, so it doesn't bump you here either.
        const touching = reachable.find((m) => !gone.has(m.id) && !spawning({ now }, m) && !m.move && Math.hypot(m.x - me.x, m.z - me.z) < TOUCH_RANGE);
        if (touching) {
          localGuard = now + BUMP_GUARD_MS;
          own = pushOwn(own, knockFor(touching, me, touching.heading, KNOCKBACK));
          put(ws, { t: "touch", monster: touching.id, rewind: rewind(), at: local });
        }
      }
      effects = effects.filter((e) => now - e.at < (e.kind === "banner" ? BANNER_MS : keptFor(e, EFFECT_MS)));
      const frame = {
        now,
        shownAt,
        stalled,
        dim,
        me,
        others: sampleAt(snapshots, (s) => s.fighters, shownAt).flatMap((f) => (f.id === you ? [] : [drawnLater(f, drawnBehind(behind))])),
        monsters: shownMonsters,
        effects,
        bag,
        unsavedExp,
        potions,
        drinkReady: local >= readyRef.current && drinkRef.current === null,
        skills: { learned, jobLearned, readyAt, rejoins, charging: localCharge, charged: localCharged, aim: localCharge === null || seenMe.dead ? null : chargeAim(localCharged ?? "pierce", sentStick.current, me, aimLock, jobLearned, now) },
      };
      frames.set(frame);
      traceFrame(frame);
      seen.drawnAt = local;
    };

    const connect = () => {
      retry = null;
      if (closed || away) return;
      asksRef.current = [];
      setStatus("connecting");
      const ws = new WebSocket(`${PLAINS_ROOM_URL}${roomPath(map, copy)}`);
      socket.current = ws;
      ws.onopen = () => {
        if (away) ws.close();
        else {
          const version = appVersion();
          put(ws, { t: "hello", token: tokenRef.current ?? "", autoLock: autoLockRef.current, touch: true, ...(fromRef.current ? { from: fromRef.current } : {}), ...(wasIn ? { back: true } : {}), ...(version ? { appVersion: version } : {}) });
        }
      };
      ws.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        const data = event.data;
        inbound(() => {
          if (socket.current === ws) heard(ws, JSON.parse(data) as ServerMessage);
        });
      };
      const heard = (ws: WebSocket, message: ServerMessage) => {
        const local = Date.now();
        if (message.t === "welcome") {
          you = message.you;
          wasIn = true;
          tries = 0;
          bag = message.bag;
          heldRef.current = message.potions ?? {};
          learned = message.skills ?? [];
          jobLearned = message.jobSkills ?? [];
          drinkRef.current = null;
          unsavedExp = 0;
          setKills((was) => ({ ...was, unsaved: 0, unsavedBy: {} }));
          setLoot(NO_LOOT);
          setDefeated(null);
          ahead = message.now - local;
          seen = { welcomedAt: local, stateAt: null, drawnAt: null };
          setStatus("in");
          put(ws, { t: "ping", at: local, ...timing() });
          put(ws, { t: "input", stick: sentStick.current, attack: sentAttack.current, ...timing(), at: local, ...(sentAttack.current && aimFrom ? { from: aimFrom } : {}) });
        } else if (message.t === "full") {
          copy = copy >= MAX_COPY ? 1 : copy + 1;
          tries = 0;
        } else if (message.t === "denied") {
          closed = true;
          setStatus("denied");
        } else if (message.t === "skills") {
          learned = message.skills;
          jobLearned = message.jobSkills ?? [];
        } else if (message.t === "claimed") {
          const answer = claimAnswers.current.get(message.quest);
          claimAnswers.current.delete(message.quest);
          if (message.ok) {
            const now = local + (shownAhead ?? ahead ?? 0);
            effects = [...effects, { id: id(), kind: "claimReward", coins: message.coins ?? 0, exp: message.exp ?? 0, at: now }];
            claimLevelAfter = now + CLAIM_LEVEL_DELAY_MS;
          }
          answer?.(message.ok);
        } else if (message.t === "pong") {
          if (message.at >= pingsFrom) roundTrips = [...roundTrips, local - message.at].slice(-ROUND_TRIPS);
        } else if (message.t === "teleport") {
          const answer = teleportAnswer.current;
          teleportAnswer.current = null;
          answer?.(message.ok, message.why);
        } else if (message.t === "saved") {
          bag = message.bag;
          unsavedExp = Math.max(0, unsavedExp - message.batchExp);
          setKills((was) => killsAfterSave(was, message.batchKills, message.batchKillsBy));
          setLoot((was) => lootSaved(was, message));
        } else if (you) {
          seen.stateAt = local;
          const sample = message.now - local;
          const lateness = (ahead ?? sample) - sample;
          const stalled = linkStalled(freshAt, local);
          const step = afterStall(stalled, lateness, catchingFrom === null ? null : local - catchingFrom);
          if (stalled) catchingFrom ??= local;
          const fighters = withProfiles(message.fighters, profiles);
          const before = snapshots.at(-1);
          if (step === "restart") {
            // Nothing from before the stall is played on: a knockback started from a snail's old place would slide it across.
            strikes = new Map();
            // Back from a stall: the field starts again from this state, with nothing drawn between the old one and it.
            snapshots = [];
            late = [];
            shownBehind = null;
            roundTrips = [];
            pingsFrom = local;
            // Still this far behind after the wait: the link is this slow now, so the clock starts again from it.
            if (lateness > STALL_MS) ahead = sample;
          }
          if (step !== "wait") {
            freshAt = local;
            catchingFrom = null;
            ahead = serverAhead(ahead, sample);
            late = keepLate(late, ahead - sample);
            latestAck = message.ack ?? null;
            snapshots = keepSnapshot(snapshots, { at: message.now, fighters, monsters: message.monsters });
          }
          for (const [event, time] of timeShots(message.events, fighters, you, message.now, local + (ahead ?? 0), drawnBehind(shownBehind ?? 0), volleys, localCast)) shotTimes.set(event, time);
          const early = splitEarly(message.events, you, unlanded());
          countEvents(message.events, message.now);
          if (early.held.length > 0) {
            const struck = new Set(early.held.flatMap((event) => (event.kind === "hit" ? [event.monster] : [])));
            const kept = before ? before.monsters.filter((m) => struck.has(m.id)) : [];
            heldBack = [...heldBack, { events: early.held, stamp: message.now, fighters, waits: early.waits, at: local, landsAt: null, kept, stale: step === "wait" }];
          }
          // Effects start when they arrive, so a late kill still plays its knockback (CodeRabbit on #771).
          loose(early.shown, message.now, fighters, before ? before.monsters : [], local + (ahead ?? 0), local, step === "wait");
        }
      };
      const lost = (reason: string) => {
        if (socket.current === ws) socket.current = null;
        dropNow = null;
        asksRef.current = [];
        const done = leaving.current;
        leaving.current = null;
        done?.();
        for (const answer of claimAnswers.current.values()) answer(false);
        claimAnswers.current.clear();
        if (closed) return;
        if (reason === "replaced") {
          closed = true;
          setStatus("replaced");
          return;
        }
        you = null;
        seen = { welcomedAt: null, stateAt: null, drawnAt: null };
        own = null;
        heardAt = null;
        shownAhead = null;
        shownBehind = null;
        late = [];
        lastFrame = null;
        snapshots = [];
        ahead = null;
        strikes = new Map();
        guesses = [];
        pending = [];
        owners = new Map();
        heavyShown = null;
        awaiting = [];
        wordAhead = null;
        gone = new Map();
        flashes = new Map();
        heldBack = [];
        hpKnown = new Map();
        hitShown = new Map();
        stopFrom = null;
        localGuard = 0;
        landedSwing = null;
        localSwing = { at: null, lastEnd: 0 };
        readyAt = {};
        rejoins += 1;
        localCast = null;
        safeUntil = 0;
        charge(null, null);
        attackFacing = null;
        claimLevelAfter = 0;
        lastShown = new Map();
        lungeUntil = 0;
        freshAt = null;
        catchingFrom = null;
        dim = 0;
        pingsFrom = 0;
        profiles = new Map();
        latestAck = null;
        // A leave you asked for (portal, exit, Leave the World) travels on: no reconnect to this map behind it (agy on #764).
        if (done) return;
        setStatus("offline");
        if (away) return;
        retry = setTimeout(connect, retryWait(tries));
        tries += 1;
      };
      ws.onclose = (event) => lost(event.reason);
      // Gives up on this socket at once. On a dead link the close itself can take a long time to come back, and
      // until it did the field stayed frozen with no way to rejoin.
      dropNow = () => {
        ws.onclose = null;
        ws.onmessage = null;
        ws.close();
        lost("");
      };
    };

    raf = requestAnimationFrame(draw);
    connectRef.current = () => {
      if (socket.current || closed) return;
      if (retry) clearTimeout(retry);
      tries = 0;
      wasIn = false;
      connect();
    };
    connect();
    // In the background (or a hidden tab) you leave the room, so snails stop
    // hitting you and nobody sees you standing there; coming back rejoins.
    const appState = AppState.addEventListener("change", (state) => {
      // Back in front from a pause that drew nothing (iOS's inactive): the quiet spell starts now, not before it.
      if (state === "active" && seen.welcomedAt !== null) {
        const now = Date.now();
        seen = { welcomedAt: seen.welcomedAt, stateAt: now, drawnAt: now };
        if (freshAt !== null) freshAt = now;
      }
      if (state === "background" && !away) {
        away = true;
        if (retry) clearTimeout(retry);
        retry = null;
        const ws = socket.current;
        // Close a socket still opening too, or its hello would join the room while you're away (agy on #764).
        if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: "leave", fled: false } satisfies ClientMessage));
          ws.close();
        }
      } else if (state === "active" && away) {
        away = false;
        tries = 0;
        if (!socket.current && !retry) connect();
      }
    });
    ping = setInterval(() => {
      const ws = socket.current;
      if (!you || !ws || ws.readyState !== WebSocket.OPEN) return;
      // Welcomed, but no field for a while (the room went quiet, or nothing drew): drop this socket and rejoin as after any drop.
      // Only while the app is in front, where the field draws every frame.
      if (AppState.currentState === "active" && roomStalled(seen, Date.now())) {
        dropNow?.();
        return;
      }
      put(ws, { t: "ping", at: Date.now(), ...timing() });
    }, PING_MS);
    return () => {
      closed = true;
      appState.remove();
      cancelAnimationFrame(raf);
      if (ping) clearInterval(ping);
      if (retry) clearTimeout(retry);
      socket.current?.close();
      socket.current = null;
    };
  }, [hasToken, map, instance, frames]);

  const setStick = useCallback(
    (stick: Stick | null) => {
      const next = quantizeStick(stick);
      if (sameStick(next, sentStick.current)) return;
      sentStick.current = next;
      send({ t: "input", stick: next, attack: sentAttack.current });
    },
    [send],
  );
  const setAttack = useCallback(
    (held: boolean) => {
      wantAttack.current = held;
      const attack = held && !stalledRef.current;
      if (attack === sentAttack.current) return;
      if (attack) pressRef.current = Date.now();
      sentAttack.current = attack;
      send({ t: "input", stick: sentStick.current, attack });
    },
    [send],
  );
  const lockOnto = useCallback(
    (monster: number | null) => {
      lockRef.current = { monster, at: Date.now() };
      stopWalkRef.current = true;
      send({ t: "lock", monster });
    },
    [send],
  );
  const drink = useCallback(
    (potion: PotionId) => {
      const local = Date.now();
      const state = hpRef.current;
      if (!state || state.dead || state.hp >= state.top || drinkRef.current || local < readyRef.current || (heldRef.current[potion] ?? 0) < 1 || POTIONS[potion].restores !== "hp") return;
      drinkRef.current = { potion, at: local };
      readyRef.current = local + DRINK_GAP_MS;
      send({ t: "drink", potion });
    },
    [send],
  );
  const pressSkill = useCallback((skill: CastSkill) => {
    asksRef.current = [...asksRef.current, { skill, phase: "press", at: Date.now() }];
  }, []);
  const releaseSkill = useCallback((skill: CastSkill, drop = false) => {
    if (isChargeSkill(skill)) asksRef.current = [...asksRef.current, { skill, phase: drop ? "drop" : "release", at: Date.now() }];
  }, []);
  const relearn = useCallback(() => send({ t: "skills" }), [send]);
  const regear = useCallback(() => send({ t: "gear" }), [send]);
  const claimQuest = useCallback(
    (quest: QuestId) => {
      // One claim per quest at a time: a card reopened during a slow claim waits on the same answer.
      const pending = claimsOut.current.get(quest);
      if (pending) return pending;
      const asked = new Promise<boolean>((resolve) => {
        const ws = socket.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) return resolve(false);
        const answer = (ok: boolean) => {
          clearTimeout(timer);
          resolve(ok);
        };
        const timer = setTimeout(() => {
          if (claimAnswers.current.get(quest) === answer) claimAnswers.current.delete(quest);
          resolve(false);
        }, CLAIM_WAIT_MS);
        claimAnswers.current.set(quest, answer);
        send({ t: "claim", quest });
      }).finally(() => claimsOut.current.delete(quest));
      claimsOut.current.set(quest, asked);
      return asked;
    },
    [send],
  );
  useEffect(() => {
    const watch = AppState.addEventListener("change", (state) => {
      if (state !== "active") asksRef.current = pausedAsks(asksRef.current, Date.now(), chargedRef.current);
    });
    return () => watch.remove();
  }, []);
  useEffect(() => {
    autoLockRef.current = autoLock;
    send({ t: "auto", on: autoLock });
  }, [autoLock, send]);

  const goodbye = useCallback(
    (fled: boolean) =>
      new Promise<void>((resolve) => {
        const ws = socket.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) return resolve();
        const finish = () => {
          clearTimeout(timer);
          if (leaving.current === finish) leaving.current = null;
          resolve();
        };
        const timer = setTimeout(finish, LEAVE_WAIT_MS);
        leaving.current = finish;
        send({ t: "leave", fled });
      }),
    [send],
  );
  const flush = useCallback(() => goodbye(false), [goodbye]);
  /** True when a snail hurt you in the last TELEPORT_CALM_MS, as this phone saw it. The room checks again. */
  const attacked = useCallback(() => hurtAt.current !== null && Date.now() - hurtAt.current < TELEPORT_CALM_MS, []);
  /**
   * Asks the room to let you teleport to `to` from the World map. Resolves true once the room has saved you and
   * closed (then travel), false when it refused because a snail hurt you lately, "level" when the map is above
   * your level, "failed" when it said yes but hadn't closed within LEAVE_WAIT_MS, or "offline" without a room.
   */
  const teleport = useCallback(
    (to: "garden" | PlainsMap) =>
      new Promise<boolean | "offline" | "level" | "failed">((resolve) => {
        const ws = socket.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) return resolve("offline");
        const timer = setTimeout(() => {
          teleportAnswer.current = null;
          resolve(false);
        }, LEAVE_WAIT_MS);
        teleportAnswer.current = (ok, why) => {
          clearTimeout(timer);
          if (!ok) return resolve(why === "level" ? "level" : false);
          // Saved and closing: the room closes once your last save has landed, and the next map (and Convex's
          // level check on the trip) reads that save. No close in time: don't travel ahead of it; you stay, and
          // the late close reconnects you here (CodeRabbit on #785).
          const done = setTimeout(() => finish(false), LEAVE_WAIT_MS);
          const finish = (closed = true) => {
            clearTimeout(done);
            if (leaving.current === finish) leaving.current = null;
            resolve(closed ? true : "failed");
          };
          leaving.current = finish;
        };
        send({ t: "teleport", to });
      }),
    [send],
  );

  const rejoin = useCallback(() => connectRef.current(), []);

  return { frames, status: PLAINS_ROOM_URL ? status : "unavailable", defeated, kills, loot, setStick, setAttack, lockOnto, drink, pressSkill, releaseSkill, relearn, regear, claimQuest, flush, attacked, teleport, rejoin };
};
