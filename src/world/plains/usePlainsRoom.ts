import { useAuthToken } from "@convex-dev/auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { PLAINS_ROOM_URL } from "@/env";
import { appVersion } from "@/hooks/useReportAppVersion";
import { newFrames, type Frames } from "./frames";
import {
  PLAINS,
  edgesOf,
  BUMP_GUARD_MS,
  castLasts,
  castRoots,
  castWaitMs,
  chargeNeeds,
  dashPush,
  galeLength,
  layoutRound,
  MONSTER_SET,
  treesOf,
  HEAVY_MS,
  hitAtMs,
  hitPush,
  HIT_KNOCKBACK,
  HIT_STOP_MS,
  headingToLock,
  friendInTrouble,
  leapLanding,
  jobMotion,
  needsTarget,
  outOfReach,
  buried,
  KNOCKBACK,
  knockFor,
  lungeMs,
  lungePush,
  maxHp,
  pierceCharge,
  pierceTarget,
  pushEnd,
  teleportEnd,
  PIERCE_MS,
  skillAim,
  isBossKind,
  isDungeon,
  stickPushed,
  topHp,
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
  ultimateHaste,
  walkPace,
  veiled,
  raging,
} from "../../../shared/plains";
import { isUltimateId, meterFull, ultimateLastsMs, GALE } from "../../../shared/plainsUltimates";
import { afterRelease, firstHitMs, flashedBy, holdOver, keptAfterShown, keptWhileHeld, landsAtLungeEnd, leadOf, splitEarly, splitLandings, type Unlanded } from "./earlyHits";
import { laggedLine, traceFrame } from "./lagSim";
import { freshAsks, pausedAsks, type SkillAsk } from "./skillQueue";
import { heldByRoom, blinkOwn, bumpProof, heardOwn, hpWhileDrinking, moveOwn, nextAttackFacing, nextLocalSwing, pushOwn, safeAfterCast, safeAfterRelease, safeAfterRush, shownOwn, shownSwingAt, startOwn, type AttackFacing, type LocalSwing, type Own, type Press } from "./predict";
import { barHp, cachedBehind, drawnBehind, drawnLater, glide, holdsGround, keepLate, keepSnapshot, placedFor, playout, sampleAt, serverAhead, startStrike, skillKnock, stepStrike, type KnownHp, type Snapshot, type Strike } from "./smooth";
import type { DungeonReward, DungeonSeen } from "../../../shared/plainsDungeon";
import type { GearId } from "../../../shared/plainsGear";
import { DRINK_GAP_MS, POTIONS, type PotionId, type Potions } from "../../../shared/plainsPotions";
import type { Learned } from "../../../shared/plainsSkills";
import { type JobSkillId, leapOf, isLeapSkill, basicKnockbackOf, learnedCooldownOf, castPace, heldPace, spinsWhileHeld, flurryFirmUntil, isBackstab, castLevelOf, isChargeSkill, isDodgeSkill, isJobSkillId, isLungeStab, isPinShot, isRollSkill, isRushSkill, isTeleportSkill, jobSkillLevel, rankFromOld, UPGRADE_SET, type CastSkill, type LearnedJobSkills } from "../../../shared/plainsJobs";
import { killsAfterEvents, killsAfterSave, NO_KILLS, type KillCount } from "./killCount";
import { bagShown, lootAfter, lootSaved, NO_LOOT, type Loot } from "./unsavedLoot";
import { aimsCircle } from "../../../shared/plainsGroundAim";
import { holdLines, lineAim, lineShown, newestLine, releaseAim, type AimSeen, type LineAim } from "./lineAim";
import { aimingStick, easeAim, fineStick, groundAim, holdAim, lockHolds, nextAim, NO_AIM, NO_EASED_AIM, NO_KEY_AIM, restartKeyAim, steerKeyAim, walkKeyAim, type AimState, type EasedAim, type HeldAim, type KeyAim } from "./groundAim";
import { MAX_COPY, roomPath, type ClientMessage, type Profile, type SeenFighter, type SeenMonster, type ServerMessage, type Stick, type UltimateShown } from "../../../shared/plainsRoom";
import { PARTY_REFUSALS, type PartyAskKind } from "../../../shared/plainsParty";
import { playEffect, preloadEffects } from "../effects";
import { effectsOf, flightMs, keptFor, trailOf } from "./fieldEffects";
import { cuesOf, FIELD_EFFECTS, loosedCuesOf, SKILL_SOUND, swingOf } from "./fieldSounds";
import { timeShots, type ShotTime, type Volleys } from "./shotTiming";
import { afterStall, firstCopy, linkStalled, newKnownState, retryWait, roomStalled, STALL_MS, wholeState, withProfiles } from "./roomWire";
import { dropFrame, nextFrame, startFreshPace } from "../../lib/nextFrame";

/** What the room says this class learned, in ranks 1 to 5: `classRanks`, or from a room before ranks went to 5, its old ranks halved. */
const learnedSent = (message: { jobSkills?: LearnedJobSkills; jobUpgrades?: LearnedJobSkills; classRanks?: LearnedJobSkills }): LearnedJobSkills =>
  message.classRanks ?? [...(message.jobSkills ?? []), ...(message.jobUpgrades ?? [])].map(({ id, level }) => ({ id, level: rankFromOld(level) }));
const EFFECT_MS = 1600;
const NONE_LIT: Readonly<Record<string, number>> = {};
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
const DIM_MS = 250;
const AWAIT_MS = 2000;
const GONE_MS = 3000;
const NOTHING_UNLANDED: Unlanded = { sword: false, cast: null };
const FLASH_KEEP_MS = 2000;

/** The skills that burst round what they hit. */
export type BurstSkill = "ballistabolt" | "orbexplosion" | "chainreaction" | "skyhunter";


export type Effect =
  | { id: number; kind: "damage"; x: number; z: number; text: string; at: number; mine: boolean; crit?: boolean; poison?: true; blocked?: true; /** A shell took some of it: grey, with a small shield. */ shell?: true; /** A Metro train's hit, drawn as any other (the web check reads it). */ train?: true }
  | { id: number; kind: "label"; text: string; at: number; tone: "gold" | "plain" }
  | { id: number; kind: "spoil"; item: SpoilId; x: number; z: number; at: number }
  | { id: number; kind: "drop"; item: GearId; to: string; x: number; z: number; at: number }
  | { id: number; kind: "corpse"; monster: MonsterKind; x: number; z: number; at: number; of?: number; to?: { x: number; z: number }; wait?: number; level?: number }
  /** The glow a beaten glow-worm leaves (docs/plains/plans/caverns.md): a light on a dark map for `PUDDLE_MS`. */
  | { id: number; kind: "puddle"; x: number; z: number; at: number }
  | { id: number; kind: "exp"; amount: number; x: number; z: number; at: number }
  | { id: number; kind: "heal"; fighter: string; amount: number; at: number; potion?: PotionId; /** A healing spot's tick: its aura is drawn the whole time you rest, so no burst. */ rest?: true; /** Lifeward's ward kept them from falling: its wings flare out and its feathers scatter. */ saved?: true }
  | { id: number; kind: "levelup"; fighter: string; level: number; at: number }
  | { id: number; kind: "claimReward"; coins: number; exp: number; at: number }
  | { id: number; kind: "trail"; skill: TrailSkill; from: { x: number; z: number }; to: { x: number; z: number }; heading?: number; at: number; /** The skill it is of, as `skill` is only the look it shares with others, and who cast it when it is someone else's (grand.ts). */ cast?: CastSkill; caster?: string }
  | { id: number; kind: "shot"; shot: "claw" | "arrow" | "fireball"; from: { x: number; z: number }; to: { x: number; z: number }; at: number; by: string; nth?: number; monster?: number; rolled?: true; /** A Piercing Arrow: drawn bigger, and it flies its whole line. A Pyroblast: a bigger ball. */ heavy?: true; /** Deadeye's sure critical hit: a gold arrow. */ gold?: true; burst?: number; /** The skill it is of: none for a basic attack. */ cast?: CastSkill }
  /** A burn's tick on a monster (Pyroblast's, Hallowed Ground's): small flames where it was hit. */
  | { id: number; kind: "flare"; x: number; z: number; at: number }
  /** Barbed Volley's barb torn out of a monster: a red tear. */
  | { id: number; kind: "tear"; x: number; z: number; at: number; /** The monster it was torn from: drawn at its side, up in the air if it flies. */ monster: number }
  /** A Thornwall's thorn back on a monster that hurt the Warrior (a red flash), or a move Stagger Blow broke (its ring flying apart). */
  | { id: number; kind: "thorn"; x: number; z: number; at: number; monster: number }
  | { id: number; kind: "shatter"; x: number; z: number; at: number; monster: number }
  /** `by`: the fighter a zone moves with (Blade Storm spins round the Rogue wherever they walk); the rest stay put. */
  | { id: number; kind: "zone"; skill: ZoneSkill; x: number; z: number; heading: number; size: number; lasts: number; at: number; by?: string; /** Who cast it, when it is someone else's: theirs is drawn fainter. */ caster?: string }
  /** A guard put up or a hawk called: a skill with no zone, trail or shot of its own, for its burst round whoever cast it (grandSkills.ts). */
  | { id: number; kind: "call"; skill: JobSkillId; x: number; z: number; at: number; by?: string }
  | { id: number; kind: "banner"; text: string; at: number }
  | { id: number; kind: "stomp"; x: number; z: number; radius: number; at: number; /** The player's skill that burst here, and whose, where it wasn't a monster that stomped: drawn in its own colours (grand.ts), not a warning's red. */ cast?: BurstSkill; by?: string }
  | { id: number; kind: "gale"; from: { x: number; z: number }; to: { x: number; z: number }; heading: number; at: number; /** Who cast it, when it is someone else's. */ caster?: string };

export type TrailSkill = "dash" | "pierce" | "blink" | "dodge" | "rollshot" | "twinstab" | "rush";
export type ZoneSkill = "groupheal" | "arrowrain" | "arrowstorm" | "fallingstar" | "arcaneorb" | "orbexplosion" | "chainreaction" | "meteororb" | "meteorshower" | "fanofknives" | "bladestorm" | "daggervolley" | "smokebomb" | "cyclone" | "barbedvolley" | "smokescreen" | "cleave" | "crushingblow" | "whirlwind" | "warcry" | "warp" | "novastep" | "sanctuary" | "guardianlight" | "singularity" | "shockstep" | "hallowedground" | "lifeward" | "stormwall" | "starfall" | "staggerblow" | "rallyingcry" | "leap" | "earthquake" | "aftershock" | "guardianleap" | "laststand";

type ChargeAim = { heading: number; spot: { x: number; z: number } | null };

export type SkillsView = { learned: Learned; jobLearned: LearnedJobSkills; readyAt: Partial<Record<CastSkill, number>>; rejoins: number; charging: number | null; charged: CastSkill | null; aim: ChargeAim | null; /** A live monster is locked, so a lock-winning ground skill lands on it and not where the keys aim. */ aimLocked: boolean; /** A held Arcane Orb's lane: where its orb rolls if let go now (`lineAim`). */ line: LineAim | null };

/**
 * `stalled`: the room has gone quiet (STALL_MS), so the snails are where they were last heard and nothing new is
 * shown as happening. `dim`: 0 to 1, how far the snails are faded for it, eased so they come back up in their new
 * places when the room is heard again.
 */
/** `lit`: on a dark map, the crystals lit now and until when, on the room's clock (`now`). */
/** `trains`: on The Metro, the trains warned of or passing, by track, and when each comes out of its tunnel, on the room's clock. */
/** `levers`: on The Metro 4, the levers whose points are set, and until when on the room's clock. */
export type FieldView = { now: number; shownAt: number; stalled: boolean; dim: number; me: SeenFighter; others: SeenFighter[]; fightersNow: SeenFighter[]; monsters: SeenMonster[]; effects: Effect[]; bag: number; unsavedExp: number; potions: Potions; drinkReady: boolean; skills: SkillsView; lit?: Readonly<Record<string, number>>; trains?: Readonly<Record<string, number>>; levers?: Readonly<Record<string, number>>; dungeon?: DungeonSeen };

export type PartyAskShown = { from: string; name: string; kind: PartyAskKind; until: number };
export type PartyNote = { text: string; at: number; with?: string };

type PlainsRoomState = {
  frames: Frames<FieldView>;
  status: "connecting" | "in" | "denied" | "outdated" | "offline" | "unavailable" | "replaced";
  defeated: { lost: number } | null;
  templeReward: DungeonReward | null;
  kills: KillCount;
  loot: Loot;
  setStick: (stick: Stick | null) => void;
  /** The web's movement keys while a ground-aimed skill is held: they walk its spot instead of you. */
  setAimKeys: (dir: Stick | null) => void;
  setAttack: (on: boolean) => void;
  lockOnto: (monster: number | null) => void;
  drink: (potion: PotionId) => void;
  pressSkill: (skill: CastSkill) => void;
  releaseSkill: (skill: CastSkill, drop?: boolean) => void;
  /**
   * A single-press skill whose hold shows its aim (`aimsLine`) is held down by `owner` (a key, a ring), or let go of
   * (null): it casts on the press that follows. Each input's hold is its own, and the newest one still held is drawn.
   */
  holdLine: (owner: string, skill: CastSkill | null) => void;
  relearn: () => void;
  regear: () => void;
  claimQuest: (quest: QuestId) => Promise<boolean>;
  flush: (away?: boolean) => Promise<void>;
  attacked: () => boolean;
  teleport: (to: "garden" | PlainsMap) => Promise<boolean | "offline" | "level" | "failed">;
  rejoin: () => void;
  partyAsks: PartyAskShown[];
  partyNote: PartyNote | null;
  askParty: (to: string, kind: PartyAskKind) => void;
  answerParty: (from: string, accept: boolean) => void;
  refreshParty: () => void;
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

const chargeAim = (skill: CastSkill, stick: Stick | null, aimed: Stick | null, keyed: HeldAim | null, me: { x: number; z: number; heading: number }, locked: { x: number; z: number; bornAt: number } | undefined, jobLearned: LearnedJobSkills, now: number, map: PlainsMap): ChargeAim => {
  const ground = groundAim(skill, isJobSkillId(skill) ? jobSkillLevel(jobLearned, skill) : 0, aimed, me, locked, now, map, keyed);
  if (ground) return { heading: ground.heading, spot: ground.spot };
  const aim = skillAim(skill, stick, me, locked);
  return { heading: Math.atan2(aim.x, aim.z), spot: null };
};

const sameStick = (a: Stick | null, b: Stick | null) => (a === null || b === null ? a === b : a.x === b.x && a.z === b.z);



export const usePlainsRoom = (map: PlainsMap, onPortal: (to: string) => void, autoLock: boolean, from: string | null = null, instance?: number): PlainsRoomState => {
  const token = useAuthToken();
  const [frames] = useState(() => newFrames<FieldView>());
  const [status, setStatus] = useState<PlainsRoomState["status"]>("connecting");
  const [defeated, setDefeated] = useState<{ lost: number } | null>(null);
  const [templeReward, setTempleReward] = useState<DungeonReward | null>(null);
  const [kills, setKills] = useState<KillCount>(NO_KILLS);
  const [loot, setLoot] = useState<Loot>(NO_LOOT);
  const [partyAsks, setPartyAsks] = useState<PartyAskShown[]>([]);
  const [partyNote, setPartyNote] = useState<PartyNote | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const sentStick = useRef<Stick | null>(null);
  const aimStick = useRef<AimState>(NO_AIM);
  const keyAim = useRef<KeyAim>(NO_KEY_AIM);
  const easedAim = useRef<EasedAim>(NO_EASED_AIM);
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
  /** The single-press skill held down to aim it (`holdLine`): its lane is drawn, and the room hears of it only when it casts. */
  const lineRef = useRef<Map<string, CastSkill>>(new Map());
  const aimSeenRef = useRef<AimSeen | null>(null);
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
    let lit: Readonly<Record<string, number>> = NONE_LIT;
    let trains: Readonly<Record<string, number>> = NONE_LIT;
    let levers: Readonly<Record<string, number>> = NONE_LIT;
    let dungeon: DungeonSeen | undefined;
    let ahead: number | null = null;
    let strikes = new Map<number, Strike>();
    // When each swing of yours passed its impact frame with no word from the room yet.
    let awaiting: number[] = [];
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
    let unsavedLoot: Loot = NO_LOOT;
    let unsavedExp = 0;
    let nextId = 1;
    let raf = 0;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let tries = 0;
    let away = AppState.currentState === "background";
    let profiles = new Map<string, Profile>();
    let known = newKnownState();
    let latestAck: number | null = null;
    let own: Own | null = null;
    let heardAt: number | null = null;
    let shownAhead: number | null = null;
    let shownBehind: number | null = null;
    let late: number[] = [];
    const behindNow = cachedBehind();
    let roundTrips: number[] = [];
    let lastFrame: number | null = null;
    let ping: ReturnType<typeof setInterval> | null = null;
    // When this connection was welcomed, last heard a state, and last drew the field: a stall rejoins (roomStalled).
    let seen: { welcomedAt: number | null; stateAt: number | null; drawnAt: number | null } = { welcomedAt: null, stateAt: null, drawnAt: null };
    const roundTrip = () => (roundTrips.length === 0 ? ROUND_TRIP_MS : [...roundTrips].sort((a, b) => a - b)[Math.floor(roundTrips.length / 2)]);
    let localSwing: LocalSwing = { at: null, lastEnd: 0 };
    /** The swing whose sound has played: each plays once, as it starts here. */
    let swingHeard: number | null = null;
    /** Monsters a hit of yours has shown on: their kill plays loud, as yours (`cuesOf`). */
    const myHits = new Set<number>();
    /** Other players' shots whose bow or staff sounded as they were loosed (`loosedCuesOf`). */
    const swungShots = new WeakSet<FieldEvent>();
    /** Sounds waiting to be heard with what they go with (a level up after a quest claim), cleared when the field closes. */
    const cueTimers = new Set<ReturnType<typeof setTimeout>>();
    /** Plays a sound now, or after `wait` ms with what it goes with; a lost connection or the field closing calls it off (`hush`). */
    const later = (wait: number, play: () => void) => {
      if (wait <= 0) return play();
      const timer = setTimeout(() => {
        cueTimers.delete(timer);
        play();
      }, wait);
      cueTimers.add(timer);
    };
    const hush = () => {
      for (const timer of cueTimers) clearTimeout(timer);
      cueTimers.clear();
    };
    // The sounds a fight plays most, ready before the first swing.
    preloadEffects(FIELD_EFFECTS);
    let learned: Learned = [];
    let jobLearned: LearnedJobSkills = [];
    let readyAt: Partial<Record<CastSkill, number>> = {};
    let rejoins = 0;
    let localCast: Cast | null = null;
    let localUlt: UltimateShown | null = null;
    let safeUntil = 0;
    let localCharge: number | null = null;
    let localCharged: CastSkill | null = null;
    const charge = (skill: CastSkill | null, at: number | null, pressedAt?: number) => {
      localCharge = at;
      localCharged = skill;
      if (skill) chargedRef.current = skill;
      aimStick.current = at === null ? holdAim(aimStick.current, null) : holdAim(aimStick.current, Date.now(), pressedAt);
      keyAim.current = restartKeyAim(keyAim.current);
      easedAim.current = NO_EASED_AIM;
    };
    let attackFacing: AttackFacing = null;
    let claimLevelAfter = 0;
    const id = () => nextId++;
    const outbound = laggedLine();
    const inbound = laggedLine();
    const rewind = () => Math.round(roundTrip() + (shownBehind ?? 0));
    const timing = () => {
      const back = rewind();
      return { rewind: back, lead: leadOf(roundTrips, ROUND_TRIP_MS, back) };
    };
    /** `kept`: each struck snail as it was before the held hits, shown until they're released, so its bar doesn't drop and a killed one doesn't vanish before its number (Greptile and CodeRabbit on #765). */
    /** `stale`: from a state skipped after a stall (`afterStall`), so its hits play no knockback (Greptile on #774). */
    let heldBack: { events: FieldEvent[]; stamp: number; fighters: SeenFighter[]; waits: Unlanded; at: number; landsAt: number | null; kept: SeenMonster[]; stale: boolean }[] = [];
    let hpKnown = new Map<number, KnownHp>();
    /** The HP each hit applied since the frame let its held hits go left its monster, so those bars drop in that frame too (`afterRelease`). */
    const leftNow = new Map<number, number>();
    let hitShown = new Map<number, number>();
    const volleys: Volleys = new Map();
    const shotTimes = new WeakMap<FieldEvent, ShotTime>();
    const unlanded = (): Unlanded => ({
      sword: localSwing.at !== null && landedSwing !== localSwing.at && awaiting.length === 0,
      cast: localCast !== null && !localCast.landed ? localCast.skill : null,
    });
    /** `stale`: these events come from a backlog the field skipped, so a hit in them keeps its number and rewards but plays no knockback or flash from where the snail was drawn seconds ago (Greptile on #774). */
    const applyEvents = (events: readonly FieldEvent[], stamp: number, fighters: readonly SeenFighter[], effectAt: number, stale = false, flown = false) => {
      const me = you;
      if (!me || events.length === 0) return;
      const local = Date.now();
      const now = local + (shownAhead ?? ahead ?? 0);
      /**
       * A hit the room reports knocks the snail back and flashes it here. Nothing else does: the phone used to play
       * both for every swing of its own and take them back if the room disagreed, so a swing the room never made
       * (a quick tap, a stalled link) still looked like a hit (Daniel, 5 Dec: "the hits don't register"). The room
       * lands your swing early by your lag (`lead`), so its word is normally here by the impact frame.
       */
      const myLevel = fighters.find((f) => f.id === me)?.level ?? 1;
      /** `dragged`: the push is a wormhole's drag, played as it is: a knockback grows with the damage, a drag doesn't. */
      const land = (monster: number, damage: number, aimed?: Push, skill?: CastSkill, dragged = false) => {
        if (stale) return;
        const target = lastShown.get(monster);
        const push = aimed && target && !dragged ? hitPush(aimed, myLevel, target.kind, damage, skill, topHp(target.kind, target.top), target.level) : aimed;
        // A pinned monster, or the one a Pinning Shot (or a Nailing Shot) is pinning with this hit, isn't knocked anywhere.
        // A boss is never pinned, so the room knocks it as any hit (CodeRabbit on #1017).
        const pinning = skill !== undefined && isPinShot(skill) && target !== undefined && !isBossKind(target.kind);
        const held = pinning || (target?.pinnedUntil !== undefined && now < target.pinnedUntil);
        if (target && aimFrom && !holdsGround(target) && !held) strikes.set(monster, { ...startStrike(aimFrom, target, now, STRIKE_KEEP_MS + (push?.wait ?? 0), push), ackAt: stamp });
      };
      if (!stale) for (const monster of flashedBy(events, me, flown)) flashes.set(monster, { server: stamp, local: now, at: local });
      let answered = false;
      for (const event of events) {
        // A held hit released late is older than a hit already shown: keep the newer record (CodeRabbit on #765).
        const known = event.kind === "hit" ? hpKnown.get(event.monster) : undefined;
        if (event.kind === "hit" && event.left !== undefined && (!known || stamp >= known.at)) hpKnown.set(event.monster, { hp: event.left, at: stamp });
        if (event.kind === "hit" && event.left !== undefined) leftNow.set(event.monster, Math.min(event.left, leftNow.get(event.monster) ?? event.left));
        if (event.kind === "hit") hitShown.set(event.monster, Math.max(stamp, hitShown.get(event.monster) ?? stamp));
        // A train's hit (The Metro) drops the bar as a hit does, with nobody's swing to wait for.
        if (event.kind === "run-over" && (hpKnown.get(event.monster)?.at ?? -Infinity) <= stamp) hpKnown.set(event.monster, { hp: event.left, at: stamp });
        if (event.kind === "run-over") leftNow.set(event.monster, Math.min(event.left, leftNow.get(event.monster) ?? event.left));
        if (event.kind === "hit" && event.by === me && event.skill) {
          const heading = localCast?.skill === event.skill ? localCast.heading : (aimFrom?.heading ?? 0);
          const lunged = event.skill === "pierce" || isLungeStab(event.skill) || isRushSkill(event.skill);
          const knock = skillKnock({ skill: event.skill, pull: event.pull, pushedFrom: event.pushedFrom, burn: event.burn, burst: event.burst, carried: event.carried, held: event.held }, lastShown.get(event.monster), aimFrom, heading, lunged ? Math.max(0, lungeUntil - now) : HIT_STOP_MS);
          if (knock) land(event.monster, event.damage, knock.push, event.skill, knock.dragged);
          // Assassinate killed: the room has it ready again at once.
          if (event.again === true) readyAt = { ...readyAt, [event.skill]: 0 };
        } else if (event.kind === "fizzle" && event.fighter === me) {
          readyAt = { ...readyAt, [event.skill]: 0 };
          if (localCast?.skill === event.skill) localCast = null;
          if (isDodgeSkill(event.skill) || isRushSkill(event.skill) || event.skill === "pierce" || event.skill === "novastep" || event.skill === "shockstep" || isBackstab(event.skill) || isLeapSkill(event.skill)) safeUntil = 0;
          if (isUltimateId(event.skill)) localUlt = null;
          if (localCharged === event.skill || (localCharged === null && event.skill === "pierce")) charge(null, null);
        } else if ((event.kind === "hit" && event.by === me) || (event.kind === "miss" && event.fighter === me)) {
          if (!answered) awaiting.shift();
          answered = true;
          if (event.kind === "hit") {
            const target = lastShown.get(event.monster);
            const myJob = fighters.find((f) => f.id === me)?.job;
            const knock = (myJob ? basicKnockbackOf(myJob) : undefined) ?? HIT_KNOCKBACK;
            // Awakening's cleave pushes its monster away from the one beside it (`pushedFrom`), not from you.
            land(event.monster, event.damage, target && aimFrom ? knockFor(event.pushedFrom ?? aimFrom, target, aimFrom.heading, knock, HIT_STOP_MS) : undefined);
            if (localSwing.at !== null && !flown) stopFrom = { swing: localSwing.at, at: now };
          }
        }
        if (event.kind === "kill") {
          gone.set(event.monster, local + GONE_MS);
          // Already knocking it back here: the corpse carries on from where it's drawn, not from the room's spot.
          const strike = strikes.get(event.monster);
          if (strike) midKnock.set(event.monster, { x: strike.x, z: strike.z, to: pushEnd(strike, strike.push, map), wait: strike.push?.wait ?? 0 });
          strikes.delete(event.monster);
          hpKnown.delete(event.monster);
          hitShown.delete(event.monster);
        }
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
      if (!stale) {
        const seen = {
          at: where,
          jobOf: (fighter: string) => where(fighter)?.job,
          kindOf: (monster: number) => lastShown.get(monster)?.kind,
          hitByMe: (monster: number) => myHits.has(monster),
          // As below: only a portal event with you on its gate in the same message takes you anywhere.
          travels: (event: Extract<FieldEvent, { kind: "portal" }>) => {
            const at = where(event.fighter);
            return at !== null && (isDungeon(map) || portalAt(map, at) !== null);
          },
          swung: (event: FieldEvent) => swungShots.has(event),
        };
        // A level up a quest claim brought is shown a moment after the claim (`claimLevelAfter`), and heard then too.
        const levelLater = Math.max(0, claimLevelAfter - effectAt);
        for (const cue of cuesOf(events, me, seen)) later(cue.sound === "level-up" && cue.volume >= 1 ? levelLater : 0, () => playEffect(cue.sound, cue.volume));
      }
      // A kill's sound has used your part in it; a hit of yours still held back for its flight doesn't add it again (`loose` noted it).
      for (const event of events) if (event.kind === "kill") myHits.delete(event.monster);
      if (events.some((event) => event.kind === "hurt" && event.fighter === me)) hurtAt.current = local;
      for (const event of events) {
        if (event.kind === "died" && event.fighter === me) setDefeated({ lost: event.lost });
        if (event.kind === "temple" && event.what === "won" && event.rewards[me]) setTempleReward(event.rewards[me]);
        if (event.kind === "drink" && event.fighter === me) {
          heldRef.current = { ...heldRef.current, [event.potion]: event.left };
          if (drinkRef.current?.potion === event.potion) drinkRef.current = null;
        }
        // Only when the room has you on a portal in this same message: a
        // stale event from an older connection's fighter (Plains QA on
        // #750, finding 9) never sends a fresh arrival home.
        const here = event.kind === "portal" && event.fighter === me ? where(me) : null;
        if (event.kind === "portal" && here && (isDungeon(map) || portalAt(map, here))) portalRef.current(event.to);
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
      const lunging = (hit: Extract<FieldEvent, { kind: "hit" }>) => lungeLeft > 0 && hit.by === me && landsAtLungeEnd(hit.skill);
      const landsIn = (hit: Extract<FieldEvent, { kind: "hit" }>) => (lunging(hit) ? lungeLeft : (shotTimes.get(hit)?.wait ?? 0) + flightMs(hit, jobOf(hit.by)));
      const { shown, landing } = splitLandings(events, me, landsIn);
      for (const { wait, events: held } of landing) {
        if (!stale) {
          const { cues, swung } = loosedCuesOf(held, me, { at: where, jobOf, waitOf: (event) => shotTimes.get(event)?.wait ?? 0 });
          for (const event of swung) swungShots.add(event);
          // Each sounds as its shot is loosed, when the shot shows (`effectsOf`, after the room's playout wait).
          for (const cue of cues) later(cue.wait, () => playEffect(cue.sound, cue.volume));
        }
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
      if (events.some((event) => (event.kind === "spoil" || event.kind === "gear") && event.to === me)) {
        unsavedLoot = lootAfter(unsavedLoot, events, me);
        setLoot(unsavedLoot);
      }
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
      raf = nextFrame(draw);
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
      shownBehind = playout(shownBehind, behindNow(late), elapsed, latest.at - (local + shownAhead - (shownBehind ?? 0)));
      const serverNow = local + shownAhead;
      const shownAt = serverNow - shownBehind;
      const seenFighters = sampleAt(snapshots, (s) => s.fighters, serverNow);
      const seenMe = seenFighters.find((f) => f.id === you);
      const newest = latest.fighters.find((f) => f.id === you);
      if (!seenMe || !newest) return;
      const now = serverNow;
      const myJob = seenMe.job;
      if (localUlt && (now >= localUlt.until || seenMe.dead || (seenMe.ultimate?.skill === localUlt.skill && seenMe.ultimate.at >= localUlt.at - 2000))) localUlt = null;
      const ultShown = localUlt ?? seenMe.ultimate;
      const ultNow = ultShown && now < ultShown.until ? { ultimate: ultShown } : {};
      const haste = ultimateHaste(ultNow, now);
      const swingDuration = swingMs(myJob, haste);
      const hitAt = hitAtMs(myJob, haste);
      const castingNow = localCharge !== null || (localCast !== null && now < localCast.at + castLasts(localCast.skill));
      const heavyNow = localCast !== null && localCast.skill === "heavy" && now < localCast.at + HEAVY_MS ? localCast : null;
      const pressedAt = pressRef.current;
      const press: Press | null = pressedAt === null || castingNow || stalled ? null : { id: pressedAt, ago: local - pressedAt };
      localSwing = nextLocalSwing(localSwing, sentAttack.current && !castingNow, seenMe.dead, now, press, swingDuration);
      if (localSwing.at !== null && localSwing.at !== swingHeard) {
        swingHeard = localSwing.at;
        playEffect(swingOf(myJob), 1, true);
      }
      const swingAt = shownSwingAt(localSwing, seenMe.swingAt, now, swingDuration);
      if (!own) own = startOwn(newest, local);
      if (heardAt !== latest.at) {
        own = heardOwn(own, newest, latestAck ?? latest.at - shownAhead - roundTrip(), local, map);
        heardAt = latest.at;
      }
      if (stopWalkRef.current) own = { ...own, walkTo: null };
      stopWalkRef.current = false;
      const spinning = localCast !== null && now < localCast.at + castLasts(localCast.skill);
      const rootedNow = spinning && localCast !== null && castRoots(localCast.skill);
      // Cyclone walks at 60% while it spins, and Tempest at half while it is held, as the room has it.
      const castSlows = spinning && localCast !== null ? castPace(localCast.skill) : 1;
      const heldSpin = localCharge !== null && spinsWhileHeld(localCharged);
      const heldSlows = heldSpin ? heldPace(localCharged) : 1;
      // Rallying Cry from another player: quicker while it lasts.
      const rally = newest.rallyUntil !== undefined && newest.rally !== undefined ? { until: newest.rallyUntil, more: newest.rally } : null;
      // The room stops your fighter once it hasn't heard from this phone for AWAY_MS, so the phone stops it then too.
      const holds = heldByRoom({ dead: seenMe.dead, away: newest.away }, quietFor);
      own = moveOwn(own, { map, held: holds, stick: holds ? null : sentStick.current, walkTo: null, swinging: (swingAt !== null && now < swingAt + swingDuration) || (localCharge !== null && !heldSpin) || rootedNow, job: myJob, pace: walkPace({ ...ultNow, chilledUntil: newest.chilledUntil, rally }, now) * castSlows * heldSlows }, local);
      const dt = Math.min(0.1, elapsed / 1000);
      for (const [monster, until] of gone) if (local > until) gone.delete(monster);
      for (const [monster, flash] of flashes) if (local - flash.at > FLASH_KEEP_MS) flashes.delete(monster);
      for (const [monster, known] of hpKnown) if (shownAt >= known.at) hpKnown.delete(monster);
      awaiting = awaiting.filter((at) => local - at < AWAIT_MS);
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
        const hp = barHp(m.hp, hpKnown.get(m.id), shownAt);
        return { ...placed, hp, hitAt: strike ? Math.max(hitAt, strike.at) : hitAt, bornAt: m.bornAt + behind, ...(m.stompAt !== undefined && m.stompAt !== null ? { stompAt: m.stompAt + behind } : {}), ...(m.move ? { move: { ...m.move, at: m.move.at + behind, ...(m.move.shots ? { shots: m.move.shots.map((shot) => ({ ...shot, at: shot.at + behind })) } : {}) } } : {}), ...(m.aloftSince !== undefined && m.aloftSince !== null ? { aloftSince: m.aloftSince + behind } : {}), ...(m.lowUntil !== undefined ? { lowUntil: m.lowUntil + behind } : {}), ...(m.pinnedUntil !== undefined ? { pinnedUntil: m.pinnedUntil + behind } : {}), ...(m.pinnedAt !== undefined ? { pinnedAt: m.pinnedAt + behind } : {}), ...(m.dazedUntil !== undefined ? { dazedUntil: m.dazedUntil + behind } : {}), ...(m.nailedUntil !== undefined ? { nailedUntil: m.nailedUntil + behind } : {}), ...(m.spottedUntil !== undefined ? { spottedUntil: m.spottedUntil + behind } : {}), ...(m.hushedUntil !== undefined ? { hushedUntil: m.hushedUntil + behind } : {}), ...(m.barbedUntil !== undefined ? { barbedUntil: m.barbedUntil + behind } : {}), ...(m.blinkAt !== undefined ? { blinkAt: m.blinkAt + behind } : {}), moving: stalled ? false : placed.moving };
      });
      lastShown = new Map(shownMonsters.map((m) => [m.id, m]));
      const asked = lockRef.current;
      if (asked && (asked.monster === seenMe.lockedOn || local - asked.at > LOCK_WAIT_MS)) lockRef.current = null;
      const lockedOn = lockRef.current ? lockRef.current.monster : seenMe.lockedOn;
      const lockTarget = lockedOn === null || seenMe.dead ? undefined : shownMonsters.find((m) => m.id === lockedOn);
      const shown = shownOwn(own, seenMe);
      // Your own heavy blow and Pierce draw from the phone's cast, so the thrust shows for you at once too (Greptile on #771).
      const pierceNow = localCast !== null && localCast.skill === "pierce" && now < localCast.at + PIERCE_MS ? localCast : null;
      const castNow = heavyNow ?? pierceNow;
      const lockHeading = headingToLock(lockTarget, shown);
      if (lockHeading !== null && !sentStick.current && !seenMe.dead) own = { ...own, heading: lockHeading };
      // A class cast (Cleave and the rest) holds the heading it was released at, as the room does, until it ends.
      const classNow = localCast !== null && isJobSkillId(localCast.skill) && now < localCast.at + castLasts(localCast.skill) ? localCast : null;
      const galeNow = localCast !== null && localCast.skill === "galearrow" && now < localCast.at + castLasts(localCast.skill) ? localCast : null;
      const facingCast = castNow ?? classNow ?? galeNow;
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
      const me = { ...shown, heading: facing, lockedOn, swingAt: swingAt === null ? null : swingAt + stopped, guardUntil, hp, cast: shownCast, charging: localCharge, ...(localCharge !== null && localCharged !== null && localCharged !== "pierce" ? { charged: localCharged } : { charged: undefined }), ...(ultNow.ultimate ? { ultimate: ultNow.ultimate } : { ultimate: undefined }), ...(localUlt ? { ult: 0 } : {}) };
      // While a circle skill is held, its ring eases after where the stick points, and the keys walk it on from there.
      let heldAim: HeldAim | null = null;
      if (localCharge !== null && localCharged !== null && aimsCircle(localCharged)) {
        const level = isJobSkillId(localCharged) ? jobSkillLevel(jobLearned, localCharged) : 0;
        const target = groundAim(localCharged, level, aimingStick(aimStick.current, local), me, undefined, now, map)?.offset ?? { x: 0, z: 0 };
        easedAim.current = easeAim(easedAim.current, target, local);
        const eased = easedAim.current.offset ?? target;
        keyAim.current = walkKeyAim(keyAim.current, localCharged, level, eased, local);
        heldAim = keyAim.current.offset ? { offset: keyAim.current.offset, source: "keys" } : { offset: eased, source: "stick" };
      } else keyAim.current = { ...keyAim.current, at: local };
      // A held Arcane Orb shows its lane while it could cast: the aim it would send now, whatever the hold's length.
      const lineHeld = newestLine(lineRef.current);
      const lineLevel = lineHeld ? castLevelOf({ job: myJob, skills: learned, jobSkills: jobLearned }, lineHeld) : 0;
      const lineNow = lineShown(lineHeld, lineLevel, { dead: seenMe.dead, charging: localCharge !== null, stalled, readyAt: lineHeld ? readyAt[lineHeld] : undefined, at: now });
      const line = lineNow ? lineAim(lineNow, lineLevel, sentStick.current, me, lockTarget, map) : null;
      aimSeenRef.current = seenMe.dead ? null : { me, locked: lockTarget };
      const held = heldRef.current;
      const potions = sipping ? { ...held, [sipping.potion]: Math.max(0, (held[sipping.potion] ?? 0) - 1) } : held;
      const ws0 = socket.current;
      const swingStart = localSwing.at;
      if (swingStart !== null && swingStart !== landedSwing && now >= swingStart + hitAt) {
        // The impact frame: whatever the room has said about this swing is shown now (the held events below); if it
        // hasn't said yet, the swing shows nothing until it does.
        landedSwing = swingStart;
        awaiting = [...awaiting, local];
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
        const ground = groundAim(ask.skill, level, aimingStick(aimStick.current, local), me, lockTarget, now, map, localCharged === ask.skill ? heldAim : null);
        const aim = ground ? ground.offset : (ask.aim ?? skillAim(ask.skill, stick, me, lockTarget));
        const heading = ground ? ground.heading : Math.atan2(aim.x, aim.z);
        const skill = ask.skill;
        if (ask.phase !== "press") {
          if (!isChargeSkill(skill)) continue;
          if (localCharge === null || (localCharged ?? "pierce") !== skill) {
            kept = kept.filter((waiting) => waiting.skill !== skill);
            continue;
          }
          const held = Math.round(now - localCharge);
          charge(null, null);
          if (held < chargeNeeds(skill) || ask.phase === "drop") {
            // Tempest has spun from the moment it was held, so the room starts its cooldown however the hold ends.
            if (spinsWhileHeld(skill)) readyAt = { ...readyAt, [skill]: now + learnedCooldownOf(jobLearned, skill, level) };
            put(ws0, { t: "skill", skill, phase: "cancel", ...timing(), at: Date.now() });
            continue;
          }
          readyAt = { ...readyAt, [skill]: now + learnedCooldownOf(jobLearned, skill, level) };
          const stab = isLungeStab(skill) ? jobMotion(skill, level, { ...me, lockedOn }, heading, now, shownMonsters) : null;
          localCast = { skill, at: now, heading, level, landed: firstHitMs(skill) === null, ...(stab ? { moveMs: stab.moveMs } : {}) };
          // Tempest's sound played as its spin began, with the hold (below).
          if (!spinsWhileHeld(skill)) playEffect(SKILL_SOUND[skill], 1, true);
          safeUntil = safeAfterRelease(skill, held, now, safeUntil);
          if (isLeapSkill(skill) && ground) {
            // The leap: the room's own pick of where it lands, from what this phone is shown (`leapLanding`), and unhurt
            // until it does.
            const leap = leapOf(level, skill);
            const friend = leap.guard ? friendInTrouble({ id: you, x: me.x, z: me.z, party: seenMe.party }, seenFighters, leap.guard.reach) : null;
            const landing = leapLanding(me, ground.spot, friend, leap.airMs, map);
            // As the room: the landing's push replaces any knockback the hold took, even when it goes nowhere (CodeRabbit on #1032).
            own = { ...own, push: landing.push, walkTo: null };
            safeUntil = safeAfterCast(skill, level, now, safeUntil);
          }
          if (skill === "galearrow") {
            const length = galeLength(me, heading, map);
            localUlt = { skill, at: now, until: now + GALE.gatherMs + (length / GALE.speed) * 1000 };
            effects = [...effects, { id: id(), kind: "gale", from: { x: me.x, z: me.z }, to: { x: me.x + Math.sin(heading) * length, z: me.z + Math.cos(heading) * length }, heading, at: now }];
          }
          if (skill === "pierce" || isLungeStab(skill)) {
            const lunge = stab ? stab.push : lungePush(heading, pierceTarget(now, me, heading, shownMonsters, pierceCharge(level, held).reach).distance);
            if (lunge) own = pushOwn(own, lunge);
            lungeUntil = now + (stab ? stab.moveMs : lungeMs(lunge?.left ?? 0));
            effects = [...effects, { id: id(), kind: "trail", skill: skill === "pierce" ? "pierce" : "twinstab", from: { x: me.x, z: me.z }, to: pushEnd(me, lunge, map), heading, at: now, cast: skill }];
          }
          put(ws0, { t: "skill", skill, phase: "release", aim, ...(stickPushed(stick) ? { steered: true } : {}), ...(ground ? { spot: ground.offset } : {}), heldMs: held, ...timing(), at: Date.now() });
          continue;
        }
        const swingBusy = localSwing.at !== null && now < localSwing.at + hitAt;
        const castBusy = localCast !== null && now < localCast.at + castLasts(localCast.skill);
        if (swingBusy || castBusy || localCharge !== null) {
          kept.push(ask);
          continue;
        }
        if (now < (readyAt[skill] ?? 0)) continue;
        if (isUltimateId(skill) && (!meterFull(me.ult ?? 0) || me.ultimate !== undefined)) continue;
        if (isChargeSkill(skill)) {
          charge(skill, now, ask.at);
          // Tempest spins, and hits, from the moment it's held.
          if (spinsWhileHeld(skill)) playEffect(SKILL_SOUND[skill], 1, true);
          put(ws0, { t: "skill", skill, phase: "charge", ...timing(), at: Date.now() });
          continue;
        }
        const motion = isJobSkillId(skill) ? jobMotion(skill, level, { ...me, lockedOn }, heading, now, shownMonsters) : null;
        if (needsTarget(skill) && !motion?.target) continue;
        const castHeading = motion ? motion.heading : heading;
        localSwing = { at: null, lastEnd: now };
        readyAt = { ...readyAt, [skill]: now + learnedCooldownOf(jobLearned, skill, level) };
        localCast = { skill, at: now, heading: castHeading, level, landed: firstHitMs(skill) === null, ...(motion && isRushSkill(skill) ? { moveMs: motion.moveMs } : {}) };
        playEffect(SKILL_SOUND[skill], 1, true);
        safeUntil = safeAfterRush(skill, motion?.moveMs ?? 0, now, safeAfterCast(skill, level, now, safeUntil));
        if (isUltimateId(skill)) localUlt = { skill, at: now, until: now + ultimateLastsMs(skill) };
        const push = skill === "dash" ? dashPush(heading) : (motion?.push ?? null);
        if (push && isTeleportSkill(skill)) {
          const landed = teleportEnd(skill, me, push, map);
          own = blinkOwn(own, landed, local);
          effects = [...effects, { id: id(), kind: "trail", skill: "blink", from: { x: me.x, z: me.z }, to: landed, at: now, cast: skill }];
        } else if (push) {
          own = pushOwn(own, push);
          if (isRushSkill(skill)) lungeUntil = now + (motion?.moveMs ?? 0);
          const trail = skill === "dash" || isDodgeSkill(skill) || isRushSkill(skill) || isRollSkill(skill) ? trailOf(skill) : null;
          if (trail) effects = [...effects, { id: id(), kind: "trail", skill: trail, from: { x: me.x, z: me.z }, to: pushEnd(me, push, map), at: now, cast: skill }];
        }
        put(ws0, { t: "skill", skill, phase: "cast", aim, ...timing(), at: Date.now() });
      }
      asksRef.current = [...kept, ...asksRef.current];
      if (localCast && !localCast.landed && now >= localCast.at + (firstHitMs(localCast.skill) ?? 0)) localCast = { ...localCast, landed: true };
      if (localCast && now >= localCast.at + castLasts(localCast.skill) + 50) localCast = null;
      const waiting = unlanded();
      const due = heldBack.filter((batch) => holdOver(batch.waits, waiting, local - batch.at) && local >= (batch.landsAt ?? local));
      leftNow.clear();
      if (due.length > 0) {
        heldBack = heldBack.filter((batch) => !due.includes(batch));
        for (const batch of due) {
          if (batch.landsAt === null) loose(batch.events, batch.stamp, batch.fighters, batch.kept, now, local, batch.stale);
          else applyEvents(batch.events, batch.stamp, batch.fighters, now, batch.stale, true);
        }
      }
      const ws = socket.current;
      // Pierce's lunge takes no bump in the room, so the phone neither bounces you back nor reports one (Greptile on #771).
      const lunging = bumpProof(localCast, safeUntil, now) || veiled(ultNow, now);
      if (!stalled && !seenMe.dead && now >= guardUntil && ws && !lunging) {
        // A monster mid-move doesn't hurt on touch in the room, so it doesn't bump you here either.
        // A stunned monster doesn't hurt on touch in the room either.
        const touching = shownMonsters.find((m) => !m.sealed && !outOfReach(m, now) && !buried(m, now) && !m.asleep && !gone.has(m.id) && !spawning({ now }, m) && !m.move && !(m.dazedUntil !== undefined && now < m.dazedUntil) && Math.hypot(m.x - me.x, m.z - me.z) < TOUCH_RANGE);
        if (touching) {
          localGuard = now + BUMP_GUARD_MS;
          // Rage, Fortress while it lasts, and a Flurry while its stabs are still to land: nothing knocks you back, as in the
          // room (`standsFirm`; Fable on #1020: the phone slid a Flurrying Rogue back a unit the room held still).
          const flurrying = localCast?.skill === "flurry" && now < flurryFirmUntil(localCast.at, localCast.moveMs ?? 0);
          const steady = raging(ultNow, now) || (seenMe.steady === true && seenMe.wallUntil !== undefined && now < seenMe.wallUntil) || (seenMe.steadyUntil !== undefined && now < seenMe.steadyUntil) || flurrying;
          if (!steady) own = pushOwn(own, knockFor(touching, me, touching.heading, KNOCKBACK));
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
        // Every fighter as a release now sees them (`serverNow`, not the drawn `shownAt`): what a held Leap picks its friend
        // from, so its marker and its release agree (CodeRabbit on #1032).
        fightersNow: seenFighters,
        // Hits let go this frame show their numbers in it, so their bars drop (and their kills go) in it too, not a frame later.
        monsters: due.length > 0 ? afterRelease(shownMonsters, leftNow, gone) : shownMonsters,
        effects,
        bag: bagShown(bag, unsavedLoot),
        unsavedExp,
        potions,
        drinkReady: local >= readyRef.current && drinkRef.current === null,
        lit,
        trains,
        levers,
        ...(dungeon ? { dungeon } : {}),
        skills: { learned, jobLearned, readyAt, rejoins, charging: localCharge, charged: localCharged, aim: localCharge === null || seenMe.dead ? null : chargeAim(localCharged ?? "pierce", sentStick.current, aimingStick(aimStick.current, local), heldAim, me, lockTarget, jobLearned, now, map), aimLocked: lockHolds(lockTarget, now), line },
      };
      frames.set(frame);
      traceFrame(frame, { edges: edgesOf(map), gates: PLAINS[map].portals, crystals: PLAINS[map].cave?.crystals ?? [], tracks: PLAINS[map].tracks ?? [], drains: PLAINS[map].drains ?? [], lamps: PLAINS[map].lamps ?? [], engine: PLAINS[map].engine ?? null, art: PLAINS[map].layout.art, blocks: PLAINS[map].layout.blocks, round: PLAINS[map].layout.round, trees: treesOf(map) });
      seen.drawnAt = local;
    };

    const connect = () => {
      retry = null;
      if (closed || away) return;
      asksRef.current = [];
      setPartyAsks([]);
      setStatus("connecting");
      const ws = new WebSocket(`${PLAINS_ROOM_URL}${roomPath(map, copy)}`);
      socket.current = ws;
      ws.onopen = () => {
        if (away) ws.close();
        else {
          const version = appVersion();
          put(ws, { t: "hello", token: tokenRef.current ?? "", autoLock: autoLockRef.current, touch: true, ...(fromRef.current ? { from: fromRef.current } : {}), ...(wasIn ? { back: true } : {}), ...(version ? { appVersion: version } : {}), upgrades: true, upgradeSet: UPGRADE_SET, delta: true, party: true, ultimates: true, bosses: true, minis: true, flyers: true, calmMountains: true, prizes: true, monsterSet: MONSTER_SET, layout: layoutRound(map) });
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
          known = newKnownState();
          tries = 0;
          if (message.temple) setTempleReward(message.temple);
          bag = message.bag;
          heldRef.current = message.potions ?? {};
          learned = message.skills ?? [];
          jobLearned = learnedSent(message);
          readyAt = message.readyAt ?? {};
          drinkRef.current = null;
          unsavedExp = 0;
          setKills((was) => ({ ...was, unsaved: 0, unsavedBy: {} }));
          unsavedLoot = NO_LOOT;
          setLoot(NO_LOOT);
          setDefeated(null);
          ahead = message.now - local;
          seen = { welcomedAt: local, stateAt: null, drawnAt: null };
          setStatus("in");
          put(ws, { t: "ping", at: local, ...timing() });
          put(ws, { t: "input", stick: sentStick.current, attack: sentAttack.current, ...timing(), at: local, ...(sentAttack.current && aimFrom ? { from: aimFrom } : {}) });
        } else if (message.t === "full") {
          if (!isDungeon(map)) copy = copy >= MAX_COPY ? 1 : copy + 1;
          tries = 0;
        } else if (message.t === "denied" || message.t === "outdated") {
          closed = true;
          setStatus(message.t);
        } else if (message.t === "skills") {
          learned = message.skills;
          jobLearned = learnedSent(message);
          if (message.potions) heldRef.current = message.potions;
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
          unsavedLoot = lootSaved(unsavedLoot, message);
          setLoot(unsavedLoot);
        } else if (message.t === "party-asked") {
          setPartyAsks((was) => [...was.filter((a) => a.from !== message.from), { from: message.from, name: message.name, kind: message.kind, until: local + message.ms }]);
        } else if (message.t === "party-ask-closed") {
          setPartyAsks((was) => was.filter((a) => a.from !== message.from));
        } else if (message.t === "party-answered") {
          setPartyNote({ text: message.ok ? "You're in a party now." : PARTY_REFUSALS[message.why ?? "gone"], at: local, with: message.with });
        } else if (message.t === "state" && you) {
          seen.stateAt = local;
          const sample = message.now - local;
          const lateness = (ahead ?? sample) - sample;
          const stalled = linkStalled(freshAt, local);
          const step = afterStall(stalled, lateness, catchingFrom === null ? null : local - catchingFrom);
          if (stalled) catchingFrom ??= local;
          const whole = wholeState(message, known);
          const fighters = withProfiles(whole.fighters, profiles);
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
            lit = message.lit ?? NONE_LIT;
            trains = message.trains ?? NONE_LIT;
            levers = message.levers ?? NONE_LIT;
            dungeon = message.dungeon;
            snapshots = keepSnapshot(snapshots, { at: message.now, fighters, monsters: whole.monsters });
          }
          for (const [event, time] of timeShots(message.events, fighters, you, message.now, local + (ahead ?? 0), drawnBehind(shownBehind ?? 0), volleys, localCast)) shotTimes.set(event, time);
          const early = splitEarly(message.events, you, unlanded());
          countEvents(message.events, message.now);
          // Your part in a monster counts as the room tells it, before any hit is held back: a kill shown first is still yours (`cuesOf`).
          for (const event of message.events) if (event.kind === "hit" && event.by === you) myHits.add(event.monster);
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
        // What was still to sound belonged to the field just lost.
        hush();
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
        lit = NONE_LIT;
        trains = NONE_LIT;
        levers = NONE_LIT;
        dungeon = undefined;
        ahead = null;
        strikes = new Map();
        awaiting = [];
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
        localUlt = null;
        safeUntil = 0;
        charge(null, null);
        attackFacing = null;
        claimLevelAfter = 0;
        lastShown = new Map();
        myHits.clear();
        lungeUntil = 0;
        freshAt = null;
        catchingFrom = null;
        dim = 0;
        pingsFrom = 0;
        profiles = new Map();
        known = newKnownState();
        latestAck = null;
        // A leave you asked for (portal, exit, Leave the World) travels on: no reconnect to this map behind it (agy on #764).
        if (done) return;
        setStatus("offline");
        if (away) return;
        retry = setTimeout(connect, retryWait(tries));
        tries += 1;
      };
      ws.onclose = (event) => inbound(() => lost(event.reason));
      // Gives up on this socket at once. On a dead link the close itself can take a long time to come back, and
      // until it did the field stayed frozen with no way to rejoin.
      dropNow = () => {
        ws.onclose = null;
        ws.onmessage = null;
        ws.close();
        lost("");
      };
    };

    startFreshPace();
    raf = nextFrame(draw);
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
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: "leave", fled: false, away: true } satisfies ClientMessage));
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
      hush();
      appState.remove();
      dropFrame(raf);
      if (ping) clearInterval(ping);
      if (retry) clearTimeout(retry);
      socket.current?.close();
      socket.current = null;
    };
  }, [hasToken, map, instance, frames]);

  const setStick = useCallback(
    (stick: Stick | null) => {
      const next = quantizeStick(stick);
      aimStick.current = nextAim(aimStick.current, fineStick(stick), Date.now());
      if (sameStick(next, sentStick.current)) return;
      sentStick.current = next;
      send({ t: "input", stick: next, attack: sentAttack.current });
    },
    [send],
  );
  const setAimKeys = useCallback((dir: Stick | null) => {
    keyAim.current = steerKeyAim(keyAim.current, dir);
  }, []);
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
    // An orb rolls the way its lane pointed as it was let go, whatever the stick or your heading does before the next frame.
    const aim = releaseAim(skill, sentStick.current, aimSeenRef.current);
    asksRef.current = [...asksRef.current, { skill, phase: "press", at: Date.now(), ...(aim ? { aim } : {}) }];
  }, []);
  const releaseSkill = useCallback((skill: CastSkill, drop = false) => {
    if (isChargeSkill(skill)) asksRef.current = [...asksRef.current, { skill, phase: drop ? "drop" : "release", at: Date.now() }];
  }, []);
  const holdLine = useCallback((owner: string, skill: CastSkill | null) => {
    lineRef.current = holdLines(lineRef.current, owner, skill);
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
    (fled: boolean, away = false) =>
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
        send({ t: "leave", fled, ...(away ? { away: true as const } : {}) });
      }),
    [send],
  );
  const flush = useCallback((away?: boolean) => goodbye(false, away), [goodbye]);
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
          resolve("failed");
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
  const askParty = useCallback((to: string, kind: PartyAskKind) => send({ t: "party-ask", to, kind }), [send]);
  const answerParty = useCallback(
    (from: string, accept: boolean) => {
      setPartyAsks((was) => was.filter((a) => a.from !== from));
      send({ t: "party-answer", from, accept });
    },
    [send]
  );
  const refreshParty = useCallback(() => send({ t: "party" }), [send]);

  return { frames, status: PLAINS_ROOM_URL ? status : "unavailable", defeated, templeReward, kills, loot, setStick, setAimKeys, setAttack, lockOnto, drink, pressSkill, releaseSkill, holdLine, relearn, regear, claimQuest, flush, attacked, teleport, rejoin, partyAsks, partyNote, askParty, answerParty, refreshParty };
};
