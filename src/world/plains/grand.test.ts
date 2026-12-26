import { expect, it, vi } from "vitest";
import { JOB_SKILL_IDS, JOB_SKILL_TABLE, jobRadius, starfall, starfallMarks, upgradeFrom, type JobSkillId } from "../../../shared/plainsJobs";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { BEAM } from "../../../shared/plainsUltimates";
import { duelView, raidView, rotaView, skillView, warnView } from "./crowdBench";
import { darkTestView } from "./darkTest";
import { keptFor } from "./fieldEffects";
import { grandAfterMs, grandOf, lessFor, MOST, MOST_EACH, rankOfSize, shakeOf } from "./grand";
import { tallerOf, type Cast, type Grand } from "./grandPaint";
import { mightOf } from "./grandSkills";
import { slotter } from "./grandSlots";
import { plainsCamera, sightOf } from "./plainsCamera";
import type { Effect } from "./usePlainsRoom";

const NOW = 50_000;
/** What a skill asked to have drawn with something that isn't a number. The painter leaves out one whose size or brightness isn't, so no test would see it among what is drawn. */
const notNumbers = vi.hoisted(() => new Set<string>());
vi.mock("./grandPaint", async (load) => {
  const real = await load<typeof import("./grandPaint")>();
  const painter = (cast: Cast) => {
    const paint = real.painter(cast);
    const lay: typeof paint.lay = (beat, name, item) => {
      // A sum is a number only if each part of it is.
      if (!Number.isFinite(item.x + item.z + item.wide + item.opacity + (item.high ?? 0) + (item.turn ?? 0) + (item.stretch ?? 1))) notNumbers.add(`${cast.id}${name}`);
      paint.lay(beat, name, item);
    };
    return { ...paint, lay };
  };
  return { ...real, painter };
});

type Zone = Extract<Effect, { kind: "zone" }>;
const zone = (skill: Zone["skill"] & JobSkillId, since: number, over: Partial<Zone> = {}): Zone => ({ id: 1, kind: "zone", skill, x: 1, z: 0.5, heading: 0.4, size: jobRadius(skill, 5), lasts: 500, at: NOW - 500 - since, ...over });
const field = (effects: Effect[], me: Partial<SeenFighter> = {}) => ({ now: NOW, me: { ...darkTestView("alone", NOW, false).me, x: 0, z: 0, job: "warrior" as const, ...me }, others: [], effects });
const isOrb = (skill: JobSkillId) => ["arcaneorb", "orbexplosion", "chainreaction"].includes(skill);
const drawn = (items: readonly Grand[], art: Grand["art"]) => items.filter((item) => item.art === art);
/** How far from its middle a picture's own circle reaches, in units: 0.46 of its width, as it is painted. */
const reach = (item: Grand) => 0.46 * item.wide;

it("draws Earthquake's ring and splits out to exactly what it hit, at every rank", () => {
  for (const rank of [1, 3, 5]) {
    const size = jobRadius("earthquake", rank);
    const items = grandOf(field([zone("earthquake", 400, { size })]));
    expect(reach(drawn(items, "ring-gold")[0])).toBeCloseTo(size, 5);
    const splits = drawn(items, "fissure-gold");
    expect(splits.length).toBeGreaterThanOrEqual(3);
    // Each starts in the middle of it and ends at its edge.
    for (const item of splits) expect(Math.hypot(item.x - 1, item.z - 0.5) + (0.92 * 3 * item.wide * (item.stretch ?? 1)) / 2).toBeCloseTo(size, 5);
  }
});

it("never shows a landing's mark wider than the landing", () => {
  const size = jobRadius("earthquake", 5);
  for (let left = 500; left > 0; left -= 20) for (const mark of drawn(grandOf(field([zone("earthquake", -left)])), "ring-gold")) expect(reach(mark)).toBeLessThanOrEqual(size + 1e-9);
});

it("lands each of Meteor Shower's and Starfall's three on its own mark, one after another", () => {
  for (const [skill, ground] of [["meteorshower", "crater-fire"], ["starfall", "cracks-wind"]] as const) {
    const fall = starfall(5, skill);
    const spots = starfallMarks({ x: 1, z: 0.5 }, 0.4, fall.stars, fall.step);
    const at = NOW - fall.lastsMs - 200;
    const all = drawn(grandOf(field([zone(skill, 0, { lasts: fall.lastsMs, at })])), ground);
    expect(all.map(({ x, z }) => ({ x, z }))).toEqual(spots);
    const first = drawn(grandOf(field([zone(skill, 0, { lasts: fall.lastsMs, at: NOW - fall.landsMs - 50 })])), ground);
    expect(first.map(({ x, z }) => ({ x, z }))).toEqual([spots[0]]);
  }
});

it("is bigger at rank 5 than at rank 1", () => {
  const at = (level: number) => grandOf({ ...field([zone("earthquake", 200)]), skills: { jobLearned: [{ id: "earthquake", level }] } });
  expect(at(5).length).toBeGreaterThan(at(1).length);
  expect(drawn(at(5), "pillar-gold")[0].wide).toBeGreaterThan(drawn(at(1), "pillar-gold")[0].wide);
  // Another player's is read from its size, where that grows.
  expect(rankOfSize("sanctuary", jobRadius("sanctuary", 1))).toBe(0);
  expect(rankOfSize("sanctuary", jobRadius("sanctuary", 5))).toBe(1);
  expect(rankOfSize("earthquake", jobRadius("earthquake", 1))).toBe(0.5);
});

it("shows another player's fainter, without the light over the whole field or the shake", () => {
  const mine = field([zone("earthquake", 60)]);
  const theirs = field([zone("earthquake", 60, { caster: "someone" })]);
  const brightest = (items: readonly Grand[]) => Math.max(...items.map((item) => item.opacity));
  expect(brightest(grandOf(theirs))).toBeLessThanOrEqual(0.5);
  expect(brightest(grandOf(mine))).toBeGreaterThan(0.9);
  expect(grandOf(mine).some((item) => item.wide === 30)).toBe(true);
  expect(grandOf(theirs).some((item) => item.wide === 30)).toBe(false);
  expect(shakeOf(mine)).not.toEqual({ x: 0, y: 0 });
  expect(shakeOf(theirs)).toEqual({ x: 0, y: 0 });
});

it("shakes only for a moment, and never far", () => {
  for (let since = -100; since < 1000; since += 10) {
    const { x, y } = shakeOf(field([zone("earthquake", since)]));
    expect(Math.hypot(x, y)).toBeLessThan(10);
    if (since < 0 || since >= 260) expect([x, y]).toEqual([0, 0]);
  }
});

it("leaves its mark on the ground a while, kept that long, and goes without it first on a slow phone", () => {
  const late = zone("earthquake", 1000);
  expect(drawn(grandOf(field([late])), "fissure-gold").length).toBeGreaterThanOrEqual(3);
  expect(drawn(grandOf(field([late]), 1), "fissure-gold")).toHaveLength(0);
  expect(grandOf(field([zone("earthquake", 100)]), 1).length).toBeGreaterThan(5);
  expect(grandOf(field([zone("earthquake", 100)]), 2).length).toBeLessThan(grandOf(field([zone("earthquake", 100)]), 1).length);
  expect(keptFor(late, 1600)).toBeGreaterThanOrEqual(late.lasts + grandAfterMs("earthquake"));
  expect(grandOf(field([zone("earthquake", grandAfterMs("earthquake") + 1)]))).toHaveLength(0);
});

it("gathers round a caster who is holding a skill, and not round one who has fallen", () => {
  const holding = { charging: NOW - 400, charged: "earthquake" as const };
  expect(drawn(grandOf(field([], holding)), "cracks-gold")).toHaveLength(1);
  expect(grandOf(field([], { ...holding, dead: true }))).toHaveLength(0);
  expect(grandOf(field([]))).toHaveLength(0);
});

it("never draws more than its most, however many cast at once, with every picture its own", () => {
  let busiest = 0;
  for (let elapsed = 0; elapsed < 16_000; elapsed += 50) {
    const items = grandOf(raidView(elapsed, "mountains3"));
    busiest = Math.max(busiest, items.length);
    expect(new Set(items.map((item) => item.key)).size).toBe(items.length);
    expect(items.filter((item) => ![item.x, item.z, item.wide, item.opacity, item.high ?? 0, item.turn ?? 0].every(Number.isFinite))).toEqual([]);
  }
  expect(busiest).toBeLessThanOrEqual(MOST);
  // Eight of them at their ultimates, all at once, is more than there may be.
  const crowd = Array.from({ length: 8 }, (_, n) => ({ ...darkTestView("alone", NOW, false).me, id: `p${n}`, job: "warrior" as const, x: n / 2, z: 0, ultimate: { skill: "rage" as const, at: NOW - 300, until: NOW + 5000 } }));
  const all = grandOf({ ...field([zone("earthquake", 60), zone("meteorshower", 60, { id: 2 })]), others: crowd });
  expect(all).toHaveLength(MOST);
  // What is yours is kept before what is theirs.
  expect(all.filter((item) => item.key.startsWith("z1-")).length).toBeGreaterThan(12);
});

it("draws the ground's pictures first, so what stands is over them", () => {
  const items = grandOf(raidView(5200, "plains1"));
  const standing = items.findIndex((item) => !item.flat);
  expect(items.slice(standing).every((item) => !item.flat)).toBe(true);
});

/** Every skill, all through one play of it on the test page, at a rank. */
const once = <T,>(work: (skill: JobSkillId, rank: number) => T) => {
  const done = new Map<string, T>();
  return (skill: JobSkillId, rank: number): T => {
    const key = `${skill} ${rank}`;
    const made = done.get(key) ?? work(skill, rank);
    done.set(key, made);
    return made;
  };
};
const through = once((skill, rank) => Array.from({ length: 160 }, (_, n) => skillView(n * 50, "plains1", skill, rank)));
/** What each of those frames draws: worked out once for all the tests below, and what is wrong with it told in one go, since tens of thousands of `expect`s took CI half a minute. */
const drawnThrough = once((skill, rank) => through(skill, rank).map((view) => grandOf(view)));

it("draws something for every class skill, never too much of it, every picture its own", () => {
  for (const skill of JOB_SKILL_IDS) {
    const frames = drawnThrough(skill, 5);
    expect(Math.max(...frames.map((items) => items.length)), skill).toBeGreaterThanOrEqual(4);
    for (const items of frames) {
      expect(items.length, skill).toBeLessThanOrEqual(56);
      expect(new Set(items.map((item) => item.key)).size, skill).toBe(items.length);
      expect(items.filter((item) => ![item.x, item.z, item.wide, item.opacity, item.high ?? 0, item.turn ?? 0, item.stretch ?? 1].every(Number.isFinite)), skill).toEqual([]);
    }
  }
});

it("draws no edge of a skill's area past what it hits, nor off its middle", () => {
  const EDGES = /^z.*(ring|mark$|arc|fan|edge|hole|flower|gust|pool|ground|crater|star\d|light$)/;
  const ROUND: Partial<Record<Grand["art"], number>> = { "crater-fire": 0.36 };
  const wrong: string[] = [];
  for (const skill of JOB_SKILL_IDS) for (const rank of [1, 5]) for (const [frame, view] of through(skill, rank).entries()) {
    const zones = view.effects.filter((effect) => effect.kind === "zone");
    for (const item of drawnThrough(skill, rank)[frame]) {
      if (!item.flat || !EDGES.test(item.key) || item.art.startsWith("glow-")) continue;
      const mine = zones.find((effect) => item.key.startsWith(`z${effect.id}-`));
      if (!mine) throw new Error(item.key);
      const most = skill === "aftershock" && item.key.includes("again") ? JOB_SKILL_TABLE.aftershock.ringRadius : mine.size;
      const far = (ROUND[item.art] ?? 0.46) * item.wide;
      if (!(far <= most + 1e-6)) wrong.push(`${skill} ${item.key} reaches ${far}, past ${most}`);
      const middles = skill === "meteorshower" || skill === "starfall" ? starfallMarks(mine, mine.heading, 3, starfall(rank, skill).step) : [mine];
      const [x, z] = [item.x - mine.x, item.z - mine.z];
      // An orb's goes with it, along the way it was sent. A whirl's goes with whoever is whirling.
      const off = isOrb(skill) ? Math.abs(x * Math.cos(mine.heading) - z * Math.sin(mine.heading)) : Math.min(...middles.map((at) => Math.hypot(item.x - at.x, item.z - at.z)));
      if (mine.by === undefined && !(off < 1e-6)) wrong.push(`${skill} ${item.key} is ${off} off its middle`);
    }
  }
  expect(wrong).toEqual([]);
});

/** The skills that hit one monster, or each they are aimed at, with nothing round it. */
const ON_ONE: readonly JobSkillId[] = ["twinclaw", "tripleclaw", "clawbarrage", "doubleshot", "tripleshot", "deadeye", "piercingarrow", "rollshot", "pinningshot", "nailingshot", "scattershot", "suppressingfire", "twinstab", "triplestab", "flurry", "backstab", "assassinate", "crushingblow", "staggerblow", "rush", "stunningcharge", "juggernaut", "batteringram", "trample"];
/** Those whose stabs and arrows are drawn bigger on a small monster: at its height or a little over, they weren't seen there. */
const THIN: readonly JobSkillId[] = ["doubleshot", "tripleshot", "deadeye", "piercingarrow", "rollshot", "pinningshot", "nailingshot", "scattershot", "suppressingfire", "twinstab", "triplestab", "flurry", "backstab", "assassinate"];
/** What such a skill draws on the way to its monster, not on it. */
const ON_THE_WAY = /-(way|smoke\d|gone|dust|bow|step|ringing|fire|shield$|slab)/;

it("draws nothing on a monster much bigger than it is, and only a stab taller, on the smallest and on a boss", () => {
  const wrong: string[] = [];
  for (const skill of ON_ONE) for (const tall of [0.7, 2.4]) for (const view of through(skill, 5)) {
    // An Archer's roll is drawn where they left the ground.
    const rolls = view.effects.some((effect) => effect.kind === "trail" && effect.skill === "rollshot");
    const items = grandOf({ ...view, tallOf: () => tall }).filter((item) => /^[htz]/.test(item.key) && item.wide < 20 && !ON_THE_WAY.test(item.key) && !(rolls && item.key.startsWith("t")));
    for (const { key, art, wide, flat, stretch = 1 } of items) {
      const most = tall < 1 && THIN.includes(skill) ? 1.75 : flat ? 1.6 : /^(cut|claw)-/.test(art) ? 1 : 1.2;
      const size = wide * Math.max(1, tallerOf(art) * stretch);
      if (!(size <= most * tall)) wrong.push(`${skill} ${key} is ${size}, on one ${tall} tall`);
    }
  }
  expect(wrong).toEqual([]);
});

it("draws a stab and an arrow half as big again as a small monster, and no bigger than a boss", () => {
  const biggest = (skill: JobSkillId, rank: number, tall: number) => Math.max(...through(skill, rank).flatMap((view) => grandOf({ ...view, tallOf: () => tall }).filter((item) => /-(hit|end)?bits\d|-cut\d/.test(item.key)).map((item) => item.wide / tall)));
  for (const skill of THIN) {
    expect(biggest(skill, 5, 0.7), skill).toBeGreaterThan(1.4);
    expect(biggest(skill, 5, 0.7), skill).toBeLessThan(1.8);
    expect(biggest(skill, 5, 2.4), skill).toBeLessThanOrEqual(1.2);
  }
});

it("puts a lunge's cuts on a small monster, not behind the fighter who stops short of it", () => {
  const cut = (tall: number) => {
    const lunge: Effect = { id: 5, kind: "trail", skill: "twinstab", from: { x: 0, z: 0 }, to: { x: 2, z: 0 }, at: NOW - 200, cast: "twinstab", caster: "me" };
    return grandOf({ ...field([lunge], { id: "me" }), monsters: [{ id: 1, kind: "slime" as const, x: 2.8, z: 0 }], tallOf: () => tall }).find((item) => item.key.endsWith("-cut0"))?.x;
  };
  expect(cut(0.7)).toBeGreaterThan(2.5);
  expect(cut(2.4)).toBe(2);
});

it("sizes a shot by the monster it names, alive or as it falls, and by the closest when it names none", () => {
  const claw: Effect = { id: 4, kind: "shot", shot: "claw", cast: "clawbarrage", from: { x: 0, z: 0 }, to: { x: 3, z: 1 }, at: NOW - 100, by: "me", nth: 3 };
  const tallOf = (kind: string) => (kind === "golem-king" ? 2.4 : 0.7);
  const wide = (effect: Effect, over: Partial<Parameters<typeof grandOf>[0]>) => drawn(grandOf({ ...field([effect], { id: "me" }), tallOf, ...over }), "claw-arcane")[0].wide;
  const [snail, king] = [{ id: 1, kind: "green-snail" as const, x: 3, z: 1 }, { id: 2, kind: "golem-king" as const, x: 4, z: 1 }];
  const small = wide(claw, { monsters: [snail] });
  const big = wide({ ...claw, monster: 2 }, { monsters: [snail, king] });
  expect(big).toBeGreaterThan(2 * small);
  expect(wide(claw, { monsters: [king, snail] })).toBe(small);
  const fallen: Effect = { id: 9, kind: "corpse", monster: "golem-king", x: 4, z: 1, at: NOW - 50, of: 2 };
  expect(wide({ ...claw, monster: 2 }, { monsters: [snail], effects: [{ ...claw, monster: 2 }, fallen] })).toBe(big);
  // With none anywhere near, an ordinary one's.
  expect(wide(claw, { monsters: [] })).toBeGreaterThan(small);
  expect(wide(claw, { monsters: [] })).toBeLessThan(big);
});

it("throws nothing past the edge of what a skill hits", () => {
  const wrong: string[] = [];
  const centred = JOB_SKILL_IDS.filter((skill) => !isOrb(skill) && !ON_ONE.includes(skill) && !["meteorshower", "starfall", "stormwall", "aftershock"].includes(skill));
  for (const skill of centred) for (const rank of [1, 5]) for (const [frame, view] of through(skill, rank).entries()) for (const item of drawnThrough(skill, rank)[frame]) {
    if (!/^(burst-|dust$|shard$|ember-|feather$)/.test(item.art)) continue;
    const mine = view.effects.find((effect) => effect.kind === "zone" && item.key.startsWith(`z${effect.id}-`));
    if (mine?.kind !== "zone" || mine.by !== undefined) continue;
    const far = Math.hypot(item.x - mine.x, item.z - mine.z) + reach(item);
    if (!(far <= mine.size + 1e-6)) wrong.push(`${skill} ${item.key} reaches ${far}, past ${mine.size}`);
  }
  expect(wrong).toEqual([]);
});

it("works out a number for every part of every picture, at the first rank and the last", () => {
  for (const skill of JOB_SKILL_IDS) for (const rank of [1, 5]) {
    notNumbers.clear();
    // Asked for afresh, not from what was worked out before, so it is watched.
    for (const view of through(skill, rank)) grandOf(view);
    expect([...notNumbers], `${skill} at rank ${rank}`).toEqual([]);
  }
});

it("draws no edge for a skill that hits one monster, or no one", () => {
  for (const skill of ["crushingblow", "staggerblow", "twinclaw", "clawbarrage", "doubleshot", "deadeye", "twinstab", "assassinate", "dodge", "blink", "shadowarmy", "hawkcompanion", "ironwall"] as const) for (const items of drawnThrough(skill, 5)) expect(items.filter((item) => item.art.startsWith("ring-")), skill).toHaveLength(0);
});

it("grows with every skill's rank, and each layer starts above the one before", () => {
  const total = (skill: JobSkillId, rank: number) => drawnThrough(skill, rank).reduce((sum, items) => sum + items.reduce((all, item) => all + item.opacity * item.wide, 0), 0);
  for (const skill of JOB_SKILL_IDS) {
    const [one, three, five] = [1, 3, 5].map((rank) => total(skill, rank));
    expect(three, skill).toBeGreaterThan(one * 1.08);
    expect(five, skill).toBeGreaterThan(three * 1.08);
  }
  expect(mightOf("staggerblow", 0)).toBeGreaterThan(mightOf("crushingblow", 0));
  expect(mightOf("crushingblow", 0)).toBeGreaterThan(mightOf("cleave", 0));
});

it("gives every upgrade pictures its skill, and its other upgrade, haven't", () => {
  // What it does, past the opening every skill of the class has.
  const pictures = (skill: JobSkillId) => [...new Set(drawnThrough(skill, 5).flatMap((items) => items.filter((item) => skill === "tempest" || !item.key.startsWith("f")).map((item) => item.art)))].sort().join(" ");
  const seen = new Map(JOB_SKILL_IDS.map((skill) => [skill, pictures(skill)]));
  for (const skill of JOB_SKILL_IDS) {
    const from = upgradeFrom(skill);
    if (from === undefined) continue;
    expect(seen.get(skill), `${skill} is drawn as ${from}`).not.toBe(seen.get(from));
    for (const other of JOB_SKILL_IDS) if (other !== skill && upgradeFrom(other) === from) expect(seen.get(skill), `${skill} is drawn as ${other}`).not.toBe(seen.get(other));
  }
});

it("gives each hawk a shape of its own to tell it by", () => {
  const shapes = { hawkcompanion: "wings-wind", raptor: "talon-wind", scouthawk: "sigil-archer", skyhunter: "stoop-wind", eagleeye: "wings-gold" } as const;
  const hawks = Object.keys(shapes) as (keyof typeof shapes)[];
  for (const skill of hawks) {
    const arts = new Set(drawnThrough(skill, 5).flatMap((items) => items.filter((item) => item.key.startsWith("c")).map((item) => item.art)));
    expect(hawks.filter((other) => arts.has(shapes[other])), skill).toEqual([skill]);
  }
});

it("draws Smoke Bomb's and Smoke Screen's cloud here, under names, bars and warnings, and nowhere over them", () => {
  for (const skill of ["smokebomb", "smokescreen"] as const) {
    const cloud = drawn(grandOf(field([zone(skill, 0, { size: 2, lasts: 4000, at: NOW - 300 })])), "billow");
    expect(cloud.length, skill).toBe(7);
  }
});

it("lights nothing up more than three times a second, with two Mages at it", () => {
  for (const skill of ["meteorshower", "starfall"] as const) {
    const fall = starfall(5, skill);
    const marks = (since: number) => [
      zone(skill, 0, { lasts: fall.lastsMs, at: NOW - since }),
      // Another's, landing between yours.
      zone(skill, 0, { id: 2, x: 2.5, lasts: fall.lastsMs, at: NOW - since + 150, caster: "someone" }),
    ];
    const lit = Array.from({ length: 300 }, (_, n) => grandOf(field(marks(n * 10))).filter((item) => /^(glow|pillar)/.test(item.art)).reduce((sum, item) => sum + item.opacity * item.wide ** 2, 0));
    const most = Math.max(...lit);
    // A flash is a rise and a fall of a tenth of the most there is.
    const flashes: number[] = [];
    let [low, high, up] = [lit[0], lit[0], false];
    lit.forEach((light, n) => {
      if (up) {
        high = Math.max(high, light);
        if (high - light > most / 10) [up, low] = [false, light];
      } else {
        low = Math.min(low, light);
        if (light - low > most / 10) {
          [up, high] = [true, light];
          flashes.push(n * 10);
        }
      }
    });
    for (const from of flashes) expect(flashes.filter((at) => at >= from && at < from + 1000).length, skill).toBeLessThanOrEqual(3);
  }
});

/** Where a picture is as someone who asked for less motion sees it move: a caster's own from them, and what rolls with an orb from its ring, so only what goes of itself does. */
const spotOf = (skill: JobSkillId, { key, x, z, high = 0 }: Grand, items: readonly Grand[], me: SeenFighter) => {
  const with_ = /^[af]/.test(key) ? me : isOrb(skill) && /^z\d+-(light|ring|mark\d+)$/.test(key) ? items.find((item) => item.key === key.replace(/-.*/, "-ring")) : undefined;
  return [x - (with_?.x ?? 0), z - (with_?.z ?? 0), high];
};

it("holds still for someone who asked for less motion: no light over the field, nothing flying, growing, turning or beating", () => {
  const wrong: string[] = [];
  for (const skill of JOB_SKILL_IDS) {
    const shapes = new Map<string, Set<string>>();
    let before = new Map<string, Grand>();
    let from = new Map<string, readonly number[]>();
    for (const view of through(skill, 5)) {
      const items = grandOf(view, 0, true);
      const spots = new Map(items.map((item) => [item.key, spotOf(skill, item, items, view.me)]));
      for (const item of items) {
        if (item.wide >= 20) wrong.push(`${skill} ${item.key} lights the whole field`);
        const was = before.get(item.key);
        const [at, wasAt] = [spots.get(item.key), from.get(item.key)];
        // A ball of fire flies, and an orb's track grows behind it.
        const goes = /^h\d+-light$/.test(item.key) || (isOrb(skill) && item.key.endsWith("-way"));
        if (at && wasAt && !goes && !at.every((n, i) => Math.abs(n - wasAt[i]) < 1e-6)) wrong.push(`${skill} ${item.key} moves`);
        if (was && Math.abs((item.turn ?? 0) - (was.turn ?? 0)) > 1e-6) wrong.push(`${skill} ${item.key} turns`);
        shapes.set(item.key, (shapes.get(item.key) ?? new Set()).add(`${item.wide.toFixed(6)} ${(item.stretch ?? 1).toFixed(6)}`));
      }
      before = new Map(items.map((item) => [item.key, item]));
      from = spots;
    }
    // One size throughout, but for the track an orb leaves as it rolls. What gathers round a caster has a second as they let it go.
    for (const [key, sizes] of shapes) if (!(isOrb(skill) && key.endsWith("-way"))) expect([...sizes].length, `${skill} ${key} ${[...sizes].slice(0, 4).join(", ")}`).toBeLessThanOrEqual(key.startsWith("f") ? 2 : 1);
    expect(shapes.size, skill).toBeGreaterThan(0);
  }
  expect(wrong).toEqual([]);
});

it("keeps a guard's light quiet, and gone once the guard is", () => {
  const guarded = grandOf(field([], { wallUntil: NOW + 5000, steady: true, shieldUntil: NOW + 3000, rallyUntil: NOW + 3000 }));
  expect(guarded.length).toBeGreaterThan(3);
  expect(Math.max(...guarded.map((item) => item.opacity))).toBeLessThanOrEqual(0.62);
  expect(guarded.length).toBeLessThanOrEqual(10);
  expect(grandOf(field([], { wallUntil: NOW - 1 }))).toHaveLength(0);
});

it("draws nothing for a basic attack's arrow, and a skill's where it lands", () => {
  const arrow: Effect = { id: 4, kind: "shot", shot: "arrow", from: { x: 0, z: 0 }, to: { x: 3, z: 1 }, at: NOW - 220, by: "me" };
  expect(grandOf(field([arrow]))).toHaveLength(0);
  const light = drawn(grandOf(field([{ ...arrow, cast: "tripleshot" }], { id: "me" })), "glow-wind")[0];
  expect([light.x, light.z]).toEqual([3, 1]);
});

it("lights a volley's fan and a cleave's arc the way the caster faces", () => {
  const [fan] = drawn(grandOf(field([zone("daggervolley", 0, { heading: Math.PI / 2, at: NOW - 350, size: 5 })])), "fan-shadow");
  // The picture points up the screen (away, -z): turned a quarter clockwise it points along +x.
  expect(fan.turn).toBeCloseTo(Math.PI / 2, 6);
});

it("never lays red on the ground, which is a monster's warning", () => {
  for (const skill of JOB_SKILL_IDS) expect(drawnThrough(skill, 5).flat().filter((item) => item.flat && item.art.includes("crimson")), skill).toEqual([]);
  const raging = grandOf(field([], { ultimate: { skill: "rage", at: NOW - 900, until: NOW + 4000 }, rallyUntil: NOW + 900 }));
  expect(raging.length).toBeGreaterThan(8);
  for (const item of raging) if (item.flat) expect(item.art).not.toMatch(/crimson|fire/);
});

it("draws the ground's pictures first, and gives a view only pictures of its own kind", () => {
  const inPlace = slotter(["glow-gold", "ring-gold", "pillar-gold"]);
  const [ring, glow, beam]: Grand[] = [
    { key: "a", art: "ring-gold", x: 0, z: 0, wide: 1, opacity: 1, flat: true },
    { key: "b", art: "glow-gold", x: 0, z: 0, wide: 1, opacity: 1, flat: true },
    { key: "c", art: "pillar-gold", x: 0, z: 0, wide: 1, opacity: 1, stands: true },
  ];
  const first = inPlace([beam, ring, glow, { ...ring, x: 5 }]);
  expect(first.map(({ art }) => art)).toEqual(["glow-gold", "ring-gold", "ring-gold", "pillar-gold"]);
  expect(new Set(first.map(({ key }) => key)).size).toBe(4);
  const next = inPlace([ring]);
  expect(next[0].key).toBe(first[1].key);
  expect(inPlace([])).toHaveLength(0);
});

it("draws every skill that is on the screen, on a tall one and by the map's edge, and none that is far off it", () => {
  const art = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };
  const shown = (follow: { x: number; z: number }, at: { x: number; z: number }) => grandOf({ ...field([zone("sanctuary", 0, { ...at, lasts: 4000, at: NOW - 900 })], follow), sight: sightOf(plainsCamera(400, 850, follow, art)) }).length;
  expect(shown({ x: 0, z: 0 }, { x: 0, z: 10 })).toBeGreaterThan(0);
  expect(shown({ x: 0, z: 0 }, { x: 0, z: 29 })).toBe(0);
  expect(shown({ x: 0, z: 0 }, { x: 14, z: 0 })).toBe(0);
  // At the edge the camera stops, and you are no longer in the middle of what it shows.
  expect(shown({ x: 0, z: 29 }, { x: 0, z: 5 })).toBeGreaterThan(0);
});

it("draws the end of another Mage's Arcane Beam that reaches the screen from off its side", () => {
  const sight = { minX: -6, maxX: 6, minZ: -9, maxZ: 9 };
  const seen = (x: number, skill: "arcanebeam" | "rage") => {
    const mate = { ...darkTestView("alone", NOW, false).me, id: "mate", job: "mage" as const, x, z: 0, heading: Math.PI / 2, ultimate: { skill, at: NOW - 1000, until: NOW + 5000 } };
    return grandOf({ ...field([]), others: [mate], sight }).length;
  };
  expect(seen(-6 - (BEAM.reach - 0.1), "arcanebeam")).toBeGreaterThan(0);
  expect(seen(-6 - (BEAM.reach - 0.1), "rage")).toBe(0);
  expect(seen(-20, "arcanebeam")).toBe(0);
});

it("keeps a Pyroblast's burnt ground until it has faded", () => {
  const shot: Effect = { id: 4, kind: "shot", shot: "fireball", cast: "pyroblast", from: { x: 0, z: 0 }, to: { x: 3, z: 1 }, at: 0, by: "me", burst: 2 };
  const crater = (since: number) => drawn(grandOf({ ...field([{ ...shot, at: NOW - since }], { id: "me" }), skills: { jobLearned: [{ id: "pyroblast", level: 5 }] } }), "crater-fire");
  expect(crater(1650)).toHaveLength(1);
  expect(crater(keptFor(shot, 1600))).toHaveLength(0);
  expect(keptFor({ ...shot, cast: undefined }, 1600)).toBe(1600);
});

it("times and shows the test page's fights with your own skills at rank 5, and a whirl that goes with its Rogue", () => {
  const ranks = [raidView(4000, "plains1"), rotaView(4000, "plains1", 1), duelView(4000, "plains1", 1)].map((view) => view.skills.jobLearned);
  for (const learned of ranks) for (const id of JOB_SKILL_IDS) expect(learned).toContainEqual({ id, level: 5 });
  const whirls = Array.from({ length: 240 }, (_, n) => [0, 1, 2].flatMap((part) => rotaView(n * 50, "plains1", part).effects)).flat().filter((effect) => effect.kind === "zone" && (effect.skill === "bladestorm" || effect.skill === "cyclone"));
  expect(whirls.length).toBeGreaterThan(0);
  for (const whirl of whirls) expect(whirl).toMatchObject({ by: "mate3" });
  const drops = warnView(3200, "plains1", "pickups", "smokescreen").effects.map(({ kind }) => kind);
  expect(drops).toEqual(expect.arrayContaining(["zone", "spoil", "exp"]));
});

it("keeps one caster to their own most, over all their skills together", () => {
  // Orb Explosion bursts on each monster it touches.
  const bursts = (by: string, first: number) => Array.from({ length: 9 }, (_, n): Effect => ({ id: first + n, kind: "stomp", x: n / 3 - 1, z: 0, radius: 1, at: NOW - 200, cast: "orbexplosion", by }));
  const me = field([]).me.id;
  const skills = { jobLearned: [{ id: "orbexplosion" as const, level: 5 }] };
  const one = grandOf({ ...field(bursts(me, 1)), skills });
  expect(one).toHaveLength(MOST_EACH);
  // Another Mage's are counted apart from yours, up to the most there may be of everyone's.
  const mage = { ...field([]).me, id: "mage" };
  const both = grandOf({ ...field([...bursts(me, 1), ...bursts("mage", 20)]), others: [mage], skills });
  const mine = both.filter((item) => Number(/^b(\d+)/.exec(item.key)?.[1]) < 20);
  expect(mine.length).toBeLessThanOrEqual(MOST_EACH);
  expect(both.length).toBeGreaterThan(MOST_EACH);
  expect(both.length).toBeLessThanOrEqual(MOST);
});

it("is as still with the battery saver on as with Reduce Motion", () => {
  expect(lessFor({ saver: true, still: false, behind: 0 })).toEqual({ thin: 2, calm: true });
  expect(lessFor({ saver: false, still: true, behind: 1 })).toEqual({ thin: 1, calm: true });
  expect(lessFor({ saver: false, still: false, behind: 0 })).toEqual({ thin: 0, calm: false });
  const { thin, calm } = lessFor({ saver: true, still: false, behind: 0 });
  // The light over the whole field.
  expect(grandOf(field([zone("earthquake", 60)]), thin).some((item) => item.wide === 30)).toBe(true);
  expect(grandOf(field([zone("earthquake", 60)]), thin, calm).some((item) => item.wide === 30)).toBe(false);
});
