import { isHawkSkill, isJobSkillId, JOB_SKILL_TABLE, opensAtOf, rootOf, starfall, starfallMarks, upgradeFrom, type CastSkill, type Job, type JobSkillId } from "../../../shared/plainsJobs";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { BEAM, GALE, isUltimateId, ULTIMATES, type UltimateId } from "../../../shared/plainsUltimates";
import { across, AFTER_MS, ahead, along, around, besideMonster, clamp01, CRACKS_FILL, CRATER_FILLS, dustOut, flash, gather, groundOf, inArea, landing, letGo, LOOK, onMonster, plumes, RING_FILLS, rising, scar, scatter, smallness, sparks, split, staysMs, stones, sweepAcross, TAU, type Cast, type Painter, type Spot, type Tint } from "./grandPaint";
import { shadowPlaces } from "./shadowPlaces";
import type { BurstSkill, Effect } from "./usePlainsRoom";

// What each skill draws with the brushes of grandPaint.ts. Anything on the ground that has an edge reaches exactly as
// far as the skill's hit does; what has none (light, sparks, smoke) may drift past it.

/** Every class skill and the ultimates: not Heavy attack, Dash or Pierce, which any class has. */
export type GrandSkill = JobSkillId | UltimateId;
export const isGrand = (skill: CastSkill | undefined): skill is GrandSkill => skill !== undefined && (isJobSkillId(skill) || isUltimateId(skill));

type Of<K extends Effect["kind"]> = Extract<Effect, { kind: K }>;
export type Zone = Of<"zone">;
type ZoneOf<S> = Zone & { skill: S };

const CLASS: Record<Job, Tint> = { warrior: "gold", mage: "arcane", archer: "wind", rogue: "shadow" };
/** The skills that aren't in their class's own colour: the Mage's by element, the Warrior's rages in red. */
const TINTS: Partial<Record<GrandSkill, Tint>> = {
  fireball: "fire", pyroblast: "fire", meteororb: "fire", meteorshower: "fire",
  novastep: "storm", shockstep: "storm",
  groupheal: "holy", sanctuary: "holy", guardianlight: "holy", hallowedground: "holy", lifeward: "holy",
  crushingblow: "crimson", staggerblow: "crimson", juggernaut: "crimson", thornwall: "crimson", warcry: "crimson", rallyingcry: "crimson", rage: "crimson",
};
const tintOf = (skill: GrandSkill): Tint => TINTS[skill] ?? CLASS[isUltimateId(skill) ? ULTIMATES[skill].job : JOB_SKILL_TABLE[skill].job];

const stepsFrom = (skill: JobSkillId): number => {
  const from = upgradeFrom(skill);
  return from === undefined ? 1 : 1 + stepsFrom(from);
};
/** 1 for a skill, 2 for its upgrades and 3 for theirs. A class's fourth skill counts as one further on than it is, and an ultimate as the most. */
export const layerOf = (skill: GrandSkill) => (isUltimateId(skill) ? 3 : Math.min(3, stepsFrom(skill) + (opensAtOf(rootOf(skill)) > 0 ? 1 : 0)));
/** How big a skill's light is: its layer's, and over twice as much at rank 5 as at rank 1. */
export const mightOf = (skill: GrandSkill, rank: number) => (0.42 + 0.2 * layerOf(skill)) * (0.6 + 0.8 * rank);
const jobOf = (skill: GrandSkill): Job => (isUltimateId(skill) ? ULTIMATES[skill].job : JOB_SKILL_TABLE[skill].job);
const lightOf = (cast: Cast) => (cast.layer === 3 ? 0.4 + 0.25 * cast.rank : 0);

/** One hit on one monster: a burst of light and sparks, with no edge, as it hits no one else. */
const struck = (paint: Painter, cast: Cast, name: string, at: Spot, t: number, tint: Tint, big = 1) => {
  if (t < 0 || t > 640) return;
  const u = clamp01(t / 380);
  paint.lay("release", `${name}light`, { art: `glow-${groundOf(tint)}`, ...at, high: 0.4, wide: (1.5 + 1.6 * cast.might) * big, opacity: 1 - u });
  paint.lay("release", `${name}beam`, { art: `pillar-${tint}`, ...at, stands: true, wide: (0.45 + 0.6 * cast.might) * big, stretch: 0.6 + 0.6 * cast.might, opacity: 0.9 * (1 - u) });
  sparks(paint, cast, `${name}bits`, at, t, tint, (0.7 + 0.8 * cast.might) * big, 520);
};

/** Light along the way from one spot to another, brightest where it ends. */
const wayOf = (paint: Painter, name: string, from: Spot, to: Spot, art: "trail-arcane" | "trail-gold" | "trail-wind" | "trail-shadow" | "streak-wind" | "streak-gold", wide: number, opacity: number) => {
  const long = Math.hypot(to.x - from.x, to.z - from.z);
  // The picture is four times as long as it is wide.
  if (long > 0.1) paint.lay("release", name, { art, x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, flat: true, wide, stretch: long / (4 * wide), opacity, turn: along(Math.atan2(to.x - from.x, to.z - from.z)) });
};
const between = (from: Spot, to: Spot, u: number): Spot => ({ x: from.x + (to.x - from.x) * u, z: from.z + (to.z - from.z) * u });

/** Blade cuts through a spot, one every `gapMs`, each across the last. */
const cuts = (paint: Painter, cast: Cast, name: string, at: Spot, t: number, count: number, { art = "cut-shadow", gapMs = 70, big = 1, from = 0 }: { art?: "cut-shadow" | "cut-gold" | "claw-arcane"; gapMs?: number; big?: number; from?: number } = {}) => {
  for (let n = 0; n < count; n++) {
    const since = t - gapMs * n;
    if (since < 0 || since > 380) continue;
    paint.lay("release", `${name}${n}`, { art, ...at, high: 0.5, wide: (1.3 + 1.3 * cast.might) * big * (0.6 + 0.4 * paint.grow(since, 90)), opacity: 1 - clamp01((since - 120) / 260), turn: from + (n % 2 ? 1.75 : 0) + 0.45 * Math.floor(n / 2) });
  }
};

/** A ring of blades or wind going round, out to `radius`. */
const spinning = (paint: Painter, cast: Cast, name: string, at: Spot, radius: number, t: number, left: number, tint: "gold" | "shadow") => {
  const open = paint.grow(t, 160);
  paint.lay("release", `${name}ring`, { art: `ring-${tint}`, ...at, flat: true, wide: across(radius * (0.4 + 0.6 * open), RING_FILLS), opacity: 0.75 * left });
  for (let n = 0; n < cast.layer; n++) paint.lay("release", `${name}gust${n}`, { art: `gust-${tint}`, ...at, flat: true, wide: across(radius * open * (1 - 0.26 * n), RING_FILLS), opacity: left, turn: 1.3 * n + paint.spin(t / (75 - 12 * n)) });
  paint.lay("release", `${name}glow`, { art: `glow-${tint}`, ...at, flat: true, wide: (1.7 + 0.7 * cast.might) * radius, opacity: 0.55 * left });
};

/** What comes out of the sky: Meteor Shower's and Meteor Orb's burning rocks, Starfall's and Falling Star's arrows of light. Each lights its own mark as it comes, and lands on it. */
const falling = (paint: Painter, cast: Cast, zone: Zone, skill: "meteorshower" | "starfall" | "meteororb" | "fallingstar", now: number) => {
  const burning = skill === "meteorshower" || skill === "meteororb";
  const tint = burning ? "fire" : "wind";
  const several = skill === "meteorshower" || skill === "starfall";
  const marks: readonly Spot[] = several ? starfallMarks(zone, zone.heading, JOB_SKILL_TABLE[skill].pulses, starfall(1, skill).step) : [zone];
  const gapMs = several ? JOB_SKILL_TABLE[skill].gapMs : 0;
  marks.forEach(({ x, z }, n) => {
    const at = { x, z };
    const lands = zone.at + zone.lasts - (marks.length - 1 - n) * gapMs;
    const t = now - lands;
    const from = Math.max(zone.at, lands - 620);
    if (t < 0 && now >= from) {
      const due = clamp01((now - from) / Math.max(1, lands - from));
      paint.lay("release", `sky${n}`, { art: `glow-${tint}`, ...at, flat: true, wide: zone.size * (1.2 + 1.6 * paint.size(due)), opacity: 0.15 + 0.35 * due });
      // The wind winds in to where each of Starfall's will land.
      if (skill === "starfall") paint.lay("release", `wind${n}`, { art: "spiral-wind", ...at, flat: true, wide: across(zone.size, RING_FILLS) * (1 - 0.5 * paint.size(due, 0)), opacity: 0.8 * due, turn: paint.spin(3 * due) });
      // Its picture points straight down: leant to the way it falls.
      if (paint.moves) paint.lay("release", `fall${n}`, { art: burning ? "meteor" : "light-arrow", x: at.x + 1.5 * (1 - due * due), z: at.z, high: 6.4 * (1 - due * due), stands: true, wide: (burning ? 1.1 : 0.8) + (burning ? 0.55 : 0.4) * cast.might, opacity: clamp01(due * 5), turn: 0.22 });
    }
    // Three so close together would be three flashes in a second: only the last is at its full brightness (grand.test.ts counts them).
    const last = n === marks.length - 1;
    const within = inArea(paint, at, zone.size);
    landing(within, cast, `blow${n}`, { at, radius: zone.size, t, tint, bright: last ? 1 : 0.3 });
    if (t < 0 || t > AFTER_MS) return;
    const seed = zone.id + n;
    const stays = staysMs(cast);
    const left = 1 - clamp01((t - 0.35 * stays) / (0.65 * stays));
    sparks(within, cast, `spark${n}-`, at, t, tint, zone.size, 640);
    if (burning) {
      scar(paint, cast, `crater${n}`, { art: "crater-fire", fills: CRATER_FILLS, at, radius: zone.size, t, turn: TAU * scatter(seed, 4) });
      if (skill === "meteorshower") around(paint, `fire${n}-`, "after", at, { art: "flame-fire", count: paint.many(3), out: 0.45 * zone.size, from: n, wide: 0.6, up: paint.size(left) * (0.8 + 0.3 * paint.pulse(now / 90 + n)), opacity: left });
      else stones(within, cast, "stone", at, t, zone.size, 9, seed);
      if (paint.moves) within.lay("after", `smoke${n}`, { art: "dust", ...at, high: 0.3 + 0.0006 * t, wide: zone.size * (0.9 + 0.0005 * t), opacity: 0.55 * clamp01(t / 300) * left });
    } else {
      // The star splits the ground, and arrows of light are left standing in it.
      scar(paint, cast, `star${n}`, { art: "cracks-wind", fills: CRACKS_FILL, at, radius: zone.size, t, turn: TAU * scatter(seed, 4) });
      around(paint, `stuck${n}-`, "after", at, { art: "light-arrow", count: skill === "starfall" ? 1 + paint.many(3) : 1, out: skill === "starfall" ? 0.5 * zone.size : 0, from: 1.1 * n, wide: skill === "starfall" ? 0.42 : 0.75, opacity: 0.9 * left });
      plumes(within, `plume${n}-`, at, zone.size, t, 3, seed);
    }
  });
  flash(paint, cast, "flash", tint, zone, now - (zone.at + zone.lasts), 0.85 * lightOf(cast));
};

/** The Warrior's leaps. Each opens the ground its own way: Leap cracks it, Earthquake splits it and heaves up slabs, Aftershock sends a second wave of them out, Guardian Leap sets shields round where it came down, Last Stand drives a great sword into it. */
const quake = (paint: Painter, cast: Cast, zone: ZoneOf<"leap" | "earthquake" | "aftershock" | "guardianleap" | "laststand">, now: number) => {
  const { skill, size, id } = zone;
  const t = now - zone.at - zone.lasts;
  const at = { x: zone.x, z: zone.z };
  const stays = staysMs(cast);
  const left = 1 - clamp01((t - 0.4 * stays) / (0.6 * stays));
  if (t < 0) {
    const due = clamp01((now - zone.at) / Math.max(1, zone.lasts));
    paint.lay("release", "mark", { art: "ring-gold", ...at, flat: true, wide: across(size, RING_FILLS) * (0.7 + 0.3 * paint.size(due)), opacity: 0.25 + 0.55 * due });
    if (skill === "laststand" && paint.moves) paint.lay("release", "sword", { art: "sword-gold", ...at, stands: true, high: 5.5 * (1 - due * due), wide: 0.8 + 0.4 * cast.might, opacity: clamp01(due * 3) });
    return;
  }
  const within = inArea(paint, at, size);
  landing(within, cast, "blow", { at, radius: size, t, tint: "gold" });
  const beat = t < 600 ? "release" : "after";
  const risen = paint.grow(t, 220);
  if (skill === "leap") scar(paint, cast, "ground", { art: "cracks-gold", fills: CRACKS_FILL, at, radius: size, t, turn: TAU * scatter(id, 4) });
  if (skill === "earthquake" || skill === "aftershock") {
    const splits = 3 + (cast.rank > 0.4 ? 1 : 0) + (skill === "aftershock" ? 1 : 0);
    for (let n = 0; n < splits; n++) split(paint, cast, `split${n}`, { at, heading: TAU * (n / splits + 0.06 * scatter(n, id)) + id, long: size, t });
    around(paint, "slab", beat, at, { art: "slab", count: 2 + paint.many(5), out: 0.72 * size, from: 0.4, wide: 0.5 + 0.2 * cast.might, up: risen * (0.6 + 0.4 * paint.size(left)), opacity: left });
  }
  if (skill === "guardianleap") {
    paint.lay(beat, "light", { art: "rays-holy", ...at, flat: true, wide: across(size * risen, RING_FILLS), opacity: 0.8 * left });
    around(paint, "shield", beat, at, { art: "shield-gold", count: 3 + paint.many(3), out: 0.8 * size, wide: 0.6 + 0.2 * cast.might, up: risen, opacity: 0.95 * left });
  }
  if (skill === "laststand") {
    scar(paint, cast, "ground", { art: "cracks-gold", fills: CRACKS_FILL, at, radius: size, t });
    around(paint, "shield", beat, at, { art: "shield-gold", count: 2 + paint.many(3), out: 0.82 * size, from: 0.5, wide: 0.6, up: risen, opacity: 0.85 * left });
    paint.lay(beat, "sword", { art: "sword-gold", ...at, stands: true, wide: 0.8 + 0.4 * cast.might, opacity: left });
  }
  stones(within, cast, "stone", at, t, size, skill === "guardianleap" ? 5 : 9, id);
  sparks(within, cast, "spark", at, t, skill === "guardianleap" ? "holy" : "gold", size, 640);
  dustOut(within, "dust", at, size, t, 5);
  if (skill === "aftershock") {
    const row = JOB_SKILL_TABLE.aftershock;
    const again = t - row.ringMs;
    const wider = inArea(paint, at, row.ringRadius);
    landing(wider, { ...cast, layer: 1 }, "again", { at, radius: row.ringRadius, t: again, tint: "gold", bright: 0.6 });
    if (again >= 0) around(paint, "wave", "release", at, { art: "slab", count: 3 + paint.many(6), out: 0.88 * row.ringRadius, wide: 0.55 + 0.2 * cast.might, up: paint.size(Math.sin(Math.PI * clamp01(again / 700))), opacity: 1 - clamp01((again - 400) / 400) });
    scar(paint, cast, "againcrack", { art: "cracks-gold", fills: CRACKS_FILL, at, radius: row.ringRadius, t: again, turn: 1, stays: 0.7 * stays });
    dustOut(wider, "roll", at, row.ringRadius, again, 5);
  }
  flash(paint, cast, "flash", "gold", at, t, 1.1 * lightOf(cast));
};

/** A held blow on one monster: Crushing Blow cleaves the ground under it, Stagger Blow breaks it open three ways, slabs thrown up behind. */
const crush = (field: Painter, cast: Cast, zone: ZoneOf<"crushingblow" | "staggerblow">, tall: number, now: number) => {
  const row = JOB_SKILL_TABLE[zone.skill];
  const t = now - zone.at - row.hitsAtMs[0];
  if (t < 0) return;
  const stagger = zone.skill === "staggerblow";
  // Where the sword comes down (CrushingBlowFx). It hits one monster, so nothing here has an edge.
  const at = ahead(zone, zone.heading, Math.min(zone.size, 1.5));
  const paint = onMonster(field, cast, at, tall);
  const long = 1 + cast.might;
  for (const [n, off] of (stagger ? [-0.65, 0, 0.65] : [0]).entries()) split(paint, cast, `split${n}`, { at: ahead(at, zone.heading, -0.35), heading: zone.heading + off, long: long * (off ? 0.8 : 1.1), t });
  struck(paint, cast, "blow", at, t, "crimson", 1.25);
  cuts(paint, cast, "cut", at, t, stagger ? 2 : 1, { art: "cut-gold", big: 1.3, from: -0.75, gapMs: 90 });
  if (stagger) {
    const stays = staysMs(cast);
    const left = 1 - clamp01((t - 0.4 * stays) / (0.6 * stays));
    for (const [n, off] of [-0.85, -0.3, 0.3, 0.85].entries()) paint.lay(t < 600 ? "release" : "after", `slab${n}`, { art: "slab", ...ahead(at, zone.heading + off, 0.8 * long), stands: true, wide: 0.5 + 0.22 * cast.might, stretch: paint.grow(t - 40 * n, 200) * (0.6 + 0.4 * paint.size(left)), opacity: t < 40 * n ? 0 : left });
  }
  stones(paint, cast, "stone", at, t, 1.6, 7, zone.id);
  flash(field, cast, "flash", "crimson", at, t, lightOf(cast));
};

/** Cleave: the arc it swept, lit out to its reach. */
const cleave = (paint: Painter, cast: Cast, zone: ZoneOf<"cleave">, now: number) => {
  const t = now - zone.at - JOB_SKILL_TABLE.cleave.hitsAtMs[0];
  if (t < 0 || t > 700) return;
  const within = inArea(paint, zone, zone.size);
  paint.lay("release", "arc", { art: "slash-gold", x: zone.x, z: zone.z, flat: true, wide: sweepAcross(zone.size) * (0.6 + 0.4 * paint.grow(t, 120)), opacity: 1 - clamp01((t - 120) / 380), turn: along(zone.heading) });
  if (cast.rank > 0.4 && t > 90) paint.lay("release", "arc2", { art: "slash-gold", x: zone.x, z: zone.z, flat: true, wide: 0.66 * sweepAcross(zone.size), opacity: 0.8 * (1 - clamp01((t - 160) / 340)), turn: along(zone.heading) });
  const at = ahead(zone, zone.heading, zone.size * 0.5);
  sparks(within, cast, "spark", at, t, "gold", zone.size * (0.5 + 0.3 * cast.might));
  // Lights along the arc as it is trained: none at rank 1, five at rank 5.
  const lights = Math.round((cast.mine ? 5 : 2) * cast.rank);
  for (let n = 0; n < lights; n++) paint.lay("release", `light${n}`, { art: "pillar-gold", ...ahead(zone, zone.heading + 2.4 * ((n + 0.5) / lights - 0.5), 0.8 * zone.size), stands: true, wide: 0.7 + 0.5 * cast.might, stretch: 0.6 + 0.5 * cast.might, opacity: 0.85 * clamp01((t - 24 * n) / 80) * (1 - clamp01((t - 200) / 340)) });
  // The ground splits under it too: not at all at rank 1, three ways at rank 5. And more of it is thrown up.
  const splits = Math.round((cast.mine ? 3 : 1) * cast.rank);
  for (let n = 0; n < splits; n++) split(paint, cast, `split${n}`, { at: ahead(zone, zone.heading + 1.5 * ((n + 0.5) / splits - 0.5), 0.2 * zone.size), heading: zone.heading + 1.5 * ((n + 0.5) / splits - 0.5), long: zone.size * (0.5 + 0.25 * cast.rank), t, stays: 700 });
  if (cast.rank > 0) stones(within, cast, "stone", ahead(zone, zone.heading, 0.7 * zone.size), t, 0.7 * zone.size, 8, zone.id);
  dustOut(within, "dust", at, zone.size * 0.6, t, 4);
};

/** Whirlwind, Fan of Knives, Blade Storm and Cyclone: blades all the way round, from `at`, which moves with a Rogue who walks. */
const whirl = (paint: Painter, cast: Cast, zone: ZoneOf<"whirlwind" | "fanofknives" | "bladestorm" | "cyclone">, at: Spot, now: number) => {
  const { skill, size, id } = zone;
  const hits: readonly number[] = JOB_SKILL_TABLE[skill].hitsAtMs;
  const t = now - zone.at;
  const last = hits[hits.length - 1];
  if (t < 0 || t > last + 700) return;
  const tint = skill === "whirlwind" ? "gold" : "shadow";
  const left = 1 - clamp01((t - last) / 420);
  const within = inArea(paint, at, size);
  spinning(paint, cast, "spin", at, size, t, left, tint);
  hits.forEach((hit, n) => sparks(within, cast, `cut${n}-`, at, t - hit, tint, size, 380));
  if (skill === "whirlwind") {
    dustOut(within, "dust", at, size, t - last, 6);
    stones(within, cast, "stone", at, t - last, size, 10, id);
    // Blades of light go round with the sword: one at rank 1, six at rank 5, and the ground breaks further out under them.
    const swords = 1 + Math.round((cast.mine ? 5 : 2) * cast.rank);
    for (let n = 0; n < swords; n++) {
      const a = (n / swords) * TAU + paint.spin(-t / 110);
      paint.lay("release", `sword${n}`, { art: "cut-gold", ...ahead(at, a, 0.72 * size), high: 0.45, wide: 0.7 + 0.9 * cast.might, opacity: left, turn: along(a) - Math.PI / 4 });
    }
    scar(paint, cast, "ground", { art: "cracks-gold", fills: CRACKS_FILL, at, radius: size * (0.35 + 0.6 * cast.rank), t: t - hits[0], stays: last - hits[0] + 640 });
  } else {
    // A fan of them goes out; a storm of them goes round, standing.
    const blades = skill === "fanofknives" ? paint.many(8) : 2 + paint.many(skill === "cyclone" ? 6 : 4);
    const out = skill === "fanofknives" ? size * 0.92 * paint.grow(t, 300) : 0.7 * size;
    for (let n = 0; n < blades; n++) {
      const a = (n / blades) * TAU + (skill === "fanofknives" ? 0 : paint.spin(-t / 120));
      paint.lay("release", `blade${n}`, { art: "cut-shadow", ...ahead(at, a, out), high: 0.45, wide: 0.6 + 0.5 * cast.might, opacity: left, turn: along(a) - Math.PI / 4 });
    }
    if (skill === "cyclone") around(paint, "wall", "release", at, { art: "pillar-shadow", count: 5, out: 0.85 * size, from: paint.spin(-t / 300), wide: 0.9, up: 0.8, opacity: 0.7 * left });
    if (skill !== "fanofknives") rising(within, "smoke", "gather", at, now, 0.6 * left, { art: "smoke-shadow", most: 4, reach: size * 0.6, up: 0.7, size: 0.9, ms: 900, seed: id });
  }
  flash(paint, cast, "flash", tint, at, t - hits[0], lightOf(cast));
};

/** Dagger Volley and Barbed Volley: the fan they cross, lit out to its edge. The barbs stay in the ground, smoking. */
const volley = (paint: Painter, cast: Cast, zone: ZoneOf<"daggervolley" | "barbedvolley">, now: number) => {
  const t = now - zone.at - JOB_SKILL_TABLE[zone.skill].hitsAtMs[0];
  if (t < -120 || t > 900) return;
  const out = paint.grow(t + 120, 260);
  const barbed = zone.skill === "barbedvolley";
  paint.lay("release", "fan", { art: "fan-shadow", x: zone.x, z: zone.z, flat: true, wide: sweepAcross(zone.size * out), opacity: 1 - clamp01((t - 160) / 420), turn: along(zone.heading) });
  const knives = 2 + paint.many(barbed ? 6 : 4);
  for (let n = 0; n < knives; n++) {
    const heading = zone.heading + 0.5 * ((2 * n) / (knives - 1) - 1);
    paint.lay("release", `knife${n}`, { art: "cut-shadow", ...ahead(zone, heading, zone.size * 0.9 * out), high: 0.45, wide: 0.7 + 0.5 * cast.might, opacity: 1 - clamp01((t - 200) / 300), turn: along(heading) - Math.PI / 4 });
    if (barbed && t > 60 && n % 2 === 0) paint.lay("release", `barb${n}`, { art: "thorn", ...ahead(zone, heading, zone.size * (0.6 + 0.25 * scatter(n, 2))), stands: true, wide: 0.6, stretch: paint.grow(t - 60, 180), opacity: 1 - clamp01((t - 500) / 400) });
  }
  sparks(inArea(paint, zone, zone.size), cast, "spark", ahead(zone, zone.heading, zone.size * 0.75), t, "shadow", 1 + cast.might);
  flash(paint, cast, "flash", "shadow", zone, t, lightOf(cast));
};

/** The cloud's heads of smoke, those at the back first: how far out each is, and how high, in cloud radii. */
const HEADS = [
  { angle: 3.14, reach: 0.42, high: 0.7, size: 0.9 },
  { angle: 2.2, reach: 0.6, high: 0.45, size: 0.85 },
  { angle: 4.1, reach: 0.6, high: 0.5, size: 0.85 },
  { angle: 0, reach: 0.05, high: 0.8, size: 1.05 },
  { angle: 1.1, reach: 0.62, high: 0.4, size: 0.9 },
  { angle: 5.2, reach: 0.62, high: 0.38, size: 0.9 },
  { angle: 0.1, reach: 0.5, high: 0.35, size: 1 },
] as const;
/**
 * Smoke Bomb and Smoke Screen: a cloud bursting out over a dark pool. All of it is behind whoever stands in it, their
 * names and bars, and under every warning, so a party can hide in it and still read a boss. Smoke Screen's thins as its time runs out.
 */
const smoke = (paint: Painter, cast: Cast, zone: Zone, now: number) => {
  const t = now - zone.at;
  if (t < 0 || t > zone.lasts + 300) return;
  const screen = zone.skill === "smokescreen";
  const left = clamp01((zone.lasts + 300 - t) / 500);
  const at = { x: zone.x, z: zone.z };
  const burst = paint.grow(t, 250);
  const drift = clamp01(t / (zone.lasts + 300));
  paint.lay("gather", "pool", { art: "swirl-shadow", ...at, flat: true, wide: across(zone.size * paint.grow(t, 260), RING_FILLS), opacity: 0.75 * left, turn: paint.spin(now / 1100) });
  if (screen) paint.lay("gather", "gust", { art: "gust-shadow", ...at, flat: true, wide: across(zone.size * paint.grow(t, 260), RING_FILLS), opacity: 0.7 * left, turn: paint.spin(-now / 700) });
  HEADS.forEach(({ angle, reach, high, size }, n) => {
    const sway = paint.pulse(now / 700 + 2 * n);
    paint.lay("release", `head${n}`, { art: "billow", ...ahead(at, angle + 0.14 * sway, zone.size * reach * (0.32 + 0.68 * burst)), high: 0.3 + high * (0.8 + 0.4 * cast.rank) * burst + (paint.moves ? 0.2 * drift : 0), wide: 1.6 * size * zone.size * (0.42 + 0.58 * burst) * (1 + 0.05 * sway), opacity: (0.62 + 0.28 * cast.rank) * left * (screen ? 1 - 0.45 * drift : 1) });
  });
  // Wisps come off it, more of them as it is trained.
  rising(inArea(paint, at, zone.size), "puff", "gather", at, now, 0.85 * left, { art: "smoke-shadow", most: 9, reach: zone.size * 0.85, up: 1.3, size: 1.4, ms: 1500, seed: zone.id });
  if (t < 500) paint.lay("release", "ring", { art: "ring-shadow", ...at, flat: true, wide: across(zone.size * paint.grow(t, 500), RING_FILLS), opacity: 1 - t / 500 });
};

/** Nova Step and Shock Step: Nova Step's marks blow out to where it reached; Shock Step calls lightning down all round. */
const nova = (paint: Painter, cast: Cast, zone: ZoneOf<"novastep" | "shockstep">, now: number) => {
  const t = now - zone.at - JOB_SKILL_TABLE[zone.skill].hitsAtMs[0];
  const at = { x: zone.x, z: zone.z };
  const within = inArea(paint, at, zone.size);
  landing(within, cast, "blow", { at, radius: zone.size, t, tint: "storm" });
  sparks(within, cast, "spark", at, t, "storm", zone.size, 620);
  if (zone.skill === "novastep") scar(paint, cast, "ringmark", { art: "runes-storm", fills: RING_FILLS, at, radius: zone.size, t, turn: paint.spin(t / 900), stays: 0.6 * staysMs(cast) });
  else {
    scar(paint, cast, "ground", { art: "cracks-storm", fills: CRACKS_FILL, at, radius: zone.size, t });
    // Down once and gone, dimmer as they go: lightning that flickered would be flashes.
    if (t >= 0) around(paint, "bolt", "release", at, { art: "bolt-storm", count: 2 + paint.many(4), out: 0.7 * zone.size, from: 0.3, wide: 0.6 + 0.2 * cast.might, opacity: 1 - clamp01((t - 90) / 420) });
  }
  flash(paint, cast, "flash", "storm", at, t, lightOf(cast));
};

/** Group Heal opens a flower out to who it reached, Guardian Light a sun with a ring of shields, Lifeward a wreath with light standing round it. */
const blessing = (paint: Painter, cast: Cast, zone: ZoneOf<"groupheal" | "guardianlight" | "lifeward">, now: number) => {
  const { skill, size } = zone;
  const t = now - zone.at;
  if (t < 0 || t > AFTER_MS) return;
  const at = { x: zone.x, z: zone.z };
  const open = paint.grow(t, 420);
  const beat = t < 900 ? "release" : "after";
  const within = inArea(paint, at, size);
  landing(within, { ...cast, layer: Math.min(2, cast.layer) }, "blow", { at, radius: size, t, tint: "holy" });
  const art = skill === "groupheal" ? "sigil-holy" : skill === "guardianlight" ? "rays-holy" : "wreath-holy";
  paint.lay(beat, "flower", { art, ...at, flat: true, wide: across(size * open, RING_FILLS), opacity: 0.95 * (1 - clamp01((t - 500) / 1100)), turn: paint.spin(0.4 * open + t / 4000) });
  if (skill === "guardianlight") around(paint, "shield", beat, at, { art: "shield-holy", count: 3 + paint.many(4), out: 0.72 * size, wide: 0.85, up: open, opacity: 0.95 * (1 - clamp01((t - 700) / 700)) });
  if (skill === "lifeward") {
    paint.lay(beat, "flower2", { art: "sigil-holy", ...at, flat: true, wide: across((0.4 + 0.25 * cast.might) * size * open, RING_FILLS), opacity: 0.8 * (1 - clamp01((t - 700) / 1100)), turn: paint.spin(-t / 3000) });
    around(paint, "light", beat, at, { art: "pillar-holy", count: 2 + paint.many(8), out: 0.86 * size, wide: 0.6 + 0.35 * cast.might, up: 0.6 + 0.6 * open, opacity: 0.9 * clamp01(t / 200) * (1 - clamp01((t - 700) / 900)) });
    paint.lay("release", "wings", { art: "wings-gold", ...at, high: 1.3, wide: 1.4 + 2 * cast.might, opacity: clamp01(t / 120) * (1 - clamp01((t - 600) / 500)) });
  }
  rising(within, "gleam", beat, at, now, 1 - clamp01((t - 700) / 1300), { art: "gleam-holy", most: 8, reach: size * 0.9, up: 1.9, size: 0.5, ms: 1100, seed: zone.id });
  flash(paint, cast, "flash", "holy", at, t, 0.8 * lightOf(cast));
};

/** Sanctuary: the flower stays, turning slowly, and swells a little with each second's heal. Hallowed Ground is a wreathed sun with fires round it. */
const hallow = (paint: Painter, cast: Cast, zone: ZoneOf<"sanctuary" | "hallowedground">, now: number) => {
  const t = now - zone.at;
  if (t < 0 || t > zone.lasts + 300) return;
  const { size } = zone;
  const left = clamp01((zone.lasts + 300 - t) / 600);
  const at = { x: zone.x, z: zone.z };
  const open = paint.grow(t, 420);
  const tick = paint.moves ? (1 - (t % 1000) / 1000) ** 2 : 0.3;
  const burning = zone.skill === "hallowedground";
  const within = inArea(paint, at, size);
  if (t < 700) landing(within, { ...cast, layer: Math.min(2, cast.layer) }, "blow", { at, radius: size, t, tint: "holy" });
  paint.lay("release", "flower", { art: burning ? "wreath-holy" : "sigil-holy", ...at, flat: true, wide: across(size * open, RING_FILLS), opacity: left * (0.45 + 0.2 * tick), turn: paint.spin(t / 5200) });
  if (burning) {
    paint.lay("release", "flower2", { art: "rays-holy", ...at, flat: true, wide: across(0.8 * size * open, RING_FILLS), opacity: left * (0.35 + 0.2 * tick), turn: paint.spin(-t / 6000) });
    around(paint, "fire", "aura", at, { art: "flame-fire", count: 3 + paint.many(4), out: 0.9 * size, wide: 0.75, up: open * (0.85 + 0.2 * paint.pulse(now / 100)), opacity: 0.9 * left });
  }
  if (!burning) paint.lay("release", "flower2", { art: "wreath-holy", ...at, flat: true, wide: across(size * open, RING_FILLS), opacity: left * 0.6, turn: paint.spin(-t / 6000) });
  paint.lay("aura", "light", { art: "glow-holy", ...at, flat: true, wide: 2.3 * size, opacity: left * (0.3 + 0.2 * tick) });
  rising(within, "gleam", "aura", at, now, 0.8 * left, { art: "gleam-holy", most: 6, reach: size * 0.9, up: 1.5, size: 0.42, ms: 1700, seed: zone.id });
};

/** Warp and Singularity: a hole in the ground with light falling into it. A Singularity has a second, turning against it, and ends with a bang. */
const wormhole = (paint: Painter, cast: Cast, zone: ZoneOf<"warp" | "singularity">, now: number) => {
  const t = now - zone.at;
  if (t < 0) return;
  const { size } = zone;
  const at = { x: zone.x, z: zone.z };
  const closing = clamp01((t - zone.lasts) / 260);
  const deep = zone.skill === "singularity";
  const within = inArea(paint, at, size);
  if (closing < 1) {
    const open = paint.grow(t, 260);
    paint.lay("release", "light", { art: "glow-arcane", ...at, flat: true, wide: size * (1.6 + 1.5 * cast.might) * open, opacity: 0.6 * (1 - closing) });
    paint.lay("release", "hole", { art: "swirl-arcane", ...at, flat: true, wide: across(size * open * (1 - 0.7 * paint.size(closing, 0)), RING_FILLS), opacity: 1 - closing, turn: paint.spin(t / (deep ? 170 : 260)) });
    paint.lay("release", "edge", { art: "ring-arcane", ...at, flat: true, wide: across(size * open, RING_FILLS), opacity: 0.75 * (1 - closing) });
    paint.lay("release", "edge2", { art: "runes-arcane", ...at, flat: true, wide: across(size * open * (deep ? 1 : 0.8), RING_FILLS), opacity: 0.9 * (1 - closing), turn: paint.spin(-t / 700) });
    if (deep) paint.lay("release", "hole2", { art: "swirl-shadow", ...at, flat: true, wide: across(0.6 * size * open, RING_FILLS), opacity: 1 - closing, turn: paint.spin(-t / 130) });
    // Marks and stones pulled in off the ground and down.
    for (let n = 0, all = paint.moves ? paint.many(deep ? 14 : 9) : 0; n < all; n++) {
      const u = (t / 800 + n / all) % 1;
      const out = size * (1 - u * u);
      within.lay("release", `drawn${n}`, { art: n % 2 ? "glyph-arcane" : "shard", ...ahead(at, (n / all) * TAU + 2.4 * u + t / 900, out), high: 0.9 * (1 - u), wide: (n % 2 ? 0.55 : 0.36) * (1 - 0.6 * u), opacity: Math.sin(Math.PI * u) * (1 - closing), turn: 3 * u });
    }
  }
  if (!deep) return;
  const end = t - zone.lasts;
  landing(within, cast, "bang", { at, radius: size, t: end, tint: "arcane" });
  sparks(within, cast, "spark", at, end, "arcane", size, 700);
  if (end >= 0) around(paint, "bolt", "release", at, { art: "bolt-arcane", count: 2 + paint.many(3), out: 0.6 * size, wide: 0.8, opacity: 1 - clamp01((end - 90) / 420) });
  flash(paint, cast, "flash", "arcane", at, end, lightOf(cast));
};

/** Arcane Orb and its upgrades: light and marks under the orb as it rolls. The first fades out; Orb Explosion bursts its marks outwards; Chain Reaction bursts, and brings lightning down with it. */
const orb = (paint: Painter, cast: Cast, zone: ZoneOf<"arcaneorb" | "orbexplosion" | "chainreaction">, now: number) => {
  const t = now - zone.at;
  if (t < 0) return;
  const { skill, size, lasts } = zone;
  const { speed } = JOB_SKILL_TABLE[skill];
  const gone = (ms: number) => ahead(zone, zone.heading, (Math.max(0, Math.min(ms, lasts)) / 1000) * speed);
  const here = gone(t);
  const left = 1 - clamp01((t - lasts) / 200);
  paint.lay("release", "light", { art: "glow-arcane", ...here, flat: true, wide: (2.6 + 1.3 * cast.might) * size, opacity: 0.85 * left });
  paint.lay("release", "ring", { art: "runes-arcane", ...here, flat: true, wide: across(size, RING_FILLS), opacity: left, turn: paint.spin(t / 240) });
  wayOf(paint, "way", gone(t - 480), here, "trail-arcane", 1.5 * size, 0.9 * left);
  for (let n = 0, all = 1 + cast.layer; n < all; n++) paint.lay("release", `mark${n}`, { art: "glyph-arcane", ...ahead(here, (n / all) * TAU + paint.spin(t / 180), 0.75 * size), high: 0.55, wide: 0.4 + 0.15 * cast.might, opacity: left });
  const end = t - lasts;
  const at = gone(lasts);
  // No one is hit where it goes out: that is as big as the orb is.
  const spent = onMonster(paint, cast, at, 2 * size);
  struck(spent, cast, "end", at, end, "arcane", skill === "arcaneorb" ? 1 : 1.5);
  if (end < 0 || skill === "arcaneorb") return;
  const flown = paint.grow(end, 520);
  for (let n = 0, all = 3 + paint.many(5); n < all && end < 620; n++) spent.lay("release", `thrown${n}`, { art: "glyph-arcane", ...ahead(at, (n / all) * TAU, (1 + 0.9 * cast.might) * flown), high: 0.5 + 0.5 * Math.sin(Math.PI * flown), wide: 0.6, opacity: 1 - clamp01((end - 200) / 420), turn: paint.spin(2 * flown) });
  if (skill === "chainreaction") for (const [n, off] of [[0, 0], [1, -1.5], [2, 1.5]] as const) {
    const since = end - 110 * n;
    if (since >= 0) spent.lay("release", `bolt${n}`, { art: "bolt-arcane", x: at.x + off, z: at.z + 0.2 * n, stands: true, wide: 0.7 + 0.25 * cast.might, opacity: 1 - clamp01((since - 90) / 380) });
  }
  flash(paint, cast, "flash", "arcane", here, end, lightOf(cast));
};

/** What bursts round a monster that was hit: Ballista Bolt's shock, each of an orb's, Sky Hunter's dive. Its ring ends exactly where the burst does. */
export const burstOf = (paint: Painter, cast: Cast, { x, z, radius }: Of<"stomp">, skill: BurstSkill, t: number) => {
  if (t < 0) return;
  const at = { x, z };
  const tint = tintOf(skill);
  const within = inArea(paint, at, radius);
  landing(within, { ...cast, layer: 1 }, "burst", { at, radius, t, tint, bright: 0.55 });
  sparks(within, { ...cast, layer: 1 }, "bits", at, t, tint, radius);
  if (skill === "chainreaction" && t < 480) paint.lay("release", "chain", { art: "bolt-arcane", ...at, stands: true, wide: 0.6 + 0.2 * cast.might, opacity: 1 - clamp01((t - 90) / 380) });
};

/** Arrow Rain: the ground they fall on, lit to its edge, gleams where they land. Arrow Storm: the wind tearing round it, and arrows left standing. */
const rain = (paint: Painter, cast: Cast, zone: Zone, now: number) => {
  const t = now - zone.at;
  const left = clamp01(t / 160) * clamp01((zone.lasts + 300 - t) / 300);
  const at = { x: zone.x, z: zone.z };
  const storm = zone.skill === "arrowstorm";
  const within = inArea(paint, at, zone.size);
  if (t >= 0 && left > 0) {
    paint.lay("release", "mark", { art: storm ? "spiral-wind" : "sigil-archer", ...at, flat: true, wide: across(zone.size, RING_FILLS), opacity: 0.85 * left, turn: paint.spin(storm ? t / 260 : t / 1500) });
    paint.lay("release", "wind", { art: "ring-wind", ...at, flat: true, wide: across(zone.size, RING_FILLS), opacity: 0.8 * left });
    if (storm) paint.lay("release", "gust", { art: "gust-wind", ...at, flat: true, wide: across(0.75 * zone.size, RING_FILLS), opacity: 0.9 * left, turn: paint.spin(-t / 150) });
    paint.lay("release", "light", { art: "glow-wind", ...at, flat: true, wide: 2.5 * zone.size, opacity: 0.5 * left });
    for (let n = 0, all = paint.moves ? paint.many(storm ? 11 : 8) : 0; n < all; n++) {
      const u = (t / 340 + n / all) % 1;
      const lap = Math.floor(t / 340 + n / all);
      within.lay("release", `hit${n}`, { art: "gleam-wind", ...ahead(at, TAU * scatter(n, lap), zone.size * 0.92 * Math.sqrt(scatter(lap, n + 3))), high: 0.1, wide: (0.6 + 0.4 * cast.might) * (0.5 + u), opacity: left * (1 - u) });
    }
  }
  if (t < 0) return;
  plumes(within, "plume", at, zone.size, t - zone.lasts, 4, zone.id);
  const stays = staysMs(cast);
  if (storm) around(paint, "stuck", "after", at, { art: "light-arrow", count: 2 + paint.many(5), out: 0.62 * zone.size, wide: 0.36, opacity: clamp01((t - 300) / 300) * (1 - clamp01((t - zone.lasts) / stays)) });
};

/** Storm Wall: wind and gleams all along the lane, square to the aim. */
const stormWall = (paint: Painter, cast: Cast, zone: ZoneOf<"stormwall">, now: number) => {
  const t = now - zone.at;
  const left = clamp01(t / 200) * clamp01((zone.lasts + 300 - t) / 300);
  if (t < 0 || left <= 0) return;
  const spot = (n: number, off = 0): Spot => ({ x: zone.x + Math.cos(zone.heading) * zone.size * n + Math.sin(zone.heading) * off, z: zone.z - Math.sin(zone.heading) * zone.size * n + Math.cos(zone.heading) * off });
  const deep = JOB_SKILL_TABLE.stormwall.radius[0];
  const across_ = 4 + paint.many(3);
  for (let n = 0; n < across_; n++) {
    const at = spot((n + 0.5) / across_ - 0.5);
    paint.lay("release", `wind${n}`, { art: "spiral-wind", ...at, flat: true, wide: across(deep, RING_FILLS), opacity: left, turn: paint.spin(t / 150) + n });
    paint.lay("release", `light${n}`, { art: "pillar-wind", ...at, stands: true, wide: 1.1, stretch: 0.8 + 0.4 * cast.might, opacity: left * (0.55 + 0.35 * paint.pulse(t / 260 + 1.7 * n)) });
  }
  for (let n = 0, all = paint.moves ? paint.many(8) : 0; n < all; n++) {
    const u = (t / 400 + n / all) % 1;
    const lap = Math.floor(t / 400 + n / all);
    paint.lay("release", `hit${n}`, { art: "gleam-wind", ...spot(scatter(n, lap) - 0.5, (scatter(lap, n) - 0.5) * 1.6 * deep), high: 0.1, wide: 0.8 * (0.5 + u), opacity: left * (1 - u) });
  }
};

/** War Cry: the shout going out in rings to everyone it reaches. Rallying Cry sets banners up among them. */
const shout = (paint: Painter, cast: Cast, zone: ZoneOf<"warcry" | "rallyingcry">, now: number) => {
  const t = now - zone.at;
  if (t < 0) return;
  const { size } = zone;
  const at = { x: zone.x, z: zone.z };
  const rally = zone.skill === "rallyingcry";
  const within = inArea(paint, at, size);
  landing(within, { ...cast, layer: 1 }, "blow", { at, radius: size, t, tint: "crimson" });
  for (const n of [1, 2]) {
    const u = clamp01((t - 170 * n) / 520);
    if (u > 0 && u < 1) paint.lay("release", `ring${n}`, { art: "ring-gold", ...at, flat: true, wide: across(size * paint.grow(t - 170 * n, 520), RING_FILLS), opacity: 0.8 * (1 - u) });
  }
  sparks(paint, cast, "spark", at, t, "crimson", 0.8 * size, 760);
  if (rally) {
    paint.lay("release", "flower", { art: "rays-holy", ...at, flat: true, wide: across(0.8 * size * paint.grow(t, 300), RING_FILLS), opacity: 0.9 * (1 - clamp01((t - 300) / 600)) });
    around(paint, "banner", "release", at, { art: "banner-gold", count: 3 + paint.many(3), out: 0.62 * size, from: 0.5, wide: 0.9, up: paint.grow(t - 60, 240), opacity: clamp01((t - 60) / 80) * (1 - clamp01((t - 900) / 500)) });
  } else around(paint, "blaze", "release", at, { art: "flame-crimson", count: 2 + paint.many(3), out: 1, wide: 0.7, up: paint.size(Math.sin(Math.PI * clamp01(t / 700))), opacity: 0.9 * (1 - clamp01((t - 400) / 300)) });
  dustOut(within, "dust", at, size * 0.7, t, 5);
  flash(paint, cast, "flash", "crimson", at, t, lightOf(cast));
};

/** What a zone draws. `from`: where it is now, for one that moves with its caster. `tall`: how high the monster it hits is, for one that hits only one. */
export const zoneOf = (paint: Painter, cast: Cast, zone: Zone, from: Spot, tall: number, now: number) => {
  const is = <S extends Zone["skill"]>(...skills: S[]): ((z: Zone) => z is ZoneOf<S>) => (z): z is ZoneOf<S> => (skills as readonly string[]).includes(z.skill);
  const { skill } = zone;
  if (skill === "meteorshower" || skill === "starfall" || skill === "meteororb" || skill === "fallingstar") falling(paint, cast, zone, skill, now);
  else if (is("leap", "earthquake", "aftershock", "guardianleap", "laststand")(zone)) quake(paint, cast, zone, now);
  else if (is("crushingblow", "staggerblow")(zone)) crush(paint, cast, zone, tall, now);
  else if (is("cleave")(zone)) cleave(paint, cast, zone, now);
  else if (is("whirlwind", "fanofknives", "bladestorm", "cyclone")(zone)) whirl(paint, cast, zone, from, now);
  else if (is("daggervolley", "barbedvolley")(zone)) volley(paint, cast, zone, now);
  else if (is("smokebomb", "smokescreen")(zone)) smoke(paint, cast, zone, now);
  else if (is("novastep", "shockstep")(zone)) nova(paint, cast, zone, now);
  else if (is("groupheal", "guardianlight", "lifeward")(zone)) blessing(paint, cast, zone, now);
  else if (is("sanctuary", "hallowedground")(zone)) hallow(paint, cast, zone, now);
  else if (is("warp", "singularity")(zone)) wormhole(paint, cast, zone, now);
  else if (is("arcaneorb", "orbexplosion", "chainreaction")(zone)) orb(paint, cast, zone, now);
  else if (is("arrowrain", "arrowstorm")(zone)) rain(paint, cast, zone, now);
  else if (is("stormwall")(zone)) stormWall(paint, cast, zone, now);
  else if (is("warcry", "rallyingcry")(zone)) shout(paint, cast, zone, now);
};

type Trail = Of<"trail">;
/** How far to either side a charge runs into a monster. */
const laneOf = (skill: GrandSkill) => JOB_SKILL_TABLE[skill === "trample" ? "trample" : "rush"].radius[0];
/** The Warrior's charges: Charge ends in a crack, Stunning Charge in stars, Juggernaut burns all along; Trample breaks the ground the whole way, Battering Ram pushes a shield through it. */
const charge = (paint: Painter, cast: Cast, effect: Trail, skill: GrandSkill, tall: number, t: number, now: number) => {
  const { from, to, id } = effect;
  const heading = Math.atan2(to.x - from.x, to.z - from.z);
  const end = t - 140;
  const left = 1 - clamp01((t - 420) / 380);
  // What is on the monster at the end, and what is along the way: that no wider than what they run into.
  const hit = onMonster(paint, cast, to, tall);
  const lane = (wide: number) => Math.min(wide, across(laneOf(skill), RING_FILLS));
  wayOf(paint, "way", from, to, "trail-gold", lane(1.7 + 1.1 * cast.might), 1 - clamp01((t - 260) / 420));
  dustOut(paint, "dust", from, 1.1, t, 6);
  const base = skill === "rush" || skill === "stunningcharge";
  struck(hit, cast, "end", to, end, skill === "juggernaut" ? "crimson" : "gold", base ? 2.1 : 1.7);
  // The air banked up in front of them, one bow of it after another along the way.
  if (base) for (const [n, along_] of [0.3, 0.6, 0.9].entries()) {
    const since = t - 220 * along_;
    if (since >= 0) paint.lay("release", `bow${n}`, { art: "slash-gold", ...between(from, to, along_), flat: true, wide: lane(1.6 + 1.6 * cast.might) * (0.6 + 0.4 * paint.grow(since, 140)), opacity: 0.85 * (1 - clamp01((since - 60) / 360)), turn: along(heading) });
  }
  // The air they drove through, folding back behind them.
  hit.lay("release", "gust", { art: "slash-gold", ...ahead(to, heading, -0.5), flat: true, wide: (1.8 + 1.5 * cast.might) * (0.5 + 0.5 * paint.grow(end, 200)), opacity: end < 0 ? 0 : 0.9 * (1 - clamp01((end - 80) / 380)), turn: along(heading) });
  stones(hit, cast, "stone", to, end, base ? 1.9 : 1.4, base ? 12 : 6, id);
  if (skill === "juggernaut") split(hit, cast, "split", { at: ahead(to, heading, -0.3), heading, long: 1.4 + 1.1 * cast.might, t: end, stays: 660 });
  // Charge breaks the ground open ahead of them, three ways.
  if (skill === "rush") for (const [n, off] of [-0.6, 0, 0.6].entries()) split(hit, cast, `split${n}`, { at: ahead(to, heading, -0.3), heading: heading + off, long: (1.5 + 1.3 * cast.might) * (off ? 0.75 : 1), t: end, stays: 660 });
  if (skill === "stunningcharge" && end >= 0) hit.lay("release", "daze", { art: "rays-holy", ...to, flat: true, wide: (2 + 1.7 * cast.might) * paint.grow(end, 220), opacity: left });
  if (skill === "trample" || skill === "batteringram") for (const n of [0.15, 0.45, 0.75, 1]) {
    const since = t - 200 * n;
    if (since >= 0) paint.lay("release", `step${n}`, { art: "cracks-gold", ...between(from, to, n), flat: true, wide: lane(1.5 + 1.2 * cast.might) * (0.6 + 0.4 * paint.grow(since, 120)), opacity: left, turn: 7 * n });
  }
  if (skill === "batteringram") {
    paint.lay("release", "shield", { art: "shield-gold", ...ahead(between(from, to, paint.moves ? clamp01(t / 500) : 1), heading, 0.6), high: 0.1, stands: true, wide: besideMonster(1.1 + 0.5 * cast.might, "shield-gold", tall), opacity: left });
    for (const side of [-1, 1]) for (const n of [0.4, 0.8]) if (t > 260 * n) paint.lay("release", `slab${side}${n}`, { art: "slab", ...ahead(between(from, to, n), heading + (side * Math.PI) / 2, 0.75), stands: true, wide: besideMonster(0.5 + 0.2 * cast.might, "slab", tall), stretch: paint.grow(t - 260 * n, 160), opacity: left });
  }
  if (skill === "stunningcharge" && end >= 0) for (let n = 0, all = 3 + paint.many(6); n < all; n++) hit.lay("release", `star${n}`, { art: "gleam-holy", ...ahead(to, (n / all) * TAU + paint.spin(now / 170), 1), high: 1.25, wide: 0.9 + 0.6 * cast.might, opacity: left });
  if (skill === "juggernaut") for (const n of [0, 0.25, 0.5, 0.75, 1]) if (t > 200 * n) paint.lay("release", `fire${n}`, { art: "flame-crimson", ...between(from, to, n), stands: true, wide: besideMonster(0.7 + 0.35 * cast.might, "flame-crimson", tall), stretch: paint.grow(t - 200 * n, 140) * (0.9 + 0.2 * paint.pulse(now / 90 + 5 * n)), opacity: left });
  if (skill === "juggernaut" || skill === "batteringram") flash(paint, cast, "flash", "gold", to, end, 0.7 * lightOf(cast));
};

/** Blink: the Mage's marks fold in where they left and are thrown wide where they come out, with light going up from both. */
const blinked = (paint: Painter, cast: Cast, effect: Trail, tint: "arcane" | "storm", t: number) => {
  const { from, to } = effect;
  const u = paint.grow(t, 460);
  const left = 1 - clamp01(t / 560);
  const big = 1.8 + 1.6 * cast.might;
  wayOf(paint, "way", from, to, "trail-arcane", 1 + 0.7 * cast.might, 1 - clamp01((t - 200) / 420));
  paint.lay("release", "left", { art: LOOK[tint].mark, ...from, flat: true, wide: big * (1 - 0.75 * u), opacity: left, turn: paint.spin(-2.5 * u) });
  paint.lay("release", "came", { art: LOOK[tint].mark, ...to, flat: true, wide: big * (0.35 + 0.65 * u), opacity: left, turn: paint.spin(1.6 * u) });
  for (const [name, at] of [["leftbeam", from], ["camebeam", to]] as const) paint.lay("release", name, { art: `pillar-${tint}`, ...at, stands: true, wide: 0.9 + 0.7 * cast.might, stretch: 0.7 + 0.5 * cast.might, opacity: left });
  for (let n = 0, all = 3 + paint.many(4); n < all; n++) paint.lay("release", `mark${n}`, { art: `glyph-${tint}`, ...ahead(to, (n / all) * TAU, 0.45 * big * u), high: 0.4 + 0.9 * u, wide: 0.45 + 0.25 * cast.might, opacity: left });
  sparks(paint, cast, "spark", to, t, tint, 0.8 * big);
};

/** How many times each of the Rogue's stabs cuts. */
const STABS: Partial<Record<GrandSkill, number>> = { twinstab: 2, triplestab: 3, flurry: 5, backstab: 1, assassinate: 2 };
/** How far short of the monster a lunge ends, in units. */
const LUNGE_SHORT = 0.8;
/** The Rogue's: smoke along the way, and then the cuts, or knives and shadows where a dodge ends. */
const darted = (paint: Painter, cast: Cast, effect: Trail, skill: GrandSkill, tall: number, t: number) => {
  const { from, to } = effect;
  const blink = effect.skill === "blink";
  const end = t - (blink ? 60 : 140);
  const cutsMade = STABS[skill] ?? 0;
  const left = 1 - clamp01((t - 200) / 500);
  wayOf(paint, "way", from, to, "trail-shadow", 1 + 0.7 * cast.might, 1 - clamp01((t - 240) / 420));
  const puffs = 2 + cast.layer;
  for (let n = 0; n < puffs; n++) {
    const u = clamp01((t - (160 * n) / puffs) / 560);
    paint.lay("release", `smoke${n}`, { art: "smoke-shadow", ...between(from, to, n / puffs), high: 0.3 + (paint.moves ? 0.5 * u : 0), wide: 1 + 0.7 * paint.size(u), opacity: 0.9 * (1 - u) });
  }
  if (cutsMade > 0) {
    const big = blink ? 1.55 : 1.3;
    const heading = Math.atan2(to.x - from.x, to.z - from.z);
    // A lunge stops short of its monster, and the fighter hid all of it there: a small one's cuts are on it.
    const on = blink ? to : ahead(to, heading, LUNGE_SHORT * smallness(tall));
    const hit = onMonster(paint, cast, on, tall, true);
    struck(hit, cast, "end", on, end, "shadow", big);
    cuts(hit, cast, "cut", on, end, cutsMade, { big, gapMs: skill === "flurry" ? 60 : 80, from: skill === "backstab" ? -0.75 : 0 });
    // The stab goes right through: blades of shadow fly on out of the monster's back.
    const blades = 1 + paint.many(5);
    if (end >= 0) for (let n = 0; n < blades; n++) {
      const a = heading + 0.9 * ((n + 0.5) / blades - 0.5);
      hit.lay("release", `out${n}`, { art: "cut-shadow", ...ahead(on, a, (0.9 + 1.1 * cast.might) * paint.grow(end, 240)), high: 0.45, wide: 0.6 + 0.6 * cast.might, opacity: 1 - clamp01((end - 140) / 340), turn: along(a) - Math.PI / 4 });
    }
    // Three and more leave their knives in the ground; a Flurry is a whirl of them.
    if ((skill === "triplestab" || skill === "flurry") && end >= 0) hit.lay("release", "knives", { art: "knives-shadow", ...on, flat: true, wide: (1.4 + 1.3 * cast.might) * paint.grow(end, 260), opacity: left });
    if (skill === "flurry" && end >= 0) hit.lay("release", "whirl", { art: "gust-shadow", ...on, flat: true, wide: 1.9 + 1.4 * cast.might, opacity: left, turn: paint.spin(-end / 70) });
    // They vanish into a puff of smoke, and are behind it.
    if (blink) for (const n of [-1, 1]) paint.lay("release", `gone${n}`, { art: "billow", x: from.x + 0.3 * n, z: from.z, high: 0.5 + 0.1 * n, wide: (0.9 + 0.5 * cast.might) * (0.6 + 0.6 * paint.grow(t, 300)), opacity: 1 - clamp01(t / 620) });
    if (skill === "assassinate" && end >= 0) {
      hit.lay("release", "dark", { art: "swirl-shadow", ...to, flat: true, wide: 2.4 + cast.might, opacity: left, turn: paint.spin(end / 200) });
      flash(paint, cast, "flash", "shadow", to, end, lightOf(cast));
    }
    return;
  }
  if (end < 0) return;
  // A dodge hits no one: it ends in smoke, Shadow Step's in drawn knives, Twin Shadows' between two of them.
  paint.lay("release", "knives", { art: "knives-shadow", ...to, flat: true, wide: (1.1 + 1.3 * cast.might) * (1.3 - 0.3 * paint.grow(end, 200)), opacity: left });
  paint.lay("release", "rise", { art: "pillar-shadow", ...to, stands: true, wide: 0.7 + 0.6 * cast.might, stretch: 0.5 + 0.5 * cast.might, opacity: 0.9 * left });
  if (skill === "shadowstep") cuts(paint, cast, "cut", to, end, 1, { from: 0.8 });
  if (skill === "twinshadows") paint.lay("release", "dark", { art: "swirl-shadow", ...to, flat: true, wide: 2.2 + 1.1 * cast.might, opacity: left, turn: paint.spin(-end / 220) });
  if (skill === "twinshadows") for (const side of [-0.85, 0.85]) {
    paint.lay("release", `twin${side}`, { art: "pillar-shadow", x: to.x + side, z: to.z, stands: true, wide: 0.9, stretch: 0.9, opacity: left });
    cuts(paint, cast, `twincut${side}`, { x: to.x + side, z: to.z }, end - 40, 1, { from: side > 0 ? 0 : 1.75 });
  }
};

/** The Archer's rolls: a gust where they left the ground. What they shot is drawn where it lands. */
const rolled = (paint: Painter, cast: Cast, effect: Trail, t: number) => {
  const u = paint.grow(t, 460);
  wayOf(paint, "way", effect.from, effect.to, "trail-wind", 1.1 + 0.7 * cast.might, 1 - clamp01((t - 260) / 420));
  paint.lay("release", "gust", { art: "spiral-wind", ...effect.from, flat: true, wide: (1.6 + 1.6 * cast.might) * (0.5 + 0.5 * u), opacity: 1 - clamp01(t / 620), turn: paint.spin(-2.4 * u) });
  dustOut(paint, "dust", effect.from, 0.8, t, 3);
  plumes(paint, "plume", effect.from, 0.9, t, 4, effect.id);
};

/** A rush, a roll, a lunge or a blink: each class's own way of getting there. `tall`: how high the monster it ends at is. */
export const trailOfSkill = (paint: Painter, cast: Cast, effect: Trail, skill: GrandSkill, tall: number, now: number) => {
  const t = now - effect.at;
  if (t < 0 || t > 800) return;
  const tint = tintOf(skill);
  if (effect.skill === "rush") charge(paint, cast, effect, skill, tall, t, now);
  else if (effect.skill === "rollshot") rolled(paint, cast, effect, t);
  else if (tint === "arcane" || tint === "storm") blinked(paint, cast, effect, tint, t);
  else darted(paint, cast, effect, skill, tall, t);
};

/** An arrow of a skill: a hard streak of light, and what it does where it lands. */
const arrowed = (field: Painter, cast: Cast, effect: Of<"shot">, skill: GrandSkill, tall: number, t: number, now: number) => {
  const { from, to, gold, heavy, id } = effect;
  const nth = effect.nth ?? 0;
  const tint = gold ? "gold" : "wind";
  const big = (gold ? 1.5 : heavy ? 1.35 : 1) + 0.2 * nth;
  const paint = onMonster(field, cast, to, tall, true);
  wayOf(field, "way", from, to, gold ? "streak-gold" : "streak-wind", (heavy ? 0.7 : 0.4) + 0.45 * cast.might, 1 - clamp01((t - 40) / 340));
  struck(paint, cast, "hit", to, t, tint, big);
  if (t < 0) return;
  const left = 1 - clamp01((t - 260) / 420);
  const several = skill === "scattershot" || skill === "suppressingfire";
  // The arrow's own wind, opening behind it as it goes through.
  if (!several) paint.lay("release", "coil", { art: gold ? "gust-gold" : "spiral-wind", ...to, flat: true, wide: (1.4 + 1.3 * cast.might) * big * (0.4 + 0.6 * paint.grow(t, 260)), opacity: left, turn: paint.spin(t / 130) + nth });
  if (skill === "tripleshot" && nth === 2) paint.lay("release", "gust", { art: "gust-wind", ...to, flat: true, wide: (1.9 + 1.7 * cast.might) * paint.grow(t, 240), opacity: left, turn: paint.spin(-t / 90) });
  if (heavy) {
    const rings = 2 + paint.many(3);
    for (let n = 0; n < rings; n++) field.lay("release", `ringing${n}`, { art: "gust-wind", ...between(from, to, (n + 1) / (rings + 1)), flat: true, wide: (0.9 + 0.7 * cast.might) * (0.4 + 0.6 * paint.grow(t + 20 * (rings - n), 260)), opacity: left, turn: n + paint.spin(t / 90) });
  }
  // It comes out behind the monster, and stands in the ground there.
  if (skill === "piercingarrow") paint.lay("release", "through", { art: "light-arrow", ...ahead(to, Math.atan2(to.x - from.x, to.z - from.z), 0.9), stands: true, wide: 0.4 + 0.3 * cast.might, opacity: left });
  if (skill === "ballistabolt") {
    paint.lay("release", "crack", { art: "cracks-wind", ...to, flat: true, wide: 2.2 + 1.2 * cast.might, opacity: left, turn: id });
    paint.lay("release", "stuck", { art: "light-arrow", ...to, stands: true, wide: 0.7 + 0.35 * cast.might, opacity: left });
    stones(paint, cast, "stone", to, t, 1.6, 7, id);
    flash(field, cast, "flash", "wind", to, t, 0.7 * lightOf(cast));
  }
  if (skill === "pinningshot" || skill === "nailingshot") {
    if (skill === "nailingshot") paint.lay("release", "crack", { art: "cracks-wind", ...to, flat: true, wide: 1.8 + cast.might, opacity: left, turn: id });
    around(paint, "pin", "release", to, { art: "light-arrow", count: skill === "nailingshot" ? 3 + paint.many(3) : 2 + paint.many(2), out: 0.62, wide: 0.34 + 0.12 * cast.might, up: 0.8, opacity: left });
  }
  if (skill === "suppressingfire" && paint.moves) for (const n of [0, 1]) {
    const u = clamp01((t - 90 * n) / 200);
    paint.lay("release", `drop${n}`, { art: "light-arrow", x: to.x + 0.7 * (n - 0.5), z: to.z + 0.2, high: 3 * (1 - u), stands: true, wide: 0.4 + 0.15 * cast.might, opacity: t < 90 * n ? 0 : left });
  }
  if (gold) {
    plumes(paint, "plume", to, 1.2, t, 4, id);
    paint.lay("release", "sun", { art: "rays-holy", ...to, flat: true, wide: (1.8 + 1.2 * cast.might) * paint.grow(t, 200), opacity: left });
    flash(field, cast, "flash", "gold", to, t, nth > 1 || nth === 0 ? 0.4 : 0);
  } else if (!several) rising(paint, "gleam", "release", to, now, left, { art: "gleam-wind", most: 4, reach: 0.8, up: 1.2, size: 0.45, ms: 520, seed: id });
};

/** A claw of the Mage's: three rakes of light through the monster, each across the last and bigger; the last of Claw Barrage's throws its marks out. */
const clawed = (field: Painter, cast: Cast, effect: Of<"shot">, skill: GrandSkill, tall: number, t: number) => {
  const { to } = effect;
  if (t < 0) return;
  const paint = onMonster(field, cast, to, tall);
  const nth = effect.nth ?? 0;
  const last = nth === JOB_SKILL_TABLE[skill === "clawbarrage" || skill === "tripleclaw" ? skill : "twinclaw"].hitsAtMs.length - 1;
  const big = 1.15 + 0.18 * nth;
  struck(paint, cast, "hit", to, t, "arcane", 0.9 + 0.15 * nth);
  cuts(paint, cast, "rake", to, t, last && cast.layer > 1 ? 2 : 1, { art: "claw-arcane", big, gapMs: 60, from: nth % 2 ? 1.75 : 0 });
  const left = 1 - clamp01((t - 160) / 340);
  paint.lay("release", "seal", { art: "runes-arcane", ...to, flat: true, wide: (1.2 + 1.2 * cast.might) * big * (0.6 + 0.4 * paint.grow(t, 200)), opacity: left, turn: paint.spin(t / 500) + nth });
  if (!last || cast.layer < 2) return;
  const u = paint.grow(t, 420);
  for (let n = 0, all = 2 + paint.many(5); n < all; n++) paint.lay("release", `mark${n}`, { art: "glyph-arcane", ...ahead(to, (n / all) * TAU, (0.8 + 0.6 * cast.might) * u), high: 0.5 + 0.4 * u, wide: 0.5, opacity: left });
  if (cast.layer > 2) around(paint, "bolt", "release", to, { art: "bolt-arcane", count: 1 + paint.many(3), out: 0.8, wide: 0.55 + 0.25 * cast.might, opacity: 1 - clamp01((t - 90) / 380) });
  flash(field, cast, "flash", "arcane", to, t, 0.7 * lightOf(cast));
};

/** A Fireball's ball and burst. Pyroblast's leaves the ground alight. */
const burned = (paint: Painter, cast: Cast, effect: Of<"shot">, skill: GrandSkill, tall: number, lands: number, t: number, now: number) => {
  const { to } = effect;
  if (t < 0) {
    if (now >= effect.at) paint.lay("release", "light", { art: "glow-fire", ...between(effect.from, to, clamp01(1 + t / Math.max(1, lands))), flat: true, wide: 2 + 1.3 * cast.might, opacity: 0.85 });
    return;
  }
  const radius = effect.burst;
  // With no word of how far it burst, only light: an edge would be a guess.
  if (radius === undefined) return struck(onMonster(paint, cast, to, tall), cast, "blow", to, t, "fire", 1.3);
  const within = inArea(paint, to, radius);
  landing(within, cast, "blow", { at: to, radius, t, tint: "fire" });
  scar(paint, cast, "ground", { art: "crater-fire", fills: CRATER_FILLS, at: to, radius, t, turn: TAU * scatter(effect.id, 4) });
  sparks(within, cast, "spark", to, t, "fire", radius * (1.2 + 0.5 * cast.rank), 680);
  // Burning bits thrown clear of it, a few at rank 1 and a shower at rank 5, and fires left standing in the crater.
  if (skill === "fireball") {
    stones(within, cast, "bit", to, t, radius * (0.7 + 0.8 * cast.rank), 16, effect.id, "ember-fire");
    const fires = Math.round((cast.mine ? 5 : 2) * cast.rank);
    if (fires > 0 && t > 60) around(paint, "fire", "release", to, { art: "flame-fire", count: fires, out: 0.5 * radius, wide: 0.45 + 0.35 * cast.might, up: paint.grow(t - 60, 200) * (0.85 + 0.25 * paint.pulse(now / 90)), opacity: 1 - clamp01((t - 420) / 480) });
  }
  if (skill === "pyroblast") {
    const left = 1 - clamp01((t - 500) / 700);
    around(paint, "fire", "release", to, { art: "flame-fire", count: 3 + paint.many(5), out: 0.62 * radius, wide: 0.65 + 0.3 * cast.might, up: paint.grow(t - 60, 200) * (0.85 + 0.25 * paint.pulse(now / 90)), opacity: t < 60 ? 0 : left });
  }
  flash(paint, cast, "flash", "fire", to, t, lightOf(cast));
};

/** An arrow, a claw or a ball of fire of a skill: what it does where it lands. `tall`: how high the monster it hits is. `lands`: how long after it was let go. */
export const shotOfSkill = (paint: Painter, cast: Cast, effect: Of<"shot">, skill: GrandSkill, tall: number, lands: number, now: number) => {
  const t = now - effect.at - lands;
  if (effect.shot === "fireball") burned(paint, cast, effect, skill, tall, lands, t, now);
  else if (effect.shot === "claw") clawed(paint, cast, effect, skill, tall, t);
  else if (t > -80) arrowed(paint, cast, effect, skill, tall, t, now);
};

/** The Gale Arrow: wind drawn in round the Archer as they gather it, great wings behind them, then its wake down the whole lane it hits. */
export const galeOf = (paint: Painter, cast: Cast, effect: Of<"gale">, now: number) => {
  const t = now - effect.at;
  const flying = t - GALE.gatherMs;
  if (t < 0) return;
  const { from, to, heading } = effect;
  paint.lay("gather", "wings", { art: "wings-wind", ...from, high: 1.2, wide: (3 + 1.4 * cast.might) * (0.5 + 0.5 * paint.grow(t, 300)), opacity: clamp01(t / 160) * (1 - clamp01((flying - 200) / 500)) });
  if (flying < 0) return gather(paint, cast, "archer", from, "wind", t, now);
  letGo(paint, cast, "archer", from, "wind", flying);
  const long = Math.hypot(to.x - from.x, to.z - from.z);
  const reached = Math.min(long, (flying / 1000) * GALE.speed);
  const tip = ahead(from, heading, reached);
  const gone = clamp01((flying - (long / GALE.speed) * 1000) / 500);
  wayOf(paint, "wake", ahead(from, heading, Math.max(0, reached - 9)), tip, "trail-wind", GALE.width, 1 - gone);
  wayOf(paint, "core", ahead(from, heading, Math.max(0, reached - 6)), tip, "streak-wind", 0.6 * GALE.width, 1 - gone);
  for (let n = 0; n < 5; n++) if (reached > 1.8 * n && gone < 1) paint.lay("release", `coil${n}`, { art: "spiral-wind", ...ahead(from, heading, reached - 1.8 * n), flat: true, wide: across(GALE.width / 2, RING_FILLS), opacity: (1 - n / 5) * (1 - gone), turn: paint.spin(flying / 60) + n });
  for (let n = 0; n < 6 && 2 * n < long; n++) plumes(paint, `plume${n}-`, ahead(from, heading, 2 * n), GALE.width / 2, flying - ((2 * n) / GALE.speed) * 1000, 2, effect.id + n);
  flash(paint, cast, "flash", "wind", from, flying, 0.6);
};

/** The Rogue's shadows: smoke opens and each steps up out of it; while they stay it turns quietly under them. */
export const shadowsOf = (paint: Painter, cast: Cast, fighter: SeenFighter, shadows: NonNullable<SeenFighter["shadows"]>, now: number) => {
  const t = now - shadows.at;
  const left = shadows.until - now;
  if (t < 0 || left <= 0) return;
  const { skill } = shadows;
  const at = { x: fighter.x, z: fighter.z };
  const places = shadowPlaces(skill);
  const wide = 1.8 + 0.4 * places.length + 0.6 * cast.might;
  const opens = 1 - clamp01((t - 300) / 700);
  const fade = clamp01(left / 500);
  const beat = t < 1100 ? "gather" : "aura";
  paint.lay(beat, "pool", { art: "swirl-shadow", ...at, flat: true, wide: wide * paint.grow(t, 300) + 1.3 * paint.size(opens, 0), opacity: fade * (0.5 + 0.5 * opens), turn: paint.spin(now / 900) });
  rising(paint, "wisp", beat, at, now, 0.7 * fade, { art: "smoke-shadow", most: 5, reach: wide / 2, up: 0.9, size: 0.95, ms: 1700, seed: 7 });
  if (t > 1100) return;
  if (cast.layer > 1) paint.lay("release", "knives", { art: "knives-shadow", ...at, flat: true, wide: wide * (0.6 + 0.8 * paint.grow(t, 420)), opacity: 1 - clamp01((t - 200) / 600) });
  places.forEach(([x, z], n) => {
    const since = t - 90 * n;
    const spot = { x: at.x + x, z: at.z + z };
    paint.lay("release", `rise${n}`, { art: "pillar-shadow", ...spot, stands: true, wide: 0.8 + 0.4 * cast.might, stretch: 0.7 + 0.5 * cast.might, opacity: clamp01(since / 120) * (1 - clamp01((since - 260) / 480)) });
    // Twin Fang's and Shadow Dance's come out with blades already crossing.
    if (skill === "twinfang" || skill === "shadowdance") cuts(paint, cast, `cut${n}-`, spot, since - 200, skill === "shadowdance" ? 4 : 2, { gapMs: 110 });
  });
  // Shadow Dance whirls; a Shadow Army marches out of a bank of smoke.
  if (skill === "shadowdance") paint.lay("release", "whirl", { art: "gust-shadow", ...at, flat: true, wide: wide * (0.8 + 0.6 * paint.grow(t, 420)), opacity: 1 - clamp01((t - 300) / 700), turn: paint.spin(-t / 90) });
  if (skill === "shadowarmy") around(paint, "bank", "release", at, { art: "billow", count: 3 + paint.many(4), out: 0.55 * wide * (0.6 + 0.4 * paint.grow(t, 500)), wide: 1.1 + 0.4 * cast.might, opacity: 0.75 * (1 - clamp01((t - 250) / 750)) });
  sparks(paint, cast, "spark", at, t, "shadow", 0.75 * wide, 800);
  flash(paint, cast, "flash", "shadow", at, t, lightOf(cast));
};

/** A quiet light under someone for as long as a guard, a ward or a stance is on them, going out as it ends. */
const aura = (paint: Painter, name: string, at: Spot, tint: Tint, wide: number, left: number, now: number) => {
  if (left <= 0) return;
  const fade = clamp01(left / 600);
  paint.lay("aura", `${name}light`, { art: tint === "crimson" ? "glow-gold" : `glow-${tint}`, ...at, flat: true, wide: 1.35 * wide, opacity: fade * (0.52 + 0.1 * paint.pulse(now / 420)) });
  paint.lay("aura", `${name}seal`, { art: LOOK[tint].mark, ...at, flat: true, wide, opacity: 0.6 * fade, turn: paint.spin(now / 1400) });
  rising(paint, `${name}bit`, "aura", at, now, 0.55 * fade, { art: LOOK[tint].mote, most: 4, reach: 0.45 * wide, up: 1, size: tint === "holy" || tint === "wind" ? 0.34 : 0.24, ms: 1600, seed: wide });
};

/** Every guard, ward and stance on a fighter. At most two show at once: more would only blur into each other. */
export const standingOf = (paint: Painter, fighter: SeenFighter, now: number) => {
  const at = { x: fighter.x, z: fighter.z };
  const until = (ms: number | undefined) => (ms === undefined ? 0 : ms - now);
  const on: [string, Tint, number, number][] = [
    ["rally", "crimson", 2, until(fighter.rallyUntil)],
    ["ward", "holy", 2.3, until(fighter.wardUntil)],
    ["shield", "holy", 2, until(fighter.shieldUntil)],
    ["wall", fighter.thorny ? "crimson" : "gold", fighter.steady ? 2.4 : 2.1, until(fighter.wallUntil)],
    ["sure", "gold", 1.7, until(fighter.sureUntil)],
    ["prime", "shadow", 1.7, until(fighter.primedUntil)],
  ];
  for (const [name, tint, wide, left] of on.filter(([, , , ms]) => ms > 0).slice(0, 2)) aura(paint, name, at, tint, wide, left, now);
  if (fighter.hawk && fighter.hawk.until > now) {
    const layer = layerOf(fighter.hawk.skill) - 1;
    const fade = clamp01((fighter.hawk.until - now) / 600);
    paint.lay("aura", "hawkwind", { art: "spiral-wind", ...at, flat: true, wide: 2.2 + 0.4 * layer, opacity: 0.6 * fade, turn: paint.spin(now / 520) });
    paint.lay("aura", "hawklight", { art: fighter.hawk.skill === "eagleeye" ? "glow-gold" : "glow-wind", ...at, flat: true, wide: 2.6 + 0.4 * layer, opacity: 0.5 * fade });
    for (let n = 0; n < layer; n++) paint.lay("aura", `hawkfeather${n}`, { art: "feather", ...ahead(at, (n / layer) * TAU + paint.spin(now / 700), 0.95), high: 0.8, wide: 0.32, opacity: 0.6 * fade, turn: 0.4 * n });
  }
};

/** An ultimate while it lasts: Awakening's fires stand round the Warrior on broken ground, the Mage stands among their marks behind the beam, the Rogue melts into smoke. It hits no one by itself, so nothing of it has an edge. */
export const ultimateOf = (paint: Painter, cast: Cast, fighter: SeenFighter, ultimate: NonNullable<SeenFighter["ultimate"]>, now: number) => {
  const { skill } = ultimate;
  const t = now - ultimate.at;
  const left = ultimate.until - now;
  // The Gale Arrow is drawn from its own effect.
  if (t < 0 || left <= 0 || skill === "galearrow") return;
  const at = { x: fighter.x, z: fighter.z };
  const fade = clamp01(left / 500) * clamp01(t / 200);
  const tint = tintOf(skill);
  if (t < 1000) {
    const gone = 1 - clamp01((t - 200) / 600);
    paint.lay("release", "openglow", { art: skill === "rage" ? "glow-gold" : `glow-${tint}`, ...at, flat: true, wide: 6, opacity: 0.9 * gone });
    paint.lay("release", "openbeam", { art: `pillar-${tint}`, ...at, stands: true, wide: 2.2 + cast.might, stretch: 1.6, opacity: 0.95 * clamp01(t / 90) * gone });
    sparks(paint, cast, "open", at, t, tint, 2.8, 860);
    if (skill === "rage") stones(paint, cast, "stone", at, t, 2.4, 10, 5);
    flash(paint, cast, "flash", tint, at, t, 0.75);
  }
  if (skill === "shadowveil") {
    paint.lay("gather", "pool", { art: "swirl-shadow", ...at, flat: true, wide: 3.2, opacity: 0.8 * fade, turn: paint.spin(now / 700) });
    rising(paint, "wisp", "gather", at, now, 0.8 * fade, { art: "smoke-shadow", most: 9, reach: 1.4, up: 1.2, size: 1.15, ms: 1500, seed: 7 });
    return;
  }
  const beat = paint.pulse(now / 130);
  if (skill === "rage") {
    paint.lay("gather", "crack", { art: "cracks-gold", ...at, flat: true, wide: 3.4 * paint.grow(t, 400), opacity: 0.9 * fade });
    paint.lay("gather", "light", { art: "glow-gold", ...at, flat: true, wide: 4 + 0.4 * beat, opacity: 0.55 * fade });
    for (const n of [0, 1, 2, 3, 4]) paint.lay("gather", `fire${n}`, { art: "flame-crimson", ...ahead(at, (n / 5) * TAU + Math.PI, 1.05), stands: true, wide: 0.75, stretch: 0.85 + 0.35 * paint.pulse(now / 110 + 2.1 * n), opacity: 0.95 * fade });
    paint.lay("gather", "blaze", { art: "pillar-crimson", ...at, stands: true, wide: 2, stretch: 0.9 + 0.15 * beat, opacity: 0.6 * fade });
  } else {
    paint.lay("gather", "light", { art: `glow-${tint}`, ...at, flat: true, wide: 4.2 + 0.4 * beat, opacity: 0.7 * fade });
    paint.lay("gather", "seal", { art: "runes-arcane", ...at, flat: true, wide: 3.4, opacity: 0.95 * fade, turn: paint.spin(now / 900) });
    // The beam's own light, over just what it burns: a lane of it, brightest where it ends, and sparks thrown off its end.
    const end = ahead(at, fighter.heading, BEAM.reach);
    wayOf(paint, "lane", at, end, "trail-arcane", 2.6 * BEAM.halfWidth, fade * (0.85 + 0.15 * beat));
    wayOf(paint, "heart", at, end, "trail-arcane", 1.4 * BEAM.halfWidth, fade);
    paint.lay("gather", "end", { art: "glow-arcane", ...end, high: 0.6, wide: 1.9 + 0.5 * beat, opacity: 0.9 * fade });
    if (paint.moves) for (const n of [0, 1]) {
      const turns = now / 840 + n / 2;
      const u = turns % 1;
      paint.lay("gather", `off${n}`, { art: "burst-arcane", ...end, high: 0.6, wide: 1 + 1.9 * u, opacity: fade * (1 - u), turn: 2.1 * Math.floor(turns) });
    }
    for (let n = 0; n < 6; n++) paint.lay("gather", `mark${n}`, { art: "glyph-arcane", ...ahead(at, (n / 6) * TAU - paint.spin(now / 800), 1.35), high: 0.8 + 0.15 * paint.pulse(now / 240 + n), wide: 0.65, opacity: fade });
  }
  rising(paint, "bit", "gather", at, now, fade, { art: LOOK[tint].mote, most: 7, reach: 1.4, up: 2, size: 0.32, ms: 900, seed: 13 });
};

/** A guard going up: Iron Wall's plates of light, Fortress's with the ground heaved up between them, Thornwall's ringed with thorns. */
const brace = (paint: Painter, cast: Cast, at: Spot, skill: JobSkillId, t: number) => {
  if (t < 0 || t > 1300) return;
  const tint = tintOf(skill);
  const u = clamp01(t / 520);
  const up = paint.grow(t, 200);
  const left = 1 - clamp01((t - 600) / 600);
  paint.lay("release", "beam", { art: `pillar-${tint}`, ...at, stands: true, wide: 1.3 + 1.1 * cast.might, stretch: 0.5 + 0.6 * cast.might, opacity: 1 - u });
  paint.lay("release", "light", { art: "glow-gold", ...at, flat: true, wide: 2.6 + 2 * cast.might, opacity: 1 - u });
  around(paint, "plate", "release", at, { art: "shield-gold", count: skill === "ironwall" ? 1 + paint.many(3) : 3 + paint.many(3), out: 0.95, from: Math.PI / 6, wide: 0.55 + 0.3 * cast.might, up, opacity: left });
  if (skill === "fortress") around(paint, "slab", "release", at, { art: "slab", count: 3 + paint.many(3), out: 1.4, wide: 0.5 + 0.25 * cast.might, up, opacity: left });
  if (skill === "thornwall") around(paint, "thorn", "release", at, { art: "thorn", count: 5 + paint.many(4), out: 1.45, wide: 0.6 + 0.25 * cast.might, up: paint.grow(t - 80, 220), opacity: t < 80 ? 0 : left });
  sparks(paint, cast, "spark", at, t, tint, 1.1 + 0.9 * cast.might);
  dustOut(paint, "dust", at, 1.6, t, 4);
  flash(paint, cast, "flash", tint, at, t, 0.75 * lightOf(cast));
};
/**
 * A hawk called. Each has a shape of its own: Hawk Companion's wings open behind the Archer; Raptor's talons come down and
 * tear the ground; Scout Hawk's compass opens wide and points every way; Sky Hunter's hawks dive out of a storm; Eagle Eye's wings are gold, the sun behind them.
 */
const whistle = (paint: Painter, cast: Cast, at: Spot, skill: JobSkillId, t: number) => {
  if (t < 0 || t > AFTER_MS) return;
  const gold = skill === "eagleeye";
  const tint = gold ? "gold" : "wind";
  const u = clamp01(t / 800);
  const left = clamp01(t / 120) * (1 - clamp01((t - 700) / 600));
  const beat = paint.moves ? 1 + 0.22 * Math.sin(t / 95) * (1 - u) : 1;
  const open = paint.grow(t, 260);
  const wide = (1.7 + 1.9 * cast.might) * (0.45 + 0.55 * open);
  paint.lay("release", "beam", { art: `pillar-${tint}`, ...at, stands: true, wide: 1 + 0.9 * cast.might, stretch: 0.6 + 0.6 * cast.might, opacity: 1 - u });
  sparks(paint, cast, "gleam", at, t, tint, 1.4 + 0.9 * cast.might, 760);
  plumes(paint, "plume", at, 1.2 + 0.6 * cast.might, t, 7, 23);
  if (gold || skill === "hawkcompanion") {
    paint.lay("release", "wings", { art: gold ? "wings-gold" : "wings-wind", ...at, high: 1.15, wide, stretch: beat, opacity: left });
    paint.lay("release", "spiral", { art: gold ? "rays-holy" : "spiral-wind", ...at, flat: true, wide: (1.8 + 1.7 * cast.might) * open, opacity: 1 - u, turn: paint.spin(gold ? 0 : -t / 150) });
  }
  if (gold) {
    // A second pair above the first, and light up either side.
    paint.lay("release", "wings2", { art: "wings-gold", ...at, high: 1.9, wide: 0.72 * wide, stretch: beat, opacity: 0.85 * left });
    around(paint, "shaft", "release", at, { art: "pillar-gold", count: 2 + paint.many(3), out: 1.4, wide: 0.7, up: 1, opacity: 0.8 * left });
  }
  if (skill === "raptor") {
    const down = paint.moves ? clamp01(t / 220) ** 2 : 1;
    const landed = t - 220;
    for (const side of [-1, 1]) {
      const spot = { x: at.x + (0.85 + 0.45 * cast.might) * side, z: at.z };
      paint.lay("release", `talon${side}`, { art: "talon-wind", ...spot, stands: true, high: 2.6 * (1 - down), wide: 1.3 + 0.9 * cast.might, opacity: left });
      dustOut(paint, `puff${side}`, spot, 0.7, landed, 3);
    }
    scar(paint, cast, "torn", { art: "cracks-wind", fills: CRACKS_FILL, at, radius: 1 + 0.7 * cast.might, t: landed });
  }
  if (skill === "scouthawk") {
    paint.lay("release", "compass", { art: "sigil-archer", ...at, flat: true, wide: (2.4 + 2 * cast.might) * open, opacity: left, turn: paint.spin(0.8 * (1 - open)) });
    for (let n = 0; n < 4; n++) paint.lay("release", `points${n}`, { art: "streak-wind", ...ahead(at, (n / 4) * TAU, (1.1 + 1.1 * cast.might) * open), flat: true, wide: 0.45, stretch: 0.55 + 0.4 * cast.might, opacity: left, turn: along((n / 4) * TAU) });
    for (const n of [0, 1]) {
      const out = clamp01((t - 220 * n) / 700);
      if (out > 0 && out < 1) paint.lay("release", `look${n}`, { art: "ring-wind", ...at, flat: true, wide: (2 + 3 * cast.might) * paint.grow(t - 220 * n, 700), opacity: 0.8 * (1 - out) });
    }
  }
  if (skill === "skyhunter") {
    for (const n of [0, 1]) paint.lay("release", `storm${n}`, { art: "gust-wind", ...at, flat: true, wide: (2.6 + 1.4 * cast.might) * (1 - 0.3 * n) * paint.grow(t, 320), opacity: left, turn: paint.spin((n ? 1 : -1) * (t / 110)) + n });
    const diving = 1 + paint.many(3);
    for (let n = 0; n < diving; n++) {
      const since = t - 110 * n;
      const fallen = paint.moves ? clamp01(since / 380) ** 2 : 1;
      const spot = { x: at.x + 1.25 * (n - (diving - 1) / 2), z: at.z - 0.3 * (n % 2) };
      if (since >= 0) paint.lay("release", `dive${n}`, { art: "stoop-wind", ...spot, high: 0.95 + 3.4 * (1 - fallen), wide: (n === 0 ? 1.15 : 1) * (1 + 0.6 * cast.might), opacity: Math.min(clamp01(since / 90), left) });
      if (since > 380) sparks(paint, cast, `hit${n}`, spot, since - 380, "wind", 0.9);
    }
  }
  if (gold || skill === "skyhunter") flash(paint, cast, "flash", tint, at, t, 0.8 * lightOf(cast));
};

const GUARDS: readonly CastSkill[] = ["ironwall", "fortress", "thornwall"];
/** The skills that leave no zone, trail or shot of their own to draw from: each is a `call` instead (fieldEffects.ts). */
export const isCalled = (skill: CastSkill): skill is JobSkillId => GUARDS.includes(skill) || isHawkSkill(skill);
export const callOf = (paint: Painter, cast: Cast, at: Spot, skill: JobSkillId, t: number) => (isHawkSkill(skill) ? whistle(paint, cast, at, skill, t) : brace(paint, cast, at, skill, t));

/** While a skill is held, or as it is let go. Tempest spins, and hits, for as long as it is held. */
export const castingOf = (paint: Painter, cast: Cast, fighter: SeenFighter, skill: GrandSkill, held: number | null, now: number) => {
  const at = { x: fighter.x, z: fighter.z };
  if (held === null) letGo(paint, cast, jobOf(skill), at, tintOf(skill), fighter.cast ? now - fighter.cast.at : 0);
  else if (skill === "tempest") {
    const size = JOB_SKILL_TABLE.tempest.radius[0];
    spinning(paint, cast, "spin", at, size, held, 1, "gold");
    for (let n = 0, all = paint.many(12); n < all; n++) paint.lay("release", `stone${n}`, { art: "shard", ...ahead(at, (n / all) * TAU - paint.spin(held / 170), size * (0.55 + 0.3 * scatter(n, 2))), high: 0.3 + 1.2 * scatter(n, 5), wide: 0.35 + 0.15 * scatter(n, 7), opacity: clamp01(held / 200), turn: paint.spin(held / 120) + n });
    around(paint, "wall", "release", at, { art: "pillar-gold", count: 1 + paint.many(9), out: 0.86 * size, from: -paint.spin(held / 420), wide: 0.5 + 0.4 * cast.might, up: 0.75, opacity: 0.7 * clamp01(held / 200) });
  } else gather(paint, cast, jobOf(skill), at, tintOf(skill), held, now);
};
