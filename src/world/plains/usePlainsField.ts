import { useMutation, useQuery } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import {
  addFighter,
  advance,
  gainExp,
  lockOn,
  newField,
  newFighter,
  NOTHING_PENDING,
  pendingAfter,
  PLAINS,
  saveDue,
  setAutoLock,
  SPOIL_NAMES,
  steer,
  STEP_MS,
  type Field,
  type FieldEvent,
  type Fighter,
  type Monster,
  type MonsterKind,
  type Pending,
  type PlainsMap,
  type SpoilId,
} from "../../../shared/plains";

export const ME = "me";
const HIDDEN_GAP_MS = 1000;
const EFFECT_MS = 1600;
const JUMP = 1.5;

export type Effect =
  | { id: number; kind: "damage"; x: number; z: number; text: string; at: number; mine: boolean }
  | { id: number; kind: "label"; text: string; at: number; tone: "gold" | "plain" }
  | { id: number; kind: "spoil"; item: SpoilId; x: number; z: number; at: number }
  | { id: number; kind: "corpse"; monster: MonsterKind; x: number; z: number; at: number }
  | { id: number; kind: "exp"; amount: number; x: number; z: number; at: number };

export type FieldView = { now: number; me: Fighter; monsters: Monster[]; effects: Effect[]; bag: number; unsavedExp: number };

type PlainsField = {
  view: FieldView | null;
  defeated: { lost: number } | null;
  setStick: (stick: { x: number; z: number } | null) => void;
  setAttack: (on: boolean) => void;
  walkTo: (to: { x: number; z: number }) => void;
  lockOnto: (monster: number | null) => void;
  leaveEarly: () => Promise<void>;
  flush: () => Promise<void>;
};

const spoilCount = (spoils: Partial<Record<string, number>> | undefined) => Object.values(spoils ?? {}).reduce<number>((sum, n) => sum + (n ?? 0), 0);

const effectOf = (field: Field, event: FieldEvent, id: () => number, at: number): Effect[] => {
  if (event.kind === "kill") {
    const corpse: Effect = { id: id(), kind: "corpse", monster: event.monsterKind, x: event.x, z: event.z, at };
    const mine = event.exp[ME] ?? 0;
    return mine > 0 ? [corpse, { id: id(), kind: "exp", amount: mine, x: event.x, z: event.z, at }] : [corpse];
  }
  if (event.kind === "hit") return [{ id: id(), kind: "damage", x: event.x, z: event.z, text: `${event.damage}`, at, mine: false }];
  const me = field.fighters[ME];
  if (event.kind === "hurt" && event.fighter === ME) return [{ id: id(), kind: "damage", x: me.x, z: me.z, text: `${event.damage}`, at, mine: true }];
  if (event.kind === "spoil" && event.to === ME) {
    return [
      { id: id(), kind: "spoil", item: event.item, x: event.x, z: event.z, at },
      { id: id(), kind: "label", text: `+1 ${SPOIL_NAMES[event.item]}`, at, tone: "plain" },
    ];
  }
  if (event.kind === "level" && event.fighter === ME) return [{ id: id(), kind: "label", text: `Level up! Lv. ${event.level}`, at, tone: "gold" }];
  return [];
};

export const usePlainsField = (map: PlainsMap, onPortal: () => void, autoLock: boolean): PlainsField => {
  const profile = useQuery(api.plains.mine, {});
  const save = useMutation(api.plains.save);
  const [view, setView] = useState<FieldView | null>(null);
  const [defeated, setDefeated] = useState<{ lost: number } | null>(null);
  const fieldRef = useRef<Field | null>(null);
  const pending = useRef<Pending>(NOTHING_PENDING);
  const lastSaveAt = useRef(0);
  const batch = useRef(0);
  const savedBag = useRef(0);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const ready = profile !== undefined && profile !== null;
  const profileRef = useRef(profile);
  const autoLockRef = useRef(autoLock);
  const portalRef = useRef(onPortal);
  useEffect(() => {
    profileRef.current = profile;
    portalRef.current = onPortal;
  });

  const send = useCallback(() => {
    const claim = pending.current;
    if (claim.kills === 0 && !claim.died && !claim.levelled && !claim.fled) return chain.current;
    pending.current = NOTHING_PENDING;
    lastSaveAt.current = Date.now();
    batch.current += 1;
    const sent = { map, batch: batch.current, exp: claim.exp, kills: claim.kills, spoils: claim.spoils, died: claim.died, fled: claim.fled };
    chain.current = chain.current
      .then(() => save(sent))
      .then((saved) => {
        savedBag.current = spoilCount(saved.spoils);
        const me = fieldRef.current?.fighters[ME];
        if (!me || me.dead) return;
        const expected = gainExp(saved, pending.current.exp);
        me.level = expected.level;
        me.exp = expected.exp;
      })
      .catch(() => undefined);
    return chain.current;
  }, [map, save]);

  useEffect(() => {
    const start = profileRef.current;
    if (!ready || !start) return;
    const now = Date.now();
    const field = newField(map, now, Math.floor(Math.random() * 2 ** 31));
    addFighter(field, newFighter(ME, start, PLAINS[map].start, now));
    setAutoLock(field, ME, autoLockRef.current);
    fieldRef.current = field;
    batch.current = start.batch;
    lastSaveAt.current = now;
    savedBag.current = spoilCount(start.spoils);
    let effects: Effect[] = [];
    let nextId = 1;
    const id = () => nextId++;
    let raf = 0;
    let before = new Map<string | number, { x: number; z: number }>();
    const spots = () => {
      const now = new Map<string | number, { x: number; z: number }>();
      const me = field.fighters[ME];
      now.set(ME, { x: me.x, z: me.z });
      for (const m of field.monsters) now.set(m.id, { x: m.x, z: m.z });
      return now;
    };
    const loop = () => {
      const at = Date.now();
      if (at - field.now > HIDDEN_GAP_MS) field.now = at - STEP_MS;
      const events: FieldEvent[] = [];
      while (field.now + STEP_MS <= at) {
        before = spots();
        events.push(...advance(field, field.now + STEP_MS));
      }
      const share = Math.min(1, (at - field.now) / STEP_MS);
      const between = <T extends { x: number; z: number }>(key: string | number, thing: T): T => {
        const from = before.get(key);
        if (!from || Math.hypot(thing.x - from.x, thing.z - from.z) > JUMP) return { ...thing };
        return { ...thing, x: from.x + (thing.x - from.x) * share, z: from.z + (thing.z - from.z) * share };
      };
      if (events.length > 0) {
        pending.current = pendingAfter(pending.current, events, ME);
        effects = [...effects.filter((e) => at - e.at < EFFECT_MS), ...events.flatMap((event) => effectOf(field, event, id, at))];
        const died = events.find((e) => e.kind === "died" && e.fighter === ME);
        if (died?.kind === "died") setDefeated({ lost: died.lost });
      }
      if (saveDue(pending.current, lastSaveAt.current, at)) void send();
      const me = field.fighters[ME];
      if (events.some((e) => e.kind === "portal" && e.fighter === ME)) portalRef.current();
      setView({
        now: at,
        me: between(ME, me),
        monsters: field.monsters.map((m) => between(m.id, m)),
        effects,
        bag: savedBag.current + spoilCount(pending.current.spoils),
        unsavedExp: pending.current.exp,
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      void send();
      fieldRef.current = null;
    };
  }, [ready, map, send]);

  const setStick = useCallback((stick: { x: number; z: number } | null) => {
    if (fieldRef.current) steer(fieldRef.current, ME, { stick });
  }, []);
  const setAttack = useCallback((attack: boolean) => {
    if (fieldRef.current) steer(fieldRef.current, ME, { attack });
  }, []);
  const walkTo = useCallback((walkTo: { x: number; z: number }) => {
    if (fieldRef.current) steer(fieldRef.current, ME, { walkTo });
  }, []);

  const lockOnto = useCallback((monster: number | null) => {
    if (!fieldRef.current) return;
    lockOn(fieldRef.current, ME, monster);
    steer(fieldRef.current, ME, { walkTo: null });
  }, []);
  useEffect(() => {
    autoLockRef.current = autoLock;
    if (fieldRef.current) setAutoLock(fieldRef.current, ME, autoLock);
  }, [autoLock]);
  const leaveEarly = useCallback(() => {
    const me = fieldRef.current?.fighters[ME];
    if (me && !me.dead) pending.current = { ...pending.current, fled: true };
    return send();
  }, [send]);

  return { view, defeated, setStick, setAttack, walkTo, lockOnto, leaveEarly, flush: send };
};
