import type { Field, FieldEvent, Fighter, Monster, MonsterKind } from "./plains";
import { sydneyDayKey } from "./calendar";
import type { GearId } from "./plainsGear";
import { DUNGEON_DOOR, type DungeonPlace } from "./world";

type Spot = { x: number; z: number };
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

export const DUNGEON_LEVEL_SPREAD = 15;
const DUNGEON_MIN_PARTY = 2;
export const DUNGEON_READY_MS = 30_000;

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
const ANGRY_SHARE = 0.3;
export const KETTLE_KIND: MonsterKind = "cellar-kettle";
export const LANTERN_KIND: MonsterKind = "quarry-lantern";
export const BLUE_LANTERN_KIND: MonsterKind = "quarry-lantern-blue";
const MEND_EVERY_MS = 9000;
const MEND_SHARE = 0.06;
const CALL_EVERY_MS = 18_000;
const CALLED_AT_ONCE = 2;

const PARTY_HP: Readonly<Record<number, number>> = { 1: 0.25, 2: 0.46, 3: 0.72, 4: 1 };
const PARTY_WAVE: Readonly<Record<number, number>> = { 1: 2, 2: 3, 3: 5, 4: 6 };
const sizeOf = (size: number) => Math.max(1, Math.min(4, Math.round(size)));
export const waveSize = (size: number) => PARTY_WAVE[sizeOf(size)];

type Odds = { first: number; later: number };
type DungeonSpec = {
  minLevel: number;
  chambers: readonly { kinds: readonly MonsterKind[] }[];
  waves: number;
  hits: { mob: number; arm: number; boss: number };
  boss: MonsterKind;
  angry?: MonsterKind;
  arms: readonly MonsterKind[];
  lid?: { shutsAt: readonly number[]; helper: MonsterKind };
  exp: { rooms: number; boss: number; later: number; topLevel?: number };
  gear: Odds;
  prize?: Odds & { item: GearId };
};
export const DUNGEON_MASK: GearId = "idol-mask";
export const DUNGEON_COAT: GearId = "lamplighters-coat";
export const DUNGEON_SPECS: Record<DungeonPlace, DungeonSpec> = {
  temple: {
    minLevel: 30,
    chambers: [{ kinds: ["crab", "snake"] }, { kinds: ["skeleton", "mummy"] }, { kinds: ["stone-golem", "bat"] }],
    waves: 3,
    hits: { mob: 17, arm: 110, boss: 720 },
    boss: IDOL_KIND,
    angry: ANGRY_IDOL_KIND,
    arms: IDOL_ARM_KINDS,
    exp: { rooms: 0.06, boss: 0.59, later: 0.25 },
    gear: { first: 1 / 2, later: 1 / 10 },
    prize: { item: DUNGEON_MASK, first: 1 / 10, later: 1 / 50 },
  },
  cellar: {
    minLevel: 10,
    chambers: [{ kinds: ["mushroom", "slime"] }, { kinds: ["horned-mushroom", "blue-slime"] }],
    waves: 3,
    hits: { mob: 12, arm: 0, boss: 600 },
    boss: KETTLE_KIND,
    arms: [],
    lid: { shutsAt: [0.7, 0.35], helper: "slime" },
    exp: { rooms: 0.05, boss: 0.3, later: 0.25, topLevel: 30 },
    gear: { first: 1 / 4, later: 1 / 20 },
  },
  quarry: {
    minLevel: 50,
    chambers: [{ kinds: ["glow-worm", "pale-newt"] }, { kinds: ["crystal-crab", "boulder-bug"] }, { kinds: ["cave-wisp", "spiderling"] }],
    waves: 3,
    hits: { mob: 11, arm: 0, boss: 900 },
    boss: LANTERN_KIND,
    angry: BLUE_LANTERN_KIND,
    arms: [],
    lid: { shutsAt: [0.75, 0.45], helper: "cave-wisp" },
    exp: { rooms: 0.06, boss: 0.74, later: 0.15 },
    gear: { first: 1 / 2, later: 1 / 10 },
    prize: { item: DUNGEON_COAT, first: 1 / 10, later: 1 / 50 },
  },
};
const lastKinds = ({ boss, angry }: DungeonSpec) => (angry ? [boss, angry] : [boss]);
const LAST_KINDS: ReadonlySet<MonsterKind> = new Set(Object.values(DUNGEON_SPECS).flatMap(lastKinds));
export const isLastBoss = (kind: MonsterKind) => LAST_KINDS.has(kind);
export const lastBossKinds = (dungeon: DungeonPlace) => lastKinds(DUNGEON_SPECS[dungeon]);
export const dungeonKinds = (dungeon: DungeonPlace): readonly MonsterKind[] => {
  const spec = DUNGEON_SPECS[dungeon];
  return [...new Set([...spec.chambers.flatMap((chamber) => chamber.kinds), ...spec.arms, ...(spec.lid ? [spec.lid.helper] : []), ...lastKinds(spec)])];
};
export const dungeonHits = ({ hits }: DungeonSpec, kind: MonsterKind, size: number) => (isLastBoss(kind) ? hits.boss * PARTY_HP[sizeOf(size)] : isIdolArm(kind) ? hits.arm * PARTY_HP[sizeOf(size)] : hits.mob);

const TOUCH_AT_0 = 5;
const TOUCH_A_LEVEL = 2.08;
const touchAt = (level: number) => TOUCH_AT_0 + TOUCH_A_LEVEL * level;
export const levelStrength = (own: number, level: number | undefined) => (level === undefined ? 1 : touchAt(level) / touchAt(own));

export const paidLevel = ({ exp }: DungeonSpec, level: number) => Math.min(level, exp.topLevel ?? level);
export const mobExp = ({ exp, chambers, waves }: DungeonSpec, bar: number, size: number) => Math.round((bar * exp.rooms) / (chambers.length * waves * waveSize(size)));
export const bossExp = ({ exp }: DungeonSpec, bar: number, first: boolean) => Math.round(bar * exp.boss * (first ? 1 : exp.later));
export const dungeonLevel = (levels: readonly number[]) => Math.round(levels.reduce((sum, level) => sum + level, 0) / Math.max(1, levels.length));

type DungeonDay = { day: string; wins: number };
export const winsToday = (saved: DungeonDay | undefined, day: string) => (saved?.day === day ? saved.wins : 0);
export const afterWin = (saved: DungeonDay | undefined, day: string): DungeonDay => (saved && saved.day > day ? saved : { day, wins: winsToday(saved, day) + 1 });

export type DungeonMember = { userId: string; name: string; level: number; place?: string };
export type DungeonRefusal = { why: "needParty" | "needMore" | "needLeader" | "needLevel" | "needClose" | "needHere"; name?: string };
export const dungeonRefusal = (me: string, leader: string | null, members: readonly DungeonMember[], dungeon: DungeonPlace): DungeonRefusal | null => {
  if (leader === null) return { why: "needParty" };
  if (members.length < DUNGEON_MIN_PARTY) return { why: "needMore" };
  if (me !== leader) return { why: "needLeader", name: members.find((m) => m.userId === leader)?.name };
  const low = members.find((m) => m.level < DUNGEON_SPECS[dungeon].minLevel);
  if (low) return { why: "needLevel", name: low.name };
  const levels = members.map((m) => m.level);
  if (Math.max(...levels) - Math.min(...levels) > DUNGEON_LEVEL_SPREAD) return { why: "needClose" };
  const elsewhere = members.find((m) => m.place !== DUNGEON_DOOR[dungeon]);
  return elsewhere ? { why: "needHere", name: elsewhere.name } : null;
};

type DungeonRoom = { box: Box; arrive: Spot; painted: readonly Box[] };
export type DungeonGround = { chambers: readonly DungeonRoom[]; hall: DungeonRoom & { boss: Spot; arms: readonly Spot[] } };
export type DungeonStage = "chamber" | "onward" | "rest" | "boss" | "won" | "lost";
export type DungeonStart = { id: string; level: number; size: number; over?: boolean; copy?: number; since?: number };
export type DungeonRun = {
  dungeon: DungeonPlace;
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
  lids: number;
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
  | { kind: "temple"; what: "chamber" | "cleared" | "rest" | "boss" | "wakes" | "angry" | "shuts" | "opens" | "lost"; n?: number; dungeon?: DungeonPlace }
  | { kind: "temple"; what: "won"; rewards: Record<string, DungeonReward>; dungeon?: DungeonPlace }
  | { kind: "down"; fighter: string }
  | { kind: "revived"; fighter: string; by?: string };

export type DungeonSeen = { stage: DungeonStage; chamber: number; wave: number; left: number; arms: number; awake: boolean; shut?: true; dungeon?: DungeonPlace; until?: number };
export const dungeonSeen = (field: Pick<Field, "dungeon" | "monsters">): DungeonSeen | null => {
  const run = field.dungeon;
  if (!run) return null;
  return {
    stage: run.stage,
    chamber: run.chamber,
    wave: run.wave,
    dungeon: run.dungeon,
    left: field.monsters.filter((m) => !isLastBoss(m.kind) && !isIdolArm(m.kind)).length,
    arms: field.monsters.filter((m) => isIdolArm(m.kind)).length,
    awake: run.awake,
    ...(run.awake && field.monsters.some((m) => m.sealed) ? { shut: true as const } : {}),
    ...(run.until === null ? {} : { until: run.until }),
  };
};

export const startDungeon = (dungeon: DungeonPlace, start: DungeonStart, now: number): DungeonRun => ({
  dungeon,
  id: start.id,
  since: start.since ?? 0,
  wonAt: null,
  level: start.level,
  size: sizeOf(start.size),
  stage: start.over ? "won" : "onward",
  chamber: start.over ? DUNGEON_SPECS[dungeon].chambers.length : -1,
  wave: 0,
  until: now + (start.over ? DUNGEON_WON_MS : DUNGEON_GATHER_MS),
  healAt: now,
  mendAt: now,
  callAt: now,
  awake: start.over === true,
  lids: 0,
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

const roomNow = (run: Pick<DungeonRun, "chamber">, ground: DungeonGround): DungeonRoom => (run.chamber >= ground.chambers.length ? ground.hall : ground.chambers[Math.max(0, run.chamber)]);
export const otherRooms = (run: Pick<DungeonRun, "chamber">, ground: DungeonGround): readonly Box[] => {
  const here = roomNow(run, ground);
  return [...ground.chambers, ground.hall].flatMap((room) => (room === here ? [] : room.painted));
};
export const isWithParty = (run: Pick<DungeonRun, "chamber">, ground: DungeonGround, { x, z }: Spot) => {
  const { box } = roomNow(run, ground);
  return x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
};
export const leaveDungeon = (run: DungeonRun, id: string) => {
  const before = run.size;
  run.size = sizeOf(run.size - 1);
  run.left[id] = before - run.size;
};
/** Back in the run: a boss or arm is brought to the health this party calls for, less any damage done. */
export const returnToDungeon = (run: DungeonRun, id: string, monsters: readonly Monster[], hpFor: (kind: MonsterKind) => number) => {
  run.size = sizeOf(run.size + (run.left[id] ?? 0));
  delete run.left[id];
  for (const m of monsters) {
    if (m.top === undefined || !(isLastBoss(m.kind) || isIdolArm(m.kind))) continue;
    const short = Math.max(0, hpFor(m.kind) - m.top);
    m.hp += short;
    m.top += short;
  }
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
  isOpen: (at: Spot) => boolean;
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
  for (let i = 0; i < 16; i++) {
    const at = { x: box.minX + 0.8 + kit.random() * (box.maxX - box.minX - 1.6), z: box.minZ + 0.8 + kit.random() * (box.maxZ - box.minZ - 1.6) };
    if (!kit.isOpen(at)) continue;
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
  const { kinds } = DUNGEON_SPECS[run.dungeon].chambers[run.chamber];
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
  const { dungeon } = run;
  const { chambers, boss } = DUNGEON_SPECS[dungeon];
  run.chamber += 1;
  run.wave = 0;
  if (run.chamber < chambers.length) {
    if (run.chamber > 0) carryAll(field, run, kit.ground.chambers[run.chamber].arrive, kit, events);
    run.stage = "chamber";
    run.until = null;
    events.push({ kind: "temple", what: "chamber", n: run.chamber + 1, dungeon });
    sendWave(field, run, kit);
    return;
  }
  carryAll(field, run, kit.ground.hall.arrive, kit, events);
  run.stage = "rest";
  run.until = field.now + DUNGEON_REST_MS;
  run.healAt = field.now + REST_EVERY_MS;
  kit.spawn(boss, kit.ground.hall.boss, true);
  events.push({ kind: "temple", what: "rest", dungeon });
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

const wake = (field: Field, run: DungeonRun, boss: Monster, kit: DungeonKit) => {
  run.awake = true;
  delete boss.sealed;
  boss.hp = kit.hpOf(boss.kind);
  boss.top = boss.hp;
  boss.nextMoveAt = field.now + 1500;
  boss.nextStompAt = field.now + 1500;
};

const startBoss = (field: Field, run: DungeonRun, kit: DungeonKit, events: FieldEvent[]) => {
  const { arms } = DUNGEON_SPECS[run.dungeon];
  run.stage = "boss";
  run.until = null;
  run.mendAt = field.now + MEND_EVERY_MS;
  run.callAt = field.now + CALL_EVERY_MS;
  for (const [n, kind] of arms.entries()) kit.spawn(kind, kit.ground.hall.arms[n]);
  const boss = field.monsters.find((m) => isLastBoss(m.kind));
  if (boss && arms.length === 0) wake(field, run, boss, kit);
  events.push({ kind: "temple", what: "boss", dungeon: run.dungeon });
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

const HELPER_SHARE = 1 / 2;
const spawnHelper = (kit: DungeonKit, kind: MonsterKind, beside: Spot, n: number) => {
  const added = kit.spawn(kind, { x: beside.x + (n % 2 === 0 ? -1.2 : 1.2) * (1 + Math.floor(n / 2)), z: beside.z + 1.4 });
  added.called = true;
  added.hp = Math.round(added.hp * HELPER_SHARE);
  added.top = added.hp;
};

const call = (field: Field, run: DungeonRun, kit: DungeonKit) => {
  if (field.now < run.callAt) return;
  run.callAt = field.now + CALL_EVERY_MS;
  const caller = field.monsters.find((m) => m.kind === "idol-call");
  if (!caller) return;
  const out = field.monsters.filter((m) => m.called).length;
  for (let i = out; i < Math.min(run.size, out + CALLED_AT_ONCE); i++) spawnHelper(kit, "skeleton", caller, i % CALLED_AT_ONCE);
};

const holdStill = (field: Field, boss: Monster, ms: number) => {
  boss.move = null;
  boss.stompAt = null;
  delete boss.stompAgain;
  boss.nextMoveAt = field.now + ms;
  boss.nextStompAt = field.now + ms;
};

const mindLid = (field: Field, run: DungeonRun, boss: Monster, lid: NonNullable<DungeonSpec["lid"]>, kit: DungeonKit, events: FieldEvent[]) => {
  if (boss.sealed) {
    if (field.monsters.some((m) => m.called)) return;
    delete boss.sealed;
    holdStill(field, boss, 1500);
    events.push({ kind: "temple", what: "opens", dungeon: run.dungeon });
    return;
  }
  const passed = lid.shutsAt.filter((share) => boss.hp <= kit.topOf(boss) * share).length;
  if (passed <= run.lids) return;
  run.lids = passed;
  boss.sealed = true;
  holdStill(field, boss, 1500);
  for (let n = 0; n < waveSize(run.size); n++) spawnHelper(kit, lid.helper, boss, n);
  events.push({ kind: "temple", what: "shuts", dungeon: run.dungeon });
};

const fightBoss = (field: Field, run: DungeonRun, kit: DungeonKit, events: FieldEvent[]) => {
  const { angry, lid } = DUNGEON_SPECS[run.dungeon];
  const boss = field.monsters.find((m) => isLastBoss(m.kind));
  if (!boss) return;
  if (!run.awake) {
    if (field.monsters.some((m) => isIdolArm(m.kind))) {
      mend(field, run, kit);
      call(field, run, kit);
      return;
    }
    wake(field, run, boss, kit);
    events.push({ kind: "temple", what: "wakes", dungeon: run.dungeon });
    return;
  }
  if (lid) mindLid(field, run, boss, lid, kit, events);
  if (angry && !boss.sealed && boss.kind !== angry && boss.hp <= kit.topOf(boss) * ANGRY_SHARE) {
    boss.kind = angry;
    holdStill(field, boss, 1000);
    events.push({ kind: "temple", what: "angry", dungeon: run.dungeon });
  }
};

const payOut = (run: DungeonRun, now: number, people: readonly Fighter[], kit: DungeonKit, events: FieldEvent[]) => {
  const rewards: Record<string, DungeonReward> = {};
  const today = sydneyDayKey(now);
  const spec = DUNGEON_SPECS[run.dungeon];
  for (const f of people) {
    if (f.dead) getUp(run, f, REVIVE_SHARE, kit, events);
    const first = run.wonOn[f.id] !== today;
    const odds = first ? "first" : "later";
    const gear: GearId[] = [];
    if (kit.random() < spec.gear[odds]) gear.push(kit.gearFor(f));
    if (spec.prize && kit.random() < spec.prize[odds]) gear.push(spec.prize.item);
    for (const item of gear) events.push({ kind: "gear", item, to: f.id, x: f.x, z: f.z });
    rewards[f.id] = { exp: bossExp(spec, kit.bar, first), gear, first };
  }
  Object.assign(run.rewards, rewards);
  events.push({ kind: "temple", what: "won", rewards, dungeon: run.dungeon });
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
      events.push({ kind: "temple", what: "lost", dungeon: run.dungeon });
      return;
    }
  }
  const due = run.until !== null && field.now >= run.until;
  if (over) {
    if (!due) return;
    run.until = field.now + DUNGEON_LOST_MS;
    for (const f of people) {
      if (f.dead) getUp(run, f, LOST_LEAVES_SHARE, kit, events);
      events.push({ kind: "portal", fighter: f.id, to: DUNGEON_DOOR[run.dungeon] });
    }
    return;
  }
  if (run.stage === "onward" && due) goOn(field, run, kit, events);
  else if (run.stage === "rest") {
    restUp(field, run, kit, events);
    if (due) startBoss(field, run, kit, events);
  } else if (run.stage === "boss") fightBoss(field, run, kit, events);
  else if (run.stage === "chamber" && field.monsters.length === 0) {
    if (run.wave < DUNGEON_SPECS[run.dungeon].waves) sendWave(field, run, kit);
    else {
      run.stage = "onward";
      run.until = field.now + DUNGEON_ONWARD_MS;
      events.push({ kind: "temple", what: "cleared", n: run.chamber + 1, dungeon: run.dungeon });
    }
  }
};
