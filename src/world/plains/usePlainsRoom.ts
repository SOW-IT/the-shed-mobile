import { useAuthToken } from "@convex-dev/auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PLAINS_ROOM_URL } from "@/env";
import { HIT_AT_MS, maxHp, pickSwingTarget, SPOIL_NAMES, SWING_MS, type FieldEvent, type MonsterKind, type PlainsMap, type SpoilId } from "../../../shared/plains";
import { heardOwn, moveOwn, nextLocalSwing, shownOwn, shownSwingAt, startOwn, type LocalSwing, type Own } from "./predict";
import { behindFor, glide, hitSpent, keepLate, keepSnapshot, landHit, sampleAt, serverAhead, withHits, type OptimisticHit, type Snapshot } from "./smooth";
import { GEAR, type GearId } from "../../../shared/plainsGear";
import { DRINK_GAP_MS, POTIONS, type PotionId, type Potions } from "../../../shared/plainsPotions";
import { killsAfterEvents, killsAfterSave, NO_KILLS, type KillCount } from "./killCount";
import { roomPath, type ClientMessage, type SeenFighter, type SeenMonster, type ServerMessage, type Stick } from "../../../shared/plainsRoom";

const EFFECT_MS = 1600;
const MAX_COPY = 50;
const RETRY_MS = 2000;
const STICK_ANGLES = 32;
const STICK_LEVELS = 4;
const PING_MS = 1000;
const LOCK_WAIT_MS = 1000;
const ROUND_TRIP_MS = 150;
const ROUND_TRIPS = 5;
const DRINK_WAIT_MS = 1000;


export type Effect =
  | { id: number; kind: "damage"; x: number; z: number; text: string; at: number; mine: boolean }
  | { id: number; kind: "label"; text: string; at: number; tone: "gold" | "plain" }
  | { id: number; kind: "spoil"; item: SpoilId; x: number; z: number; at: number }
  | { id: number; kind: "drop"; item: GearId; to: string; x: number; z: number; at: number }
  | { id: number; kind: "corpse"; monster: MonsterKind; x: number; z: number; at: number }
  | { id: number; kind: "exp"; amount: number; x: number; z: number; at: number }
  | { id: number; kind: "heal"; fighter: string; amount: number; at: number }
  | { id: number; kind: "levelup"; fighter: string; level: number; at: number };

export type FieldView = { now: number; me: SeenFighter; others: SeenFighter[]; monsters: SeenMonster[]; effects: Effect[]; bag: number; unsavedExp: number; potions: Potions; drinkReady: boolean };

type PlainsRoomState = {
  view: FieldView | null;
  status: "connecting" | "in" | "denied" | "offline" | "unavailable" | "replaced";
  defeated: { lost: number } | null;
  kills: KillCount;
  setStick: (stick: Stick | null) => void;
  setAttack: (on: boolean) => void;
  walkTo: (to: Stick) => void;
  lockOnto: (monster: number | null) => void;
  drink: (potion: PotionId) => void;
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

const effectsOf = (events: readonly FieldEvent[], me: string, where: (id: string) => { x: number; z: number } | null, id: () => number, at: number): Effect[] =>
  events.flatMap((event): Effect[] => {
    if (event.kind === "kill") {
      const corpse: Effect = { id: id(), kind: "corpse", monster: event.monsterKind, x: event.x, z: event.z, at };
      const mine = event.exp[me] ?? 0;
      return mine > 0 ? [corpse, { id: id(), kind: "exp", amount: mine, x: event.x, z: event.z, at }] : [corpse];
    }
    if (event.kind === "hit") return [{ id: id(), kind: "damage", x: event.x, z: event.z, text: `${event.damage}`, at, mine: false }];
    if (event.kind === "hurt") {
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
    return [];
  });

export const usePlainsRoom = (map: PlainsMap, onPortal: (to: string) => void, autoLock: boolean, from: string | null = null): PlainsRoomState => {
  const token = useAuthToken();
  const [view, setView] = useState<FieldView | null>(null);
  const [status, setStatus] = useState<PlainsRoomState["status"]>("connecting");
  const [defeated, setDefeated] = useState<{ lost: number } | null>(null);
  const [kills, setKills] = useState<KillCount>(NO_KILLS);
  const socket = useRef<WebSocket | null>(null);
  const sentStick = useRef<Stick | null>(null);
  const sentAttack = useRef(false);
  const tokenRef = useRef(token);
  const portalRef = useRef(onPortal);
  const fromRef = useRef(from);
  const autoLockRef = useRef(autoLock);
  const leaving = useRef<(() => void) | null>(null);
  const walkToRef = useRef<Stick | null>(null);
  const lockRef = useRef<{ monster: number | null; at: number } | null>(null);
  const drinkRef = useRef<{ potion: PotionId; at: number; hp: number } | null>(null);
  const heldRef = useRef<Potions>({});
  const readyRef = useRef(0);
  const hpRef = useRef<{ hp: number; top: number; dead: boolean } | null>(null);
  useEffect(() => {
    tokenRef.current = token;
    portalRef.current = onPortal;
  });

  const send = useCallback((message: ClientMessage) => {
    const ws = socket.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  }, []);

  const hasToken = token !== null;
  useEffect(() => {
    if (!hasToken || !PLAINS_ROOM_URL) return;
    let copy = 1;
    let closed = false;
    let you: string | null = null;
    let snapshots: Snapshot[] = [];
    let ahead: number | null = null;
    let hits = new Map<number, OptimisticHit>();
    let landedSwing: number | null = null;
    let effects: Effect[] = [];
    let bag = 0;
    let unsavedExp = 0;
    let nextId = 1;
    let raf = 0;
    let retry: ReturnType<typeof setTimeout> | null = null;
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
    const id = () => nextId++;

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
      localSwing = nextLocalSwing(localSwing, sentAttack.current, seenMe.dead, now);
      const swingAt = shownSwingAt(localSwing, seenMe.swingAt, now);
      if (!own) own = startOwn(newest, now);
      if (heardAt !== latest.at) {
        own = heardOwn(own, newest, latest.at, roundTrip(), now);
        heardAt = latest.at;
      }
      own = moveOwn(own, { stick: seenMe.dead ? null : sentStick.current, walkTo: walkToRef.current, swinging: swingAt !== null && now < swingAt + SWING_MS }, now);
      walkToRef.current = null;
      const shownMonsters = sampleAt(snapshots, (s) => s.monsters, shownAt);
      const asked = lockRef.current;
      if (asked && (asked.monster === seenMe.lockedOn || local - asked.at > LOCK_WAIT_MS)) lockRef.current = null;
      const lockedOn = lockRef.current ? lockRef.current.monster : seenMe.lockedOn;
      const lockTarget = lockedOn === null || seenMe.dead ? undefined : shownMonsters.find((m) => m.id === lockedOn);
      const shown = shownOwn(own, seenMe);
      const facing = lockTarget && Math.hypot(lockTarget.x - shown.x, lockTarget.z - shown.z) > 1e-3 ? Math.atan2(lockTarget.x - shown.x, lockTarget.z - shown.z) : shown.heading;
      const asking = drinkRef.current;
      if (asking && local - asking.at > DRINK_WAIT_MS) drinkRef.current = null;
      const sipping = drinkRef.current;
      const hp = sipping && !seenMe.dead ? Math.max(seenMe.hp, Math.min(maxHp(seenMe.level), sipping.hp + POTIONS[sipping.potion].amount)) : seenMe.hp;
      hpRef.current = { hp, top: maxHp(seenMe.level), dead: seenMe.dead };
      const me = { ...shown, heading: facing, lockedOn, swingAt, hp };
      const held = heldRef.current;
      const potions = sipping ? { ...held, [sipping.potion]: Math.max(0, (held[sipping.potion] ?? 0) - 1) } : held;
      const swingStart = localSwing.at;
      if (swingStart !== null && swingStart !== landedSwing && now >= swingStart + HIT_AT_MS) {
        landedSwing = swingStart;
        const target = pickSwingTarget(now, me, shownMonsters);
        if (target) hits = new Map(hits).set(target.id, landHit(me, target, now));
      }
      for (const [monster, hit] of hits) if (hitSpent(hit, now)) hits.delete(monster);
      effects = effects.filter((e) => now - e.at < EFFECT_MS);
      setView({
        now,
        me,
        others: sampleAt(snapshots, (s) => s.fighters, shownAt).filter((f) => f.id !== you),
        monsters: withHits(shownMonsters, hits, now),
        effects,
        bag,
        unsavedExp,
        potions,
        drinkReady: local >= readyRef.current && drinkRef.current === null,
      });
    };

    const connect = () => {
      if (closed) return;
      setStatus("connecting");
      const ws = new WebSocket(`${PLAINS_ROOM_URL}${roomPath(map, copy)}`);
      socket.current = ws;
      ws.onopen = () => ws.send(JSON.stringify({ t: "hello", token: tokenRef.current ?? "", autoLock: autoLockRef.current, ...(fromRef.current ? { from: fromRef.current } : {}) } satisfies ClientMessage));
      ws.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        const message = JSON.parse(event.data) as ServerMessage;
        const local = Date.now();
        if (message.t === "welcome") {
          you = message.you;
          bag = message.bag;
          heldRef.current = message.potions ?? {};
          drinkRef.current = null;
          unsavedExp = 0;
          setKills((was) => ({ ...was, unsaved: 0, unsavedBy: {} }));
          setDefeated(null);
          ahead = message.now - local;
          setStatus("in");
          ws.send(JSON.stringify({ t: "ping", at: local } satisfies ClientMessage));
          ws.send(JSON.stringify({ t: "input", stick: sentStick.current, attack: sentAttack.current } satisfies ClientMessage));
        } else if (message.t === "full") {
          copy = copy >= MAX_COPY ? 1 : copy + 1;
        } else if (message.t === "denied") {
          closed = true;
          setStatus("denied");
        } else if (message.t === "pong") {
          roundTrips = [...roundTrips, local - message.at].slice(-ROUND_TRIPS);
        } else if (message.t === "saved") {
          bag = message.bag;
          unsavedExp = Math.max(0, unsavedExp - message.batchExp);
          setKills((was) => killsAfterSave(was, message.batchKills, message.batchKillsBy));
        } else if (you) {
          ahead = serverAhead(ahead, message.now - local);
          late = keepLate(late, ahead - (message.now - local));
          snapshots = keepSnapshot(snapshots, { at: message.now, fighters: message.fighters, monsters: message.monsters });
          const me = you;
          for (const event of message.events) {
            const hit = event.kind === "hit" && event.by === me ? hits.get(event.monster) : undefined;
            if (event.kind === "hit" && hit && hit.confirmedAt === null) hits.set(event.monster, { ...hit, confirmedAt: local + (ahead ?? 0) });
          }
          const where = (fighter: string) => message.fighters.find((f) => f.id === fighter) ?? null;
          effects = [...effects, ...effectsOf(message.events, me, where, id, message.now)];
          const mine = message.events.some((event) => event.kind === "kill" && event.exp[me] !== undefined);
          for (const event of message.events) if (event.kind === "kill") unsavedExp += event.exp[me] ?? 0;
          if (mine) setKills((was) => killsAfterEvents(was, message.events, me, message.now));
          for (const event of message.events) {
            if (event.kind === "died" && event.fighter === me) setDefeated({ lost: event.lost });
            if (event.kind === "drink" && event.fighter === me) {
              heldRef.current = { ...heldRef.current, [event.potion]: event.left };
              if (drinkRef.current?.potion === event.potion) drinkRef.current = null;
            }
            if (event.kind === "portal" && event.fighter === me) portalRef.current(event.to);
          }
        }
      };
      ws.onclose = (event) => {
        if (socket.current === ws) socket.current = null;
        const done = leaving.current;
        if (done) {
          leaving.current = null;
          done();
          return;
        }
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
        hits = new Map();
        landedSwing = null;
        localSwing = { at: null, lastEnd: 0 };
        setStatus("offline");
        retry = setTimeout(connect, RETRY_MS);
      };
    };

    raf = requestAnimationFrame(draw);
    connect();
    ping = setInterval(() => {
      const ws = socket.current;
      if (you && ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: "ping", at: Date.now() } satisfies ClientMessage));
    }, PING_MS);
    return () => {
      closed = true;
      cancelAnimationFrame(raf);
      if (ping) clearInterval(ping);
      if (retry) clearTimeout(retry);
      socket.current?.close();
      socket.current = null;
    };
  }, [hasToken, map]);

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
      send({ t: "lock", monster });
    },
    [send],
  );
  const drink = useCallback(
    (potion: PotionId) => {
      const local = Date.now();
      const state = hpRef.current;
      if (!state || state.dead || state.hp >= state.top || drinkRef.current || local < readyRef.current || (heldRef.current[potion] ?? 0) < 1 || POTIONS[potion].restores !== "hp") return;
      drinkRef.current = { potion, at: local, hp: state.hp };
      readyRef.current = local + DRINK_GAP_MS;
      send({ t: "drink", potion });
    },
    [send],
  );
  useEffect(() => {
    autoLockRef.current = autoLock;
    send({ t: "auto", on: autoLock });
  }, [autoLock, send]);

  const goodbye = useCallback(
    (fled: boolean) =>
      new Promise<void>((resolve) => {
        const ws = socket.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) return resolve();
        const timer = setTimeout(resolve, RETRY_MS);
        leaving.current = () => {
          clearTimeout(timer);
          resolve();
        };
        ws.send(JSON.stringify({ t: "leave", fled } satisfies ClientMessage));
      }),
    [],
  );
  const leaveEarly = useCallback(() => goodbye(true), [goodbye]);
  const flush = useCallback(() => goodbye(false), [goodbye]);

  return { view, status: PLAINS_ROOM_URL ? status : "unavailable", defeated, kills, setStick, setAttack, walkTo, lockOnto, drink, leaveEarly, flush };
};
