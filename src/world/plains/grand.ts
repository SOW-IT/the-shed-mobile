import { jobRadius, jobSkillLevel, JOB_SKILL_MAX, JOB_SKILL_TABLE, opensAtOf, rootOf, starfall, starfallMarks, upgradeFrom, type CastSkill, type Job, type JobSkillId, type LearnedJobSkills } from "../../../shared/plainsJobs";
import type { SeenFighter } from "../../../shared/plainsRoom";
import type { GrandArt } from "./grandArt";
import type { Effect } from "./usePlainsRoom";

// What makes a skill look strong, beyond its own effect: a gather round the caster, a release, and what it leaves behind.
// All of it is looks, worked out from what the room already said, and all of it lies under everyone, their names and HP
// bars, pickups and every monster's warning (GrandFx.tsx), so it can be as bright as it likes and hide nothing.

type Spot = { x: number; z: number };

/** One picture on the field. `wide` is in units; `high` how far off the ground its middle (a standing one's foot) is. */
export type Grand = Spot & {
  key: string;
  art: GrandArt;
  wide: number;
  opacity: number;
  high?: number;
  /** Lies on the ground rather than facing the screen. */
  flat?: true;
  /** Stands on its spot, its foot there, rather than being centred on it. */
  stands?: true;
  turn?: number;
  /** How much taller than its picture is drawn. */
  stretch?: number;
};

/** Which part of a skill a picture belongs to. When there are too many, what a skill leaves behind goes first. */
type Beat = "release" | "gather" | "after";
const ORDER: Record<Beat, number> = { release: 0, gather: 1, after: 2 };

type Tint = "fire" | "gold" | "wind" | "shadow";
const CLASS: Record<Job, { tint: Tint; sigil: GrandArt; mote: GrandArt }> = {
  warrior: { tint: "gold", sigil: "sigil-warrior", mote: "ember-gold" },
  mage: { tint: "fire", sigil: "sigil-mage", mote: "ember-fire" },
  archer: { tint: "wind", sigil: "sigil-archer", mote: "gleam-wind" },
  rogue: { tint: "shadow", sigil: "sigil-rogue", mote: "ember-shadow" },
};

/** The skills drawn this way so far. */
const GRAND_SKILLS: readonly CastSkill[] = ["meteorshower", "earthquake", "starfall", "shadowarmy"];
export const isGrand = (skill: CastSkill | undefined): skill is JobSkillId => skill !== undefined && GRAND_SKILLS.includes(skill);

/** How long what a skill leaves on the ground stays, after its last blow. */
const AFTER_MS = 2200;
/** How long past its own zone a skill's effect is kept, for what it leaves. */
export const grandAfterMs = (skill: CastSkill) => (isGrand(skill) ? AFTER_MS : 0);

/** The share of each picture's width that is its drawn circle, so a ring or a crack is exactly as wide as what was hit. */
const RING_FILLS = 0.92;
const CRACKS_FILL = 0.92;
const CRATER_FILLS = 0.72;
const across = (radius: number, fills: number) => (2 * radius) / fills;

const TAU = Math.PI * 2;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** A number from 0 to 1 that is always the same for the same two. */
const scatter = (a: number, b: number) => {
  const n = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

/** How many pictures the whole field may have at once, and one caster of them. */
export const MOST = 90;
const MOST_EACH = 56;
/** How strongly another player's effects show beside your own, so a party doesn't blind anyone. */
const OTHERS = 0.5;
/** Past this from you, in units, nothing is worked out: it is off the screen. */
const FAR = { x: 13, z: 9 };

/** 0 at rank 1, 1 at rank 5, of another player's skill: read from how wide the room said it was. One as wide at every rank is in the middle. */
export const rankOfSize = (skill: JobSkillId, size: number) => {
  const [least, most] = [jobRadius(skill, 1), jobRadius(skill, JOB_SKILL_MAX)];
  return most - least < 1e-6 ? 0.5 : clamp01((size - least) / (most - least));
};
const stepsFrom = (skill: JobSkillId): number => {
  const from = upgradeFrom(skill);
  return from === undefined ? 1 : 1 + stepsFrom(from);
};
/** 1 for a skill, 2 for its upgrades and 3 for theirs. A class's fourth skill counts as one further on than it is. */
const layerOf = (skill: JobSkillId) => Math.min(3, stepsFrom(skill) + (opensAtOf(rootOf(skill)) > 0 ? 1 : 0));
/** How much of everything a skill gets: its layer's, and up to half as much again at rank 5. */
const mightOf = (skill: JobSkillId, rank: number) => (0.5 + 0.17 * layerOf(skill)) * (1 + 0.5 * rank);

/** What to go without: 1 what skills leave behind, 2 half of what flies about too. */
export type Thin = 0 | 1 | 2;

type Cast = { id: string; mine: boolean; might: number; rank: number; thin: Thin };
type Laid = { beat: Beat; strength: number; item: Grand };

const painter = (cast: Cast) => {
  const laid: Laid[] = [];
  const strength = cast.mine ? 1 : OTHERS;
  /** Nothing is drawn too faint to see. */
  const lay = (beat: Beat, name: string, item: Omit<Grand, "key">) => {
    if (beat === "after" && cast.thin > 0) return;
    if (item.opacity > 0.02 && item.wide > 0.02) laid.push({ beat, strength, item: { ...item, key: `${cast.id}${name}`, opacity: Math.min(1, item.opacity) * strength } });
  };
  /** How many of `most` bits fly about: more for a stronger skill, fewer for someone else's and on a slow phone. */
  const many = (most: number) => Math.max(1, Math.round(most * Math.min(1.3, cast.might) * (cast.mine ? 1 : 0.45) * (cast.thin > 1 ? 0.5 : 1)));
  return { laid, lay, many };
};
type Painter = ReturnType<typeof painter>;

/** Bits thrown up and out from a blow, coming down again. */
const thrown = ({ lay, many }: Painter, name: string, at: Spot, t: number, { art, most, reach, up, size, ms, seed, spin = 0 }: { art: GrandArt; most: number; reach: number; up: number; size: number; ms: number; seed: number; spin?: number }) => {
  if (t < 0 || t > ms) return;
  for (let n = 0, all = many(most); n < all; n++) {
    const u = clamp01(t / (ms * (0.65 + 0.35 * scatter(n, seed))));
    if (u >= 1) continue;
    const a = ((n + 0.6 * scatter(seed, n)) / all) * TAU;
    const out = reach * (0.45 + 0.55 * scatter(n + 3, seed)) * (1 - (1 - u) ** 2);
    lay("release", `${name}${n}`, { art, x: at.x + Math.sin(a) * out, z: at.z + Math.cos(a) * out, high: up * (0.5 + 0.5 * scatter(seed, n + 9)) * 4 * u * (1 - u), wide: size * (0.7 + 0.6 * scatter(n, seed + 5)) * (1 - 0.5 * u), opacity: Math.min(1, 3 * (1 - u)), turn: spin * (u + n) });
  }
};

/** Bits drifting up off the ground and going out, one after another, for as long as `left` (1 to 0) lasts. */
const rising = ({ lay, many }: Painter, name: string, beat: Beat, at: Spot, now: number, left: number, { art, most, reach, up, size, ms, seed }: { art: GrandArt; most: number; reach: number; up: number; size: number; ms: number; seed: number }) => {
  for (let n = 0, all = many(most); n < all; n++) {
    const u = (now / ms + scatter(n, seed)) % 1;
    const a = TAU * scatter(n + 1, seed);
    const out = reach * Math.sqrt(scatter(n + 2, seed));
    lay(beat, `${name}${n}`, { art, x: at.x + Math.sin(a) * out + 0.12 * Math.sin(now / 300 + n), z: at.z + Math.cos(a) * out, high: up * u, wide: size * (1 - 0.4 * u), opacity: left * Math.sin(Math.PI * u) });
  }
};

/** Light over the whole field for a moment, from a blow at `at`. Only your own: it is under everyone, as all of this is. */
const flash = ({ lay }: Painter, cast: Cast, name: string, art: GrandArt, at: Spot, t: number, bright: number) => {
  if (cast.mine && t >= 0 && t < 380) lay("release", name, { art, ...at, flat: true, wide: 30, opacity: bright * (1 - t / 380) ** 2 });
};

type Blow = { at: Spot; radius: number; /** ms since it landed. */ t: number; seed: number; tint: Tint; ground: GrandArt; fills: number; /** How wide what it leaves is against the ring it hit. */ };

/** The moment a blow lands: light, a ring out to exactly what it hit, a pillar, and the ground it leaves. */
const landing = (paint: Painter, cast: Cast, name: string, { at, radius, t, seed, tint, ground, fills }: Blow) => {
  const { lay } = paint;
  if (t < 0) return;
  const pop = easeOut(clamp01(t / 260));
  const gone = clamp01(t / 620);
  lay("release", `${name}ring`, { art: `ring-${tint}`, ...at, flat: true, wide: across(radius * (0.35 + 0.65 * pop), RING_FILLS), opacity: 1 - gone ** 2 });
  lay("release", `${name}glow`, { art: `glow-${tint}`, ...at, flat: true, wide: radius * 3.2 * (0.7 + 0.3 * pop), opacity: 0.95 * (1 - clamp01(t / 480)) });
  const tall = clamp01(t / 90) * (1 - clamp01((t - 160) / 420));
  lay("release", `${name}pillar`, { art: `pillar-${tint}`, ...at, stands: true, wide: radius * (0.95 + 0.5 * cast.might) * (0.55 + 0.45 * tall), stretch: 0.8 + 0.5 * cast.might, opacity: 0.95 * tall });
  const cooling = 1 - clamp01((t - 700) / (AFTER_MS - 700));
  lay(t < 600 ? "release" : "after", `${name}ground`, { art: ground, ...at, flat: true, wide: across(radius * (0.6 + 0.4 * easeOut(clamp01(t / 140))), fills), opacity: cooling, turn: TAU * scatter(seed, 4) });
};

/** The gather: the class's sigil turning under the caster, light drawn in to them, harder the longer they hold. */
const gather = (paint: Painter, cast: Cast, fighter: SeenFighter, job: Job, held: number, now: number) => {
  const { tint, sigil, mote } = CLASS[job];
  const at = { x: fighter.x, z: fighter.z };
  const grown = clamp01(held / 700);
  const beat = 0.5 + 0.5 * Math.sin(now / 110);
  paint.lay("gather", "glow", { art: `glow-${tint}`, ...at, flat: true, wide: (2.8 + 2.2 * grown) * (0.95 + 0.1 * beat), opacity: 0.5 + 0.5 * grown });
  paint.lay("gather", "sigil", { art: sigil, ...at, flat: true, wide: (1.9 + 0.8 * cast.might) * (0.6 + 0.4 * easeOut(clamp01(held / 260))), opacity: clamp01(held / 160), turn: now / 1100 });
  paint.lay("gather", "light", { art: `pillar-${tint}`, ...at, stands: true, wide: 1.9, stretch: 0.45 + 0.45 * grown, opacity: (0.75 + 0.15 * beat) * grown });
  for (let n = 0, all = paint.many(11); n < all; n++) {
    const u = (now / 620 + n / all) % 1;
    const a = (n / all) * TAU + now / 900 + 1.4 * u;
    const out = (2 + 0.6 * scatter(n, 2)) * (1 - u * u);
    paint.lay("gather", `mote${n}`, { art: mote, x: at.x + Math.sin(a) * out, z: at.z + Math.cos(a) * out, high: 0.1 + 1.3 * u * u, wide: 0.42 * (1 - 0.4 * u), opacity: Math.min(1, held / 200) * Math.sin(Math.PI * u) });
  }
};

/** The sigil bursting outwards as the caster lets go. */
const RELEASE_MS = 420;
const letGo = (paint: Painter, fighter: SeenFighter, job: Job, t: number) => {
  if (t < 0 || t > RELEASE_MS) return;
  const u = easeOut(t / RELEASE_MS);
  const { tint, sigil } = CLASS[job];
  paint.lay("gather", "sigil", { art: sigil, x: fighter.x, z: fighter.z, flat: true, wide: 2.8 + 2 * u, opacity: 1 - u, turn: 0.8 * u });
  paint.lay("gather", "glow", { art: `glow-${tint}`, x: fighter.x, z: fighter.z, flat: true, wide: 4.6, opacity: 0.9 * (1 - u) });
};

type Zone = Extract<Effect, { kind: "zone" }>;

/** Meteor Shower's burning rocks and Starfall's arrows of light: each lights its own mark as it comes, and lands on it. */
const falling = (paint: Painter, cast: Cast, zone: Zone, skill: "meteorshower" | "starfall", now: number) => {
  const row = JOB_SKILL_TABLE[skill];
  const burning = skill === "meteorshower";
  const tint = burning ? "fire" : "wind";
  const marks = starfallMarks(zone, zone.heading, row.pulses, starfall(1, skill).step);
  marks.forEach((at, n) => {
    const lands = zone.at + zone.lasts - (marks.length - 1 - n) * row.gapMs;
    const t = now - lands;
    const from = Math.max(zone.at, lands - 620);
    if (t < 0 && now >= from) {
      const due = clamp01((now - from) / Math.max(1, lands - from));
      const up = 6.4 * (1 - due * due);
      const lean = 1.5 * (1 - due * due);
      paint.lay("release", `sky${n}`, { art: `glow-${tint}`, ...at, flat: true, wide: zone.size * (1.2 + 1.6 * due), opacity: 0.2 + 0.55 * due });
      // Its picture points straight down: leant to the way it falls.
      paint.lay("release", `fall${n}`, { art: burning ? "meteor" : "light-arrow", x: at.x + lean, z: at.z, high: up, stands: true, wide: (burning ? 1.45 : 0.95) * (0.8 + 0.25 * cast.might), opacity: clamp01(due * 5), turn: 0.22 });
    }
    landing(paint, cast, `blow${n}`, { at, radius: zone.size, t, seed: zone.id + n, tint, ground: burning ? "crater-fire" : "gust-wind", fills: burning ? CRATER_FILLS : RING_FILLS });
    if (t < 0 || t > AFTER_MS) return;
    const left = 1 - clamp01((t - 500) / (AFTER_MS - 500));
    if (burning) {
      thrown(paint, `spark${n}`, at, t, { art: "ember-fire", most: 9, reach: zone.size * 1.15, up: 1.5, size: 0.34, ms: 720, seed: zone.id + n });
      rising(paint, `ash${n}`, "after", at, now, left, { art: "ember-fire", most: 4, reach: zone.size * 0.6, up: 1.3, size: 0.2, ms: 1100, seed: zone.id + n });
      paint.lay("after", `smoke${n}`, { art: "dust", ...at, high: 0.3 + 0.0006 * t, wide: zone.size * (0.9 + 0.0005 * t), opacity: 0.55 * clamp01(t / 300) * left });
    } else {
      thrown(paint, `gleam${n}`, at, t, { art: "gleam-wind", most: 7, reach: zone.size * 1.1, up: 1.2, size: 0.5, ms: 640, seed: zone.id + n, spin: 1.5 });
      for (let f = 0, all = paint.many(4); f < all; f++) {
        const u = clamp01(t / (1500 + 500 * scatter(f, n)));
        const a = TAU * scatter(f + 1, zone.id + n);
        const out = zone.size * (0.3 + 0.7 * easeOut(u));
        paint.lay(t < 600 ? "release" : "after", `plume${n}-${f}`, { art: "feather", x: at.x + Math.sin(a) * out + 0.18 * Math.sin(t / 260 + f), z: at.z + Math.cos(a) * out, high: 1.7 * (1 - u) * Math.min(1, t / 160), wide: 0.3, opacity: Math.min(1, 3 * (1 - u)), turn: 0.7 * Math.sin(t / 260 + f) + a });
      }
    }
  });
  const last = now - (zone.at + zone.lasts);
  flash(paint, cast, "flash", `glow-${tint}`, zone, last, 0.55);
};

/** Earthquake: the mark lights while the Warrior is in the air, then the ground splits out to the ring that was hit. */
const quake = (paint: Painter, cast: Cast, zone: Zone, now: number) => {
  const t = now - zone.at - zone.lasts;
  const at = { x: zone.x, z: zone.z };
  if (t < 0) {
    const due = clamp01((now - zone.at) / Math.max(1, zone.lasts));
    paint.lay("release", "mark", { art: "sigil-warrior", ...at, flat: true, wide: across(zone.size, RING_FILLS) * (0.7 + 0.3 * due), opacity: 0.3 + 0.6 * due, turn: due });
    return;
  }
  landing(paint, cast, "blow", { at, radius: zone.size, t, seed: zone.id, tint: "gold", ground: "cracks-gold", fills: CRACKS_FILL });
  thrown(paint, "stone", at, t, { art: "shard", most: 12, reach: zone.size * 1.05, up: 1.9, size: 0.42, ms: 820, seed: zone.id, spin: 5 });
  thrown(paint, "spark", at, t, { art: "ember-gold", most: 8, reach: zone.size, up: 1.3, size: 0.3, ms: 600, seed: zone.id + 40 });
  const settle = clamp01(t / 900);
  for (let n = 0, all = paint.many(7); n < all && settle < 1; n++) {
    const a = (n / all) * TAU;
    const out = zone.size * (0.5 + 0.45 * easeOut(settle));
    paint.lay("release", `dust${n}`, { art: "dust", x: at.x + Math.sin(a) * out, z: at.z + Math.cos(a) * out, high: 0.25 + 0.4 * settle, wide: 1.1 + 0.9 * settle, opacity: 0.85 * (1 - settle), turn: a });
  }
  rising(paint, "ash", "after", at, now, 1 - clamp01((t - 600) / (AFTER_MS - 600)), { art: "ember-gold", most: 7, reach: zone.size * 0.85, up: 1.2, size: 0.2, ms: 1200, seed: zone.id });
  flash(paint, cast, "flash", "glow-gold", at, t, 0.7);
};

/** Shadow Army: a pool of dark opens and the shadows step out of it; while they stay it turns quietly under them all. */
const army = (paint: Painter, cast: Cast, fighter: SeenFighter, shadows: NonNullable<SeenFighter["shadows"]>, now: number) => {
  const t = now - shadows.at;
  const left = shadows.until - now;
  if (t < 0 || left <= 0) return;
  const at = { x: fighter.x, z: fighter.z };
  const opens = 1 - clamp01((t - 300) / 700);
  const fade = clamp01(left / 500);
  paint.lay("gather", "pool", { art: "swirl-shadow", ...at, flat: true, wide: 3.4 * easeOut(clamp01(t / 300)) + 1.3 * opens, opacity: fade * (0.5 + 0.5 * opens), turn: now / 900 });
  rising(paint, "wisp", "gather", at, now, 0.7 * fade, { art: "smoke-shadow", most: 5, reach: 1.7, up: 0.9, size: 0.85, ms: 1700, seed: 7 });
  if (t > 1100) return;
  const pop = easeOut(clamp01(t / 380));
  paint.lay("release", "ring", { art: "ring-shadow", ...at, flat: true, wide: across(2.4 * (0.25 + 0.75 * pop), RING_FILLS), opacity: 1 - clamp01(t / 700) });
  for (const [n, side] of [-1.5, -0.75, 0.75].entries()) {
    const rose = clamp01((t - 90 * n) / 120) * (1 - clamp01((t - 90 * n - 260) / 480));
    paint.lay("release", `rise${n}`, { art: "pillar-shadow", x: at.x + side, z: at.z + (n === 0 ? 0.3 : 0.15), stands: true, wide: 1.15, stretch: 0.9 + 0.3 * cast.might, opacity: rose });
  }
  thrown(paint, "spark", at, t, { art: "ember-shadow", most: 12, reach: 2.4, up: 1.5, size: 0.32, ms: 800, seed: 11 });
  flash(paint, cast, "flash", "glow-shadow", at, t, 0.6);
};

type Field = { now: number; me: SeenFighter; others: readonly SeenFighter[]; effects: readonly Effect[]; skills?: { jobLearned: LearnedJobSkills } };

/** 0 to 1, as `rankOfSize`, of your own skill. */
const myRank = (view: Field, skill: JobSkillId) => clamp01((jobSkillLevel(view.skills?.jobLearned ?? [], skill) - 1) / (JOB_SKILL_MAX - 1));

const near = (view: Field, at: Spot) => Math.abs(at.x - view.me.x) < FAR.x && Math.abs(at.z - view.me.z) < FAR.z;

const ofFighter = (view: Field, fighter: SeenFighter, thin: Thin): Laid[] => {
  const { now } = view;
  if (fighter.dead || !fighter.job || !near(view, fighter)) return [];
  const mine = fighter.id === view.me.id;
  const castOf = (skill: JobSkillId): Cast => {
    const rank = mine ? myRank(view, skill) : 0.5;
    return { id: `f${fighter.id}-`, mine, rank, might: mightOf(skill, rank), thin };
  };
  const out: Laid[] = [];
  const since = fighter.charging;
  const cast = fighter.cast;
  if (since !== null && since !== undefined && now >= since && isGrand(fighter.charged)) {
    const held = castOf(fighter.charged);
    const paint = painter(held);
    gather(paint, held, fighter, fighter.job, now - since, now);
    out.push(...paint.laid);
  } else if (cast && isGrand(cast.skill)) {
    const paint = painter(castOf(cast.skill));
    letGo(paint, fighter, fighter.job, now - cast.at);
    out.push(...paint.laid);
  }
  if (fighter.shadows && isGrand(fighter.shadows.skill)) {
    const held = { ...castOf(fighter.shadows.skill), id: `s${fighter.id}-` };
    const paint = painter(held);
    army(paint, held, fighter, fighter.shadows, now);
    out.push(...paint.laid);
  }
  return out;
};

const ofZone = (view: Field, zone: Zone, thin: Thin): Laid[] => {
  const { skill } = zone;
  if (!isGrand(skill) || view.now < zone.at || view.now > zone.at + zone.lasts + AFTER_MS || !near(view, zone)) return [];
  const mine = isMine(view, zone);
  const rank = mine ? myRank(view, skill) : rankOfSize(skill, zone.size);
  const cast: Cast = { id: `z${zone.id}-`, mine, rank, might: mightOf(skill, rank), thin };
  const paint = painter(cast);
  if (skill === "meteorshower" || skill === "starfall") falling(paint, cast, zone, skill, view.now);
  else quake(paint, cast, zone, view.now);
  return paint.laid;
};
const isMine = (view: Field, zone: Zone) => zone.caster === undefined || zone.caster === view.me.id;

const NONE: readonly Grand[] = [];
const upTo = (laid: Laid[], most: number) => {
  if (laid.length <= most) return laid;
  const kept = new Set(laid.map((item, n) => ({ item, n })).sort((a, b) => ORDER[a.item.beat] - ORDER[b.item.beat] || b.item.strength - a.item.strength || a.n - b.n).slice(0, most).map(({ item }) => item));
  return laid.filter((item) => kept.has(item));
};

/** Every picture to draw this frame, those on the ground first. Never more than `MOST`. */
export const grandOf = (view: Field, thin: Thin = 0): readonly Grand[] => {
  const each = [...view.effects.flatMap((effect) => (effect.kind === "zone" ? [ofZone(view, effect, thin)] : [])), ...[view.me, ...view.others].map((fighter) => ofFighter(view, fighter, thin))].filter((laid) => laid.length > 0);
  if (each.length === 0) return NONE;
  const kept = upTo(each.flatMap((laid) => upTo(laid, MOST_EACH)), MOST).map(({ item }) => item);
  return [...kept.filter((item) => item.flat), ...kept.filter((item) => !item.flat)];
};

const SHAKE_MS = 260;
/** How far the field is shaken, in points: a short one as your own strongest skills land. */
export const shakeOf = (view: Field): { x: number; y: number } => {
  let most = 0;
  let since = 0;
  for (const effect of view.effects) {
    if (effect.kind !== "zone" || !isGrand(effect.skill) || layerOf(effect.skill) < 3 || !isMine(view, effect)) continue;
    const t = view.now - effect.at - effect.lasts;
    if (t < 0 || t >= SHAKE_MS) continue;
    const strong = (effect.skill === "earthquake" ? 7 : 4.5) * (1 - t / SHAKE_MS) ** 2;
    if (strong > most) {
      most = strong;
      since = t;
    }
  }
  return most === 0 ? STILL : { x: most * Math.sin(since / 13), y: 0.7 * most * Math.cos(since / 10) };
};
const STILL = { x: 0, y: 0 };
