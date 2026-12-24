import type { Field, FieldEvent, Fighter, Monster, MonsterKind } from "./plains";
import { sydneyDayKey } from "./calendar";
import type { GearId } from "./plainsGear";

type Spot = { x: number; z: number };
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

export const DUNGEON_MIN_LEVEL = 30;
export const DUNGEON_LEVEL_SPREAD = 15;
const DUNGEON_MIN_PARTY = 2;
export const DUNGEON_READY_MS = 30_000;

export const DUNGEON_CHAMBERS: readonly { kinds: readonly MonsterKind[] }[] = [
  { kinds: ["crab", "snake"] },
  { kinds: ["skeleton", "mummy"] },
  { kinds: ["stone-golem", "bat"] },
];
export const DUNGEON_WAVES = 3;
export const DUNGEON_GATHER_MS = 8000;
export const DUNGEON_ONWARD_MS = 5000;
export const DUNGEON_REST_MS = 20_000;
const REST_EVERY_MS = 1000;
const REST_SHARE = 0.1;
export const DUNGEON_LOST_MS = 8000;
export const DUNGEON_WON_MS = 60_000;

export const DUNGEON_GONE_MS = 30_000;

export const REVIVE_MS = 3000;
export const REVIVE_REACH = 1.3;
const REVIVE_SHARE = 0.4;
const REVIVE_SAFE_MS = 3000;
export const REVIVE_GRACE_MS = 1500;
const LOST_LEAVES_SHARE = 0.3;

export const IDOL_KIND: MonsterKind = "temple-idol";
export const ANGRY_IDOL_KIND: MonsterKind = "temple-idol-angry";
export const IDOL_ARM_KINDS = ["idol-slam", "idol-sweep", "idol-fire", "idol-frost", "idol-mend", "idol-call"] as const satisfies readonly MonsterKind[];
export const isIdolArm = (kind: MonsterKind) => (IDOL_ARM_KINDS as readonly MonsterKind[]).includes(kind);
export const isIdol = (kind: MonsterKind) => kind === IDOL_KIND || kind === ANGRY_IDOL_KIND;
const IDOL_ANGRY_SHARE = 0.3;
const MEND_EVERY_MS = 9000;
const MEND_SHARE = 0.06;
const CALL_EVERY_MS = 18_000;
const CALLED_AT_ONCE = 2;

const PARTY_HP: Readonly<Record<number, number>> = { 1: 0.25, 2: 0.46, 3: 0.72, 4: 1 };
const PARTY_WAVE: Readonly<Record<number, number>> = { 1: 2, 2: 3, 3: 5, 4: 6 };
const sizeOf = (size: number) => Math.max(1, Math.min(4, Math.round(size)));
export const waveSize = (size: number) => PARTY_WAVE[sizeOf(size)];

const MOB_HITS = 17;
const ARM_HITS = 110;
const IDOL_HITS = 720;
export const dungeonHits = (kind: MonsterKind, size: number) => (isIdol(kind) ? IDOL_HITS * PARTY_HP[sizeOf(size)] : isIdolArm(kind) ? ARM_HITS * PARTY_HP[sizeOf(size)] : MOB_HITS);

const TOUCH_AT_0 = 5;
const TOUCH_A_LEVEL = 2.08;
const touchAt = (level: number) => TOUCH_AT_0 + TOUCH_A_LEVEL * level;
export const levelStrength = (own: number, level: number | undefined) => (level === undefined ? 1 : touchAt(level) / touchAt(own));

const DUNGEON_ROOMS_EXP = 0.06;
export const DUNGEON_IDOL_EXP = 0.59;
const DUNGEON_LATER_EXP = 0.25;
const GEAR_CHANCE = { first: 1 / 2, later: 1 / 10 } as const;
const MASK_CHANCE = { first: 1 / 10, later: 1 / 50 } as const;
export const DUNGEON_MASK: GearId = "idol-mask";
export const mobExp = (bar: number, size: number) => Math.round((bar * DUNGEON_ROOMS_EXP) / (DUNGEON_CHAMBERS.length * DUNGEON_WAVES * waveSize(size)));
export const idolExp = (bar: number, first: boolean) => Math.round(bar * DUNGEON_IDOL_EXP * (first ? 1 : DUNGEON_LATER_EXP));
export const dungeonLevel = (levels: readonly number[]) => Math.round(levels.reduce((sum, level) => sum + level, 0) / Math.max(1, levels.length));

type DungeonDay = { day: string; wins: number };
export const winsToday = (saved: DungeonDay | undefined, day: string) => (saved?.day === day ? saved.wins : 0);
export const afterWin = (saved: DungeonDay | undefined, day: string): DungeonDay => (saved && saved.day > day ? saved : { day, wins: winsToday(saved, day) + 1 });

export type DungeonMember = { userId: string; name: string; level: number; place?: string };
export type DungeonRefusal = { why: "needParty" | "needMore" | "needLeader" | "needLevel" | "needClose" | "needHere"; name?: string };
export const dungeonRefusal = (me: string, leader: string | null, members: readonly DungeonMember[], entrance: string): DungeonRefusal | null => {
  if (leader === null) return { why: "needParty" };
  if (members.length < DUNGEON_MIN_PARTY) return { why: "needMore" };
  if (me !== leader) return { why: "needLeader", name: members.find((m) => m.userId === leader)?.name };
  const low = members.find((m) => m.level < DUNGEON_MIN_LEVEL);
  if (low) return { why: "needLevel", name: low.name };
  const levels = members.map((m) => m.level);
  if (Math.max(...levels) - Math.min(...levels) > DUNGEON_LEVEL_SPREAD) return { why: "needClose" };
  const elsewhere = members.find((m) => m.place !== entrance);
  return elsewhere ? { why: "needHere", name: elsewhere.name } : null;
};

export type DungeonGround = { chambers: readonly { box: Box; arrive: Spot }[]; hall: { box: Box; arrive: Spot; idol: Spot; arms: readonly Spot[] } };
export type DungeonStage = "chamber" | "onward" | "rest" | "boss" | "won" | "lost";
export type DungeonStart = { id: string; level: number; size: number; over?: boolean; copy?: number; since?: number };
export type DungeonRun = {
  id: string;
  since: number;
  wonAt: number | null;
  level: number;
  size: number;
  stage: DungeonStage;
  chamber: number;
  wave: number;
  until: number | null;
  healAt: number;
  mendAt: number;
  callAt: number;
  awake: boolean;
  down: Record<string, true>;
  wonOn: Record<string, string>;
  rewards: Record<string, DungeonReward>;
  gone: Record<string, number>;
  left: Record<string, number>;
  owed: Record<string, true>;
  helped: Record<string, number>;
};
export type DungeonReward = { exp: number; gear: GearId[]; first: boolean };
export type DungeonEvent =
  | { kind: "temple"; what: "chamber" | "cleared" | "rest" | "boss" | "wakes" | "angry" | "lost"; n?: number }
  | { kind: "temple"; what: "won"; rewards: Record<string, DungeonReward> }
  | { kind: "down"; fighter: string }
  | { kind: "revived"; fighter: string; by?: string };

export type DungeonSeen = { stage: DungeonStage; chamber: number; wave: number; left: number; arms: number; awake: boolean; until?: number };
export const dungeonSeen = (field: Pick<Field, "dungeon" | "monsters">): DungeonSeen | null => {
  const run = field.dungeon;
  if (!run) return null;
  return {
    stage: run.stage,
    chamber: run.chamber,
    wave: run.wave,
    left: field.monsters.filter((m) => !isIdol(m.kind) && !isIdolArm(m.kind)).length,
    arms: field.monsters.filter((m) => isIdolArm(m.kind)).length,
    awake: run.awake,
    ...(run.until === null ? {} : { until: run.until }),
  };
};

export const startDungeon = (start: DungeonStart, now: number): DungeonRun => ({
  id: start.id,
  since: start.since ?? 0,
  wonAt: null,
  level: start.level,
  size: sizeOf(start.size),
  stage: start.over ? "won" : "onward",
  chamber: start.over ? DUNGEON_CHAMBERS.length : -1,
  wave: 0,
  until: now + (start.over ? DUNGEON_WON_MS : DUNGEON_GATHER_MS),
  healAt: now,
  mendAt: now,
  callAt: now,
  awake: start.over === true,
  down: {},
  wonOn: {},
  rewards: {},
  gone: {},
  left: {},
  owed: {},
  helped: {},
});

const beside = (at: Spot, n: number): Spot => ({ x: at.x + ((n % 4) - 1.5) * 0.9, z: at.z });
export const dungeonArrival = (run: Pick<DungeonRun, "chamber">, ground: DungeonGround, n: number): Spot =>
  beside(roomNow(run, ground).arrive, n);

const roomNow = (run: Pick<DungeonRun, "chamber">, ground: DungeonGround) => (run.chamber >= ground.chambers.length ? ground.hall : ground.chambers[Math.max(0, run.chamber)]);
export const isWithParty = (run: Pick<DungeonRun, "chamber">, ground: DungeonGround, { x, z }: Spot) => {
  const { box } = roomNow(run, ground);
  return x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
};
export const leaveDungeon = (run: DungeonRun, id: string) => {
  const before = run.size;
  run.size = sizeOf(run.size - 1);
  run.left[id] = before - run.size;
};
export const returnToDungeon = (run: DungeonRun, id: string) => {
  run.size = sizeOf(run.size + (run.left[id] ?? 0));
  delete run.left[id];
};
export type DungeonPaid = Pick<DungeonRun, "id" | "wonAt" | "rewards" | "owed">;
export const paidIn = ({ id, wonAt, rewards, owed }: DungeonRun): DungeonPaid => ({ id, wonAt, rewards, owed });
export const wonLater = (run: DungeonRun, id: string, day: string | undefined) => {
  if (day !== undefined && day > (run.wonOn[id] ?? "")) run.wonOn[id] = day;
};
const mayReturn = (run: DungeonRun, now: number) => Object.keys(run.gone).filter((id) => now - run.gone[id] < DUNGEON_GONE_MS);

export type DungeonKit = {
  ground: DungeonGround;
  random: () => number;
  topHp: (f: Fighter) => number;
  bar: number;
  spawn: (kind: MonsterKind, at: Spot, sealed?: boolean) => Monster;
  topOf: (m: Monster) => number;
  hpOf: (kind: MonsterKind) => number;
  carry: (f: Fighter, to: Spot) => void;
  safe: (f: Fighter, ms: number) => void;
  gearFor: (f: Fighter) => GearId;
};

const getUp = (run: DungeonRun, f: Fighter, share: number, kit: DungeonKit, events: FieldEvent[], by?: string) => {
  f.dead = false;
  f.hp = Math.max(1, Math.round(kit.topHp(f) * share));
  delete f.reviveSince;
  delete run.down[f.id];
  kit.safe(f, REVIVE_SAFE_MS);
  events.push({ kind: "revived", fighter: f.id, ...(by === undefined ? {} : { by }) });
};

export const standBeforeLeaving = (f: Fighter, topHp: number) => {
  if (!f.dead) return;
  f.dead = false;
  f.hp = Math.max(1, Math.round(topHp * LOST_LEAVES_SHARE));
};

const helpUp = (field: Field, run: DungeonRun, kit: DungeonKit, events: FieldEvent[]) => {
  const people = Object.values(field.fighters);
  for (const f of people) {
    if (!f.dead) continue;
    const helper = people.find((o) => !o.dead && !o.away && Math.hypot(o.x - f.x, o.z - f.z) <= REVIVE_REACH);
    if (!helper) {
      if (field.now - (run.helped[f.id] ?? 0) > REVIVE_GRACE_MS) delete f.reviveSince;
      continue;
    }
    run.helped[f.id] = field.now;
    f.reviveSince ??= field.now;
    if (field.now - f.reviveSince >= REVIVE_MS) getUp(run, f, REVIVE_SHARE, kit, events, helper.id);
  }
};

const spotIn = (field: Field, box: Box, kit: DungeonKit): Spot => {
  let best = { x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 };
  let bestGap = -1;
  for (let i = 0; i < 12; i++) {
    const at = { x: box.minX + 0.8 + kit.random() * (box.maxX - box.minX - 1.6), z: box.minZ + 0.8 + kit.random() * (box.maxZ - box.minZ - 1.6) };
    const gap = Math.min(...Object.values(field.fighters).map((f) => Math.hypot(f.x - at.x, f.z - at.z)), Infinity);
    if (gap >= 4) return at;
    if (gap > bestGap) {
      best = at;
      bestGap = gap;
    }
  }
  return best;
};

const sendWave = (field: Field, run: DungeonRun, kit: DungeonKit) => {
  const { kinds } = DUNGEON_CHAMBERS[run.chamber];
  const { box } = kit.ground.chambers[run.chamber];
  for (let i = 0; i < waveSize(run.size); i++) kit.spawn(kinds[i % kinds.length], spotIn(field, box, kit));
  run.wave += 1;
};

const carryAll = (field: Field, run: DungeonRun, to: Spot, kit: DungeonKit, events: FieldEvent[]) => {
  for (const [n, f] of Object.values(field.fighters).entries()) {
    if (f.dead) getUp(run, f, REVIVE_SHARE, kit, events);
    kit.carry(f, beside(to, n));
  }
};

const goOn = (field: Field, run: DungeonRun, kit: DungeonKit, events: FieldEvent[]) => {
  run.chamber += 1;
  run.wave = 0;
  if (run.chamber < DUNGEON_CHAMBERS.length) {
    if (run.chamber > 0) carryAll(field, run, kit.ground.chambers[run.chamber].arrive, kit, events);
    run.stage = "chamber";
    run.until = null;
    events.push({ kind: "temple", what: "chamber", n: run.chamber + 1 });
    sendWave(field, run, kit);
    return;
  }
  carryAll(field, run, kit.ground.hall.arrive, kit, events);
  run.stage = "rest";
  run.until = field.now + DUNGEON_REST_MS;
  run.healAt = field.now + REST_EVERY_MS;
  kit.spawn(IDOL_KIND, kit.ground.hall.idol, true);
  events.push({ kind: "temple", what: "rest" });
};

const restUp = (field: Field, run: DungeonRun, kit: DungeonKit, events: FieldEvent[]) => {
  if (field.now < run.healAt) return;
  run.healAt = field.now + REST_EVERY_MS;
  for (const f of Object.values(field.fighters)) {
    const most = kit.topHp(f);
    const healed = f.dead ? 0 : Math.min(most - f.hp, Math.ceil(most * REST_SHARE));
    if (healed <= 0) continue;
    f.hp += healed;
    events.push({ kind: "heal", fighter: f.id, by: f.id, healed, rest: true });
  }
};

const wakeArms = (field: Field, run: DungeonRun, kit: DungeonKit, events: FieldEvent[]) => {
  run.stage = "boss";
  run.until = null;
  run.mendAt = field.now + MEND_EVERY_MS;
  run.callAt = field.now + CALL_EVERY_MS;
  for (const [n, kind] of IDOL_ARM_KINDS.entries()) kit.spawn(kind, kit.ground.hall.arms[n]);
  events.push({ kind: "temple", what: "boss" });
};

const mend = (field: Field, run: DungeonRun, kit: DungeonKit) => {
  if (field.now < run.mendAt) return;
  run.mendAt = field.now + MEND_EVERY_MS;
  const healer = field.monsters.find((m) => m.kind === "idol-mend");
  if (!healer) return;
  const share = (m: Monster) => m.hp / kit.topOf(m);
  const hurt = field.monsters.filter((m) => isIdolArm(m.kind) && m !== healer && m.hp < kit.topOf(m)).sort((a, b) => share(a) - share(b))[0];
  if (!hurt) return;
  const healed = Math.min(kit.topOf(hurt) - hurt.hp, Math.round(kit.topOf(hurt) * MEND_SHARE));
  hurt.hp += healed;
  hurt.drained = { at: field.now, hp: healed, from: [] };
};

const call = (field: Field, run: DungeonRun, kit: DungeonKit) => {
  if (field.now < run.callAt) return;
  run.callAt = field.now + CALL_EVERY_MS;
  const caller = field.monsters.find((m) => m.kind === "idol-call");
  if (!caller) return;
  const out = field.monsters.filter((m) => m.called).length;
  for (let i = out; i < Math.min(run.size, out + CALLED_AT_ONCE); i++) {
    const added = kit.spawn("skeleton", { x: caller.x + (i % 2 === 0 ? -1.2 : 1.2), z: caller.z + 1.4 });
    added.called = true;
    added.hp = Math.round(added.hp / 2);
    added.top = added.hp;
  }
};

const fightIdol = (field: Field, run: DungeonRun, kit: DungeonKit, events: FieldEvent[]) => {
  const idol = field.monsters.find((m) => isIdol(m.kind));
  if (!idol) return;
  if (!run.awake) {
    if (field.monsters.some((m) => isIdolArm(m.kind))) {
      mend(field, run, kit);
      call(field, run, kit);
      return;
    }
    run.awake = true;
    delete idol.sealed;
    idol.hp = kit.hpOf(idol.kind);
    idol.top = idol.hp;
    idol.nextMoveAt = field.now + 1500;
    idol.nextStompAt = field.now + 1500;
    events.push({ kind: "temple", what: "wakes" });
    return;
  }
  if (idol.kind === IDOL_KIND && idol.hp <= kit.topOf(idol) * IDOL_ANGRY_SHARE) {
    idol.kind = ANGRY_IDOL_KIND;
    idol.move = null;
    idol.stompAt = null;
    idol.nextMoveAt = field.now + 1000;
    idol.nextStompAt = field.now + 1000;
    events.push({ kind: "temple", what: "angry" });
  }
};

const payOut = (run: DungeonRun, now: number, people: readonly Fighter[], kit: DungeonKit, events: FieldEvent[]) => {
  const rewards: Record<string, DungeonReward> = {};
  const today = sydneyDayKey(now);
  for (const f of people) {
    if (f.dead) getUp(run, f, REVIVE_SHARE, kit, events);
    const first = run.wonOn[f.id] !== today;
    const odds = first ? "first" : "later";
    const gear: GearId[] = [];
    if (kit.random() < GEAR_CHANCE[odds]) gear.push(kit.gearFor(f));
    if (kit.random() < MASK_CHANCE[odds]) gear.push(DUNGEON_MASK);
    for (const item of gear) events.push({ kind: "gear", item, to: f.id, x: f.x, z: f.z });
    rewards[f.id] = { exp: idolExp(kit.bar, first), gear, first };
  }
  Object.assign(run.rewards, rewards);
  events.push({ kind: "temple", what: "won", rewards });
  return rewards;
};

export const winDungeon = (field: Field, run: DungeonRun, kit: DungeonKit, events: FieldEvent[]) => {
  field.monsters = [];
  run.stage = "won";
  run.wonAt = field.now;
  run.until = field.now + DUNGEON_WON_MS;
  for (const id of mayReturn(run, field.now)) run.owed[id] = true;
  return payOut(run, field.now, Object.values(field.fighters), kit, events);
};

export const payOwed = (field: Field, run: DungeonRun, kit: DungeonKit, events: FieldEvent[]) => {
  const back = Object.values(field.fighters).filter((f) => run.owed[f.id]);
  for (const f of back) delete run.owed[f.id];
  return back.length === 0 ? {} : payOut(run, run.wonAt ?? field.now, back, kit, events);
};

export const runDungeon = (field: Field, run: DungeonRun, kit: DungeonKit, events: FieldEvent[]) => {
  const people = Object.values(field.fighters);
  const over = run.stage === "won" || run.stage === "lost";
  if (people.length === 0) {
    if (over && run.until !== null) run.until = Math.max(run.until, field.now + DUNGEON_LOST_MS);
    return;
  }
  if (!over) {
    helpUp(field, run, kit, events);
    if (people.every((f) => f.dead) && mayReturn(run, field.now).every((id) => run.down[id])) {
      run.stage = "lost";
      run.until = field.now + DUNGEON_LOST_MS;
      field.monsters = [];
      events.push({ kind: "temple", what: "lost" });
      return;
    }
  }
  const due = run.until !== null && field.now >= run.until;
  if (over) {
    if (!due) return;
    run.until = field.now + DUNGEON_LOST_MS;
    for (const f of people) {
      if (f.dead) getUp(run, f, LOST_LEAVES_SHARE, kit, events);
      events.push({ kind: "portal", fighter: f.id, to: "outpost" });
    }
    return;
  }
  if (run.stage === "onward" && due) goOn(field, run, kit, events);
  else if (run.stage === "rest") {
    restUp(field, run, kit, events);
    if (due) wakeArms(field, run, kit, events);
  } else if (run.stage === "boss") fightIdol(field, run, kit, events);
  else if (run.stage === "chamber" && field.monsters.length === 0) {
    if (run.wave < DUNGEON_WAVES) sendWave(field, run, kit);
    else {
      run.stage = "onward";
      run.until = field.now + DUNGEON_ONWARD_MS;
      events.push({ kind: "temple", what: "cleared", n: run.chamber + 1 });
    }
  }
};
