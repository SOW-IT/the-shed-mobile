import { useAuthToken } from "@convex-dev/auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { PLAINS_ROOM_URL } from "@/env";
import {
  BUMP_GUARD_MS,
  castLasts,
  dashPush,
  HEAVY_HIT_MS,
  HEAVY_MS,
  HEAVY_KNOCKBACK,
  heavyTargets,
  HIT_AT_MS,
  HIT_STOP_MS,
  KNOCKBACK,
  knockFor,
  lungeMs,
  lungePush,
  maxHp,
  pickSwingTarget,
  PIERCE_CHARGE_MS,
  PIERCE_KNOCKBACK,
  pierceTarget,
  pushEnd,
  skillAim,
  skillRoll,
  portalAt,
  spawning,
  SPOIL_NAMES,
  SWING_MS,
  swordRoll,
  TOUCH_RANGE,
  touchRoll,
  type Cast,
  type FieldEvent,
  type MonsterKind,
  type Push,
  type PlainsMap,
  type SpoilId,
} from "../../../shared/plains";
import { laggedLine } from "./lagSim";
import { freshAsks, pausedAsks, type SkillAsk } from "./skillQueue";
import { heardOwn, hpWhileDrinking, moveOwn, nextLocalSwing, pushOwn, shownOwn, shownSwingAt, startOwn, type LocalSwing, type Own } from "./predict";
import { behindFor, glide, keepLate, keepSnapshot, sampleAt, serverAhead, startStrike, stepStrike, struck, type Snapshot, type Strike } from "./smooth";
import { GEAR, type GearId } from "../../../shared/plainsGear";
import { DRINK_GAP_MS, POTIONS, type PotionId, type Potions } from "../../../shared/plainsPotions";
import { cooldownOf, skillLevel, type Learned, type SkillId } from "../../../shared/plainsSkills";
import { killsAfterEvents, killsAfterSave, NO_KILLS, type KillCount } from "./killCount";
import { lootAfter, lootSaved, NO_LOOT, type Loot } from "./unsavedLoot";
import { MAX_COPY, roomPath, type ClientMessage, type Profile, type SeenFighter, type SeenMonster, type ServerMessage, type Stick } from "../../../shared/plainsRoom";
import { firstCopy, retryWait, withProfiles } from "./roomWire";

const EFFECT_MS = 1600;
const LEAVE_WAIT_MS = 2000;
const STICK_ANGLES = 32;
const STICK_LEVELS = 4;
const PING_MS = 1000;
const LOCK_WAIT_MS = 1000;
const ROUND_TRIP_MS = 150;
const ROUND_TRIPS = 5;
const DRINK_WAIT_MS = 1000;
const ACK_SLACK_MS = 300;
const AWAIT_MS = 2000;
const GONE_MS = 3000;
const FLASH_KEEP_MS = 2000;


export type Effect =
  | { id: number; kind: "damage"; x: number; z: number; text: string; at: number; mine: boolean }
  | { id: number; kind: "label"; text: string; at: number; tone: "gold" | "plain" }
  | { id: number; kind: "spoil"; item: SpoilId; x: number; z: number; at: number }
  | { id: number; kind: "drop"; item: GearId; to: string; x: number; z: number; at: number }
  | { id: number; kind: "corpse"; monster: MonsterKind; x: number; z: number; at: number; of?: number }
  | { id: number; kind: "exp"; amount: number; x: number; z: number; at: number }
  | { id: number; kind: "heal"; fighter: string; amount: number; at: number }
  | { id: number; kind: "levelup"; fighter: string; level: number; at: number }
  | { id: number; kind: "trail"; skill: "dash" | "pierce"; from: { x: number; z: number }; to: { x: number; z: number }; at: number };

export type SkillsView = { learned: Learned; readyAt: Partial<Record<SkillId, number>>; charging: number | null };

export type FieldView = { now: number; shownAt: number; me: SeenFighter; others: SeenFighter[]; monsters: SeenMonster[]; effects: Effect[]; bag: number; unsavedExp: number; potions: Potions; drinkReady: boolean; skills: SkillsView };

type PlainsRoomState = {
  view: FieldView | null;
  status: "connecting" | "in" | "denied" | "offline" | "unavailable" | "replaced";
  defeated: { lost: number } | null;
  kills: KillCount;
  loot: Loot;
  setStick: (stick: Stick | null) => void;
  setAttack: (on: boolean) => void;
  walkTo: (to: Stick) => void;
  lockOnto: (monster: number | null) => void;
  drink: (potion: PotionId) => void;
  pressSkill: (skill: SkillId) => void;
  releaseSkill: (skill: SkillId, drop?: boolean) => void;
  relearn: () => void;
  leaveEarly: () => Promise<void>;
  flush: () => Promise<void>;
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

const sameStick = (a: Stick | null, b: Stick | null) => (a === null || b === null ? a === b : a.x === b.x && a.z === b.z);

type Seen = { corpses: ReadonlySet<number>; hits: ReadonlySet<FieldEvent>; hurts: ReadonlySet<FieldEvent> };

const effectsOf = (events: readonly FieldEvent[], me: string, where: (id: string) => { x: number; z: number } | null, id: () => number, at: number, seen: Seen): Effect[] =>
  events.flatMap((event): Effect[] => {
    if (event.kind === "kill") {
      const corpse: Effect[] = seen.corpses.has(event.monster) ? [] : [{ id: id(), kind: "corpse", monster: event.monsterKind, x: event.x, z: event.z, at, of: event.monster }];
      const mine = event.exp[me] ?? 0;
      return mine > 0 ? [...corpse, { id: id(), kind: "exp", amount: mine, x: event.x, z: event.z, at }] : corpse;
    }
    if (event.kind === "hit") return seen.hits.has(event) ? [] : [{ id: id(), kind: "damage", x: event.x, z: event.z, text: `${event.damage}`, at, mine: false }];
    if (event.kind === "hurt") {
      if (seen.hurts.has(event)) return [];
      const spot = where(event.fighter);
      return spot ? [{ id: id(), kind: "damage", x: spot.x, z: spot.z, text: `${event.damage}`, at, mine: event.fighter === me }] : [];
    }
    if (event.kind === "spoil" && event.to === me) {
      return [
        { id: id(), kind: "spoil", item: event.item, x: event.x, z: event.z, at },
        { id: id(), kind: "label", text: `+1 ${SPOIL_NAMES[event.item]}`, at, tone: "plain" },
      ];
    }
    if (event.kind === "gear" && Object.hasOwn(GEAR, event.item)) return [{ id: id(), kind: "drop", item: event.item, to: event.to, x: event.x, z: event.z, at }];
    if (event.kind === "drink" && event.healed > 0) return [{ id: id(), kind: "heal", fighter: event.fighter, amount: event.healed, at }];
    if (event.kind === "level") return [{ id: id(), kind: "levelup", fighter: event.fighter, level: event.level, at }];
    if (event.kind === "cast" && event.fighter !== me && event.to && event.skill !== "heavy") return [{ id: id(), kind: "trail", skill: event.skill, from: { x: event.x, z: event.z }, to: event.to, at: event.at }];
    return [];
  });

export const usePlainsRoom = (map: PlainsMap, onPortal: (to: string) => void, autoLock: boolean, from: string | null = null, instance?: number): PlainsRoomState => {
  const token = useAuthToken();
  const [view, setView] = useState<FieldView | null>(null);
  const [status, setStatus] = useState<PlainsRoomState["status"]>("connecting");
  const [defeated, setDefeated] = useState<{ lost: number } | null>(null);
  const [kills, setKills] = useState<KillCount>(NO_KILLS);
  const [loot, setLoot] = useState<Loot>(NO_LOOT);
  const socket = useRef<WebSocket | null>(null);
  const sentStick = useRef<Stick | null>(null);
  const sentAttack = useRef(false);
  const tokenRef = useRef(token);
  const portalRef = useRef(onPortal);
  const fromRef = useRef(from);
  const autoLockRef = useRef(autoLock);
  const leaving = useRef<(() => void) | null>(null);
  const walkToRef = useRef<Stick | null>(null);
  const stopWalkRef = useRef(false);
  const lockRef = useRef<{ monster: number | null; at: number } | null>(null);
  const drinkRef = useRef<{ potion: PotionId; at: number } | null>(null);
  const heldRef = useRef<Potions>({});
  const readyRef = useRef(0);
  const hpRef = useRef<{ hp: number; top: number; dead: boolean } | null>(null);
  const asksRef = useRef<SkillAsk[]>([]);
  useEffect(() => {
    tokenRef.current = token;
    portalRef.current = onPortal;
  });

  const sendRef = useRef<(message: ClientMessage) => void>(() => undefined);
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
    let awaiting: { at: number; monster: number | null; effect: number | null; damage: number }[] = [];
    let hurts: { at: number; effect: number; damage: number }[] = [];
    let gone = new Map<number, number>();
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
    const roundTrip = () => (roundTrips.length === 0 ? ROUND_TRIP_MS : [...roundTrips].sort((a, b) => a - b)[Math.floor(roundTrips.length / 2)]);
    let localSwing: LocalSwing = { at: null, lastEnd: 0 };
    let learned: Learned = [];
    let readyAt: Partial<Record<SkillId, number>> = {};
    let localCast: Cast | null = null;
    let localCharge: number | null = null;
    let skillGuesses: { at: number; skill: SkillId; monster: number; effect: number; damage: number }[] = [];
    const id = () => nextId++;
    const outbound = laggedLine();
    const inbound = laggedLine();
    const rewind = () => Math.round(roundTrip() + (shownBehind ?? 0));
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
      put(ws, "attack" in moving ? { ...moving, rewind: rewind() } : moving);
    };
    const dropEffect = (effect: number | null) => {
      if (effect !== null) effects = effects.filter((e) => e.id !== effect);
    };
    const retext = (effect: number | null, damage: number) => {
      effects = effects.map((e) => (e.id === effect && e.kind === "damage" ? { ...e, text: `${damage}` } : e));
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const latest = snapshots.at(-1);
      if (!you || !latest || ahead === null) return;
      const local = Date.now();
      const elapsed = lastFrame === null ? 0 : local - lastFrame;
      lastFrame = local;
      shownAhead = glide(shownAhead, ahead, elapsed);
      shownBehind = glide(shownBehind, behindFor(late), elapsed);
      const serverNow = local + shownAhead;
      const shownAt = serverNow - shownBehind;
      const seenMe = sampleAt(snapshots, (s) => s.fighters, serverNow).find((f) => f.id === you);
      const newest = latest.fighters.find((f) => f.id === you);
      if (!seenMe || !newest) return;
      const now = serverNow;
      const castingNow = localCharge !== null || (localCast !== null && now < localCast.at + castLasts(localCast.skill));
      const heavyNow = localCast !== null && localCast.skill === "heavy" && now < localCast.at + HEAVY_MS ? localCast : null;
      localSwing = nextLocalSwing(localSwing, sentAttack.current && !castingNow, seenMe.dead, now);
      const swingAt = shownSwingAt(localSwing, seenMe.swingAt, now);
      if (!own) own = startOwn(newest, local);
      if (heardAt !== latest.at) {
        own = heardOwn(own, newest, latestAck ?? latest.at - shownAhead - roundTrip(), local);
        heardAt = latest.at;
      }
      if (stopWalkRef.current) own = { ...own, walkTo: null };
      stopWalkRef.current = false;
      own = moveOwn(own, { stick: seenMe.dead ? null : sentStick.current, walkTo: walkToRef.current, swinging: (swingAt !== null && now < swingAt + SWING_MS) || localCharge !== null || heavyNow !== null }, local);
      walkToRef.current = null;
      const dt = Math.min(0.1, elapsed / 1000);
      for (const [monster, until] of gone) if (local > until) gone.delete(monster);
      for (const [monster, flash] of flashes) if (local - flash.at > FLASH_KEEP_MS) flashes.delete(monster);
      awaiting = awaiting.filter((a) => local - a.at < AWAIT_MS);
      skillGuesses = skillGuesses.filter((g) => local - g.at < AWAIT_MS);
      hurts = hurts.filter((h) => local - h.at < AWAIT_MS);
      const behind = now - shownAt;
      const seenMonsters = sampleAt(snapshots, (s) => s.monsters, shownAt).filter((m) => !gone.has(m.id));
      const seenById = new Map(seenMonsters.map((m) => [m.id, m]));
      for (const [monster, strike] of strikes) {
        const next = stepStrike(strike, seenById.get(monster), shownAt, now, dt);
        if (next) strikes.set(monster, next);
        else strikes.delete(monster);
      }
      const shownMonsters = seenMonsters.map((m) => {
        const flash = flashes.get(m.id);
        const hitAt = flash && flash.server === m.hitAt ? flash.local : m.hitAt + behind;
        const strike = strikes.get(m.id);
        const placed = strike ? struck(m, strike, now) : m;
        return { ...placed, hitAt: strike ? Math.max(hitAt, strike.at) : hitAt, bornAt: m.bornAt + behind };
      });
      const asked = lockRef.current;
      if (asked && (asked.monster === seenMe.lockedOn || local - asked.at > LOCK_WAIT_MS)) lockRef.current = null;
      const lockedOn = lockRef.current ? lockRef.current.monster : seenMe.lockedOn;
      const lockTarget = lockedOn === null || seenMe.dead ? undefined : shownMonsters.find((m) => m.id === lockedOn);
      const shown = shownOwn(own, seenMe);
      const facing = heavyNow ? heavyNow.heading : lockTarget && Math.hypot(lockTarget.x - shown.x, lockTarget.z - shown.z) > 1e-3 ? Math.atan2(lockTarget.x - shown.x, lockTarget.z - shown.z) : shown.heading;
      const guardUntil = Math.max(localGuard, newest.guardUntil);
      const stopped = stopFrom && stopFrom.swing === swingAt ? Math.min(HIT_STOP_MS, Math.max(0, now - stopFrom.at)) : 0;
      const asking = drinkRef.current;
      if (asking && local - asking.at > DRINK_WAIT_MS) drinkRef.current = null;
      const sipping = drinkRef.current;
      const hp = hpWhileDrinking(shown, sipping?.potion ?? null);
      hpRef.current = { hp, top: maxHp(shown.level), dead: shown.dead };
      const me = { ...shown, heading: facing, lockedOn, swingAt: swingAt === null ? null : swingAt + stopped, guardUntil, hp, cast: heavyNow ? { skill: heavyNow.skill, at: heavyNow.at, heading: heavyNow.heading } : null, charging: localCharge };
      const held = heldRef.current;
      const potions = sipping ? { ...held, [sipping.potion]: Math.max(0, (held[sipping.potion] ?? 0) - 1) } : held;
      const owedTo = (monster: number) => awaiting.reduce((sum, a) => sum + (a.monster === monster ? a.damage : 0), 0) + skillGuesses.reduce((sum, g) => sum + (g.monster === monster ? g.damage : 0), 0);
      const hpOf = (target: SeenMonster) => (latest.monsters.find((m) => m.id === target.id)?.hp ?? target.hp) - owedTo(target.id);
      const predictSkillHit = (skill: SkillId, target: SeenMonster, damage: number, hp: number, push: Push) => {
        const effect = id();
        effects = [...effects, { id: effect, kind: "damage", x: target.x, z: target.z, text: `${damage}`, at: now, mine: false }];
        skillGuesses = [...skillGuesses, { at: local, skill, monster: target.id, effect, damage }];
        if (damage >= hp) {
          gone.set(target.id, local + GONE_MS);
          effects = [...effects, { id: id(), kind: "corpse", monster: target.kind, x: target.x, z: target.z, at: now, of: target.id }];
          strikes.delete(target.id);
        } else strikes.set(target.id, startStrike(me, target, now, roundTrip() + behind + ACK_SLACK_MS + push.wait, push));
      };
      const ws0 = socket.current;
      const asks = freshAsks(asksRef.current, Date.now());
      asksRef.current = [];
      let kept: typeof asks = [];
      for (const ask of asks) {
        const level = skillLevel(learned, ask.skill);
        if (level < 1 || seenMe.dead || !ws0) continue;
        const stick = sentStick.current;
        const aim = skillAim(ask.skill, stick, me, lockTarget);
        const heading = Math.atan2(aim.x, aim.z);
        if (ask.phase !== "press") {
          if (ask.skill !== "pierce") continue;
          if (localCharge === null) {
            kept = kept.filter((waiting) => waiting.skill !== "pierce");
            continue;
          }
          const held = now - localCharge;
          localCharge = null;
          if (held < PIERCE_CHARGE_MS || ask.phase === "drop") {
            put(ws0, { t: "skill", skill: "pierce", phase: "cancel", rewind: rewind(), at: Date.now() });
            continue;
          }
          readyAt = { ...readyAt, pierce: now + cooldownOf("pierce", level) };
          localCast = { skill: "pierce", at: now, heading, level, landed: true };
          const { target, distance } = pierceTarget(now, me, heading, shownMonsters);
          const lunge = lungePush(heading, distance);
          if (lunge) own = pushOwn(own, lunge);
          effects = [...effects, { id: id(), kind: "trail", skill: "pierce", from: { x: me.x, z: me.z }, to: pushEnd(me, lunge), at: now }];
          if (target) {
            const hp = hpOf(target);
            predictSkillHit("pierce", target, skillRoll(seenMe, { ...target, hp }, "pierce", level), hp, knockFor(me, target, heading, PIERCE_KNOCKBACK, lungeMs(distance)));
          }
          put(ws0, { t: "skill", skill: "pierce", phase: "release", aim, rewind: rewind(), at: Date.now() });
          continue;
        }
        const swingBusy = localSwing.at !== null && now < localSwing.at + HIT_AT_MS;
        const castBusy = localCast !== null && now < localCast.at + castLasts(localCast.skill);
        if (swingBusy || castBusy || localCharge !== null) {
          kept.push(ask);
          continue;
        }
        if (now < (readyAt[ask.skill] ?? 0)) continue;
        if (ask.skill === "pierce") {
          localCharge = now;
          put(ws0, { t: "skill", skill: "pierce", phase: "charge", rewind: rewind(), at: Date.now() });
          continue;
        }
        localSwing = { at: null, lastEnd: now };
        readyAt = { ...readyAt, [ask.skill]: now + cooldownOf(ask.skill, level) };
        localCast = { skill: ask.skill, at: now, heading, level, landed: ask.skill !== "heavy" };
        if (ask.skill === "dash") {
          const push = dashPush(heading);
          own = pushOwn(own, push);
          effects = [...effects, { id: id(), kind: "trail", skill: "dash", from: { x: me.x, z: me.z }, to: pushEnd(me, push), at: now }];
        }
        put(ws0, { t: "skill", skill: ask.skill, phase: "cast", aim, rewind: rewind(), at: Date.now() });
      }
      asksRef.current = [...kept, ...asksRef.current];
      if (localCast && !localCast.landed && now >= localCast.at + HEAVY_HIT_MS) {
        localCast = { ...localCast, landed: true };
        const cast = localCast;
        for (const target of heavyTargets(now, { x: me.x, z: me.z, heading: cast.heading }, shownMonsters)) {
          const hp = hpOf(target);
          predictSkillHit("heavy", target, skillRoll(seenMe, { ...target, hp }, "heavy", cast.level), hp, knockFor(me, target, cast.heading, HEAVY_KNOCKBACK, HIT_STOP_MS));
        }
      }
      if (localCast && now >= localCast.at + castLasts(localCast.skill) + 50) localCast = null;
      const swingStart = localSwing.at;
      if (swingStart !== null && swingStart !== landedSwing && now >= swingStart + HIT_AT_MS) {
        landedSwing = swingStart;
        const target = pickSwingTarget(now, me, shownMonsters);
        if (!target) awaiting = [...awaiting, { at: local, monster: null, effect: null, damage: 0 }];
        else {
          const hp = hpOf(target);
          const damage = swordRoll(seenMe, { ...target, hp });
          const effect = id();
          effects = [...effects, { id: effect, kind: "damage", x: target.x, z: target.z, text: `${damage}`, at: now, mine: false }];
          awaiting = [...awaiting, { at: local, monster: target.id, effect, damage }];
          stopFrom = { swing: swingStart, at: now };
          if (damage >= hp) {
            gone.set(target.id, local + GONE_MS);
            effects = [...effects, { id: id(), kind: "corpse", monster: target.kind, x: target.x, z: target.z, at: now, of: target.id }];
            strikes.delete(target.id);
          } else strikes.set(target.id, startStrike(me, target, now, roundTrip() + behind + ACK_SLACK_MS));
        }
      }
      const ws = socket.current;
      if (!seenMe.dead && now >= guardUntil && ws) {
        const touching = shownMonsters.find((m) => !gone.has(m.id) && !spawning({ now }, m) && Math.hypot(m.x - me.x, m.z - me.z) < TOUCH_RANGE);
        if (touching) {
          localGuard = now + BUMP_GUARD_MS;
          own = pushOwn(own, knockFor(touching, me, touching.heading, KNOCKBACK));
          const damage = touchRoll(newest, touching);
          const effect = id();
          effects = [...effects, { id: effect, kind: "damage", x: me.x, z: me.z, text: `${damage}`, at: now, mine: true }];
          hurts = [...hurts, { at: local, effect, damage }];
          put(ws, { t: "touch", monster: touching.id, rewind: rewind(), at: local });
        }
      }
      effects = effects.filter((e) => now - e.at < EFFECT_MS);
      setView({
        now,
        shownAt,
        me,
        others: sampleAt(snapshots, (s) => s.fighters, shownAt).filter((f) => f.id !== you),
        monsters: shownMonsters,
        effects,
        bag,
        unsavedExp,
        potions,
        drinkReady: local >= readyRef.current && drinkRef.current === null,
        skills: { learned, readyAt, charging: localCharge },
      });
    };

    const connect = () => {
      retry = null;
      if (closed || away) return;
      asksRef.current = [];
      setStatus("connecting");
      const ws = new WebSocket(`${PLAINS_ROOM_URL}${roomPath(map, copy)}`);
      socket.current = ws;
      ws.onopen = () => put(ws, { t: "hello", token: tokenRef.current ?? "", autoLock: autoLockRef.current, touch: true, ...(fromRef.current ? { from: fromRef.current } : {}) });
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
          tries = 0;
          bag = message.bag;
          heldRef.current = message.potions ?? {};
          learned = message.skills ?? [];
          drinkRef.current = null;
          unsavedExp = 0;
          setKills((was) => ({ ...was, unsaved: 0, unsavedBy: {} }));
          setLoot(NO_LOOT);
          setDefeated(null);
          ahead = message.now - local;
          setStatus("in");
          put(ws, { t: "ping", at: local, rewind: rewind() });
          put(ws, { t: "input", stick: sentStick.current, attack: sentAttack.current, rewind: rewind(), at: local });
        } else if (message.t === "full") {
          copy = copy >= MAX_COPY ? 1 : copy + 1;
          tries = 0;
        } else if (message.t === "denied") {
          closed = true;
          setStatus("denied");
        } else if (message.t === "skills") {
          learned = message.skills;
        } else if (message.t === "pong") {
          roundTrips = [...roundTrips, local - message.at].slice(-ROUND_TRIPS);
        } else if (message.t === "saved") {
          bag = message.bag;
          unsavedExp = Math.max(0, unsavedExp - message.batchExp);
          setKills((was) => killsAfterSave(was, message.batchKills, message.batchKillsBy));
          setLoot((was) => lootSaved(was, message));
        } else if (you) {
          ahead = serverAhead(ahead, message.now - local);
          late = keepLate(late, ahead - (message.now - local));
          const fighters = withProfiles(message.fighters, profiles);
          latestAck = message.ack ?? null;
          snapshots = keepSnapshot(snapshots, { at: message.now, fighters, monsters: message.monsters });
          const me = you;
          const matchedHits = new Set<FieldEvent>();
          const matchedHurts = new Set<FieldEvent>();
          const corpses = new Set<number>();
          for (const event of message.events) {
            if (event.kind === "hit" && event.by === me && event.skill) {
              const guess = skillGuesses.find((g) => g.skill === event.skill && g.monster === event.monster);
              if (guess) {
                skillGuesses = skillGuesses.filter((g) => g !== guess);
                matchedHits.add(event);
                if (event.damage !== guess.damage) retext(guess.effect, event.damage);
                const strike = strikes.get(event.monster);
                if (strike) strikes.set(event.monster, { ...strike, ackAt: event.at });
                flashes.set(event.monster, { server: event.at, local: strike?.at ?? local + (ahead ?? 0), at: local });
                if (gone.has(event.monster)) corpses.add(event.monster);
              }
            } else if (event.kind === "fizzle" && event.fighter === me) {
              for (const guess of skillGuesses.filter((g) => g.skill === event.skill)) {
                dropEffect(guess.effect);
                const strike = strikes.get(guess.monster);
                if (strike && strike.ackAt === null) strikes.set(guess.monster, { ...strike, expires: 0 });
                if (gone.delete(guess.monster)) effects = effects.filter((e) => !(e.kind === "corpse" && e.of === guess.monster));
              }
              skillGuesses = skillGuesses.filter((g) => g.skill !== event.skill);
              readyAt = { ...readyAt, [event.skill]: 0 };
              if (localCast?.skill === event.skill) localCast = null;
              if (event.skill === "pierce") localCharge = null;
            } else if ((event.kind === "hit" && event.by === me) || (event.kind === "miss" && event.fighter === me)) {
              const guess = awaiting.shift();
              const right = guess !== undefined && event.kind === "hit" && guess.monster === event.monster;
              if (right) {
                matchedHits.add(event);
                if (event.damage !== guess.damage) retext(guess.effect, event.damage);
                const strike = strikes.get(event.monster);
                if (strike) strikes.set(event.monster, { ...strike, ackAt: event.at });
                flashes.set(event.monster, { server: event.at, local: strike?.at ?? local + (ahead ?? 0), at: local });
                if (gone.has(event.monster)) corpses.add(event.monster);
              } else if (guess && guess.monster !== null) {
                dropEffect(guess.effect);
                const strike = strikes.get(guess.monster);
                if (strike && strike.ackAt === null) strikes.set(guess.monster, { ...strike, expires: 0 });
                if (gone.delete(guess.monster)) effects = effects.filter((e) => !(e.kind === "corpse" && e.of === guess.monster));
              }
            } else if (event.kind === "hurt" && event.fighter === me) {
              const guess = hurts.shift();
              if (guess) {
                matchedHurts.add(event);
                if (event.damage !== guess.damage) retext(guess.effect, event.damage);
              }
            } else if (event.kind === "kill" && gone.has(event.monster)) corpses.add(event.monster);
          }
          const where = (fighter: string) => fighters.find((f) => f.id === fighter) ?? null;
          effects = [...effects, ...effectsOf(message.events, me, where, id, message.now, { corpses, hits: matchedHits, hurts: matchedHurts })];
          const mine = message.events.some((event) => event.kind === "kill" && event.exp[me] !== undefined);
          for (const event of message.events) if (event.kind === "kill") unsavedExp += event.exp[me] ?? 0;
          if (mine) setKills((was) => killsAfterEvents(was, message.events, me, message.now));
          if (message.events.some((event) => (event.kind === "spoil" || event.kind === "gear") && event.to === me)) setLoot((was) => lootAfter(was, message.events, me));
          for (const event of message.events) {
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
        }
      };
      ws.onclose = (event) => {
        if (socket.current === ws) socket.current = null;
        asksRef.current = [];
        const done = leaving.current;
        leaving.current = null;
        done?.();
        if (closed) return;
        if (event.reason === "replaced") {
          closed = true;
          setStatus("replaced");
          return;
        }
        you = null;
        own = null;
        heardAt = null;
        shownAhead = null;
        shownBehind = null;
        late = [];
        lastFrame = null;
        snapshots = [];
        ahead = null;
        strikes = new Map();
        awaiting = [];
        hurts = [];
        gone = new Map();
        flashes = new Map();
        stopFrom = null;
        localGuard = 0;
        landedSwing = null;
        localSwing = { at: null, lastEnd: 0 };
        readyAt = {};
        localCast = null;
        localCharge = null;
        skillGuesses = [];
        profiles = new Map();
        latestAck = null;
        if (!done) setStatus("offline");
        if (away) return;
        retry = setTimeout(connect, retryWait(tries));
        tries += 1;
      };
    };

    raf = requestAnimationFrame(draw);
    connect();
    // In the background (or a hidden tab) you leave the room, so snails stop
    // hitting you and nobody sees you standing there; coming back rejoins.
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "background" && !away) {
        away = true;
        if (retry) clearTimeout(retry);
        retry = null;
        const ws = socket.current;
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ t: "leave", fled: false } satisfies ClientMessage));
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
      if (you && ws && ws.readyState === WebSocket.OPEN) put(ws, { t: "ping", at: Date.now(), rewind: rewind() });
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
  }, [hasToken, map, instance]);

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
    (attack: boolean) => {
      if (attack === sentAttack.current) return;
      sentAttack.current = attack;
      send({ t: "input", stick: sentStick.current, attack });
    },
    [send],
  );
  const walkTo = useCallback(
    (to: Stick) => {
      walkToRef.current = to;
      send({ t: "walk", to });
    },
    [send],
  );
  const lockOnto = useCallback(
    (monster: number | null) => {
      lockRef.current = { monster, at: Date.now() };
      walkToRef.current = null;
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
  const pressSkill = useCallback((skill: SkillId) => {
    asksRef.current = [...asksRef.current, { skill, phase: "press", at: Date.now() }];
  }, []);
  const releaseSkill = useCallback((skill: SkillId, drop = false) => {
    if (skill === "pierce") asksRef.current = [...asksRef.current, { skill, phase: drop ? "drop" : "release", at: Date.now() }];
  }, []);
  const relearn = useCallback(() => send({ t: "skills" }), [send]);
  useEffect(() => {
    const watch = AppState.addEventListener("change", (state) => {
      if (state !== "active") asksRef.current = pausedAsks(asksRef.current, Date.now());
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
  const leaveEarly = useCallback(() => goodbye(true), [goodbye]);
  const flush = useCallback(() => goodbye(false), [goodbye]);

  return { view, status: PLAINS_ROOM_URL ? status : "unavailable", defeated, kills, loot, setStick, setAttack, walkTo, lockOnto, drink, pressSkill, releaseSkill, relearn, leaveEarly, flush };
};
