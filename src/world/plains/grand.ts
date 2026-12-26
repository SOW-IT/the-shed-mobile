import { jobRadius, jobSkillLevel, JOB_SKILL_MAX, JOB_SKILL_TABLE, starfall, type CastSkill, type JobSkillId, type LearnedJobSkills } from "../../../shared/plainsJobs";
import type { MonsterKind } from "../../../shared/plains";
import type { SeenFighter, SeenMonster } from "../../../shared/plainsRoom";
import { BEAM, isUltimateId } from "../../../shared/plainsUltimates";
import { AFTER_MS, ahead, clamp01, ORDER, painter, type Cast, type Grand, type Laid, type Painter, type Spot, type Thin } from "./grandPaint";
import { burstOf, callOf, castingOf, galeOf, isGrand, layerOf, mightOf, shadowsOf, shotOfSkill, standingOf, trailOfSkill, ultimateOf, zoneOf, type GrandSkill, type Zone } from "./grandSkills";
import { inSight, type Sight } from "./plainsCamera";
import type { Effect } from "./usePlainsRoom";

// Every picture a frame shows of the skills on the field: whose each is, how strong, and how many there may be.

/** How long an arrow, and a ball of fire, is in the air (fieldEffects.ts has these from here). */
export const ARROW_FLIGHT_MS = 160;
export const FIREBALL_FLIGHT_MS = 220;

/** The skills that leave something behind them on the ground. */
const LEAVES: readonly CastSkill[] = ["meteorshower", "starfall", "meteororb", "fallingstar", "leap", "earthquake", "aftershock", "guardianleap", "laststand", "crushingblow", "staggerblow", "shockstep", "singularity", "groupheal", "guardianlight", "lifeward", "arrowrain", "arrowstorm"];
/** How long past its own zone a skill's effect is kept, for what it leaves. */
export const grandAfterMs = (skill: CastSkill) => (LEAVES.includes(skill) ? AFTER_MS : 0);

/** How many pictures the whole field may have at once, and one caster of them. */
export const MOST = 90;
export const MOST_EACH = 56;
/** How far round its spot a skill's pictures go past what it hits, in units, and how high. What is off the screen by more isn't worked out. */
const ROUND = 4;
const TALL = 5;

/** 0 at rank 1, 1 at rank 5, of another player's skill: read from how wide the room said it was. One as wide at every rank is in the middle. */
export const rankOfSize = (skill: JobSkillId, size: number) => {
  const [least, most] = [jobRadius(skill, 1), jobRadius(skill, JOB_SKILL_MAX)];
  return most - least < 1e-6 ? 0.5 : clamp01((size - least) / (most - least));
};

type Field = { now: number; me: SeenFighter; others: readonly SeenFighter[]; effects: readonly Effect[]; skills?: { jobLearned: LearnedJobSkills }; /** What of the map is on the screen; without it everything is drawn. */ sight?: Sight | null; monsters?: readonly Pick<SeenMonster, "id" | "kind" | "x" | "z">[]; /** How high a monster is drawn, in units (its picture is known only to the app). */ tallOf?: (kind: MonsterKind) => number };

/** How high a monster is taken to be where none is found: an ordinary one. */
const SOME_TALL = 1.2;
/** How far from where a skill lands its monster may be: it is knocked back as it is hit. */
const HIT_NEAR = 4;
/** How high the monster a skill hits is: the one it names, alive or as it falls, else the closest to where it lands. */
export const tallAt = ({ monsters = [], effects, tallOf }: Pick<Field, "monsters" | "effects" | "tallOf">, at: Spot, id?: number): number => {
  if (!tallOf) return SOME_TALL;
  const there = [...monsters, ...effects.flatMap((effect) => (effect.kind === "corpse" ? [{ id: effect.of, kind: effect.monster, x: effect.x, z: effect.z }] : []))];
  const named = id === undefined ? undefined : there.find((monster) => monster.id === id);
  if (named) return tallOf(named.kind);
  let [closest, tall] = [HIT_NEAR, SOME_TALL];
  for (const { kind, x, z } of there) {
    const far = Math.hypot(x - at.x, z - at.z);
    if (far < closest) [closest, tall] = [far, tallOf(kind)];
  }
  return tall;
};

/** 0 to 1, as `rankOfSize`, of your own skill. */
const myRank = (view: Field, skill: GrandSkill) => (isUltimateId(skill) ? 0.5 : clamp01((jobSkillLevel(view.skills?.jobLearned ?? [], skill) - 1) / (JOB_SKILL_MAX - 1)));
const near = ({ sight }: Field, at: Spot, size = 0) => !sight || inSight(sight, at, size + ROUND, size + TALL);
/** Whether any of the way from one spot to another is on the screen. */
const nearWay = (view: Field, from: Spot, to: Spot) => near(view, { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }, Math.hypot(to.x - from.x, to.z - from.z) / 2);
/** How far from its spot a zone gets: an orb rolls on, a Meteor Shower's and a Starfall's land in a row, an Aftershock's second ring is wider. */
const zoneReach = ({ skill, size, lasts }: Zone) =>
  skill === "arcaneorb" || skill === "orbexplosion" || skill === "chainreaction" ? size + ((JOB_SKILL_TABLE[skill].speed ?? 1) * lasts) / 1000 : skill === "meteorshower" || skill === "starfall" ? size + starfall(1, skill).step : skill === "aftershock" ? Math.max(size, JOB_SKILL_TABLE.aftershock.ringRadius) : size;

/** How much is drawn: what a phone falling behind goes without, and whether whoever is looking asked for less motion. */
type Less = { thin: Thin; calm: boolean };

const castBy = (view: Field, id: string, mine: boolean, skill: GrandSkill, less: Less, theirs = 0.5): Cast => {
  const rank = mine ? myRank(view, skill) : theirs;
  return { id, mine, rank, layer: layerOf(skill), might: mightOf(skill, rank), ...less };
};
const drawn = (cast: Cast, draw: (paint: Painter) => void): Laid[] => {
  const paint = painter(cast);
  draw(paint);
  return paint.laid;
};

const ofFighter = (view: Field, fighter: SeenFighter, less: Less): Laid[] => {
  const { now } = view;
  // An Arcane Beam reaches further than what is round whoever sends it.
  if (fighter.dead || !fighter.job || !near(view, fighter, fighter.ultimate?.skill === "arcanebeam" ? BEAM.reach : 0)) return [];
  const mine = fighter.id === view.me.id;
  const { shadows, ultimate, charging, charged, cast } = fighter;
  const as = (part: string, skill: GrandSkill) => castBy(view, `${part}${fighter.id}-`, mine, skill, less);
  const out: Laid[] = [];
  if (charging !== null && charging !== undefined && now >= charging && isGrand(charged)) {
    const held = as("f", charged);
    out.push(...drawn(held, (paint) => castingOf(paint, held, fighter, charged, now - charging, now)));
  } else if (cast && isGrand(cast.skill)) {
    const { skill } = cast;
    const let_ = as("f", skill);
    out.push(...drawn(let_, (paint) => castingOf(paint, let_, fighter, skill, null, now)));
  }
  if (shadows) {
    const held = as("s", shadows.skill);
    out.push(...drawn(held, (paint) => shadowsOf(paint, held, fighter, shadows, now)));
  }
  if (ultimate) {
    const held = as("u", ultimate.skill);
    out.push(...drawn(held, (paint) => ultimateOf(paint, held, fighter, ultimate, now)));
  }
  out.push(...drawn({ id: `a${fighter.id}-`, mine, rank: 0.5, layer: 1, might: 1, ...less }, (paint) => standingOf(paint, fighter, now)));
  return out;
};

/** Whose an effect is: yours when it names no one. */
const isMine = (view: Field, caster: string | undefined) => caster === undefined || caster === view.me.id;

const ofZone = (view: Field, zone: Zone, less: Less): Laid[] => {
  const { skill } = zone;
  if (!isGrand(skill) || view.now < zone.at) return [];
  const from = zone.by === undefined ? zone : ([view.me, ...view.others].find((fighter) => fighter.id === zone.by) ?? zone);
  if (!near(view, from, zoneReach(zone))) return [];
  const cast = castBy(view, `z${zone.id}-`, isMine(view, zone.caster), skill, less, rankOfSize(skill, zone.size));
  return drawn(cast, (paint) => zoneOf(paint, cast, zone, { x: from.x, z: from.z }, tallAt(view, ahead(zone, zone.heading, Math.min(zone.size, 1.5))), view.now));
};

const ofEffect = (view: Field, effect: Effect, less: Less): Laid[] => {
  const { now } = view;
  if (effect.kind === "zone") return ofZone(view, effect, less);
  if (effect.kind === "gale") {
    const cast = castBy(view, `g${effect.id}-`, isMine(view, effect.caster), "galearrow", less);
    return nearWay(view, effect.from, effect.to) ? drawn(cast, (paint) => galeOf(paint, cast, effect, now)) : [];
  }
  if (effect.kind === "call") {
    const by = effect.by === undefined ? view.me : [view.me, ...view.others].find((fighter) => fighter.id === effect.by);
    if (!by || by.dead || !near(view, by)) return [];
    const cast = castBy(view, `c${effect.id}-`, by.id === view.me.id, effect.skill, less);
    return drawn(cast, (paint) => callOf(paint, cast, { x: by.x, z: by.z }, effect.skill, now - effect.at));
  }
  if (effect.kind === "stomp") {
    if (effect.cast === undefined || !near(view, effect, effect.radius)) return [];
    const { cast: skill } = effect;
    const cast = castBy(view, `b${effect.id}-`, isMine(view, effect.by), skill, less);
    return drawn(cast, (paint) => burstOf(paint, cast, effect, skill, now - effect.at));
  }
  if ((effect.kind !== "trail" && effect.kind !== "shot") || !nearWay(view, effect.from, effect.to)) return [];
  const skill = effect.cast;
  if (!isGrand(skill)) return [];
  if (effect.kind === "trail") {
    const cast = castBy(view, `t${effect.id}-`, isMine(view, effect.caster), skill, less);
    return drawn(cast, (paint) => trailOfSkill(paint, cast, effect, skill, tallAt(view, effect.to), now));
  }
  const cast = castBy(view, `h${effect.id}-`, isMine(view, effect.by), skill, less);
  return drawn(cast, (paint) => shotOfSkill(paint, cast, effect, skill, tallAt(view, effect.to, effect.monster), effect.shot === "fireball" ? FIREBALL_FLIGHT_MS : effect.shot === "arrow" ? ARROW_FLIGHT_MS : 0, now));
};

const NONE: readonly Grand[] = [];
const upTo = (laid: Laid[], most: number) => {
  if (laid.length <= most) return laid;
  const kept = new Set(laid.map((item, n) => ({ item, n })).sort((a, b) => ORDER[a.item.beat] - ORDER[b.item.beat] || b.item.strength - a.item.strength || a.n - b.n).slice(0, most).map(({ item }) => item));
  return laid.filter((item) => kept.has(item));
};

/** What skills go without: the battery saver is as still as Reduce Motion, and thinned as far as a phone that is `behind` can be. */
export const lessFor = ({ saver, still, behind }: { saver: boolean; still: boolean; behind: Thin }): Less => ({ thin: saver ? 2 : behind, calm: saver || still });

/** Whose skill an effect is, where it names them. */
const casterOf = (effect: Effect) => (effect.kind === "zone" || effect.kind === "gale" || effect.kind === "trail" ? effect.caster : effect.kind === "call" || effect.kind === "stomp" || effect.kind === "shot" ? effect.by : undefined);

/** All of it in the order it came, with no more than `MOST_EACH` from any one caster, over all their skills together. */
const upToEach = (each: { who: string; laid: Laid[] }[]): Laid[] => {
  const all = each.flatMap(({ laid }) => laid);
  if (all.length <= MOST_EACH) return all;
  const theirs = new Map<string, Laid[]>();
  for (const { who, laid } of each) theirs.set(who, [...(theirs.get(who) ?? []), ...laid]);
  const kept = new Set([...theirs.values()].flatMap((laid) => upTo(laid, MOST_EACH)));
  return all.filter((one) => kept.has(one));
};

/** Every picture to draw this frame, those on the ground first. Never more than `MOST`. */
export const grandOf = (view: Field, thin: Thin = 0, calm = false): readonly Grand[] => {
  const less = { thin, calm };
  const each = [
    ...view.effects.map((effect) => ({ who: casterOf(effect) ?? view.me.id, laid: ofEffect(view, effect, less) })),
    ...[view.me, ...view.others].map((fighter) => ({ who: fighter.id, laid: ofFighter(view, fighter, less) })),
  ].filter(({ laid }) => laid.length > 0);
  if (each.length === 0) return NONE;
  const kept = upTo(upToEach(each), MOST).map(({ item }) => item);
  return [...kept.filter((item) => item.flat), ...kept.filter((item) => !item.flat)];
};

const SHAKE_MS = 260;
/** The skills that come down hard enough to shake the field, and how hard, in points. */
const SHAKES: Partial<Record<GrandSkill, number>> = { earthquake: 7, aftershock: 7, laststand: 6, staggerblow: 6, meteorshower: 4.5, starfall: 4.5 };
/** How far the field is shaken, in points: a short one as your own strongest skills land. */
export const shakeOf = (view: Field): { x: number; y: number } => {
  let most = 0;
  let since = 0;
  for (const effect of view.effects) {
    if (effect.kind !== "zone" || !isGrand(effect.skill) || layerOf(effect.skill) < 3 || !isMine(view, effect.caster)) continue;
    const t = view.now - effect.at - (effect.skill === "staggerblow" ? 250 : effect.lasts);
    if (t < 0 || t >= SHAKE_MS) continue;
    const strong = (SHAKES[effect.skill] ?? 0) * (1 - t / SHAKE_MS) ** 2;
    if (strong > most) {
      most = strong;
      since = t;
    }
  }
  return most === 0 ? STILL : { x: most * Math.sin(since / 13), y: 0.7 * most * Math.cos(since / 10) };
};
const STILL = { x: 0, y: 0 };
