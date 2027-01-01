import {
  addFighter,
  advance,
  arrivalSpot,
  inBounds,
  layoutRound,
  litCrystals,
  MONSTERS,
  MONSTERS_BEFORE,
  hpKnownBefore,
  trainsSeen,
  leversSeen,
  askCast,
  askDrink,
  atSignpost,
  AWAY_MS,
  CAST_PHASES,
  gainExp,
  isDungeon,
  isPlainsMap,
  PLAINS,
  topHp,
  isQuestId,
  lockOn,
  maxHp,
  mayTeleport,
  newField,
  newFighter,
  NOTHING_PENDING,
  killTimesAfter,
  pendingAfter,
  potionsDrunk,
  questReady,
  QUESTS,
  removeFighter,
  reportTouch,
  round2,
  saveDue,
  setAutoLock,
  setAway,
  setJob,
  setLead,
  setRewind,
  setSkills,
  shieldLeft,
  spot2,
  steer,
  questsOn,
  questWantsOn,
  supports,
  tooLowFor,
  unseenBy,
  monsterSetOf,
  SET_KINDS,
  flightOf,
  newFlierMove,
  claimAim,
  matesIn,
  setParty,
  STEP_MS,
  type Cast,
  type CastPhase,
  type Claim,
  type Field,
  type FieldEvent,
  type Kills,
  type Fighter,
  type Monster,
  type Move,
  type MonsterKind,
  type Pending,
  type PlainsCapability,
  type PlainsMap,
  type QuestId,
  type QuestState,
  dungeonHp,
  isMonsterKind,
  laterForOlder,
  SAID_BOSSES,
  isMiniKind,
  plainKind,
} from "./plains";
import { isMasteryId, MASTERY_SET } from "./plainsMasteries";
import { GEAR, gearSeen, STARTER_SWORD, type Equipped, type GearId, type GearSpec } from "./plainsGear";
import { classLearnedOf, isCastSkill, isJobSkillId, isWormholeSkill, jobOf, jobSkillLevel, jobSkillRow, knownBefore, oldRankOf, oldUnits, starfall, starfallMarks, unknownTo, UPGRADE_SET, type CastSkill, type CloneSkill, type HawkSkill, type Job, type LearnedJobSkills } from "./plainsJobs";
import { afterDrinking, isPotionId, potionsOf, type Potions } from "./plainsPotions";
import { savedUpTo, type VisitSaved } from "./plainsVisits";
import { learnedOf, type Learned } from "./plainsSkills";
import { combatOf, cooldownsMoved, laterCooldowns, runningCooldowns, type ReadyAt } from "./plainsCombat";
import { isUltimateId, keptMeter, meterFull, type UltimateId } from "./plainsUltimates";
import { slotsFor, type Slots } from "./plainsHud";
import { deltaOf, NO_KEYS, PROFILE_KEYS, type Delta, type FieldTexts, type SentFields } from "./plainsDelta";
import { isClosed } from "./closedPlaces";
import type { Look } from "./world";
import { sydneyDayKey } from "./calendar";
import { isLastBoss, leaveDungeon, paidIn, returnToDungeon, standBeforeLeaving, wonLater, dungeonArrival, dungeonSeen, isWithParty, type DungeonPaid, type DungeonReward, type DungeonSeen, type DungeonStart } from "./plainsDungeon";
import { isPartyAskKind, PARTY_ASK_MS, PARTY_MAX, type PartyAskKind, type PartyRefusal, type PartyView } from "./plainsParty";

export const ROOM_CAP = 20;
/** The most copies of a map's room a phone looks through when one is full; the worker opens no others. */
export const MAX_COPY = 50;
/** A player the room hasn't heard from for this long (no ping, no input) is dropped: a phone in the background, or a lost socket that never closed. Phones ping every second. */
export const SILENT_MS = 8000;
/**
 * How long the room remembers a fighter whose socket dropped (closed without a leave, went silent, or was taken
 * over by the same person's new socket), and keeps its field going with nobody in it. A phone that reconnects in
 * that time finds the same snails, as hurt as it left them, and stands where it stood. Before, the last phone's
 * drop threw the field away, and the rejoin got new snails on full HP under the same ids (Daniel, 5 Dec: the snail
 * "regains some health back"). Someone who leaves on purpose is forgotten at once.
 */
export const KEEP_LOST_MS = 30_000;
export const KEEP_RUN_MS = 2 * 60_000;
/**
 * A press of attack that took this much longer than usual to reach the room was sent into a stalled link: by the
 * time the backlog arrives the player has long moved on, so it isn't swung. "Usual" is the quickest this phone's
 * messages have come lately, by the phone's own clock on each (`at`).
 */
export const STALE_PRESS_MS = 800;
/** How fast "usual" forgets, per message: a link that turns slow for good is the new usual within a few seconds of play. */
const USUAL_SLIP_MS = 50;
const PENDING_CAP = 2 * ROOM_CAP;
export const BROADCAST_EVERY = 2;

const bossDays = (claim: Claim) => Object.entries(claim.killedAt ?? {}).flatMap(([kind, times]) => (isLastBoss(kind as MonsterKind) ? (times ?? []).map((at) => sydneyDayKey(at)) : []));

export type Joined = { name: string; look: Look; member?: string; level: number; exp: number; batch: number; spoils: Record<string, number>; gear?: Record<string, number>; equipped?: Equipped; potions?: Record<string, number>; hp?: number; skills?: unknown; job?: Job; jobSkills?: unknown; jobUpgrades?: unknown; classRanks?: unknown; jobSince?: number; hud?: unknown; quests?: Record<string, QuestState>; visit?: number; visits?: VisitSaved[]; party?: PartyView | null; combat?: unknown; dungeon?: { run: DungeonStart; wonOn?: string } };
export type Saved = { level: number; exp: number; batch: number; lost: number; spoils: Record<string, number>; gear?: Record<string, number>; quests?: Record<string, QuestState>; replaced?: boolean; wonOn?: string };
export type PartyAsked = { op: "of"; userId: string } | { op: "join"; host: string; guest: string };
export type PartyAnswer = { party: PartyView | null } | { refused: PartyRefusal };
export type Claimed = { level: number; exp: number; coins: number; expGained: number; levelled: boolean; quests?: Record<string, QuestState> };

type RoomDeps<Conn> = {
  copy?: number;
  now: () => number;
  every: (ms: number, run: () => void) => unknown;
  stop: (timer: unknown) => void;
  send: (conn: Conn, message: ServerMessage) => void;
  close: (conn: Conn, reason: string) => void;
  verify: (token: string) => Promise<string | null>;
  join: (userId: string) => Promise<Joined | null>;
  admit?: (userId: string) => Promise<Joined | null>;
  save: (userId: string, map: PlainsMap, claim: Claim) => Promise<Saved | "rejected" | null>;
  claim?: (userId: string, map: PlainsMap, quest: QuestId) => Promise<Claimed | null>;
  party?: (asked: PartyAsked) => Promise<PartyAnswer | null>;
  seed: () => number;
  wait?: (ms: number) => Promise<void>;
  /** Where the dev room writes swings it didn't land, and why. Production leaves it out. */
  log?: (line: string) => void;
  /** Lets people into a map that isn't open yet (shared/closedPlaces.ts): a check's own room only. */
  opensClosed?: boolean;
};

export const SAVE_TRIES = 3;
const RESEND_MS = 10_000;
const KEEP_DEPARTED_MS = 30 * 60_000;
const SAVE_RETRY_MS = 1000;
export const SKILLS_GAP_MS = 2000;
export const QUESTS_GAP_MS = 5000;
const PARTY_GAP_MS = 1000;

export type Stick = { x: number; z: number };

export type ClientMessage =
  /** `back`: this phone was in this room a moment ago and lost its socket, so it asks for the place it stood. */
  | { t: "hello"; token: string; autoLock?: boolean; touch?: boolean; from?: string; back?: boolean; appVersion?: string; delta?: boolean; party?: boolean; upgrades?: boolean; /** The latest round of upgrades this phone can draw (UPGRADE_SET); left out by the first build with upgrades, which knows round 1. */ upgradeSet?: number; ultimates?: boolean; /** It can draw the Giant Monkey and the Giant Bull (SAID_BOSSES). */ bosses?: boolean; /** It draws every flier's own attack from 19 Dec 2026 (`newFlierMove`). */ flyers?: boolean; /** It has The Mountains' longer attacks from 23 Dec 2026 (`laterForOlder`). */ calmMountains?: boolean; /** It draws the mini bosses (`MINI_BOSSES`). */ minis?: boolean; prizes?: boolean; monsterSet?: number; /** Which drawing of this map it has (`layoutRound`); left out by apps from before maps had layouts, which have the first. */ layout?: number }
  | { t: "input"; stick: Stick | null; attack: boolean; rewind?: number; lead?: number; at?: number; from?: { x: number; z: number; heading: number } }
  | { t: "touch"; monster: number; rewind?: number; at?: number }
  | { t: "walk"; to: Stick; at?: number }
  | { t: "lock"; monster: number | null; at?: number }
  | { t: "auto"; on: boolean }
  | { t: "drink"; potion: string }
  | { t: "skill"; skill: string; phase: CastPhase; aim?: Stick | null; steered?: boolean; heldMs?: number; spot?: Stick | null; rewind?: number; lead?: number; at?: number }
  | { t: "skills" }
  | { t: "gear" }
  | { t: "claim"; quest: string }
  | { t: "leave"; fled: boolean; away?: true }
  | { t: "teleport"; to: string }
  | { t: "party-ask"; to: string; kind: PartyAskKind }
  | { t: "party-answer"; from: string; accept: boolean }
  | { t: "party" }
  | { t: "ping"; at: number; rewind?: number; lead?: number };

export type SeenFighter = Pick<Fighter, "id" | "x" | "z" | "heading" | "walking" | "level" | "exp" | "hp" | "swingAt" | "guardUntil" | "lockedOn" | "portalSince" | "dead"> &
  Profile & {
    cast?: Pick<Cast, "skill" | "at" | "heading" | "moveMs"> | null;
    charging?: number | null;
    charged?: CastSkill;
    /** The charged skill's rank as older apps count it, 1 to 10 (`oldRankOf`). */
    chargedRank?: number;
    wallUntil?: number;
    /** Fortress: nothing knocks them back while their guard lasts. */
    steady?: true;
    /** Last Stand: until when nothing knocks them back, guard or not. */
    steadyUntil?: number;
    /**
     * Not heard from for a while (`setAway`): monsters leave them be, so Guardian Leap doesn't pick them, and the phone,
     * picking as the room does, has to know (Fable on #1032). Round 13 on.
     */
    away?: true;
    /** Thornwall: what hurts them is hurt back while their guard lasts (spikes on Fortress's shell). */
    thorny?: true;
    /** Until when Guardian Light's shield is on them, while it still has HP left to soak up. */
    shieldUntil?: number;
    /** Until when Lifeward's ward keeps them from falling, while it hasn't saved them yet: gold wings over them. */
    wardUntil?: number;
    /** Until when the Great Yeti's ice breath slows them (or a web does). */
    chilledUntil?: number;
    /** Until when the Crystal Spider's lights out dims their own light. */
    dimmedUntil?: number;
    /** Until when a Shadow Step primes their next stab, while it hasn't landed yet: the dagger glows. */
    primedUntil?: number;
    /** Twin Shadows: how many stabs are still primed, when more than one (a second glow on the dagger). */
    primedStabs?: number;
    /** Juggernaut: until when their next swing on `sureOn` is a sure critical hit, while it hasn't landed yet: the greatsword glows. */
    sureUntil?: number;
    sureOn?: number;
    /** Rallying Cry on them: until when they hit `rally` harder and walk `rally` quicker (a red banner over them). */
    rallyUntil?: number;
    rally?: number;
    /** Their hawk (Hawk Companion or an upgrade): which, until when it stays, and the monster it is pecking (none: it circles them). */
    hawk?: HawkShown;
    /** Their shadows (Shadow Clone or an upgrade): which, since when and until when they stay beside them. */
    shadows?: ShadowsShown;
    ult?: number;
    ultimate?: UltimateShown;
    reviveSince?: number;
  };
export type UltimateShown = { skill: UltimateId; at: number; until: number };
export type HawkShown = { skill: HawkSkill; until: number; on: number | null };
export type ShadowsShown = { skill: CloneSkill; at: number; until: number };
/** What doesn't change while someone is in a map (gear can't be changed there): sent to each phone once, then left out. */
export type Profile = { name: string; look: Look; gear?: Equipped; job?: Job; party?: string; partyable?: true; member?: string };
/** A fighter as the state message carries it: the profile only the first time this phone sees them (or when it changes). */
export type SentFighter = Omit<SeenFighter, keyof Profile> & Partial<Profile>;
export type SeenMonster = Pick<Monster, "drained" | "level" | "sealed" | "id" | "kind" | "x" | "z" | "heading" | "moving" | "hp" | "hitAt" | "bornAt"> & { /** Its top HP, which phones draw its HP bar against. An app from before it was sent draws against its own copy of the table, so it is sent `hp` as a share of that (`hpKnownBefore`). */ top?: number;  stompAt?: number | null; /** The stomp it winds up is its second in a row (the Giant Bull). */ stompAgain?: boolean; move?: Move | null; aloftSince?: number | null; lowUntil?: number; /** Until when a Pinning Shot holds it where it is, and since when. */ pinnedUntil?: number; pinnedAt?: number; /** Until when a Stunning Charge stuns it (or a crystal dazzles the Crystal Spider). */ dazedUntil?: number; /** Nailing Shot: until when the Archer's own hits on it do more (phones draw a red ring). */ nailedUntil?: number; /** Scout Hawk's or Eagle Eye's mark: until when everyone's hits on it do more (phones draw a gold eye over it). */ spottedUntil?: number; /** Until when a Suppressing Fire arrow keeps it from starting a move. */ hushedUntil?: number; /** Until when Barbed Volley's barb is in it: the next hit tears it out. */ barbedUntil?: number; /** A pale newt asleep in the light. */ asleep?: true; /** When a cave wisp last blinked: phones fade it out and in round it. */ blinkAt?: number; /** Where a stray kite's string is tied. */ post?: { x: number; z: number } };

export type ServerMessage =
  | { t: "welcome"; you: string; now: number; bag: number; potions?: Potions; skills?: Learned; jobSkills?: LearnedJobSkills; jobUpgrades?: LearnedJobSkills; /** In ranks 1 to 5; `jobSkills` and `jobUpgrades` are its copy in old ranks for older apps. */ classRanks?: LearnedJobSkills; slots?: Slots; readyAt?: ReadyAt; temple?: DungeonReward }
  | { t: "full" }
  | { t: "denied" }
  /** This map has changed shape since the phone's app was published: it must update before it can play here. */
  | { t: "outdated" }
  /** `lit`: a dark map's crystals lit now, and until when (left out when none are); older apps never go to one. */
  /** `trains`: The Metro's trains warned of or passing, by track, and when each comes out of its tunnel; older apps never go there. */
  /** `levers`: The Metro 4's levers whose points are set, and until when (left out when none are); older apps never go there. */
  | { t: "state"; now: number; fighters: SentFighter[]; monsters: SeenMonster[]; events: FieldEvent[]; ack?: number; lit?: Record<string, number>; trains?: Record<string, number>; levers?: Record<string, number>; dungeon?: DungeonSeen }
  | { t: "state"; d: 1; now: number; fighters: Delta[]; monsters: Delta[]; events: FieldEvent[]; ack?: number; lit?: Record<string, number>; trains?: Record<string, number>; levers?: Record<string, number>; dungeon?: DungeonSeen }
  | { t: "saved"; level: number; exp: number; bag: number; batchExp: number; batchKills: number; batchKillsBy?: Kills; batchSpoils?: Claim["spoils"]; batchGear?: Claim["gear"] }
  | { t: "pong"; at: number }
  | { t: "skills"; skills: Learned; jobSkills?: LearnedJobSkills; jobUpgrades?: LearnedJobSkills; classRanks?: LearnedJobSkills; slots?: Slots; potions?: Potions }
  | { t: "claimed"; quest: string; ok: boolean; coins?: number; exp?: number; level?: number }
  /** `why: "level"`: the map is above your level (tooLowFor); older apps read it as any refusal. */
  | { t: "teleport"; to: string; ok: boolean; why?: "level" }
  | { t: "party-asked"; from: string; name: string; kind: PartyAskKind; ms: number }
  | { t: "party-ask-closed"; from: string }
  | { t: "party-answered"; with: string; ok: boolean; why?: PartyRefusal }
  | { t: "party"; party: PartyView | null };

export type WholeServerMessage = Exclude<ServerMessage, { d: 1 }>;
export const isWhole = (message: ServerMessage): message is WholeServerMessage => !("d" in message);

const inVisit = (player: Player, sent: Claim) => (player.visit === undefined ? sent.batch >= player.visitFrom : sent.visit === player.visit);

const batchOf = (sent: Claim, thisVisit: boolean) =>
  thisVisit
    ? { batchExp: sent.exp, batchKills: sent.kills, batchKillsBy: sent.killsBy ?? {}, batchSpoils: sent.spoils, batchGear: sent.gear ?? {} }
    : { batchExp: 0, batchKills: 0, batchKillsBy: {}, batchSpoils: {}, batchGear: {} };

type Player = {
  id: string;
  name: string;
  look: Look;
  member?: string;
  batch: number;
  pending: Pending;
  unsent: Claim[];
  leftAt?: number;
  unsavedExp: number;
  lastSaveAt: number;
  bag: number;
  hpSaved: number | null;
  refills?: number;
  visitFrom: number;
  skillsAt: number;
  skillsDue?: boolean;
  quests?: Record<string, QuestState>;
  atSignpost?: boolean;
  questsAt?: number;
  questsDue?: boolean;
  /** When each kill in the batch being built happened, by kind: a quest counts only kills after it was accepted. */
  killedAt: Partial<Record<MonsterKind, number[]>>;
  visit?: number;
  /** When the room last heard anything from this phone. */
  heardAt: number;
  /** The phone's clock on its last movement message, and the room's clock when it came. */
  ack: { at: number; heard: number } | null;
  /** The profile each fighter had when this phone was last sent it. */
  known: Map<string, string>;
  /** The smallest gap lately between this phone's clock on a message and the room's when it came (STALE_PRESS_MS). */
  usual: number | null;
  appVersion: string | undefined;
  /**
   * The latest round of upgrades this phone said it can draw: 0 for one that didn't say it knows upgrades. It is
   * told the skill an upgrade from a later round comes from instead (docs/adr/0026).
   */
  upgradeSet: number;
  delta: { fighters: SentFields; monsters: SentFields } | null;
  partyable: boolean;
  partyPeak: number;
  partyAt: number;
  partyDue?: boolean;
  partyAsk: number;
  readySaved: ReadyAt;
  ultSaved?: number;
  ultimates?: boolean;
  /** It said in its hello it can draw the Giant Monkey and the Giant Bull: other phones are never sent them. */
  bosses?: boolean;
  /** It said in its hello it can draw the mini bosses: other phones are never sent them, and they never hurt it. */
  minis?: boolean;
  /** It said in its hello it draws every flier's own attack: older phones are sent only the dives they know. */
  flyers?: boolean;
  /** It said in its hello it has The Mountains' longer attacks: older phones are told each began later. */
  calmMountains?: boolean;
  prizes?: boolean;
  monsterSet?: number;
};

type PartyAskOpen = { from: string; to: string; kind: PartyAskKind; at: number };
const askKey = (from: string, to: string) => `${from}\n${to}`;

const hpAfter = (saved: number | undefined, queued: Claim[]) => {
  let hp = typeof saved === "number" && Number.isFinite(saved) ? saved : undefined;
  for (const sent of queued) {
    if (sent.died) hp = undefined;
    else if (sent.hp !== undefined) hp = sent.hp;
  }
  return hp;
};

const countOf = (counts: Readonly<Partial<Record<string, number>>>, skip?: string) => Object.entries(counts).reduce((sum, [id, n]) => (id === skip || !Number.isFinite(n) ? sum : sum + Math.max(0, n ?? 0)), 0);

export const bagCount = (spoils: Readonly<Partial<Record<string, number>>>, gear: Readonly<Partial<Record<string, number>>> = {}) => countOf(spoils) + countOf(gear, STARTER_SWORD);

const parse = (data: string): ClientMessage | null => {
  try {
    const message = JSON.parse(data) as { t?: unknown };
    return typeof message === "object" && message !== null && typeof message.t === "string" ? (message as ClientMessage) : null;
  } catch {
    return null;
  }
};

const finite = (n: unknown) => typeof n === "number" && Number.isFinite(n);
const stickOf = (stick: unknown): Stick | null => {
  if (!stick || typeof stick !== "object") return null;
  const { x, z } = stick as { x?: unknown; z?: unknown };
  if (!finite(x) || !finite(z)) return null;
  const length = Math.hypot(x as number, z as number);
  return length > 1 ? { x: (x as number) / length, z: (z as number) / length } : { x: x as number, z: z as number };
};

const aimOf = (aim: unknown): { x: number; z: number; heading: number } | null => {
  const spot = spotOf(aim);
  const heading = (aim as { heading?: unknown } | null)?.heading;
  return spot && finite(heading) ? { ...spot, heading: heading as number } : null;
};

const spotOf = (spot: unknown): Stick | null => {
  if (!spot || typeof spot !== "object") return null;
  const { x, z } = spot as { x?: unknown; z?: unknown };
  return finite(x) && finite(z) ? { x: x as number, z: z as number } : null;
};

export class PlainsRoom<Conn> {
  readonly map: PlainsMap;
  private readonly deps: RoomDeps<Conn>;
  private field: Field | null = null;
  private timer: unknown = null;
  private steps = 0;
  private emptyAt = 0;
  private paid: DungeonPaid | null = null;
  private events: FieldEvent[] = [];
  /** The monsters on the field at the last broadcast, by id: a hit on one that left since still has its kind (filterStateFor). */
  private kindsSent = new Map<number, MonsterKind>();
  private readonly players = new Map<Conn, Player>();
  private readonly waiting = new Set<Conn>();
  private readonly admitting = new Set<Conn>();
  private readonly saysUltimates = new Map<Conn, boolean>();
  private readonly saysBosses = new Map<Conn, boolean>();
  private readonly saysMinis = new Map<Conn, boolean>();
  private readonly saysMonsterSet = new Map<Conn, number>();
  /** When the mini boss was to come as the map emptied: null if it was out, or the map has none. */
  private miniDue: number | null = null;
  private readonly saysFlyers = new Map<Conn, boolean>();
  private readonly saysCalmMountains = new Map<Conn, boolean>();
  private readonly saysPrizes = new Map<Conn, boolean>();
  private readonly departed = new Map<string, { player: Player; leftAt: number }>();
  /** Where each fighter whose socket dropped stood, for KEEP_LOST_MS. */
  private readonly lost = new Map<string, Pick<Fighter, "x" | "z" | "heading" | "shoved"> & { at: number }>();
  // Each player's saves, in order. One chain each, so a slow save (retries and all) holds up only its own
  // player's join and leave, not everyone else's (agy on #764).
  private readonly saving = new Map<string, Promise<unknown>>();
  private saves = new Map<string, { flying: number; landed: number }>();
  private hpAsOf = new WeakMap<Claim, number>();
  private readonly partyAsks = new Map<string, PartyAskOpen>();

  constructor(map: PlainsMap, deps: RoomDeps<Conn>) {
    this.map = map;
    this.deps = deps;
  }

  get current(): Field | null {
    return this.field;
  }

  get ticking() {
    return this.timer !== null;
  }

  get people() {
    return this.players.size;
  }

  get settled() {
    return Promise.all([...this.saving.values()]);
  }

  private savingOf(userId: string) {
    return this.saving.get(userId) ?? Promise.resolve();
  }

  open(conn: Conn) {
    if (this.waiting.size + this.admitting.size >= PENDING_CAP) {
      this.deps.close(conn, "busy");
      return;
    }
    this.waiting.add(conn);
  }

  expire(conn: Conn) {
    if (!this.waiting.delete(conn) && !this.admitting.delete(conn)) return;
    this.deps.close(conn, "timeout");
  }

  async message(conn: Conn, data: string) {
    const message = parse(data);
    if (!message) return;
    if (message.t === "hello") {
      this.saysUltimates.set(conn, message.ultimates === true);
      this.saysBosses.set(conn, message.bosses === true);
      this.saysMinis.set(conn, message.minis === true);
      this.saysMonsterSet.set(conn, monsterSetSaid(message.monsterSet));
      this.saysFlyers.set(conn, message.flyers === true);
      this.saysCalmMountains.set(conn, message.calmMountains === true);
      this.saysPrizes.set(conn, message.prizes === true);
      if (this.wrongLayout(conn, message.layout)) return;
    }
    if (message.t === "hello") return this.hello(conn, message.token, message.autoLock !== false, message.touch === true, message.from, message.back === true, typeof message.appVersion === "string" ? message.appVersion : undefined, message.delta === true, message.party === true, message.upgrades === true ? upgradeSetOf(message.upgradeSet) : 0);
    const player = this.players.get(conn);
    const field = this.field;
    if (!player || !field) return;
    player.heardAt = this.deps.now();
    if ((message.t === "input" || message.t === "walk" || message.t === "lock" || message.t === "touch" || message.t === "skill") && finite(message.at)) player.ack = { at: message.at as number, heard: player.heardAt };
    const late = this.lateness(player, "at" in message ? message.at : undefined);
    if ("rewind" in message && typeof message.rewind === "number") setRewind(field, player.id, message.rewind);
    if ("lead" in message && typeof message.lead === "number") setLead(field, player.id, message.lead);
    if (message.t === "ping") {
      if (typeof message.at === "number") this.deps.send(conn, { t: "pong", at: message.at });
    } else if (message.t === "touch") {
      if (typeof message.monster === "number") reportTouch(field, player.id, message.monster);
    } else if (message.t === "input") {
      const from = message.attack === true ? aimOf(message.from) : null;
      if (from) claimAim(field, player.id, from);
      steer(field, player.id, { stick: stickOf(message.stick), attack: message.attack === true, walkTo: null }, late > STALE_PRESS_MS);
    }
    else if (message.t === "walk") {
      const to = spotOf(message.to);
      if (to) steer(field, player.id, { walkTo: to, stick: null });
    } else if (message.t === "lock") {
      lockOn(field, player.id, typeof message.monster === "number" ? message.monster : null);
      steer(field, player.id, { walkTo: null });
    } else if (message.t === "auto") setAutoLock(field, player.id, message.on === true);
    else if (message.t === "drink") {
      if (isPotionId(message.potion)) askDrink(field, player.id, message.potion);
    } else if (message.t === "skill") {
      if (isCastSkill(message.skill) && CAST_PHASES.includes(message.phase)) askCast(field, player.id, message.skill, message.phase, spotOf(message.aim), message.steered === true, finite(message.heldMs) ? message.heldMs : undefined, spotOf(message.spot));
    } else if (message.t === "skills" || message.t === "gear") await this.relearn(conn, player);
    else if (message.t === "claim") await this.claimQuest(conn, player, message.quest);
    else if (message.t === "party-ask") this.askParty(conn, player, message.to, message.kind);
    else if (message.t === "party-answer") await this.answerParty(conn, player, message.from, message.accept === true);
    else if (message.t === "party") await this.refreshParty(conn, player);
    else if (message.t === "teleport") {
      // The room decides, not the phone: refused while a snail hurt you in the last TELEPORT_CALM_MS.
      const fighter = field.fighters[player.id];
      const to = typeof message.to === "string" ? message.to : "";
      const low = !!fighter && isPlainsMap(to) && tooLowFor(fighter.level, to);
      const ok = !!fighter && (to === "garden" || (isPlainsMap(to) && !isClosed(to))) && to !== this.map && !isDungeon(to) && !low && mayTeleport(fighter, field.now);
      this.deps.send(conn, { t: "teleport", to, ok, ...(low ? { why: "level" as const } : {}) });
      if (ok) await this.message(conn, JSON.stringify({ t: "leave", fled: false } satisfies ClientMessage));
    } else if (message.t === "leave") {
      if (message.fled === true && !field.fighters[player.id]?.dead) player.pending = { ...player.pending, fled: true };
      const run = field.dungeon;
      const leaver = field.fighters[player.id];
      if (run && message.away === true) run.gone[player.id] = this.deps.now();
      else if (run && leaver) {
        standBeforeLeaving(leaver, maxHp(leaver.level, leaver.job));
        leaveDungeon(run, player.id);
      }
      this.flush(player, true);
      this.drop(conn);
      // The phone travels once its socket closes, and the next map's room reads the profile:
      // close only after this last save has landed, so it reads the HP and potions just saved.
      void this.savingOf(player.id).then(() => this.deps.close(conn, "left"));
    }
  }

  /** How much longer than usual this message took to come, by the phone's clock on it; 0 for a message without one. */
  private lateness(player: Player, at: unknown) {
    if (!finite(at)) return 0;
    const gap = player.heardAt - (at as number);
    player.usual = player.usual === null ? gap : Math.min(gap, player.usual + USUAL_SLIP_MS);
    return gap - player.usual;
  }

  closed(conn: Conn) {
    this.saysUltimates.delete(conn);
    this.saysBosses.delete(conn);
    this.saysMinis.delete(conn);
    this.saysMonsterSet.delete(conn);
    this.saysFlyers.delete(conn);
    this.saysCalmMountains.delete(conn);
    this.saysPrizes.delete(conn);
    this.waiting.delete(conn);
    this.admitting.delete(conn);
    const player = this.players.get(conn);
    if (player) this.flush(player, true);
    this.drop(conn, true);
  }

  private async hello(conn: Conn, token: string, autoLock: boolean, touch: boolean, from: unknown, back: boolean, appVersion?: string, delta = false, saysParty = false, upgradeSet = 0) {
    if (!this.waiting.has(conn)) return;
    this.waiting.delete(conn);
    if (isClosed(this.map) && this.deps.opensClosed !== true) return this.turnAway(conn, "denied");
    this.admitting.add(conn);
    let userId: string | null;
    let joined: Joined | null;
    let full = false;
    try {
      userId = typeof token === "string" ? await this.deps.verify(token) : null;
      if (userId && this.admitting.has(conn)) this.replace(userId);
      if (userId) await this.savingOf(userId);
      full = this.players.size >= ROOM_CAP;
      joined = userId && !full ? await this.joinAfterSaves(conn, userId) : null;
    } catch {
      if (this.admitting.delete(conn)) this.deps.close(conn, "unavailable");
      return;
    }
    if (!this.admitting.delete(conn)) return;
    if (userId && full) return this.turnAway(conn, "full");
    if (!userId || !joined) return this.turnAway(conn, "denied");
    if (this.hasNewerVisit(userId, joined.visit)) return this.deps.close(conn, "replaced");
    this.replace(userId);
    if (this.players.size >= ROOM_CAP) return this.turnAway(conn, "full");
    const now = this.deps.now();
    const dungeon = PLAINS[this.map].dungeon ? joined.dungeon : undefined;
    if (PLAINS[this.map].dungeon && !dungeon) return this.turnAway(conn, "denied");
    if (this.wrongCopy(joined)) return this.deps.close(conn, "unavailable");
    if (dungeon && (dungeon.run.since ?? 0) < (this.field?.dungeon?.since ?? 0)) return this.deps.close(conn, "unavailable");
    if (dungeon && this.field && this.field.dungeon?.id !== dungeon.run.id) this.clearFor(dungeon.run);
    if (!this.field) {
      this.field = newField(this.map, now, this.deps.seed(), dungeon?.run);
      // Leaving and coming back is no quicker than waiting, and no slower: a mini boss keeps its time, and one overdue comes at once.
      if (this.miniDue !== null && this.field.miniAt !== undefined) this.field.miniAt = this.miniDue;
    }
    const left = this.departed.get(userId)?.player;
    this.departed.delete(userId);
    const queued = (left?.unsent ?? []).filter((sent) => sent.batch > savedUpTo(sent, joined));
    const run = this.field.dungeon;
    if (dungeon && run) {
      for (const day of [dungeon.wonOn, ...queued.flatMap(bossDays)]) wonLater(run, userId, day);
      returnToDungeon(run, userId, this.field.monsters, (kind) => dungeonHp(run.dungeon, kind, run.level, run.size));
      if (this.paid?.id === run.id) Object.assign(run, this.paid);
      this.paid = null;
    }
    const potions = queued.reduce((held, sent) => afterDrinking(held, sent.potions ?? {}), potionsOf(joined.potions));
    const skills = learnedOf(joined.skills);
    const job = classFor(appVersion, joined.job);
    const jobSkills = classLearnedOf(joined.jobSkills, joined.jobUpgrades, job, joined.classRanks);
    const stood = this.lost.get(userId);
    this.lost.delete(userId);
    const again = back && stood && now - stood.at < KEEP_LOST_MS && this.partyStillAt(stood) ? stood : null;
    // Through inBounds too, so a kept spot is always on this map's ground (map-layouts.md, "Standing where there is no ground any more").
    const fighter = newFighter(userId, joined, again ? inBounds(again, this.map) : this.arrivalFor(from), now, gearSeen(joined.equipped), potions, skills, job, jobSkills);
    if (again) Object.assign(fighter, { heading: again.heading, shoved: again.shoved });
    if (upgradeSet < RALLY_SET) fighter.paceBefore9 = true;
    const readySaved = combatOf(joined.combat, now).readyAt ?? {};
    const readyAt = laterCooldowns(readySaved, ...queued.map((sent) => runningCooldowns(sent.combat?.readyAt, now)));
    fighter.readyAt = { ...readyAt };
    const ultSaved = combatOf(joined.combat, now).ult ?? 0;
    const ultQueued = queued.map((sent) => sent.combat?.ult ?? (sent.died ? 0 : undefined)).filter((ult): ult is number => ult !== undefined).at(-1);
    if (job) fighter.ult = ultQueued ?? ultSaved;
    const saysBosses = this.saysBosses.get(conn) === true;
    const saysMinis = this.saysMinis.get(conn) === true;
    const monsterSet = this.saysMonsterSet.get(conn) ?? 0;
    fighter.unseen = unseenBy(appVersion, saysBosses, saysMinis, monsterSet);
    const saysFlyers = this.saysFlyers.get(conn) === true;
    if (saysFlyers) delete fighter.flyersBefore;
    else fighter.flyersBefore = true;
    const partyable = saysParty || supports(appVersion, "party");
    fighter.party = partyable ? (joined.party ?? null) : null;
    const hp = hpAfter(joined.hp, queued.filter((sent) => this.hpAsOf.get(sent) === (left?.refills ?? 0)));
    if (hp !== undefined) fighter.hp = Math.max(1, Math.min(fighter.hp, Math.floor(hp)));
    fighter.questWants = questWantsOn(this.map, joined.quests);
    addFighter(this.field, fighter);
    setAutoLock(this.field, userId, autoLock);
    this.field.fighters[userId].reportsTouch = touch;
    const bag = bagCount(joined.spoils, joined.gear);
    const batch = joined.visit === undefined ? Math.max(joined.batch, left?.batch ?? 0) : 0;
    const fresh = { name: joined.name, look: joined.look, ...(joined.member === undefined ? {} : { member: joined.member }), batch, visitFrom: batch + 1, visit: joined.visit, pending: NOTHING_PENDING, lastSaveAt: now, bag, hpSaved: joined.visit !== undefined && queued.some((sent) => sent.hp !== undefined) ? null : fighter.hp, skillsAt: now, quests: joined.quests, killedAt: {}, heardAt: now, ack: null, known: new Map<string, string>(), usual: null, appVersion, upgradeSet, delta: delta ? { fighters: new Map(), monsters: new Map() } : null, partyable, partyPeak: 1, partyAt: now, partyAsk: 0, readySaved };
    const player: Player = left ? Object.assign(left, fresh, { leftAt: undefined }) : { id: userId, unsent: [], unsavedExp: 0, ...fresh };
    this.players.set(conn, player);
    player.ultSaved = ultQueued ?? ultSaved;
    player.ultimates = this.saysUltimates.get(conn) === true;
    player.bosses = saysBosses;
    player.minis = saysMinis;
    player.monsterSet = monsterSet;
    player.flyers = saysFlyers;
    player.calmMountains = this.saysCalmMountains.get(conn) === true;
    player.prizes = this.saysPrizes.get(conn) === true;
    this.saysUltimates.delete(conn);
    this.saysBosses.delete(conn);
    this.saysMinis.delete(conn);
    this.saysMonsterSet.delete(conn);
    this.saysFlyers.delete(conn);
    this.saysCalmMountains.delete(conn);
    this.saysPrizes.delete(conn);
    const reward = this.field.dungeon?.rewards[userId];
    this.deps.send(conn, { t: "welcome", you: userId, now, bag, potions, skills, slots: slotsFor(skills, joined.hud), ...(job ? learnedFields(jobSkills, upgradeSet) : {}), ...(Object.keys(readyAt).length > 0 ? { readyAt: readyKnownBefore(readyAt, upgradeSet) } : {}), ...(reward ? { temple: reward } : {}) });
    this.start();
    this.claimForOldApp(conn, player);
  }

  /**
   * Apps before signpost claims (2.15.x) were paid when the save finished a quest and can't send a claim, so the
   * room claims a ready quest on this map for them. The same doneAt marker stops a second payment.
   */
  private claimForOldApp(conn: Conn, player: Player) {
    if (supports(player.appVersion, "quest-claim") || !player.quests) return;
    for (const id of questsOn(this.map)) if (questReady(id, player.quests[id])) void this.claimQuest(conn, player, id, true);
  }

  private clearFor(run: DungeonStart) {
    for (const [other, player] of [...this.players]) {
      this.flush(player, true);
      this.drop(other);
      this.deps.close(other, "left");
    }
    this.lost.clear();
    this.events = [];
    this.kindsSent = new Map();
    this.field = newField(this.map, this.deps.now(), this.deps.seed(), run);
  }

  private partyStillAt(stood: { x: number; z: number }) {
    const ground = PLAINS[this.map].dungeon;
    const run = this.field?.dungeon;
    return !ground || !run || isWithParty(run, ground, stood);
  }

  private arrivalFor(from: unknown) {
    const ground = PLAINS[this.map].dungeon;
    const run = this.field?.dungeon;
    return ground && run ? inBounds(dungeonArrival(run, ground, this.players.size), this.map) : arrivalSpot(this.map, from);
  }

  private connOf(userId: string) {
    for (const [conn, p] of this.players) if (p.id === userId) return { conn, player: p };
    return null;
  }

  private askRefusal(player: Player, target: { player: Player } | null, kind: PartyAskKind): PartyRefusal | null {
    const field = this.field;
    if (!target || !field || target.player === player) return "gone";
    if (!target.player.partyable) return "unsupported";
    if (this.partyAsks.has(askKey(player.id, target.player.id)) || this.partyAsks.has(askKey(target.player.id, player.id))) return "asked";
    const mine = field.fighters[player.id]?.party ?? null;
    const theirs = field.fighters[target.player.id]?.party ?? null;
    if (mine && theirs && mine.id === theirs.id) return "same";
    const host = kind === "invite" ? mine : theirs;
    const guest = kind === "invite" ? theirs : mine;
    if (guest) return "busy";
    if (host && host.members.length >= PARTY_MAX) return "full";
    return null;
  }

  private askParty(conn: Conn, player: Player, to: unknown, kind: unknown) {
    if (!player.partyable || typeof to !== "string" || !isPartyAskKind(kind)) return;
    const target = this.connOf(to);
    const why = this.askRefusal(player, target, kind);
    if (why || !target) {
      this.deps.send(conn, { t: "party-answered", with: to, ok: false, why: why ?? "gone" });
      return;
    }
    this.partyAsks.set(askKey(player.id, to), { from: player.id, to, kind, at: this.deps.now() });
    this.deps.send(target.conn, { t: "party-asked", from: player.id, name: player.name, kind, ms: PARTY_ASK_MS });
  }

  private async answerParty(conn: Conn, player: Player, from: unknown, accept: boolean) {
    if (typeof from !== "string") return;
    const ask = this.partyAsks.get(askKey(from, player.id));
    if (!ask) {
      this.deps.send(conn, { t: "party-ask-closed", from });
      return;
    }
    this.partyAsks.delete(askKey(from, player.id));
    const asker = this.connOf(from);
    const tell = (why: PartyRefusal) => {
      if (asker) this.deps.send(asker.conn, { t: "party-answered", with: player.id, ok: false, why });
      if (why !== "declined") this.deps.send(conn, { t: "party-answered", with: from, ok: false, why });
    };
    if (!accept) return tell("declined");
    if (!asker) return tell("gone");
    const partyFn = this.deps.party;
    if (!partyFn) return tell("gone");
    const host = ask.kind === "invite" ? from : player.id;
    const guest = ask.kind === "invite" ? player.id : from;
    const answer = await partyFn({ op: "join", host, guest }).catch(() => null);
    if (!answer) return tell("gone");
    if ("refused" in answer) return tell(answer.refused);
    this.partyChanged(answer.party);
    this.deps.send(asker.conn, { t: "party-answered", with: player.id, ok: true });
  }

  private partyChanged(party: PartyView | null) {
    if (!party || !this.field) return;
    for (const id of party.members) {
      const here = this.connOf(id);
      if (!here || !here.player.partyable) continue;
      here.player.partyAsk += 1;
      setParty(this.field, id, party);
      this.deps.send(here.conn, { t: "party", party });
    }
  }

  private async refreshParty(conn: Conn, player: Player) {
    const partyFn = this.deps.party;
    if (!partyFn || !player.partyable) return;
    const now = this.deps.now();
    if (now - player.partyAt < PARTY_GAP_MS) {
      player.partyDue = true;
      return;
    }
    player.partyDue = false;
    player.partyAt = now;
    const asking = ++player.partyAsk;
    const answer = await partyFn({ op: "of", userId: player.id }).catch(() => null);
    if (this.players.get(conn) !== player || !this.field || player.partyAsk !== asking) return;
    if (!answer || "refused" in answer) {
      player.partyDue = true;
      return;
    }
    setParty(this.field, player.id, answer.party);
    this.deps.send(conn, { t: "party", party: answer.party });
  }

  private closeAsksOf(userId: string) {
    for (const [key, ask] of this.partyAsks) {
      if (ask.from !== userId && ask.to !== userId) continue;
      this.partyAsks.delete(key);
      const other = this.connOf(ask.from === userId ? ask.to : ask.from);
      if (!other) continue;
      if (ask.from === userId) this.deps.send(other.conn, { t: "party-ask-closed", from: userId });
      else this.deps.send(other.conn, { t: "party-answered", with: userId, ok: false, why: "gone" });
    }
  }

  private expireAsks(now: number) {
    for (const [key, ask] of this.partyAsks) {
      if (now - ask.at < PARTY_ASK_MS) continue;
      this.partyAsks.delete(key);
      const asker = this.connOf(ask.from);
      const target = this.connOf(ask.to);
      if (asker) this.deps.send(asker.conn, { t: "party-answered", with: ask.to, ok: false, why: "timeout" });
      if (target) this.deps.send(target.conn, { t: "party-ask-closed", from: ask.from });
    }
  }

  /**
   * Turns away a phone with another drawing of this map than the room's: they would disagree on the walls and gates.
   * Before anything is read or saved for whoever it is, so nothing of theirs changes and nobody here sees them. An app
   * behind the room hears it must update ("denied" if it is from before there was such an answer); one ahead of it, in
   * the minutes a release takes to reach the room, is closed and tries again by itself.
   */
  private wrongLayout(conn: Conn, said: unknown) {
    const has = typeof said === "number" && Number.isFinite(said) ? said : 0;
    const round = layoutRound(this.map);
    if (has === round || !this.waiting.delete(conn)) return false;
    if (has > round) this.deps.close(conn, "unavailable");
    else this.turnAway(conn, said === undefined ? "denied" : "outdated");
    return true;
  }

  private turnAway(conn: Conn, why: "full" | "denied" | "outdated") {
    this.deps.send(conn, { t: why });
    this.deps.close(conn, why);
  }

  private hasNewerVisit(userId: string, visit: number | undefined) {
    return visit !== undefined && [...this.players.values()].some((p) => p.id === userId && p.visit !== undefined && p.visit > visit);
  }

  private async rereadQuests(player: Player) {
    player.questsDue = false;
    player.questsAt = this.deps.now();
    const before = { ...this.saveCount(player.id) };
    let joined: Joined | null;
    try {
      joined = await this.deps.join(player.id);
    } catch {
      return;
    }
    const f = this.field?.fighters[player.id];
    if (!joined?.quests || !f) return;
    const after = this.saveCount(player.id);
    if (before.flying > 0 || after.flying > 0 || after.landed !== before.landed) {
      player.questsDue = true;
      return;
    }
    player.quests = joined.quests;
    f.questWants = questWantsOn(this.map, joined.quests);
  }

  private async relearn(conn: Conn, player: Player) {
    const now = this.deps.now();
    if (now - player.skillsAt < SKILLS_GAP_MS) {
      player.skillsDue = true;
      return;
    }
    player.skillsDue = false;
    player.skillsAt = now;
    const before = { ...this.saveCount(player.id) };
    const joined = await this.deps.join(player.id).catch(() => undefined);
    const after = this.saveCount(player.id);
    // A save in flight has left `pending` but isn't in `unsent`: its drinks may or may not be in this read.
    const settled = before.flying === 0 && after.flying === 0 && after.landed === before.landed;
    if (this.players.get(conn) !== player || player.skillsAt !== now || !this.field) return;
    if (joined === undefined) player.skillsDue = true;
    if (!joined) return;
    const skills = learnedOf(joined.skills);
    const job = classFor(player.appVersion, joined.job);
    const jobSkills = classLearnedOf(joined.jobSkills, joined.jobUpgrades, job, joined.classRanks);
    setSkills(this.field, player.id, skills);
    setJob(this.field, player.id, job, jobSkills, joined.equipped === undefined ? undefined : gearSeen(joined.equipped));
    const potions = settled ? this.heldPotions(player, joined) : undefined;
    const fighter = this.field.fighters[player.id];
    if (fighter && potions) fighter.potions = potions;
    if (!settled) player.skillsDue = true;
    this.deps.send(conn, { t: "skills", skills, slots: slotsFor(skills, joined.hud), ...(potions ? { potions } : {}), ...(job ? learnedFields(jobSkills, player.upgradeSet) : {}) });
  }

  /** The saved potions less what this player drank that isn't saved yet: drinks sent in a claim, and the batch being built. */
  private heldPotions(player: Player, joined: Joined): Potions {
    const unsaved = [...player.unsent.filter((sent) => sent.batch > savedUpTo(sent, joined)).map((sent) => sent.potions ?? {}), player.pending.potions];
    return unsaved.reduce((held, drunk) => afterDrinking(held, drunk), potionsOf(joined.potions));
  }

  /** `forOldApp`: the room claims for an app that can't (claimForOldApp), wherever the fighter stands. */
  private async claimQuest(conn: Conn, player: Player, raw: unknown, forOldApp = false) {
    const quest = typeof raw === "string" ? raw : "";
    const field = this.field;
    const fighter = field?.fighters[player.id];
    const claimFn = this.deps.claim;
    const reaches = (f: Fighter | undefined): f is Fighter => f !== undefined && (forOldApp || (!f.dead && atSignpost(this.map, f)));
    if (!isQuestId(quest) || !field || !reaches(fighter) || QUESTS[quest].map !== this.map || !claimFn) {
      this.deps.send(conn, { t: "claimed", quest, ok: false });
      return;
    }
    if (player.pending.kills > 0 || player.unsent.length > 0) this.flush(player);
    // Counted like a save, so a newer visit's admission waits for it (joinAfterSaves) instead of reading the profile mid-claim.
    const count = this.saveCount(player.id);
    count.flying += 1;
    const chain = this.savingOf(player.id).then(async () => {
      try {
        await this.payQuest(conn, player, quest, claimFn, reaches);
      } finally {
        count.flying -= 1;
      }
    });
    this.saving.set(player.id, chain);
    void chain.then(() => {
      if (this.saving.get(player.id) === chain) this.saving.delete(player.id);
    });
    await chain;
  }

  private async payQuest(conn: Conn, player: Player, quest: QuestId, claimFn: NonNullable<RoomDeps<Conn>["claim"]>, reaches: (f: Fighter | undefined) => f is Fighter) {
    if (this.players.get(conn) !== player || !this.field) return;
    const live = this.field.fighters[player.id];
    if (!reaches(live)) {
      this.deps.send(conn, { t: "claimed", quest, ok: false });
      return;
    }
    if (player.quests !== undefined && !questReady(quest, player.quests[quest])) {
      this.deps.send(conn, { t: "claimed", quest, ok: false });
      return;
    }
    const claimed = await claimFn(player.id, this.map, quest).catch(() => null);
    if (claimed) this.saveCount(player.id).landed += 1;
    if (claimed?.levelled) player.refills = (player.refills ?? 0) + 1;
    if (this.players.get(conn) !== player || !this.field) return;
    if (!claimed) {
      this.deps.send(conn, { t: "claimed", quest, ok: false });
      return;
    }
    if (claimed.quests) player.quests = claimed.quests;
    else if (player.quests?.[quest]) player.quests = { ...player.quests, [quest]: { ...player.quests[quest], doneAt: this.deps.now() } };
    const f = this.field.fighters[player.id];
    if (f) f.questWants = questWantsOn(this.map, player.quests);
    if (f && !f.dead) {
      const expected = gainExp({ level: claimed.level, exp: claimed.exp }, player.unsavedExp + player.pending.exp);
      if (expected.level > f.level) {
        // Unsaved EXP can level the fighter when Convex didn't: HP queued before this refill is stale too.
        if (!claimed.levelled) player.refills = (player.refills ?? 0) + 1;
        f.hp = maxHp(expected.level, f.job);
        player.hpSaved = f.hp;
        this.events.push({ kind: "level", fighter: f.id, level: expected.level });
      }
      f.level = expected.level;
      f.exp = expected.exp;
    }
    this.deps.send(conn, { t: "claimed", quest, ok: true, coins: claimed.coins, exp: claimed.expGained, level: claimed.level });
  }

  private replace(userId: string) {
    for (const [other, player] of this.players) {
      if (player.id !== userId) continue;
      this.flush(player, true);
      this.drop(other, true);
      this.deps.close(other, "replaced");
    }
  }

  /** `lost`: the socket went without the phone asking to leave, so the room keeps the fighter's place for a rejoin. */
  private drop(conn: Conn, lost = false) {
    const player = this.players.get(conn);
    this.players.delete(conn);
    const fighter = player ? this.field?.fighters[player.id] : undefined;
    if (player && lost && fighter && !fighter.dead) this.lost.set(player.id, { x: fighter.x, z: fighter.z, heading: fighter.heading, shoved: fighter.shoved, at: this.deps.now() });
    else if (player) this.lost.delete(player.id);
    if (player && lost && this.field?.dungeon) this.field.dungeon.gone[player.id] = this.deps.now();
    if (player && this.field) removeFighter(this.field, player.id);
    if (this.players.size === 0) this.emptyAt = this.deps.now();
    if (player) this.closeAsksOf(player.id);
    if (player && player.unsent.length > 0) this.depart(player);
    this.haltIfIdle();
  }

  private start() {
    if (this.timer !== null) return;
    this.timer = this.deps.every(STEP_MS, () => this.tick());
  }

  get waitingSaves() {
    return this.departed.size;
  }

  private depart(player: Player) {
    if ([...this.players.values()].includes(player)) return;
    player.leftAt ??= this.deps.now();
    if (this.deps.now() - player.leftAt >= KEEP_DEPARTED_MS) return;
    if (this.departed.get(player.id)?.player !== player) this.departed.set(player.id, { player, leftAt: player.leftAt });
    this.start();
  }

  private haltIfIdle() {
    if (this.players.size > 0 || this.departed.size > 0 || this.lost.size > 0) return;
    const run = this.field?.dungeon;
    const unfinished = run !== undefined && run !== null && Object.keys({ ...run.gone, ...run.left }).length > 0;
    if (unfinished && this.deps.now() - this.emptyAt < KEEP_RUN_MS) return;
    this.halt();
  }

  private halt() {
    if (this.timer !== null) this.deps.stop(this.timer);
    this.timer = null;
    // A portal halts twice, on the leave and on its socket closing: the second has no field to read.
    if (this.field) this.miniDue = this.field.miniAt ?? null;
    const run = this.field?.dungeon;
    if (run && run.wonAt !== null) this.paid = paidIn(run);
    this.field = null;
    this.events = [];
    this.steps = 0;
    this.kindsSent = new Map();
  }

  tick() {
    const now = this.deps.now();
    for (const { player, leftAt } of this.departed.values()) {
      if (now - leftAt >= KEEP_DEPARTED_MS) this.departed.delete(player.id);
      else if (now - player.lastSaveAt >= RESEND_MS) this.flush(player);
    }
    for (const [conn, player] of [...this.players]) {
      if (now - player.heardAt < SILENT_MS) continue;
      // The same final save as a socket closing, so HP lost before the silence is kept.
      this.flush(player, true);
      this.drop(conn, true);
      this.deps.close(conn, "silent");
    }
    for (const [id, stood] of this.lost) if (now - stood.at >= KEEP_LOST_MS) this.lost.delete(id);
    this.haltIfIdle();
    const field = this.field;
    if (!field) return;
    for (const player of this.players.values()) setAway(field, player.id, now - player.heardAt >= AWAY_MS);
    this.expireAsks(now);
    const events = advance(field, now);
    for (const line of field.refused.splice(0)) this.deps.log?.(line);
    this.events.push(...events);
    for (const [conn, player] of this.players) {
      if (player.skillsDue && now - player.skillsAt >= SKILLS_GAP_MS) void this.relearn(conn, player);
      const f = field.fighters[player.id];
      const atSign = f !== undefined && atSignpost(this.map, f);
      if (player.atSignpost && !atSign) player.questsDue = true;
      player.atSignpost = atSign;
      if (player.questsDue && now - (player.questsAt ?? -Infinity) >= QUESTS_GAP_MS) void this.rereadQuests(player);
      if (player.partyDue && now - player.partyAt >= PARTY_GAP_MS) void this.refreshParty(conn, player);
      player.partyPeak = Math.max(player.partyPeak, 1 + matesIn(field, player.id).length);
      for (const [n, part] of splitAfterDeath(events, player.id).entries()) {
        if (n > 0) this.flush(player);
        player.pending = pendingAfter(player.pending, part, player.id);
        player.killedAt = killTimesAfter(player.killedAt, part, player.id, now);
      }
      if (saveDue(player.pending, player.lastSaveAt, now) || (player.unsent.length > 0 && now - player.lastSaveAt >= RESEND_MS)) this.flush(player);
    }
    this.steps += 1;
    if (this.steps % BROADCAST_EVERY !== 0 && this.events.length === 0) return;
    const fighters = this.seenFighters(field);
    const monsters = field.monsters.map(seenMonster);
    const monsterKinds = new Map<number, MonsterKind>(this.kindsSent);
    const kindsNow = new Map<number, MonsterKind>();
    for (const m of field.monsters) kindsNow.set(m.id, m.kind);
    this.kindsSent = kindsNow;
    for (const [id, kind] of kindsNow) monsterKinds.set(id, kind);
    for (const e of this.events) if (e.kind === "kill") monsterKinds.set(e.monster, e.monsterKind);
    const texts: FieldTexts = new WeakMap();
    const lit = litCrystals(field);
    const trains = trainsSeen(field);
    const levers = leversSeen(field);
    const dungeon = dungeonSeen(field);
    for (const [conn, to] of this.players) {
      const sent = fighters.map(({ fighter, profile, key }): SentFighter => {
        if (to.known.get(fighter.id) === key) return fighter;
        to.known.set(fighter.id, key);
        return { ...fighter, ...profile };
      });
      // The position sent is at field.now; the phone's own walk at the same
      // point is its clock on the last move plus the time since the room heard it.
      const ack = to.ack ? Math.round(to.ack.at + field.now - to.ack.heard) : undefined;
      const whole: StateMessage = { t: "state", now: field.now, fighters: sent, monsters, events: this.events, ...(ack === undefined ? {} : { ack }), ...(lit ? { lit } : {}), ...(trains ? { trains } : {}), ...(levers ? { levers } : {}), ...(dungeon ? { dungeon } : {}) };
      const state = filterStateFor(to.appVersion, to.ultimates ? whole : withoutUltimates(whole), monsterKinds, (version, capability) => canDraw(to, version, capability), to.upgradeSet, to.id);
      this.deps.send(conn, to.delta ? { ...state, d: 1, fighters: deltaOf(to.delta.fighters, state.fighters, PROFILE_KEYS, texts), monsters: deltaOf(to.delta.monsters, state.monsters, NO_KEYS, texts) } : state);
    }
    this.events = [];
  }

  private seenFighters(field: Field) {
    const seen: { fighter: SentFighter; profile: Profile; key: string }[] = [];
    for (const player of this.players.values()) {
      const f = field.fighters[player.id];
      if (!f) continue;
      const fighter: SentFighter = {
        id: f.id,
        ...spot2(f),
        heading: round2(f.heading),
        walking: f.walking,
        level: f.level,
        exp: f.exp,
        hp: f.hp,
        swingAt: f.swingAt,
        guardUntil: f.guardUntil,
        lockedOn: f.lockedOn,
        portalSince: f.portalSince,
        dead: f.dead,
        ...(f.reviveSince === undefined ? {} : { reviveSince: f.reviveSince }),
        cast: f.cast ? { skill: f.cast.skill, at: f.cast.at, heading: f.cast.heading, ...(f.cast.moveMs === undefined ? {} : { moveMs: f.cast.moveMs }) } : null,
        charging: f.charging,
        ...(f.charging !== null && f.charged !== null && f.charged !== "pierce" ? { charged: f.charged } : {}),
        ...(f.charging !== null && f.charged !== null && isJobSkillId(f.charged) ? { chargedRank: oldRankOf(Math.max(1, jobSkillLevel(f.jobSkills ?? [], f.charged))) } : {}),
        ...(f.wall && f.wall.until > field.now ? { wallUntil: f.wall.until, ...(f.wall.steady ? { steady: true as const } : {}), ...(f.wall.thorns !== undefined ? { thorny: true as const } : {}) } : {}),
        ...(f.steadyUntil !== undefined && field.now < f.steadyUntil ? { steadyUntil: f.steadyUntil } : {}),
        ...(f.away ? { away: true as const } : {}),
        ...(f.shield && shieldLeft(f, field.now) > 0 ? { shieldUntil: f.shield.until } : {}),
        ...(f.ward && field.now < f.ward.until ? { wardUntil: f.ward.until } : {}),
        ...(f.primed && field.now < f.primed.until ? { primedUntil: f.primed.until, ...(f.primed.left !== undefined && f.primed.left > 1 ? { primedStabs: f.primed.left } : {}) } : {}),
        ...(f.chilledUntil !== undefined && field.now < f.chilledUntil ? { chilledUntil: f.chilledUntil } : {}),
        ...(f.sureSwing && field.now < f.sureSwing.until ? { sureUntil: f.sureSwing.until, sureOn: f.sureSwing.monster } : {}),
        ...(f.rally && field.now < f.rally.until ? { rallyUntil: f.rally.until, rally: f.rally.more } : {}),
        ...(f.hawk && field.now < f.hawk.until ? { hawk: { skill: f.hawk.skill, until: f.hawk.until, on: f.hawk.on } } : {}),
        ...(f.shadows && field.now < f.shadows.until ? { shadows: { skill: f.shadows.skill, at: f.shadows.at, until: f.shadows.until } } : {}),
        ...(f.dimmedUntil !== undefined && field.now < f.dimmedUntil ? { dimmedUntil: f.dimmedUntil } : {}),
        ...(f.job ? { ult: meterFull(f.ult) ? 1 : Math.floor(f.ult * 100) / 100 } : {}),
        ...(f.ultimate && f.ultimate.until > field.now ? { ultimate: { skill: f.ultimate.skill, at: f.ultimate.at, until: Math.round(f.ultimate.until) } } : {}),
      };
      const partyable = player.partyable;
      const profile: Profile = { name: player.name, look: player.look, gear: f.gear, ...(f.job ? { job: f.job } : {}), ...(partyable ? { partyable: true as const } : {}), ...(partyable && f.party ? { party: f.party.id } : {}), ...(player.member === undefined ? {} : { member: player.member }) };
      seen.push({ fighter, profile, key: JSON.stringify(profile) });
    }
    return seen;
  }

  private flush(player: Player, leaving = false) {
    const claim = player.pending;
    const fighter = this.field?.fighters[player.id];
    const hp = fighter && !fighter.dead ? fighter.hp : undefined;
    const hpMoved = leaving && hp !== undefined && hp !== player.hpSaved;
    const running = leaving && fighter ? runningCooldowns(fighter.readyAt, this.deps.now()) : null;
    const cooling = running !== null && cooldownsMoved(running, player.readySaved) ? running : null;
    const meter = leaving && fighter?.job ? keptMeter(fighter.ult) : undefined;
    const metered = meter !== undefined && meter !== (player.ultSaved ?? 0) ? meter : undefined;
    const fresh = claim.kills > 0 || claim.died || claim.levelled || claim.fled || potionsDrunk(claim) > 0 || hpMoved || cooling !== null || metered !== undefined;
    if (!fresh && player.unsent.length === 0) return;
    player.lastSaveAt = this.deps.now();
    const resend = player.unsent;
    player.unsent = [];
    for (const sent of resend) this.send(player, sent);
    if (!fresh) return;
    const killedAt = player.killedAt;
    player.pending = NOTHING_PENDING;
    player.killedAt = {};
    player.batch += 1;
    const party = player.partyPeak;
    player.partyPeak = 1 + (this.field ? matesIn(this.field, player.id).length : 0);
    const run = Object.entries(claim.killsBy).some(([kind, n]) => isLastBoss(kind as MonsterKind) && (n ?? 0) > 0) ? this.field?.dungeon?.id : undefined;
    const unseenHere = [...new Set(PLAINS[this.map].monsters)].filter((kind) => this.field?.fighters[player.id]?.unseen?.includes(kind));
    const sent: Claim = {
      ...(player.visit === undefined ? {} : { visit: player.visit }),
      batch: player.batch,
      exp: claim.exp,
      kills: claim.kills,
      ...(claim.kills > 0 ? { killsBy: claim.killsBy, killedAt } : {}),
      ...(claim.kills > 0 ? { unseen: unseenHere } : {}),
      spoils: claim.spoils,
      ...(run === undefined ? {} : { run }),
      died: claim.died,
      fled: claim.fled,
      ...(Object.keys(claim.gear).length > 0 ? { gear: claim.gear } : {}),
      ...(potionsDrunk(claim) > 0 ? { potions: claim.potions } : {}),
      ...(hp === undefined || claim.died ? {} : { hp }),
      ...(party > 1 ? { party } : {}),
      ...(cooling || metered !== undefined ? { combat: { ...(cooling ? { readyAt: cooling } : {}), ...(metered === undefined ? {} : { ult: metered }) } } : {}),
    };
    if (cooling) player.readySaved = cooling;
    if (metered !== undefined) player.ultSaved = metered;
    else if (claim.died) player.ultSaved = 0;
    if (hp !== undefined && !claim.died) player.hpSaved = hp;
    this.hpAsOf.set(sent, player.refills ?? 0);
    player.unsavedExp += sent.exp;
    this.send(player, sent);
  }

  private withCurrentHp(player: Player, sent: Claim): Claim {
    const asOf = this.hpAsOf.get(sent);
    if (sent.hp === undefined || asOf === undefined || asOf === (player.refills ?? 0)) return sent;
    const fighter = this.field?.fighters[player.id];
    const { hp: _stale, ...rest } = sent;
    return fighter && !fighter.dead ? { ...rest, hp: fighter.hp } : rest;
  }

  private saveCount(userId: string) {
    const count = this.saves.get(userId) ?? { flying: 0, landed: 0 };
    this.saves.set(userId, count);
    return count;
  }

  private wrongCopy(joined: Joined) {
    const copy = PLAINS[this.map].dungeon ? joined.dungeon?.run.copy : undefined;
    return copy !== undefined && this.deps.copy !== undefined && copy !== this.deps.copy;
  }

  private async joinAfterSaves(conn: Conn, userId: string) {
    if (PLAINS[this.map].dungeon) {
      const asked = await this.deps.join(userId);
      if (!asked || this.wrongCopy(asked)) return asked;
    }
    let visit: number | undefined;
    for (;;) {
      await this.savingOf(userId);
      if (!this.admitting.has(conn)) return null;
      const landed = this.saveCount(userId).landed;
      const joined = visit === undefined ? await (this.deps.admit ?? this.deps.join)(userId) : await this.deps.join(userId);
      const after = this.saveCount(userId);
      if (!joined || (after.flying === 0 && after.landed === landed)) return joined && visit !== undefined ? { ...joined, visit } : joined;
      visit = joined.visit;
    }
  }

  private send(player: Player, sent: Claim) {
    const count = this.saveCount(player.id);
    count.flying += 1;
    const chain = this.savingOf(player.id)
      .then(() => (player.unsent.length > 0 ? null : this.persist(player.id, this.withCurrentHp(player, sent))))
      .then((saved) => {
        count.flying -= 1;
        if (saved && saved !== "rejected") count.landed += 1;
        if (!saved) {
          player.unsent = [...player.unsent, sent];
          this.depart(player);
          return;
        }
        player.unsavedExp -= sent.exp;
        const parked = this.departed.get(player.id);
        if (parked?.player === player && player.unsent.length === 0) {
          this.departed.delete(player.id);
          this.haltIfIdle();
        }
        const conn = [...this.players].find(([, p]) => p === player)?.[0];
        const thisVisit = inVisit(player, sent);
        if (saved === "rejected") {
          const f = this.field?.fighters[player.id];
          if (conn !== undefined && f) this.deps.send(conn, { t: "saved", level: f.level, exp: f.exp, bag: player.bag, ...batchOf(sent, thisVisit) });
          return;
        }
        player.bag = bagCount(saved.spoils, saved.gear);
        if (this.field?.dungeon) wonLater(this.field.dungeon, player.id, saved.wonOn);
        if (saved.quests) player.quests = saved.quests;
        const f = this.field?.fighters[player.id];
        if (f && saved.quests) f.questWants = questWantsOn(this.map, saved.quests);
        if (f && !f.dead) {
          const expected = gainExp(saved, player.unsavedExp + player.pending.exp);
          if (expected.level > f.level) {
            f.hp = maxHp(expected.level, f.job);
            this.events.push({ kind: "level", fighter: f.id, level: expected.level });
          }
          f.level = expected.level;
          f.exp = expected.exp;
        }
        if (conn === undefined) return;
        this.deps.send(conn, { t: "saved", level: saved.level, exp: saved.exp, bag: player.bag, ...batchOf(sent, thisVisit) });
        if (saved.replaced && thisVisit) this.supersede(conn, player);
        else if (saved.quests) this.claimForOldApp(conn, player);
      });
    this.saving.set(player.id, chain);
    void chain.then(() => {
      if (this.saving.get(player.id) === chain) this.saving.delete(player.id);
    });
  }

  private supersede(conn: Conn, player: Player) {
    this.flush(player, true);
    this.drop(conn);
    this.deps.close(conn, "replaced");
  }

  private async persist(userId: string, claim: Claim): Promise<Saved | "rejected" | null> {
    for (let attempt = 1; attempt <= SAVE_TRIES; attempt += 1) {
      const saved = await this.deps.save(userId, this.map, claim).catch(() => null);
      if (saved) return saved;
      if (attempt < SAVE_TRIES) await this.deps.wait?.(SAVE_RETRY_MS * attempt);
    }
    return null;
  }
}

/** Whether a phone can draw something: upgrades and the newer bosses by what it said in its hello, the rest by its version. */
const canDraw = (to: Pick<Player, "upgradeSet" | "bosses" | "minis" | "flyers" | "calmMountains" | "prizes" | "monsterSet">, version: string | undefined, capability: PlainsCapability) =>
  isMonsterKind(capability) && monsterSetOf(capability) > (to.monsterSet ?? 0) ? false : capability === "upgrades" ? to.upgradeSet > 0 : capability === "flyers" ? to.flyers === true : capability === "calm-mountains" ? to.calmMountains === true : capability === "dungeon-prizes" ? to.prizes === true : isMonsterKind(capability) && SAID_BOSSES.includes(capability) ? to.bosses === true : isMonsterKind(capability) && isMiniKind(capability) ? to.minis === true : supports(version, capability);

const moveSeen = (move: Move): Move => ({
  kind: move.kind,
  at: move.at,
  from: spot2(move.from),
  to: spot2(move.to),
  ...(move.step === undefined ? {} : { step: move.step }),
  // Without it a phone draws the bird's dive from before 19 Dec, whose mark goes before the hit (CodeRabbit on #1055).
  ...(move.flyers ? { flyers: true as const } : {}),
  ...(move.shots === undefined ? {} : { shots: move.shots.map((shot) => ({ at: shot.at, to: spot2(shot.to), ...(shot.from === undefined ? {} : { from: spot2(shot.from) }) })) }),
});

export const seenMonster = (m: Monster): SeenMonster => ({ id: m.id, kind: m.kind, x: round2(m.x), z: round2(m.z), heading: round2(m.heading), moving: m.moving, hp: m.hp, top: topHp(m.kind, m.top), ...(m.level === undefined ? {} : { level: m.level }), ...(m.sealed ? { sealed: true as const } : {}), hitAt: m.hitAt, bornAt: m.bornAt, ...(m.stompAt !== undefined && m.stompAt !== null ? { stompAt: m.stompAt, ...(m.stompAgain ? { stompAgain: true } : {}) } : {}), ...(m.move ? { move: moveSeen(m.move) } : {}), ...(m.aloftSince !== undefined && m.aloftSince !== null ? { aloftSince: m.aloftSince } : {}), ...(m.drained !== undefined ? { drained: m.drained } : {}), ...(m.lowUntil !== undefined ? { lowUntil: m.lowUntil } : {}), ...(m.pinnedUntil !== undefined ? { pinnedUntil: m.pinnedUntil, ...(m.pinnedAt !== undefined ? { pinnedAt: m.pinnedAt } : {}) } : {}), ...(m.dazedUntil !== undefined ? { dazedUntil: m.dazedUntil } : {}), ...(m.nailed !== undefined ? { nailedUntil: m.nailed.until } : {}), ...(m.spotted !== undefined || m.exposed !== undefined ? { spottedUntil: Math.max(m.spotted?.until ?? 0, m.exposed?.until ?? 0) } : {}), ...(m.hushedUntil !== undefined ? { hushedUntil: m.hushedUntil } : {}), ...(m.barb !== undefined ? { barbedUntil: m.barb.until } : {}), ...(m.asleep ? { asleep: true } : {}), ...(m.blinkAt !== undefined ? { blinkAt: m.blinkAt } : {}), ...(m.post !== undefined ? { post: m.post } : {}) });

const splitAfterDeath = (events: readonly FieldEvent[], me: string): (readonly FieldEvent[])[] => {
  const after = events.findIndex((e) => e.kind === "died" && e.fighter === me) + 1;
  return after > 0 && after < events.length ? [events.slice(0, after), events.slice(after)] : [events];
};

type StateMessage = Extract<ServerMessage, { t: "state"; monsters: SeenMonster[] }>;

/**
 * A hit's or a train's `left` (the HP it left), as `hpKnownBefore` sends an older app the monster's HP. A monster whose
 * kind the room no longer knows (gone from the field since the last broadcast, with no kill) is sent no `left` on a hit, never
 * one in the wrong scale: `left` is optional, and the phone then keeps the HP it was last sent (Fable on #1016).
 */
const leftKnownBefore = (event: FieldEvent, monsterKinds: ReadonlyMap<number, MonsterKind>): FieldEvent => {
  if ((event.kind !== "hit" && event.kind !== "run-over") || event.left === undefined) return event;
  const kind = monsterKinds.get(event.monster);
  if (kind !== undefined) return { ...event, left: hpKnownBefore(kind, event.left) };
  if (event.kind === "run-over") return event; // A train runs over monsters on the field, whose kinds the room knows.
  const { left: _unscaled, ...rest } = event;
  return rest;
};

/** An attack in The Mountains for a phone from before they grew longer: begun later, so its mark goes as the hit lands. */
const begunLater = (m: SeenMonster): SeenMonster => {
  const by = laterForOlder(m.kind);
  if (by === 0) return m;
  return { ...m, ...(m.move ? { move: { ...m.move, at: m.move.at + by } } : {}), ...(typeof m.stompAt === "number" ? { stompAt: m.stompAt + by } : {}) };
};
const withoutMove = ({ move: _move, ...m }: SeenMonster): SeenMonster => m;
/** A landing an older phone has no move for: the hawk's strafe, the vulture's bones, the bat's later bites. */
const newFlierLanding = (kind: MonsterKind, event: Extract<FieldEvent, { kind: "landed" }>) =>
  flightOf(kind) !== undefined && (event.move !== "dive" || event.radius !== flightOf(kind)?.radius || (event.step ?? 0) > 0);

export const filterStateFor = (
  version: string | undefined,
  state: StateMessage,
  monsterKinds: ReadonlyMap<number, MonsterKind>,
  can: (version: string | undefined, capability: PlainsCapability) => boolean = supports,
  /** The latest round of upgrades the phone can draw, when it knows upgrades at all (`can`). */
  upgradeSet: number = UPGRADE_SET,
  /** Whose phone it is, for what only they are told. */
  me?: string,
): StateMessage => {
  const hidden = new Set<number>();
  for (const [id, kind] of monsterKinds) if (!can(version, kind)) hidden.add(id);
  for (const m of state.monsters) if (!can(version, m.kind)) hidden.add(m.id);
  const shown = hidden.size === 0 ? state.monsters : state.monsters.filter((m) => can(version, m.kind));
  const unseenSpoils = new Set(SET_KINDS.filter((kind) => !can(version, kind)).map((kind) => MONSTERS[kind].spoil.id));
  // An app from before `top` draws HP bars against its own older table: it is sent HP as a share of that (hpKnownBefore).
  const topped = can(version, "top-hp");
  const hpShown = topped ? shown : shown.map((m) => ({ ...m, hp: hpKnownBefore(m.kind, m.hp), top: MONSTERS_BEFORE[m.kind].hp }));
  // A phone from before 19 Dec draws a flier's old dive and nothing else: it is sent the rest as no move at all, so it
  // draws the bird in the air where the room has it, and isn't hurt by what it can't see (`newFlierMove`).
  const flyers = can(version, "flyers");
  const timed = can(version, "calm-mountains") ? hpShown : hpShown.map(begunLater);
  const monsters = flyers ? timed : timed.map((m) => (m.move && newFlierMove(m.kind, m.move) ? withoutMove(m) : m));
  const classes = can(version, "class-skills");
  const set = can(version, "upgrades") ? upgradeSet : 0;
  const events: FieldEvent[] = [];
  for (const raw of state.events) {
    // First what this round of upgrades doesn't know, then what a phone from before classes doesn't: a fourth skill's
    // hit loses its skill there, and with it what says it is one, so its burst would go to a phone before classes
    // (CodeRabbit on #1025).
    const sentEvent = set >= UPGRADE_SET ? raw : eventKnownBefore(raw, set);
    if (sentEvent === null) continue;
    const skilled = classes ? sentEvent : withoutClassSkills(sentEvent);
    if (skilled === null) continue;
    const event = topped ? skilled : leftKnownBefore(skilled, monsterKinds);
    if (event.kind === "kill" || event.kind === "boss") {
      if (!can(version, event.monsterKind)) {
        // A party mate's mini boss, which this phone doesn't know, still pays its player: it is told of an ordinary one
        // beaten there, so its EXP bar and quests keep up with the room (Fable on #1069).
        if (event.kind === "kill" && isMiniKind(event.monsterKind) && me !== undefined && event.exp[me] !== undefined) events.push({ ...event, monsterKind: plainKind(event.monsterKind) });
        continue;
      }
    } else if (event.kind === "hit" || event.kind === "run-over") {
      if (hidden.has(event.monster)) continue;
    } else if (event.kind === "stomp" || event.kind === "landed") {
      const kind = monsterKinds.get(event.monster);
      if (kind === undefined || !can(version, kind)) continue;
      if (event.kind === "landed" && !flyers && newFlierLanding(kind, event)) continue;
    } else if (event.kind === "spoil" && unseenSpoils.has(event.item)) {
      continue;
    } else if (event.kind === "cast" && event.target !== undefined && event.target !== null && hidden.has(event.target)) {
      events.push({ ...event, target: null });
      continue;
    }
    events.push(event);
  }
  const unlocked = hidden.size === 0
    ? state.fighters
    : state.fighters.map((f) => (f.lockedOn !== null && hidden.has(f.lockedOn) ? { ...f, lockedOn: null } : f));
  const skilled = classes ? unlocked : unlocked.map(fighterWithoutClassSkills);
  const armed = can(version, "class-weapons") ? skilled : skilled.map(withoutClassWeapon);
  const dressed = can(version, "dungeon-prizes") ? armed : armed.map(withoutPrizes);
  const chatting = can(version, "chat") ? dressed : dressed.map(withoutMember);
  if (set >= UPGRADE_SET) return { ...state, fighters: chatting, monsters, events };
  return { ...state, fighters: chatting.map((f) => fighterKnownBefore(f, set)), monsters, events };
};

const monsterSetSaid = (said: unknown) => (typeof said === "number" && Number.isFinite(said) ? Math.max(0, Math.floor(said)) : 0);
const upgradeSetOf = (said: unknown) => (typeof said === "number" && Number.isFinite(said) ? Math.max(1, Math.floor(said)) : 1);

/** What a learned list is sent as: the class skills every app knows, and beside them the upgrades this phone can draw (`set`: its round, 0 for none). */
/**
 * What a class learned, for a phone that can draw upgrades up to round `set`: `classRanks` in ranks 1 to 5, and
 * `jobSkills` and `jobUpgrades`, its copy in old ranks (1 to 10) that apps from before ranks went to 5 read.
 */
const learnedFields = (learned: LearnedJobSkills, set: number): { jobSkills: LearnedJobSkills; jobUpgrades?: LearnedJobSkills; classRanks: LearnedJobSkills } => {
  const drawn = learned.filter((entry) => isMasteryId(entry.id) ? set >= MASTERY_SET : isCastSkill(entry.id) && knownBefore(entry.id, set) === entry.id && !unknownTo(entry.id, set));
  const { jobSkills, jobUpgrades } = oldUnits(drawn);
  return { jobSkills, ...(jobUpgrades.length > 0 ? { jobUpgrades } : {}), classRanks: drawn };
};

/**
 * An event for a phone that can't draw the upgrade in it (`set`: the latest round it can): the upgrade goes by the
 * skill it comes from, which that phone can draw. A wormhole's drag is told as a push from the monster's far side,
 * which the first build with upgrades plays (`pushedFrom`).
 */
/** The round that brought the `burn` flag on a hit (the Mage's layer 3, 18 Dec 2026): a phone before it plays a hit's knockback whatever. */
const BURN_SET = jobSkillRow("pyroblast").set ?? 6;
/** The round that brought Rallying Cry's lift (the Warrior's layer 3): a phone before it doesn't walk its player faster. */
const RALLY_SET = jobSkillRow("rallyingcry").set ?? 9;

const eventKnownBefore = (event: FieldEvent, set: number): FieldEvent | null => {
  // A fourth class skill this phone doesn't know: nothing of its casts, and its hits as plain hits.
  if ((event.kind === "cast" || event.kind === "fizzle" || event.kind === "shot") && unknownTo(event.skill, set)) return null;
  if (event.kind === "hit" && unknownTo(event.skill, set)) {
    // Without `from` too: a phone draws a Mage's hit with a `from` and no skill as Twin Claw's claw flying.
    const { skill: _skill, burst: _burst, burstFrom: _burstFrom, from: _from, ...plain } = event;
    return plain;
  }
  // A burn's tick or a torn barb pushes nothing. A phone from before the `burn` flag predicts a knockback for any hit of
  // its own that names a skill, so it is told one as a plain hit: a number, no push (Fable on #1020).
  if (event.kind === "hit" && event.burn && set < BURN_SET) {
    const { skill: _skill, burn: _burn, torn: _torn, ...plain } = event;
    return plain;
  }
  if (event.kind !== "hit" && event.kind !== "cast" && event.kind !== "fizzle" && event.kind !== "shot") return event;
  if (event.skill === undefined || knownBefore(event.skill, set) === event.skill) return event;
  const known = { ...event, skill: knownBefore(event.skill, set) };
  if (known.kind === "cast") {
    // A Storm Wall's size is its length; told as a storm or a rain, that phone draws a circle of that radius: half of
    // it covers the wall. A Starfall told as a Falling Star lands that phone's one star with the first of the three,
    // where the first lands: its first mark, nearest the Archer, not the spot aimed at (CodeRabbit on #1017).
    if (event.skill === "stormwall" && known.size !== undefined) return { ...known, size: known.size / 2 };
    if (event.skill === "starfall" && known.skill === "fallingstar") {
      const first = known.spot ? starfallMarks(known.spot, known.heading, starfall(1).stars)[0] : undefined;
      return { ...known, lasts: starfall(1).landsMs, ...(first ? { spot: first } : {}) };
    }
    return known;
  }
  // A Singularity told as a Warp keeps its drag: that phone plays a wormhole's.
  if (known.kind !== "hit" || known.pull === undefined || isWormholeSkill(known.skill)) return known;
  const { pull, ...hit } = known;
  return { ...hit, pushedFrom: { x: 2 * hit.x - pull.x, z: 2 * hit.z - pull.z } };
};

const fighterKnownBefore = (f: SentFighter, set: number): SentFighter => {
  if ((f.cast !== undefined && f.cast !== null && unknownTo(f.cast.skill, set)) || unknownTo(f.charged, set) || (f.hawk !== undefined && unknownTo(f.hawk.skill, set)) || (f.shadows !== undefined && unknownTo(f.shadows.skill, set)) || (f.steadyUntil !== undefined && unknownTo("laststand", set)) || (f.away !== undefined && unknownTo("guardianleap", set))) {
    const plain: SentFighter = { ...f };
    // Last Stand's steadiness: a phone from before it would knock its Warrior back where the room doesn't, and be put right.
    if (unknownTo("laststand", set)) delete plain.steadyUntil;
    // Who is away is told for Guardian Leap's pick alone: a phone from before it has no use for it.
    if (unknownTo("guardianleap", set)) delete plain.away;
    if (f.hawk !== undefined && unknownTo(f.hawk.skill, set)) delete plain.hawk;
    if (f.shadows !== undefined && unknownTo(f.shadows.skill, set)) delete plain.shadows;
    if (unknownTo(f.cast?.skill, set)) plain.cast = null;
    if (unknownTo(f.charged, set)) {
      delete plain.charged;
      delete plain.chargedRank;
      plain.charging = null;
    }
    return fighterKnownBefore(plain, set);
  }
  const cast = f.cast !== undefined && f.cast !== null && knownBefore(f.cast.skill, set) !== f.cast.skill ? { ...f.cast, skill: knownBefore(f.cast.skill, set) } : f.cast;
  const charged = f.charged !== undefined && knownBefore(f.charged, set) !== f.charged ? knownBefore(f.charged, set) : f.charged;
  if (cast === f.cast && charged === f.charged) return f;
  return { ...f, ...(cast === undefined ? {} : { cast }), ...(charged === undefined ? {} : { charged }) };
};

/** Running cooldowns for a phone that can't draw every upgrade: one it can't goes on the skill it comes from. */
const readyKnownBefore = (readyAt: ReadyAt, set: number): ReadyAt => {
  const known: ReadyAt = {};
  for (const [skill, at] of Object.entries(readyAt)) if (isCastSkill(skill) && at !== undefined && !unknownTo(skill, set)) known[knownBefore(skill, set)] = Math.max(known[knownBefore(skill, set)] ?? 0, at);
  return known;
};

const withoutMember = (f: SentFighter): SentFighter => {
  if (f.member === undefined) return f;
  const plain: SentFighter = { ...f };
  delete plain.member;
  return plain;
};

const isClassWeapon = (id: Equipped["sword"]) => {
  const spec: GearSpec = GEAR[id];
  return spec.job !== undefined;
};

const withoutClassWeapon = (f: SentFighter): SentFighter => (f.gear && isClassWeapon(f.gear.sword) ? { ...f, gear: { ...f.gear, sword: STARTER_SWORD } } : f);

const PRIZE_BEFORE: Partial<Record<GearId, GearId>> = { "idol-mask": "runed-helmet", "lamplighters-coat": "dragonscale-plate" };
const wornBefore = (id: GearId | null) => (id === null ? null : (PRIZE_BEFORE[id] ?? id));

const withoutPrizes = (f: SentFighter): SentFighter =>
  f.gear && [f.gear.helmet, f.gear.body].some((id) => id !== null && PRIZE_BEFORE[id]) ? { ...f, gear: { ...f.gear, helmet: wornBefore(f.gear.helmet), body: wornBefore(f.gear.body) } } : f;

const withoutClassSkills = (event: FieldEvent): FieldEvent | null => {
  if (event.kind === "heal" || event.kind === "shot") return null;
  if (event.kind === "miss" && event.from !== undefined) return { kind: "miss", fighter: event.fighter };
  if ((event.kind === "cast" || event.kind === "fizzle") && isJobSkillId(event.skill)) return null;
  if (event.kind !== "hit" || (event.from === undefined && (event.skill === undefined || !isJobSkillId(event.skill)))) return event;
  const plain: FieldEvent = { ...event };
  delete plain.from;
  if (plain.skill !== undefined && isJobSkillId(plain.skill)) delete plain.skill;
  return plain;
};

const fighterWithoutClassSkills = (f: SentFighter): SentFighter => {
  const classCast = f.cast !== undefined && f.cast !== null && isJobSkillId(f.cast.skill);
  if (!classCast && f.charged === undefined && f.wallUntil === undefined && f.shieldUntil === undefined && f.wardUntil === undefined && f.primedUntil === undefined && f.steady === undefined && f.steadyUntil === undefined && f.away === undefined && f.sureUntil === undefined && f.rallyUntil === undefined && f.hawk === undefined && f.shadows === undefined) return f;
  const plain: SentFighter = { ...f };
  delete plain.charged;
  delete plain.chargedRank;
  delete plain.wallUntil;
  delete plain.steady;
  delete plain.steadyUntil;
  delete plain.away;
  delete plain.thorny;
  delete plain.shieldUntil;
  delete plain.wardUntil;
  delete plain.primedUntil;
  delete plain.primedStabs;
  delete plain.sureUntil;
  delete plain.sureOn;
  delete plain.rallyUntil;
  delete plain.rally;
  delete plain.hawk;
  delete plain.shadows;
  if (classCast) plain.cast = null;
  if (f.charged !== undefined && isJobSkillId(f.charged)) plain.charging = null;
  return plain;
};

export const withoutUltimates = (state: StateMessage): StateMessage => {
  const events = state.events.flatMap((event): FieldEvent[] => {
    if ((event.kind === "cast" || event.kind === "fizzle" || event.kind === "shot") && isUltimateId(event.skill)) return [];
    if (event.kind !== "hit" || event.skill === undefined || !isUltimateId(event.skill)) return [event];
    const plain: FieldEvent = { ...event };
    delete plain.skill;
    return [plain];
  });
  const fighters = state.fighters.map((f) => {
    const cast = f.cast !== undefined && f.cast !== null && isUltimateId(f.cast.skill);
    const charged = f.charged !== undefined && isUltimateId(f.charged);
    if (!cast && !charged && f.ult === undefined && f.ultimate === undefined) return f;
    const plain: SentFighter = { ...f };
    delete plain.ult;
    delete plain.ultimate;
    if (cast) plain.cast = null;
    if (charged) {
      delete plain.charged;
      plain.charging = null;
    }
    return plain;
  });
  return { ...state, fighters, events };
};

export const roomPath = (map: PlainsMap, copy: number) => `/rooms/${map}/${copy}`;

export const parseRoomPath = (path: string): { map: PlainsMap; copy: number } | null => {
  const match = /^\/rooms\/([a-z0-9]+)\/(\d{1,2})$/.exec(path);
  if (!match || !isPlainsMap(match[1])) return null;
  const copy = Number(match[2]);
  return copy >= 1 && copy <= MAX_COPY ? { map: match[1], copy } : null;
};

/** An app before classes can't predict a class's speed or cast its skills, so its fighter plays as a beginner. */
const classFor = (appVersion: string | undefined, job: unknown): Job | undefined => (supports(appVersion, "class-skills") ? jobOf(job) : undefined);
