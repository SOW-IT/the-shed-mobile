import { HIT_AT_MS, miniOn, monsterSetOf, MONSTERS, PLAINS, plainKind, SWING_MS, TRAIN_PASS_MS, TRAIN_WARN_MS, type PlainsMap } from "../../../shared/plains";
import { ULTIMATES, type UltimateId } from "../../../shared/plainsUltimates";
import { isHawkSkill, JOB_SKILL_IDS, JOB_SKILL_TABLE, jobRadius, starfall, stormWall, type Job, type JobSkillId } from "../../../shared/plainsJobs";
import { DUNGEON_SPECS, dungeonKinds, isLastBoss } from "../../../shared/plainsDungeon";
import { isDungeonPlace } from "../../../shared/world";
import { darkTestView } from "./darkTest";
import { previewFrame, previewLoopMs } from "./moveTimeline";
import type { SeenFighter, SeenMonster } from "../../../shared/plainsRoom";
import { MOVING_ZONES } from "./fieldEffects";
import type { Effect, FieldView } from "./usePlainsRoom";

// Two 6s laps after warmup, 15 swings. No room randomness, network stalls or deaths.
const LAP_MS = 6000;
const WARMUP_MS = 3000;
const SAMPLE_MS = 2 * LAP_MS;
const EPOCH = 10_000_000;
// One train per lap. Its nose reaches the tunnel after the warning, then the lane clears.
const trainAt = (elapsed: number) => {
  const phase = elapsed % LAP_MS;
  return phase < TRAIN_WARN_MS + TRAIN_PASS_MS ? { "0": EPOCH + elapsed - phase + TRAIN_WARN_MS } : undefined;
};

type Spot = { x: number; z: number };
/** Four spells over and over: two Fireballs, an Arcane Orb and a Sanctuary. */
const spellsAt = (elapsed: number, me: { x: number; z: number }): Effect[] => {
  const at = (every: number, start: number) => EPOCH + elapsed - ((elapsed - start + 10 * every) % every);
  const from = { x: me.x, z: me.z };
  return [
    { id: 1, kind: "shot", shot: "fireball", from, to: { x: me.x + 3.2, z: me.z - 0.6 }, at: at(1100, 0), by: "me", burst: 1.4 },
    { id: 2, kind: "shot", shot: "fireball", from, to: { x: me.x - 2.6, z: me.z + 1.7 }, at: at(1100, 550), by: "me", burst: 1.4, heavy: true },
    { id: 3, kind: "zone", skill: "arcaneorb", ...from, heading: -Math.PI / 2 - 0.3, size: 0.9, lasts: 1500, at: at(2400, 300) },
    { id: 4, kind: "zone", skill: "sanctuary", x: me.x + 3.6, z: me.z + 2.4, heading: 0, size: 1.8, lasts: 2600, at: at(4000, 900) },
  ];
};

/** Where the bench's fighter is on their lap. */
const lapSpot = (elapsed: number): Spot => ({ x: 1 + 2 * Math.sin((elapsed * 2 * Math.PI) / LAP_MS), z: Math.cos((elapsed * 2 * Math.PI) / LAP_MS) });
/** Where the `n`th player of a party stands round them. */
const besideLap = (n: number) => (elapsed: number): Spot => {
  const { x, z } = lapSpot(elapsed);
  return { x: x + [0, -1.8, 1.9, 0.4][n], z: z + [0, 0.9, 1.1, -1.4][n] };
};

/** Where the `i`th monster of the fight is: four close round the fighter, the rest circling further out. */
const monsterSpot = (elapsed: number, i: number) => {
  const { x, z } = lapSpot(elapsed);
  const angle = i < 4 ? ((i + 1) * Math.PI) / 2 : (elapsed * 2 * Math.PI) / LAP_MS + ((i - 4) * Math.PI) / 6;
  const radius = i < 4 ? 1.2 : 3.2;
  return { x: x + Math.sin(angle) * radius, z: z + Math.cos(angle) * radius, heading: angle + Math.PI };
};

const ownMonsters = (map: PlainsMap) => {
  if (!isDungeonPlace(map)) return { kinds: PLAINS[map].monsters, boss: PLAINS[map].boss?.kind };
  return { kinds: dungeonKinds(map).filter((kind) => !isLastBoss(kind)), boss: DUNGEON_SPECS[map].boss };
};

/** `spells`: the fight with the map's own monsters, its boss among them, and spells. */
export const crowdView = (elapsed: number, fight: boolean, map: PlainsMap = "ruins3", spells = false): FieldView => {
  const now = EPOCH + elapsed;
  const view = darkTestView("alone", now, false);
  const turn = elapsed * 2 * Math.PI / LAP_MS;
  const { x, z } = lapSpot(elapsed);
  const swing = now - elapsed % SWING_MS;
  const hit = swing + HIT_AT_MS - (now < swing + HIT_AT_MS ? SWING_MS : 0);
  const target = 1 + Math.floor(elapsed / 2400) % 4;
  const { kinds, boss } = ownMonsters(map);
  const heading = fight ? target * Math.PI / 2 : Math.atan2(2 * Math.cos(turn), -Math.sin(turn));
  return {
    ...view,
    effects: spells ? spellsAt(elapsed, { x, z }) : view.effects,
    ...(map === "metro1" ? { trains: trainAt(elapsed) } : {}),
    me: { ...view.me, walking: true, x, z, heading, swingAt: fight ? swing : null, lockedOn: fight ? target : null },
    monsters: fight ? Array.from({ length: 16 }, (_, i) => {
      const kind = (i === 12 ? boss : undefined) ?? kinds[i % kinds.length];
      const base = spells && kind ? { ...view.monsters[i % 4], kind } : view.monsters[i % 4];
      const hp = MONSTERS[base.kind].hp;
      return {
        ...base, id: i + 1, moving: true, ...monsterSpot(elapsed, i),
        hp: i + 1 === target ? Math.ceil(hp / 2) : hp,
        hitAt: i + 1 === target ? hit : 0,
      };
    }) : [],
  };
};

/** How long a hit's number is up, and how many are up at once in a party's fight. */
const NUMBER_MS = 800;
const NUMBERS = 10;

/**
 * A party's hits landing one after another, every third a critical one: the numbers cost more on screen than anything
 * else there. Each stays where its monster was hit, as a real one does, so nothing about it changes while it is up.
 */
const numbersOn = (view: FieldView): Effect[] =>
  view.monsters.slice(0, NUMBERS).map((_, n) => {
    const ahead = (n * NUMBER_MS) / NUMBERS;
    const nth = Math.floor((view.now + ahead) / NUMBER_MS);
    const at = nth * NUMBER_MS - ahead;
    const { x, z } = monsterSpot(at - EPOCH, n);
    return { id: 1000 + n + NUMBERS * (nth % 2), kind: "damage", at, x, z, text: String(120 + n), mine: false, ...(n % 3 === 0 ? { crit: true } : {}) };
  });

/** `view` with nine others round the fighter: a full party, each with an edge of light of their own on a lit map. */
export const withParty = (view: FieldView): FieldView => ({
  ...view,
  effects: [...view.effects, ...numbersOn(view)],
  others: Array.from({ length: 9 }, (_, i) => {
    const angle = (i * 2 * Math.PI) / 9;
    return { ...view.me, id: `mate${i}`, name: `Mate ${i + 1}`, x: view.me.x + 2.2 * Math.sin(angle), z: view.me.z + 2.2 * Math.cos(angle), lockedOn: null };
  }),
});

/** The four classes' skills shown first, one to a caster in a raid. */
const RAID: readonly { job: Job; skill: JobSkillId }[] = [{ job: "warrior", skill: "earthquake" }, { job: "mage", skill: "meteorshower" }, { job: "archer", skill: "starfall" }, { job: "rogue", skill: "shadowarmy" }];
/** When in a hawk skill's lap its hawk is out. */
const HAWK_COMES_MS = 300;
/** Kept for what a skill leaves on the ground, before a scene plays it again. */
const LEAVES_MS = 2400;

/** One skill as the Moves card plays it, at a rank and on the field, `at` its caster: over and over, `leavesMs` apart. What the time before left is still there. */
const played = (job: Job, skill: JobSkillId, elapsed: number, rank: number, at: Spot, id: string, first: number, { leavesMs = LEAVES_MS, ahead = 0, was }: { leavesMs?: number; /** How far into its lap it is at the start. */ ahead?: number; /** Where its caster was at a moment, for one who walks: what they cast stays where it was cast. */ was?: (elapsed: number) => Spot } = {}) => {
  const lap = previewLoopMs(job, skill) + leavesMs;
  const played = elapsed + ahead;
  const t = played % lap;
  const start = EPOCH + elapsed - t;
  const { fighter, snails, aim, effects } = previewFrame(job, skill, t);
  const begun = previewFrame(job, skill, 0).fighter;
  const moved = <T extends { x: number; z: number }>(spot: T): T => ({ ...spot, x: spot.x - begun.x + at.x, z: spot.z - begun.z + at.z });
  const later = (ms: number | null | undefined) => (ms === null || ms === undefined ? ms : start + ms);
  const caster: SeenFighter = {
    ...moved(fighter), id, level: 60, hp: 540, charging: later(fighter.charging),
    ...(fighter.cast ? { cast: { ...fighter.cast, at: start + fighter.cast.at } } : {}),
    swingAt: fighter.swingAt === null ? null : start + fighter.swingAt,
    ...Object.fromEntries((["wallUntil", "shieldUntil", "wardUntil", "rallyUntil", "primedUntil", "sureUntil"] as const).flatMap((key) => (fighter[key] === undefined ? [] : [[key, start + fighter[key]]]))),
    ...(isHawkSkill(skill) && t >= HAWK_COMES_MS ? { hawk: { skill, until: start + previewLoopMs(job, skill), on: null } } : {}),
    ...(fighter.shadows ? { shadows: { ...fighter.shadows, at: start + fighter.shadows.at, until: start + fighter.shadows.until } } : {}),
  };
  const before = played > lap ? previewFrame(job, skill, lap).effects.map((effect) => ({ ...effect, id: effect.id + 50, at: effect.at - lap })) : [];
  const shown = [...before, ...effects].map((effect): Effect => {
    const placed = { ...effect, id: first + effect.id + 100 * (Math.floor(played / lap) % 2), at: start + effect.at };
    const stood = was?.(placed.at - EPOCH) ?? at;
    const moved = <T extends Spot>(spot: T): T => ({ ...spot, x: spot.x - begun.x + stood.x, z: spot.z - begun.z + stood.z });
    if (placed.kind === "zone") return { ...moved(placed), size: (skill === "stormwall" ? stormWall(rank).length : jobRadius(skill, rank)) || placed.size, ...(MOVING_ZONES.includes(skill) ? { by: id } : {}), ...(id === "me" ? {} : { caster: id }) };
    if (placed.kind === "call") return { ...placed, by: id };
    if (placed.kind === "shot") return { ...placed, by: id, from: moved(placed.from), to: moved(placed.to) };
    if (placed.kind === "stomp") return { ...moved(placed), by: id };
    return placed.kind === "trail" || placed.kind === "gale" ? { ...placed, from: moved(placed.from), to: moved(placed.to), ...(id === "me" ? {} : { caster: id }) } : "x" in placed ? moved(placed) : placed;
  });
  return { caster, snails: snails.map(moved), aim: aim ? moved(aim) : null, effects: shown };
};

/** Any class skill on any map, played over and over at `rank` among that map's monsters. */
export const skillView = (elapsed: number, map: PlainsMap, skill: JobSkillId, rank: number): FieldView => {
  const view = darkTestView("alone", EPOCH + elapsed, false);
  const { caster, snails, aim, effects } = played(JOB_SKILL_TABLE[skill].job, skill, elapsed, rank, { x: view.me.x - 1.4, z: view.me.z }, "me", 1);
  const { kinds } = ownMonsters(map);
  return {
    ...view,
    me: { ...view.me, ...caster, look: view.me.look },
    effects,
    monsters: snails.map((snail, n) => ({ ...view.monsters[0], id: n + 1, kind: kinds[n % kinds.length], x: snail.x, z: snail.z, hp: MONSTERS[kinds[n % kinds.length]].hp, hitAt: snail.hitAt > 0 ? EPOCH + elapsed - (elapsed % (previewLoopMs(JOB_SKILL_TABLE[skill].job, skill) + LEAVES_MS)) + snail.hitAt : 0, stompAt: undefined })),
    skills: { ...view.skills, charging: caster.charging ?? null, charged: caster.charged ?? null, aim: aim ? { heading: caster.heading, spot: aim } : null, jobLearned: [{ id: skill, level: rank }] },
  };
};

const ULT_AT_MS = 500;
const ULT_LAP_MS = 5000;
/** How far the test page's Gale Arrow flies. */
const GALE_FLIES = 14;
/** An ultimate, played over and over: the first seconds of it, and its end. */
export const ultimateView = (elapsed: number, map: PlainsMap, skill: UltimateId): FieldView => {
  const now = EPOCH + elapsed;
  const t = elapsed % ULT_LAP_MS;
  const at = now - t + ULT_AT_MS;
  const view = darkTestView("alone", now, false);
  const [x, z] = [view.me.x - 1.4, view.me.z];
  const heading = Math.PI / 2;
  const { kinds } = ownMonsters(map);
  return {
    ...view,
    me: { ...view.me, x, z, heading, job: ULTIMATES[skill].job, ...(t >= ULT_AT_MS && t < ULT_LAP_MS - ULT_AT_MS ? { ultimate: { skill, at, until: at + ULT_LAP_MS - 2 * ULT_AT_MS } } : {}) },
    effects: skill === "galearrow" && t >= ULT_AT_MS ? [{ id: 1 + Math.floor(elapsed / ULT_LAP_MS), kind: "gale", from: { x, z }, to: { x: x + GALE_FLIES, z }, heading, at }] : [],
    monsters: [2.2, 3.4].map((far, n) => ({ ...view.monsters[0], id: n + 1, kind: kinds[n % kinds.length], x: x + far, z: z + 0.3 * n, hp: MONSTERS[kinds[n % kinds.length]].hp })),
  };
};

/** Every class skill of yours at rank 5: your own effects are drawn at the rank you have learned. */
const ALL_LEARNED = JOB_SKILL_IDS.map((id) => ({ id, level: 5 }));
const trained = (view: FieldView): FieldView["skills"] => ({ ...view.skills, jobLearned: ALL_LEARNED });

/** The bench's fight with four players in it, each casting their class's strongest over and over: the most the game draws at once. */
export const raidView = (elapsed: number, map: PlainsMap): FieldView => {
  const crowd = crowdView(elapsed, true, map, true);
  const cast = RAID.map(({ job, skill }, n) => played(job, skill, elapsed, 5, besideLap(n)(elapsed), n === 0 ? "me" : `mate${n}`, 1000 * (n + 1), { leavesMs: 0, ahead: 900 * n, was: besideLap(n) }));
  return {
    ...crowd,
    me: { ...crowd.me, ...cast[0].caster, look: crowd.me.look },
    others: cast.slice(1).map(({ caster }, n) => ({ ...caster, name: `Mate ${n + 1}` })),
    skills: trained(crowd),
    effects: cast.flatMap(({ effects }) => effects),
  };
};

/** Every class skill, by class, in the order they are learned: what `rotaView` goes through. */
const BY_JOB = RAID.map(({ job }) => ({ job, skills: JOB_SKILL_IDS.filter((skill) => JOB_SKILL_TABLE[skill].job === job) }));
/** How long a player on the rota takes over each skill, and how many of them one sample is long enough for. */
const ROTA_MS = 1500;
const ROTA_EACH = 8;
/** One player going through all their class's skills from the `part`th eight of them, the last one's effects still there as the next begins. */
const onRota = (n: number, elapsed: number, part: number, was: (elapsed: number) => Spot) => {
  const { job, skills } = BY_JOB[n];
  const mine = elapsed + 400 * n;
  const turn = Math.floor(mine / ROTA_MS);
  const nth = (k: number) => skills[(part * ROTA_EACH + k + skills.length) % skills.length];
  const play = (k: number, t: number) => played(job, nth(k), elapsed, 5, was(elapsed), n === 0 ? "me" : `mate${n}`, 1000 * (n + 1) + 200 * (((k % 4) + 4) % 4), { ahead: t - elapsed, was });
  const now = play(turn, mine - turn * ROTA_MS);
  const before = play(turn - 1, mine - (turn - 1) * ROTA_MS);
  return { caster: now.caster, effects: [...before.effects, ...now.effects] };
};
/** The bench's fight with four players going through all their skills: `part` 0 to 2 for every one of them. */
export const rotaView = (elapsed: number, map: PlainsMap, part: number): FieldView => {
  const crowd = crowdView(elapsed, true, map, true);
  const cast = BY_JOB.map((_, n) => onRota(n, elapsed, part, besideLap(n)));
  return { ...crowd, me: { ...crowd.me, ...cast[0].caster, look: crowd.me.look }, others: cast.slice(1).map(({ caster }, n) => ({ ...caster, name: `Mate ${n + 1}` })), skills: trained(crowd), effects: cast.flatMap(({ effects }) => effects) };
};
/** An everyday fight: one player and five monsters, class by class with `part` (0 to 3). */
export const duelView = (elapsed: number, map: PlainsMap, part: number): FieldView => {
  const crowd = crowdView(elapsed, true, map, true);
  const { caster, effects } = onRota(part % BY_JOB.length, elapsed, 1, lapSpot);
  return { ...crowd, me: { ...crowd.me, ...caster, id: crowd.me.id, look: crowd.me.look }, others: [], skills: trained(crowd), monsters: crowd.monsters.slice(0, 5), effects: effects.map((effect) => ("by" in effect || "caster" in effect ? { ...effect, by: "by" in effect ? crowd.me.id : undefined, caster: undefined } : effect) as Effect) };
};

/** What `warnView` can show, each held at a moment of its own by `at=`. */
export const WARNINGS = ["stomp", "breath", "avalanche", "leap", "dive", "strafe", "pickups", "gate"] as const;
type Warning = (typeof WARNINGS)[number];
/** When, in ms, each warning begins. */
const WARN_AT = 3000;
/** The brightest skills there are, each at its brightest, for a warning to be read over. */
export const UNDER = ["rage", "meteorshower", "pyroblast", "earthquake", "smokescreen"] as const;
type Under = (typeof UNDER)[number];
const underIt = (now: number, under: Under | undefined, { x, z }: { x: number; z: number }): { me: Partial<FieldView["me"]>; effects: Effect[] } => {
  if (under === undefined) return { me: {}, effects: [] };
  if (under === "rage") return { me: { job: "warrior", ultimate: { skill: "rage", at: now - 700, until: now + 5000 } }, effects: [] };
  if (under === "pyroblast") return { me: { job: "mage" }, effects: [{ id: 90, kind: "shot", shot: "fireball", cast: "pyroblast", from: { x: x - 3, z }, to: { x, z }, at: now - 340, by: "me", burst: jobRadius("pyroblast", 5) }] };
  // A whole party's cloud, just burst open: at its thickest.
  if (under === "smokescreen") return { me: { job: "rogue" }, effects: [{ id: 90, kind: "zone", skill: under, x, z, heading: Math.PI / 2, size: jobRadius(under, 5), lasts: 5000, at: now - 320 }] };
  const lasts = under === "meteorshower" ? starfall(5, under).lastsMs : 500;
  return { me: { job: under === "earthquake" ? "warrior" : "mage" }, effects: [{ id: 90, kind: "zone", skill: under, x, z, heading: Math.PI / 2, size: jobRadius(under, 5), lasts, at: now - lasts - 130 }] };
};

/** One of the boss's attacks, another monster's, or what a kill leaves, on a map of its own: to see that each can be read there. A Fireball bursts beside it. */
export const warnView = (elapsed: number, map: PlainsMap, warning: Warning, under?: Under): FieldView => {
  const now = EPOCH + elapsed;
  const at = EPOCH + WARN_AT;
  const view = darkTestView("alone", now, false);
  const boss = ownMonsters(map).boss ?? "great-yeti";
  const gate = PLAINS[map].portals[0] ?? { x: 0, z: 0 };
  const me = { ...view.me, ...(warning === "gate" ? { x: gate.x * 0.8, z: gate.z * 0.8 } : { x: 1.6, z: 1.2 }) };
  const from = { x: 5, z: 0.4 };
  const monster = (id: number, kind: SeenMonster["kind"], spot: { x: number; z: number }, over: Partial<SeenMonster> = {}): SeenMonster => ({ ...view.monsters[0], id, kind, ...spot, hp: MONSTERS[kind].hp, stompAt: undefined, ...over });
  const to = { x: me.x + 0.2, z: me.z + 0.2 };
  const attack = warning === "breath" || warning === "avalanche" || warning === "leap" ? { move: { kind: warning, at, from, to } } : warning === "stomp" ? { stompAt: at } : {};
  const cast = underIt(now, under, { x: me.x, z: me.z });
  const drop = { x: 3.4, z: 2.6 };
  const newest = [...ownMonsters(map).kinds].sort((a, b) => monsterSetOf(b) - monsterSetOf(a)).find((kind) => monsterSetOf(kind) > 0);
  const effects: Effect[] =
    warning === "pickups"
      ? [
          ...cast.effects,
          { id: 1, kind: "spoil", item: newest ? MONSTERS[newest].spoil.id : "yeti-fur", ...drop, at },
          { id: 2, kind: "exp", amount: 1840, x: 0.2, z: 2.8, at },
          { id: 3, kind: "damage", x: 5, z: 0.4, text: "2104", at, mine: true, crit: true },
          { id: 4, kind: "damage", x: me.x, z: me.z, text: "118", at, mine: false },
          { id: 5, kind: "heal", fighter: "me", amount: 240, at },
          { id: 6, kind: "drop", item: "hunter-bow", to: "me", x: -1.6, z: 2.4, at },
        ]
      : under !== undefined ? cast.effects : [{ id: 1, kind: "shot", shot: "fireball", from: me, to: { x: from.x + 1.6, z: from.z + 1.4 }, at: now - 380, by: "me", burst: 1.4 }];
  return {
    ...view,
    me: { ...me, ...cast.me, walking: false },
    // Under it, a skill at rank 5: its brightest.
    skills: under === undefined || under === "rage" ? view.skills : { ...view.skills, jobLearned: [{ id: under, level: 5 }] },
    effects,
    monsters: [
      monster(1, boss, from, attack),
      monster(2, "yeti", { x: -2.4, z: 2.4 }, warning === "stomp" ? { stompAt: at } : {}),
      monster(3, "eagle", { x: -1.6, z: -1.4 }, warning === "dive" ? { move: { kind: "dive", at, from: { x: -1.6, z: -1.4 }, to, flyers: true } } : {}),
      ...(warning === "strafe" ? [monster(4, "hawk", { x: -1.6, z: 0.2 }, { move: { kind: "charge", at, from: { x: -1.6, z: 0.2 }, to: { x: me.x + 1.4, z: me.z }, flyers: true } })] : []),
    ],
  };
};

/** The map's mini boss standing, hit and dying, beside an ordinary one of its kind. A map without one shows the longest name there is. */
export const miniView = (elapsed: number, map: PlainsMap): FieldView => {
  const now = EPOCH + elapsed;
  const view = darkTestView("alone", now, false);
  const kind = miniOn(map) ?? "big-horned-mushroom";
  const monster = (id: number, of: SeenMonster["kind"], x: number, over: Partial<SeenMonster> = {}): SeenMonster => ({ ...view.monsters[0], id, kind: of, x, z: 0.6, hp: MONSTERS[of].hp, stompAt: undefined, ...over });
  return {
    ...view,
    me: { ...view.me, x: 0, z: 2.6, walking: false },
    monsters: [monster(1, kind, -4.6), monster(2, kind, 0, { hp: Math.ceil(MONSTERS[kind].hp / 2), hitAt: now - 40 }), monster(3, plainKind(kind), 2.4)],
    effects: [{ id: 1, kind: "corpse", monster: kind, x: 5, z: 0.6, at: now - 150 }, { id: 2, kind: "damage", x: 0, z: 2.6, text: "38", at: now - 90, mine: true }],
  };
};

const SAMPLED = { from: WARMUP_MS, to: WARMUP_MS + SAMPLE_MS };

/** The UI thread's own sample, timed by its own frames: a hitch in JS neither cuts it short nor hides one of its gaps. */
type UiSample = { first: number | null; last: number; gaps: number[]; done: boolean };
export const uiSample = (): UiSample => ({ first: null, last: 0, gaps: [], done: false });
/** One more UI frame, at `at` ms. */
export const uiFrame = (sample: UiSample, at: number) => {
  "worklet";
  if (sample.done) return;
  if (sample.first === null) sample.first = at;
  else if (sample.last - sample.first >= SAMPLED.from) sample.gaps.push(at - sample.last);
  sample.last = at;
  sample.done = at - sample.first >= SAMPLED.to;
};
/** How long to wait for a UI thread that is still sampling once JS is done, before calling its reading missing. */
const UI_WAIT_MS = 2000;
/** The UI thread's reading of its finished `gaps`, undefined while there's still one to wait for, or null if it never finished. */
export const uiRead = (gaps: readonly number[] | null, elapsed: number) => {
  if (gaps) return gapsRead(gaps);
  return elapsed > SAMPLED.to + UI_WAIT_MS ? null : undefined;
};

// JS animation callbacks, not GPU presents. Record only after the field is laid out.
/** How smooth these gaps between frames are, in ms: the average, the 95th in 100 and the worst. Null if there are none. */
const gapsRead = (gaps: readonly number[]) => {
  if (gaps.length === 0) return null;
  const sorted = [...gaps].sort((a, b) => a - b);
  const ms = sorted.reduce((sum, gap) => sum + gap, 0);
  return { fps: +((1000 * sorted.length) / ms).toFixed(1), meanMs: +(ms / sorted.length).toFixed(2), p95Ms: +sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(2), worstMs: +sorted[sorted.length - 1].toFixed(2), over33: sorted.filter((gap) => gap > 33.4).length };
};

/**
 * How long JS works in each frame, in ms, from the frame's start until React and all else it set going is done. Gaps
 * between frames can't be shorter than the screen's own (60 a second on a simulator); this can, so it tells how far
 * past that a phone with a faster screen could go. Counted only while `frameSample` counts. A frame whose end comes only
 * after the next has begun can't be told from the wait between them, so it is left out and counted as `late`.
 */
export const workSample = (idle: (done: () => void) => void, clock: () => number) => {
  const works: number[] = [];
  let waiting = false;
  let overran = false;
  let late = 0;
  return {
    begin: (elapsed: number) => {
      if (waiting) overran = true;
      if (waiting || elapsed < WARMUP_MS || elapsed > WARMUP_MS + SAMPLE_MS) return;
      waiting = true;
      overran = false;
      const began = clock();
      idle(() => {
        waiting = false;
        if (overran) late++;
        else works.push(clock() - began);
      });
    },
    read: () => {
      if (works.length === 0) return late === 0 ? null : { meanMs: null, p95Ms: null, late };
      const sorted = [...works].sort((a, b) => a - b);
      return { meanMs: +(sorted.reduce((sum, ms) => sum + ms, 0) / sorted.length).toFixed(2), p95Ms: +sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(2), late };
    },
  };
};

export const frameSample = () => {
  const gaps: number[] = [];
  let first: number | null = null;
  let last = 0;
  return (elapsed: number) => {
    if (elapsed < WARMUP_MS) return null;
    if (first === null) first = elapsed;
    else gaps.push(elapsed - last);
    last = elapsed;
    const ms = elapsed - first;
    if (ms < SAMPLE_MS) return null;
    return gapsRead(gaps);
  };
};
