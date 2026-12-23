import { isHawkSkill, isJobSkillId, JOB_SKILL_TABLE, opensAtOf, rootOf, starfall, starfallMarks, upgradeFrom, type CastSkill, type Job, type JobSkillId } from "../../../shared/plainsJobs";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { GALE, isUltimateId, ULTIMATES, type UltimateId } from "../../../shared/plainsUltimates";
import { across, AFTER_MS, along, clamp01, CRACKS_FILL, CRATER_FILLS, easeOut, flash, gather, landing, letGo, LOOK, RING_FILLS, rising, scatter, sweepAcross, TAU, thrown, type Cast, type Painter, type Spot, type Tint } from "./grandPaint";
import { shadowPlaces } from "./shadowPlaces";
import type { Effect } from "./usePlainsRoom";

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
/** How much of everything a skill gets: its layer's, and up to half as much again at rank 5. */
export const mightOf = (skill: GrandSkill, rank: number) => (0.5 + 0.17 * layerOf(skill)) * (1 + 0.5 * rank);

const ahead = (at: Spot, heading: number, far: number): Spot => ({ x: at.x + Math.sin(heading) * far, z: at.z + Math.cos(heading) * far });
const lightOf = (skill: GrandSkill) => (layerOf(skill) === 3 ? 0.6 : 0);

/** One hit on one monster: a burst of light and sparks, with no edge, as it hits no one else. */
const struck = (paint: Painter, cast: Cast, name: string, at: Spot, t: number, tint: Tint, seed: number, big = 1) => {
  if (t < 0 || t > 520) return;
  const u = clamp01(t / 360);
  paint.lay("release", `${name}light`, { art: `glow-${tint}`, ...at, high: 0.4, wide: (1.9 + 1.2 * cast.might) * big, opacity: 1 - u });
  paint.lay("release", `${name}beam`, { art: `pillar-${tint}`, ...at, stands: true, wide: (0.5 + 0.45 * cast.might) * big, stretch: 0.7 + 0.35 * cast.might, opacity: 0.85 * (1 - u) });
  // The skill's seal struck into the ground under it, from an upgrade on.
  if (cast.might > 0.8) paint.lay("release", `${name}seal`, { art: LOOK[tint].sigil, ...at, flat: true, wide: (0.9 + 0.7 * cast.might) * big * (0.6 + 0.4 * easeOut(u)), opacity: 1 - u * u, turn: 0.6 * u + seed });
  thrown(paint, `${name}bit`, at, t, { art: LOOK[tint].mote, most: 7 * big, reach: (0.8 + 0.4 * cast.might) * big, up: 0.9, size: tint === "wind" || tint === "holy" ? 0.55 : 0.34, ms: 520, seed });
};

/** Light along the way from one spot to another, brightest where it ends. */
const wayOf = (paint: Painter, name: string, from: Spot, to: Spot, tint: "arcane" | "gold" | "wind" | "shadow", wide: number, opacity: number) => {
  const long = Math.hypot(to.x - from.x, to.z - from.z);
  // The picture is four times as long as it is wide.
  if (long > 0.1) paint.lay("release", name, { art: `trail-${tint}`, x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, flat: true, wide, stretch: long / (4 * wide), opacity, turn: along(Math.atan2(to.x - from.x, to.z - from.z)) });
};

/** A ring of blades or wind going round, out to `radius`. */
const spinning = (paint: Painter, name: string, at: Spot, radius: number, t: number, left: number, tint: "gold" | "shadow") => {
  const open = easeOut(clamp01(t / 160));
  paint.lay("release", `${name}ring`, { art: `ring-${tint}`, ...at, flat: true, wide: across(radius * (0.4 + 0.6 * open), RING_FILLS), opacity: 0.75 * left });
  paint.lay("release", `${name}gust`, { art: `gust-${tint}`, ...at, flat: true, wide: across(radius * open, RING_FILLS), opacity: left, turn: t / 75 });
  paint.lay("release", `${name}inner`, { art: `gust-${tint}`, ...at, flat: true, wide: across(0.62 * radius * open, RING_FILLS), opacity: 0.8 * left, turn: 1.3 + t / 55 });
  paint.lay("release", `${name}glow`, { art: `glow-${tint}`, ...at, flat: true, wide: 2.4 * radius, opacity: 0.55 * left });
};

/** What comes out of the sky: Meteor Shower's and Meteor Orb's burning rocks, Starfall's and Falling Star's arrows of light. Each lights its own mark as it comes, and lands on it. */
const falling = (paint: Painter, cast: Cast, zone: Zone, skill: "meteorshower" | "starfall" | "meteororb" | "fallingstar", now: number) => {
  const burning = skill === "meteorshower" || skill === "meteororb";
  const tint = tintOf(skill) === "fire" ? "fire" : "wind";
  const many = skill === "meteorshower" || skill === "starfall";
  const marks: readonly Spot[] = many ? starfallMarks(zone, zone.heading, JOB_SKILL_TABLE[skill].pulses, starfall(1, skill).step) : [zone];
  const gapMs = many ? JOB_SKILL_TABLE[skill].gapMs : 0;
  marks.forEach(({ x, z }, n) => {
    const at = { x, z };
    const lands = zone.at + zone.lasts - (marks.length - 1 - n) * gapMs;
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
    landing(paint, cast, `blow${n}`, { at, radius: zone.size, t, seed: zone.id + n, tint, ground: burning ? { art: "crater-fire", fills: CRATER_FILLS } : { art: "gust-wind", fills: RING_FILLS } });
    if (t < 0 || t > AFTER_MS) return;
    const left = 1 - clamp01((t - 500) / (AFTER_MS - 500));
    if (burning) {
      thrown(paint, `spark${n}`, at, t, { art: "ember-fire", most: 9, reach: zone.size * 1.15, up: 1.5, size: 0.34, ms: 720, seed: zone.id + n });
      rising(paint, `ash${n}`, "after", at, now, left, { art: "ember-fire", most: 4, reach: zone.size * 0.6, up: 1.3, size: 0.2, ms: 1100, seed: zone.id + n });
      paint.lay("after", `smoke${n}`, { art: "dust", ...at, high: 0.3 + 0.0006 * t, wide: zone.size * (0.9 + 0.0005 * t), opacity: 0.55 * clamp01(t / 300) * left });
    } else {
      thrown(paint, `gleam${n}`, at, t, { art: "gleam-wind", most: 7, reach: zone.size * 1.1, up: 1.2, size: 0.5, ms: 640, seed: zone.id + n, spin: 1.5 });
      plumes(paint, `plume${n}-`, at, zone.size, t, 4, zone.id + n);
    }
  });
  if (layerOf(skill) === 3) flash(paint, cast, "flash", `glow-${tint}`, zone, now - (zone.at + zone.lasts), 0.55);
};
/** Feathers let go over a spot, rocking down to the ground. */
const plumes = (paint: Painter, name: string, at: Spot, reach: number, t: number, most: number, seed: number) => {
  if (t < 0) return;
  for (let f = 0, all = paint.many(most); f < all; f++) {
    const u = clamp01(t / (1500 + 500 * scatter(f, seed)));
    const a = TAU * scatter(f + 1, seed);
    const out = reach * (0.3 + 0.7 * easeOut(u));
    paint.lay(t < 600 ? "release" : "after", `${name}${f}`, { art: "feather", x: at.x + Math.sin(a) * out + 0.18 * Math.sin(t / 260 + f), z: at.z + Math.cos(a) * out, high: 1.7 * (1 - u) * Math.min(1, t / 160), wide: 0.3, opacity: Math.min(1, 3 * (1 - u)), turn: 0.7 * Math.sin(t / 260 + f) + a });
  }
};

/** Dust rolling out along the ground from a heavy landing. */
const dustOut = (paint: Painter, name: string, at: Spot, radius: number, t: number, most: number) => {
  const settle = clamp01(t / 900);
  for (let n = 0, all = paint.many(most); n < all && t >= 0 && settle < 1; n++) {
    const a = (n / all) * TAU;
    const out = radius * (0.5 + 0.45 * easeOut(settle));
    paint.lay("release", `${name}${n}`, { art: "dust", x: at.x + Math.sin(a) * out, z: at.z + Math.cos(a) * out, high: 0.25 + 0.4 * settle, wide: 1.1 + 0.9 * settle, opacity: 0.85 * (1 - settle), turn: a });
  }
};

/** The Warrior's leaps: the mark lights while they are in the air, then the ground splits out to the ring that was hit. Aftershock's second, wider ring follows. */
const quake = (paint: Painter, cast: Cast, zone: ZoneOf<"leap" | "earthquake" | "aftershock" | "guardianleap" | "laststand">, now: number) => {
  const { skill } = zone;
  const t = now - zone.at - zone.lasts;
  const at = { x: zone.x, z: zone.z };
  if (t < 0) {
    const due = clamp01((now - zone.at) / Math.max(1, zone.lasts));
    paint.lay("release", "mark", { art: "sigil-warrior", ...at, flat: true, wide: across(zone.size, RING_FILLS) * (0.7 + 0.3 * due), opacity: 0.3 + 0.6 * due, turn: due });
    return;
  }
  landing(paint, cast, "blow", { at, radius: zone.size, t, seed: zone.id, tint: "gold", ground: { art: "cracks-gold", fills: CRACKS_FILL } });
  thrown(paint, "stone", at, t, { art: "shard", most: 12, reach: zone.size * 1.05, up: 1.9, size: 0.42, ms: 820, seed: zone.id, spin: 5 });
  thrown(paint, "spark", at, t, { art: "ember-gold", most: 8, reach: zone.size, up: 1.3, size: 0.3, ms: 600, seed: zone.id + 40 });
  dustOut(paint, "dust", at, zone.size, t, 7);
  rising(paint, "ash", "after", at, now, 1 - clamp01((t - 600) / (AFTER_MS - 600)), { art: "ember-gold", most: 7, reach: zone.size * 0.85, up: 1.2, size: 0.2, ms: 1200, seed: zone.id });
  if (skill === "aftershock") {
    const row = JOB_SKILL_TABLE.aftershock;
    const again = t - row.ringMs;
    landing(paint, cast, "again", { at, radius: row.ringRadius, t: again, seed: zone.id + 1, tint: "gold" });
    dustOut(paint, "roll", at, row.ringRadius, again, 6);
  }
  if (layerOf(skill) === 3) flash(paint, cast, "flash", "glow-gold", at, t, 0.7);
};

/** A held blow on one monster: the ground under it splits, in red. */
const crush = (paint: Painter, cast: Cast, zone: ZoneOf<"crushingblow" | "staggerblow">, now: number) => {
  const row = JOB_SKILL_TABLE[zone.skill];
  const t = now - zone.at - row.hitsAtMs[0];
  // Where the sword comes down (CrushingBlowFx), and as wide as that draws it: it hits one monster, so it has no area.
  const at = ahead(zone, zone.heading, Math.min(zone.size, 1.5));
  if (t < 0) return;
  landing(paint, cast, "blow", { at, radius: 1.4, t, seed: zone.id, tint: "crimson", ground: { art: "cracks-gold", fills: CRACKS_FILL } });
  thrown(paint, "stone", at, t, { art: "shard", most: 8, reach: 1.6, up: 1.8, size: 0.38, ms: 760, seed: zone.id, spin: 5 });
  thrown(paint, "spark", at, t, { art: "ember-crimson", most: 8, reach: 1.7, up: 1.3, size: 0.3, ms: 620, seed: zone.id + 40 });
  flash(paint, cast, "flash", "glow-crimson", at, t, lightOf(zone.skill));
};

/** Cleave: the arc it swept, lit out to its reach. */
const cleave = (paint: Painter, zone: ZoneOf<"cleave">, now: number) => {
  const t = now - zone.at - JOB_SKILL_TABLE.cleave.hitsAtMs[0];
  if (t < 0 || t > 700) return;
  paint.lay("release", "arc", { art: "slash-gold", x: zone.x, z: zone.z, flat: true, wide: sweepAcross(zone.size) * (0.6 + 0.4 * easeOut(clamp01(t / 120))), opacity: 1 - clamp01((t - 120) / 380), turn: along(zone.heading) });
  const at = ahead(zone, zone.heading, zone.size * 0.5);
  thrown(paint, "spark", at, t, { art: "ember-gold", most: 10, reach: zone.size * 0.6, up: 1, size: 0.28, ms: 560, seed: zone.id });
  dustOut(paint, "dust", at, zone.size * 0.6, t, 4);
};

/** Whirlwind, Fan of Knives, Blade Storm and Cyclone: blades all the way round, from `at`, which moves with a Rogue who walks. */
const whirl = (paint: Painter, cast: Cast, zone: ZoneOf<"whirlwind" | "fanofknives" | "bladestorm" | "cyclone">, at: Spot, now: number) => {
  const { skill } = zone;
  const hits: readonly number[] = JOB_SKILL_TABLE[skill].hitsAtMs;
  const t = now - zone.at;
  const last = hits[hits.length - 1];
  if (t < 0 || t > last + 700) return;
  const tint = skill === "whirlwind" ? "gold" : "shadow";
  spinning(paint, "spin", at, zone.size, t, 1 - clamp01((t - last) / 420), tint);
  hits.forEach((hit, n) => thrown(paint, `cut${n}-`, at, t - hit, { art: LOOK[tint].mote, most: 9 - hits.length, reach: zone.size * 1.05, up: 0.9, size: 0.28, ms: 420, seed: zone.id + n }));
  if (skill === "whirlwind") dustOut(paint, "dust", at, zone.size, t - last, 6);
  else rising(paint, "smoke", "gather", at, now, 0.6 * (1 - clamp01((t - last) / 600)), { art: "smoke-shadow", most: 4, reach: zone.size * 0.6, up: 0.7, size: 0.8, ms: 900, seed: zone.id });
  flash(paint, cast, "flash", `glow-${tint}`, at, t - hits[0], lightOf(skill));
};

/** Dagger Volley and Barbed Volley: the fan they cross, lit out to its edge. */
const volley = (paint: Painter, cast: Cast, zone: ZoneOf<"daggervolley" | "barbedvolley">, now: number) => {
  const t = now - zone.at - JOB_SKILL_TABLE[zone.skill].hitsAtMs[0];
  const out = clamp01((t + 120) / 260);
  if (t < -120 || t > 700) return;
  paint.lay("release", "fan", { art: "fan-shadow", x: zone.x, z: zone.z, flat: true, wide: sweepAcross(zone.size * easeOut(out)), opacity: 1 - clamp01((t - 160) / 420), turn: along(zone.heading) });
  for (const side of [-0.4, 0, 0.4]) struck(paint, cast, `tip${side}`, ahead(zone, zone.heading + side, zone.size * 0.85), t - 60, "shadow", zone.id + side, 0.8);
  flash(paint, cast, "flash", "glow-shadow", zone, t, lightOf(zone.skill));
};

/** Smoke Bomb and Smoke Screen: a dark pool, smoke boiling up out of it for as long as it hides them. */
const smoke = (paint: Painter, zone: Zone, now: number) => {
  const t = now - zone.at;
  if (t < 0 || t > zone.lasts + 300) return;
  const left = clamp01((zone.lasts + 300 - t) / 500);
  const at = { x: zone.x, z: zone.z };
  paint.lay("gather", "pool", { art: "swirl-shadow", ...at, flat: true, wide: across(zone.size * easeOut(clamp01(t / 260)), RING_FILLS), opacity: 0.75 * left, turn: now / 1100 });
  rising(paint, "puff", "gather", at, now, 0.85 * left, { art: "smoke-shadow", most: 8, reach: zone.size * 0.8, up: 1.1, size: 1.3, ms: 1500, seed: zone.id });
  if (t < 500) paint.lay("release", "burst", { art: "ring-shadow", ...at, flat: true, wide: across(zone.size * easeOut(t / 500), RING_FILLS), opacity: 1 - t / 500 });
};

/** Nova Step and Shock Step: a bolt of blue where the Mage lands. */
const nova = (paint: Painter, cast: Cast, zone: ZoneOf<"novastep" | "shockstep">, now: number) => {
  const t = now - zone.at - JOB_SKILL_TABLE[zone.skill].hitsAtMs[0];
  const at = { x: zone.x, z: zone.z };
  landing(paint, cast, "blow", { at, radius: zone.size, t, seed: zone.id, tint: "storm", ...(zone.skill === "shockstep" ? { ground: { art: "cracks-storm" as const, fills: CRACKS_FILL } } : {}) });
  thrown(paint, "spark", at, t, { art: "ember-storm", most: 11, reach: zone.size * 1.05, up: 1.4, size: 0.32, ms: 600, seed: zone.id });
  flash(paint, cast, "flash", "glow-storm", at, t, lightOf(zone.skill));
};

/** Group Heal, Guardian Light and Lifeward: a flower of light opens to the edge of who it reached, gleams going up from it. */
const blessing = (paint: Painter, cast: Cast, zone: ZoneOf<"groupheal" | "guardianlight" | "lifeward">, now: number) => {
  const t = now - zone.at;
  if (t < 0 || t > AFTER_MS) return;
  const at = { x: zone.x, z: zone.z };
  const open = easeOut(clamp01(t / 420));
  landing(paint, cast, "blow", { at, radius: zone.size, t, seed: zone.id, tint: "holy" });
  paint.lay(t < 900 ? "release" : "after", "flower", { art: "sigil-holy", ...at, flat: true, wide: across(zone.size * open, RING_FILLS), opacity: 0.95 * (1 - clamp01((t - 500) / 1100)), turn: 0.4 * open + t / 4000 });
  rising(paint, "gleam", t < 900 ? "release" : "after", at, now, 1 - clamp01((t - 700) / 1300), { art: "gleam-holy", most: 11, reach: zone.size * 0.9, up: 1.9, size: 0.46, ms: 1100, seed: zone.id });
  flash(paint, cast, "flash", "glow-holy", at, t, lightOf(zone.skill));
};

/** Sanctuary and Hallowed Ground: the flower stays, turning slowly, and swells a little with each second's heal. */
const hallow = (paint: Painter, cast: Cast, zone: ZoneOf<"sanctuary" | "hallowedground">, now: number) => {
  const t = now - zone.at;
  if (t < 0 || t > zone.lasts + 300) return;
  const left = clamp01((zone.lasts + 300 - t) / 600);
  const at = { x: zone.x, z: zone.z };
  const tick = 1 - (t % 1000) / 1000;
  if (t < 700) landing(paint, cast, "blow", { at, radius: zone.size, t, seed: zone.id, tint: "holy" });
  paint.lay("release", "flower", { art: "sigil-holy", ...at, flat: true, wide: across(zone.size * easeOut(clamp01(t / 420)), RING_FILLS), opacity: left * (0.42 + 0.2 * tick * tick), turn: t / 5200 });
  paint.lay("aura", "light", { art: "glow-holy", ...at, flat: true, wide: 2.3 * zone.size, opacity: left * (0.3 + 0.2 * tick * tick) });
  rising(paint, "gleam", "aura", at, now, 0.8 * left, { art: "gleam-holy", most: 7, reach: zone.size * 0.9, up: 1.5, size: 0.4, ms: 1700, seed: zone.id });
  if (zone.skill === "hallowedground") rising(paint, "burn", "aura", at, now, 0.8 * left, { art: "ember-fire", most: 5, reach: zone.size * 0.9, up: 0.9, size: 0.26, ms: 1100, seed: zone.id + 9 });
};

/** Warp and Singularity: a hole in the ground with light falling into it. A Singularity ends with a bang. */
const wormhole = (paint: Painter, cast: Cast, zone: ZoneOf<"warp" | "singularity">, now: number) => {
  const t = now - zone.at;
  if (t < 0) return;
  const at = { x: zone.x, z: zone.z };
  const closing = clamp01((t - zone.lasts) / 260);
  const deep = zone.skill === "singularity";
  if (closing < 1) {
    paint.lay("release", "hole", { art: "swirl-arcane", ...at, flat: true, wide: across(zone.size * easeOut(clamp01(t / 260)) * (1 - 0.7 * closing), RING_FILLS), opacity: 1 - closing, turn: t / (deep ? 170 : 260) });
    paint.lay("release", "edge", { art: "ring-arcane", ...at, flat: true, wide: across(zone.size * easeOut(clamp01(t / 260)), RING_FILLS), opacity: 0.55 * (1 - closing) });
    for (let n = 0, all = paint.many(9); n < all; n++) {
      const u = (t / 700 + n / all) % 1;
      const a = (n / all) * TAU + 2.4 * u + t / 900;
      const out = zone.size * (1 - u * u);
      paint.lay("release", `drawn${n}`, { art: "ember-arcane", x: at.x + Math.sin(a) * out, z: at.z + Math.cos(a) * out, high: 0.35 * (1 - u), wide: 0.34 * (1 - 0.5 * u), opacity: Math.sin(Math.PI * u) * (1 - closing) });
    }
  }
  if (!deep) return;
  landing(paint, cast, "bang", { at, radius: zone.size, t: t - zone.lasts, seed: zone.id, tint: "arcane" });
  thrown(paint, "spark", at, t - zone.lasts, { art: "ember-arcane", most: 11, reach: zone.size, up: 1.5, size: 0.32, ms: 700, seed: zone.id });
  flash(paint, cast, "flash", "glow-arcane", at, t - zone.lasts, lightOf(zone.skill));
};

/** Arcane Orb and its upgrades: light under the orb as it rolls, sparks let go along its way, a burst where it stops. */
const orb = (paint: Painter, cast: Cast, zone: ZoneOf<"arcaneorb" | "orbexplosion" | "chainreaction">, now: number) => {
  const t = now - zone.at;
  if (t < 0) return;
  const { speed } = JOB_SKILL_TABLE[zone.skill];
  const gone = (ms: number) => ahead(zone, zone.heading, (Math.min(ms, zone.lasts) / 1000) * speed);
  const here = gone(t);
  const left = 1 - clamp01((t - zone.lasts) / 200);
  paint.lay("release", "light", { art: "glow-arcane", ...here, flat: true, wide: 3.6 * zone.size, opacity: 0.85 * left });
  paint.lay("release", "turn", { art: "sigil-arcane", ...here, flat: true, wide: across(zone.size, RING_FILLS), opacity: 0.85 * left, turn: t / 240 });
  wayOf(paint, "way", gone(t - 480), here, "arcane", 1.5 * zone.size, 0.8 * left);
  for (let n = 0; n * 110 < Math.min(t, zone.lasts); n++) thrown(paint, `bit${n}-`, gone(n * 110), t - n * 110, { art: "ember-arcane", most: 2, reach: zone.size, up: 0.8, size: 0.28, ms: 480, seed: zone.id + n });
  const end = t - zone.lasts;
  struck(paint, cast, "end", gone(zone.lasts), end, "arcane", zone.id, 1.5);
  flash(paint, cast, "flash", "glow-arcane", here, end, lightOf(zone.skill));
};

/** Arrow Rain and Arrow Storm: the ground they fall on, lit to its edge, wind going round it and gleams where arrows land. */
const rain = (paint: Painter, zone: Zone, now: number) => {
  const t = now - zone.at;
  const left = clamp01(t / 160) * clamp01((zone.lasts + 300 - t) / 300);
  if (t < 0 || left <= 0) return;
  const at = { x: zone.x, z: zone.z };
  paint.lay("release", "mark", { art: "sigil-archer", ...at, flat: true, wide: across(zone.size, RING_FILLS), opacity: 0.6 * left, turn: t / 1500 });
  paint.lay("release", "wind", { art: "gust-wind", ...at, flat: true, wide: across(zone.size, RING_FILLS), opacity: 0.9 * left, turn: -t / 190 });
  paint.lay("release", "light", { art: "glow-wind", ...at, flat: true, wide: 2.5 * zone.size, opacity: 0.5 * left });
  for (let n = 0, all = paint.many(8); n < all; n++) {
    const u = (t / 340 + n / all) % 1;
    const lap = Math.floor(t / 340 + n / all);
    const a = TAU * scatter(n, lap);
    const out = zone.size * 0.92 * Math.sqrt(scatter(lap, n + 3));
    paint.lay("release", `hit${n}`, { art: "gleam-wind", x: at.x + Math.sin(a) * out, z: at.z + Math.cos(a) * out, high: 0.1, wide: 0.75 * (0.5 + u), opacity: left * (1 - u) });
  }
  plumes(paint, "plume", at, zone.size, t - zone.lasts, 4, zone.id);
};

/** Storm Wall: wind and gleams all along the lane, square to the aim. */
const stormWall = (paint: Painter, cast: Cast, zone: ZoneOf<"stormwall">, now: number) => {
  const t = now - zone.at;
  const left = clamp01(t / 200) * clamp01((zone.lasts + 300 - t) / 300);
  if (t < 0 || left <= 0) return;
  const spot = (n: number, off = 0): Spot => ({ x: zone.x + Math.cos(zone.heading) * zone.size * n + Math.sin(zone.heading) * off, z: zone.z - Math.sin(zone.heading) * zone.size * n + Math.cos(zone.heading) * off });
  const deep = JOB_SKILL_TABLE.stormwall.radius[0];
  for (let n = 0; n < 5; n++) {
    const at = spot((n + 0.5) / 5 - 0.5);
    paint.lay("release", `wind${n}`, { art: "gust-wind", ...at, flat: true, wide: across(deep, RING_FILLS), opacity: 0.9 * left, turn: t / 150 + n });
    paint.lay("release", `light${n}`, { art: "pillar-wind", ...at, stands: true, wide: 0.9, stretch: 0.8 + 0.2 * cast.might, opacity: left * (0.45 + 0.25 * Math.sin(t / 130 + 1.7 * n)) });
  }
  for (let n = 0, all = paint.many(9); n < all; n++) {
    const u = (t / 400 + n / all) % 1;
    const lap = Math.floor(t / 400 + n / all);
    paint.lay("release", `hit${n}`, { art: "gleam-wind", ...spot(scatter(n, lap) - 0.5, (scatter(lap, n) - 0.5) * 1.6 * deep), high: 0.1, wide: 0.7 * (0.5 + u), opacity: left * (1 - u) });
  }
};

/** War Cry and Rallying Cry: the shout going out in rings to everyone it reaches. */
const shout = (paint: Painter, cast: Cast, zone: ZoneOf<"warcry" | "rallyingcry">, now: number) => {
  const t = now - zone.at;
  const at = { x: zone.x, z: zone.z };
  landing(paint, cast, "blow", { at, radius: zone.size, t, seed: zone.id, tint: "crimson" });
  for (const n of [1, 2]) {
    const u = clamp01((t - 170 * n) / 520);
    if (u > 0 && u < 1) paint.lay("release", `ring${n}`, { art: "ring-gold", ...at, flat: true, wide: across(zone.size * easeOut(u), RING_FILLS), opacity: 0.8 * (1 - u) });
  }
  thrown(paint, "spark", at, t, { art: "ember-crimson", most: 11, reach: zone.size * 0.8, up: 1.6, size: 0.3, ms: 760, seed: zone.id });
  dustOut(paint, "dust", at, zone.size * 0.7, t, 5);
  flash(paint, cast, "flash", "glow-crimson", at, t, lightOf(zone.skill));
};

/** What a zone draws. `from`: where it is now, for one that moves with its caster. */
export const zoneOf = (paint: Painter, cast: Cast, zone: Zone, from: Spot, now: number) => {
  const is = <S extends Zone["skill"]>(...skills: S[]): ((z: Zone) => z is ZoneOf<S>) => (z): z is ZoneOf<S> => (skills as readonly string[]).includes(z.skill);
  const { skill } = zone;
  if (skill === "meteorshower" || skill === "starfall" || skill === "meteororb" || skill === "fallingstar") falling(paint, cast, zone, skill, now);
  else if (is("leap", "earthquake", "aftershock", "guardianleap", "laststand")(zone)) quake(paint, cast, zone, now);
  else if (is("crushingblow", "staggerblow")(zone)) crush(paint, cast, zone, now);
  else if (is("cleave")(zone)) cleave(paint, zone, now);
  else if (is("whirlwind", "fanofknives", "bladestorm", "cyclone")(zone)) whirl(paint, cast, zone, from, now);
  else if (is("daggervolley", "barbedvolley")(zone)) volley(paint, cast, zone, now);
  else if (is("smokebomb", "smokescreen")(zone)) smoke(paint, zone, now);
  else if (is("novastep", "shockstep")(zone)) nova(paint, cast, zone, now);
  else if (is("groupheal", "guardianlight", "lifeward")(zone)) blessing(paint, cast, zone, now);
  else if (is("sanctuary", "hallowedground")(zone)) hallow(paint, cast, zone, now);
  else if (is("warp", "singularity")(zone)) wormhole(paint, cast, zone, now);
  else if (is("arcaneorb", "orbexplosion", "chainreaction")(zone)) orb(paint, cast, zone, now);
  else if (is("arrowrain", "arrowstorm")(zone)) rain(paint, zone, now);
  else if (is("stormwall")(zone)) stormWall(paint, cast, zone, now);
  else if (is("warcry", "rallyingcry")(zone)) shout(paint, cast, zone, now);
};

/** A rush, a roll, a lunge or a blink: light along its way, and a burst where it ends. */
export const trailOfSkill = (paint: Painter, cast: Cast, effect: Of<"trail">, skill: GrandSkill, now: number) => {
  const t = now - effect.at;
  if (t < 0 || t > 700) return;
  const tint = tintOf(skill);
  const colour = tint === "shadow" || tint === "wind" || tint === "gold" ? tint : tint === "crimson" ? "gold" : "arcane";
  wayOf(paint, "way", effect.from, effect.to, colour, (effect.skill === "rush" ? 1.5 : 1.1) + 0.6 * cast.might, 1 - clamp01((t - 260) / 420));
  if (effect.skill === "blink") {
    struck(paint, cast, "left", effect.from, t, tint, effect.id, 0.9);
    const u = clamp01(t / 420);
    paint.lay("release", "seal", { art: LOOK[tint].sigil, ...effect.to, flat: true, wide: (1.6 + 0.7 * cast.might) * (0.7 + 0.3 * easeOut(u)), opacity: 1 - u, turn: u });
    paint.lay("release", "beam", { art: `pillar-${tint}`, ...effect.to, stands: true, wide: 0.9 + 0.3 * cast.might, opacity: 0.9 * (1 - u) });
  }
  struck(paint, cast, "end", effect.to, t - (effect.skill === "blink" ? 0 : 140), tint, effect.id + 1, effect.skill === "rush" ? 1.5 : 1);
  if (effect.skill === "rush") thrown(paint, "stone", effect.to, t - 140, { art: "shard", most: 6, reach: 1.3, up: 1.4, size: 0.34, ms: 640, seed: effect.id, spin: 5 });
  if (effect.skill === "rush" || effect.skill === "rollshot") dustOut(paint, "dust", effect.from, 0.8, t, effect.skill === "rush" ? 5 : 3);
  if (effect.skill === "rollshot") plumes(paint, "plume", effect.from, 0.9, t, 3, effect.id);
  if (tint === "shadow") for (const n of [0.25, 0.55, 0.85]) {
    const u = clamp01((t - 160 * n) / 520);
    paint.lay("release", `smoke${n}`, { art: "smoke-shadow", x: effect.from.x + (effect.to.x - effect.from.x) * n, z: effect.from.z + (effect.to.z - effect.from.z) * n, high: 0.3 + 0.5 * u, wide: 0.9 + 0.6 * u, opacity: 0.8 * (1 - u) });
  }
};

/** An arrow, a claw or a ball of fire of a skill: what it does where it lands. `lands`: how long after it was let go. */
export const shotOfSkill = (paint: Painter, cast: Cast, effect: Of<"shot">, skill: GrandSkill, lands: number, now: number) => {
  const t = now - effect.at - lands;
  const { to } = effect;
  if (effect.shot === "fireball") {
    if (t < 0) {
      const flown = clamp01(1 + t / Math.max(1, lands));
      const here = { x: effect.from.x + (to.x - effect.from.x) * flown, z: effect.from.z + (to.z - effect.from.z) * flown };
      if (now >= effect.at) paint.lay("release", "light", { art: "glow-fire", ...here, flat: true, wide: 2.2 + cast.might, opacity: 0.85 });
      return;
    }
    const radius = effect.burst ?? 1.2;
    landing(paint, cast, "blow", { at: to, radius, t, seed: effect.id, tint: "fire", ground: { art: "crater-fire", fills: CRATER_FILLS } });
    thrown(paint, "spark", to, t, { art: "ember-fire", most: 10, reach: radius * 1.1, up: 1.5, size: 0.32, ms: 680, seed: effect.id });
    flash(paint, cast, "flash", "glow-fire", to, t, lightOf(skill));
    return;
  }
  const tint = effect.gold ? "gold" : effect.shot === "claw" ? "arcane" : "wind";
  if (effect.heavy && t > -60) wayOf(paint, "way", effect.from, to, "wind", 1 + 0.5 * cast.might, 0.95 * (1 - clamp01(t / 380)));
  // Each of several is a little bigger than the one before it.
  struck(paint, cast, "hit", to, t, tint, effect.id, (effect.gold ? 1.7 : effect.heavy ? 1.4 : 0.9) + 0.15 * (effect.nth ?? 0));
  if (effect.shot === "claw" && t >= 0 && t < 260) paint.lay("release", "rake", { art: "gust-arcane", ...to, high: 0.5, wide: 1.9 + 0.7 * cast.might + 0.3 * (effect.nth ?? 0), opacity: 1 - t / 260, turn: 1.3 * (effect.nth ?? 0) + t / 160 });
  if (effect.gold) flash(paint, cast, "flash", "glow-gold", to, t, 0.4);
};

/** The Gale Arrow: wind drawn in round the Archer as they gather it, then its wake down the whole lane it hits. */
export const galeOf = (paint: Painter, cast: Cast, effect: Of<"gale">, now: number) => {
  const t = now - effect.at;
  const flying = t - GALE.gatherMs;
  if (t < 0) return;
  if (flying < 0) return gather(paint, cast, effect.from, "wind", t, now);
  letGo(paint, cast, effect.from, "wind", flying);
  const long = Math.hypot(effect.to.x - effect.from.x, effect.to.z - effect.from.z);
  const reached = Math.min(long, (flying / 1000) * GALE.speed);
  const tip = ahead(effect.from, effect.heading, reached);
  const gone = clamp01((flying - (long / GALE.speed) * 1000) / 500);
  wayOf(paint, "wake", ahead(effect.from, effect.heading, Math.max(0, reached - 9)), tip, "wind", GALE.width, 1 - gone);
  for (let n = 0; n < 5; n++) if (reached > 1.8 * n && gone < 1) paint.lay("release", `coil${n}`, { art: "gust-wind", ...ahead(effect.from, effect.heading, reached - 1.8 * n), flat: true, wide: across(GALE.width / 2, RING_FILLS), opacity: (1 - n / 5) * (1 - gone), turn: flying / 60 + n });
  for (let n = 0; n < 6 && 2 * n < long; n++) plumes(paint, `plume${n}-`, ahead(effect.from, effect.heading, 2 * n), GALE.width / 2, flying - ((2 * n) / GALE.speed) * 1000, 2, effect.id + n);
  flash(paint, cast, "flash", "glow-wind", effect.from, flying, 0.6);
};

/** The Rogue's shadows: a pool of dark opens and each steps out of it; while they stay it turns quietly under them. */
export const shadowsOf = (paint: Painter, cast: Cast, fighter: SeenFighter, shadows: NonNullable<SeenFighter["shadows"]>, now: number) => {
  const t = now - shadows.at;
  const left = shadows.until - now;
  if (t < 0 || left <= 0) return;
  const at = { x: fighter.x, z: fighter.z };
  const places = shadowPlaces(shadows.skill);
  const wide = 2.2 + 0.4 * places.length;
  const opens = 1 - clamp01((t - 300) / 700);
  const fade = clamp01(left / 500);
  paint.lay(t < 1100 ? "gather" : "aura", "pool", { art: "swirl-shadow", ...at, flat: true, wide: wide * easeOut(clamp01(t / 300)) + 1.3 * opens, opacity: fade * (0.5 + 0.5 * opens), turn: now / 900 });
  rising(paint, "wisp", t < 1100 ? "gather" : "aura", at, now, 0.7 * fade, { art: "smoke-shadow", most: 5, reach: wide / 2, up: 0.9, size: 0.85, ms: 1700, seed: 7 });
  if (t > 1100) return;
  const pop = easeOut(clamp01(t / 380));
  paint.lay("release", "ring", { art: "ring-shadow", ...at, flat: true, wide: across(0.7 * wide * (0.25 + 0.75 * pop), RING_FILLS), opacity: 1 - clamp01(t / 700) });
  places.forEach(([x, z], n) => {
    const rose = clamp01((t - 90 * n) / 120) * (1 - clamp01((t - 90 * n - 260) / 480));
    paint.lay("release", `rise${n}`, { art: "pillar-shadow", x: at.x + x, z: at.z + z, stands: true, wide: 1.15, stretch: 0.9 + 0.3 * cast.might, opacity: rose });
  });
  thrown(paint, "spark", at, t, { art: "ember-shadow", most: 12, reach: 0.7 * wide, up: 1.5, size: 0.32, ms: 800, seed: 11 });
  flash(paint, cast, "flash", "glow-shadow", at, t, lightOf(shadows.skill));
};

/** A quiet light under someone for as long as a guard, a ward or a stance is on them, going out as it ends. */
const aura = (paint: Painter, name: string, at: Spot, tint: Tint, wide: number, left: number, now: number) => {
  if (left <= 0) return;
  const fade = clamp01(left / 600);
  paint.lay("aura", `${name}light`, { art: `glow-${tint}`, ...at, flat: true, wide: 1.35 * wide, opacity: fade * (0.54 + 0.08 * Math.sin(now / 420)) });
  paint.lay("aura", `${name}seal`, { art: LOOK[tint].sigil, ...at, flat: true, wide, opacity: 0.6 * fade, turn: now / 2600 });
  rising(paint, `${name}bit`, "aura", at, now, 0.55 * fade, { art: LOOK[tint].mote, most: 3, reach: 0.45 * wide, up: 1, size: tint === "holy" || tint === "wind" ? 0.3 : 0.2, ms: 1600, seed: wide });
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
    const fade = clamp01((fighter.hawk.until - now) / 600);
    paint.lay("aura", "hawkwind", { art: "gust-wind", ...at, flat: true, wide: 2.6, opacity: 0.6 * fade, turn: now / 520 });
    paint.lay("aura", "hawklight", { art: "glow-wind", ...at, flat: true, wide: 3, opacity: 0.5 * fade });
  }
};

/** An ultimate while it lasts: the Warrior's Awakening burns red, the Mage stands in their seal behind the beam, the Rogue melts into the dark. */
export const ultimateOf = (paint: Painter, cast: Cast, fighter: SeenFighter, ultimate: NonNullable<SeenFighter["ultimate"]>, now: number) => {
  const t = now - ultimate.at;
  const left = ultimate.until - now;
  // The Gale Arrow is drawn from its own effect.
  if (t < 0 || left <= 0 || ultimate.skill === "galearrow") return;
  const at = { x: fighter.x, z: fighter.z };
  const fade = clamp01(left / 500) * clamp01(t / 200);
  const tint = tintOf(ultimate.skill);
  const { sigil, mote } = LOOK[tint];
  if (t < 1000) {
    // Small: it hits no one, so its ring mustn't look like an area.
    landing(paint, cast, "open", { at, radius: 1.6, t, seed: 3, tint });
    thrown(paint, "spark", at, t, { art: mote, most: 14, reach: 2.8, up: 1.9, size: 0.34, ms: 860, seed: 5 });
    flash(paint, cast, "flash", `glow-${tint}`, at, t, 0.75);
  }
  if (ultimate.skill === "shadowveil") {
    paint.lay("gather", "pool", { art: "swirl-shadow", ...at, flat: true, wide: 3.2, opacity: 0.7 * fade, turn: now / 700 });
    rising(paint, "wisp", "gather", at, now, 0.7 * fade, { art: "smoke-shadow", most: 6, reach: 1.3, up: 1.1, size: 0.95, ms: 1500, seed: 7 });
    return;
  }
  const beat = 0.5 + 0.5 * Math.sin(now / 130);
  paint.lay("gather", "light", { art: `glow-${tint}`, ...at, flat: true, wide: 4.2 + 0.4 * beat, opacity: (0.6 + 0.15 * beat) * fade });
  paint.lay("gather", "seal", { art: sigil, ...at, flat: true, wide: 3, opacity: 0.75 * fade, turn: now / 900 });
  rising(paint, "bit", "gather", at, now, fade, { art: mote, most: 9, reach: 1.4, up: 2, size: 0.3, ms: 900, seed: 13 });
  if (ultimate.skill === "rage") paint.lay("gather", "blaze", { art: "pillar-crimson", ...at, stands: true, wide: 1.9, stretch: 0.8 + 0.1 * beat, opacity: 0.5 * fade });
};

/** A guard going up: light and stones thrown up round the Warrior as they brace. */
const brace = (paint: Painter, cast: Cast, at: Spot, tint: Tint, t: number) => {
  if (t < 0 || t > 800) return;
  const u = clamp01(t / 520);
  paint.lay("release", "beam", { art: `pillar-${tint}`, ...at, stands: true, wide: 1.6 + 0.7 * cast.might, stretch: 0.6 + 0.4 * cast.might, opacity: 1 - u });
  paint.lay("release", "light", { art: `glow-${tint}`, ...at, flat: true, wide: 3 + 1.6 * cast.might, opacity: 1 - u });
  thrown(paint, "stone", at, t, { art: "shard", most: 8, reach: 1.4, up: 1.7, size: 0.36, ms: 760, seed: 31, spin: 4 });
  dustOut(paint, "dust", at, 1.6, t, 5);
  flash(paint, cast, "flash", `glow-${tint}`, at, t, cast.might > 1.2 ? 0.45 : 0);
};
/** A hawk called: a gust round the Archer, feathers coming down out of it. */
const whistle = (paint: Painter, cast: Cast, at: Spot, t: number) => {
  if (t < 0 || t > AFTER_MS) return;
  const u = clamp01(t / 700);
  paint.lay("release", "gust", { art: "gust-wind", ...at, flat: true, wide: (2.4 + 1.4 * cast.might) * easeOut(u), opacity: 1 - u, turn: t / 110 });
  paint.lay("release", "beam", { art: "pillar-wind", ...at, stands: true, wide: 1.4 + 0.5 * cast.might, stretch: 0.8 + 0.4 * cast.might, opacity: 1 - u });
  thrown(paint, "gleam", at, t, { art: "gleam-wind", most: 8, reach: 2, up: 1.8, size: 0.5, ms: 760, seed: 17 });
  plumes(paint, "plume", at, 1.6, t, 6, 23);
};

const GUARDS: readonly CastSkill[] = ["ironwall", "fortress", "thornwall"];
/** The skills that leave no zone, trail or shot of their own to draw from: each is a `call` instead (fieldEffects.ts). */
export const isCalled = (skill: CastSkill): skill is JobSkillId => GUARDS.includes(skill) || isHawkSkill(skill);
export const callOf = (paint: Painter, cast: Cast, at: Spot, skill: JobSkillId, t: number) => (isHawkSkill(skill) ? whistle(paint, cast, at, t) : brace(paint, cast, at, tintOf(skill), t));

/** While a skill is held, or as it is let go. Tempest spins, and hits, for as long as it is held. */
export const castingOf = (paint: Painter, cast: Cast, fighter: SeenFighter, skill: GrandSkill, held: number | null, now: number) => {
  const tint = tintOf(skill);
  if (held === null) {
    letGo(paint, cast, fighter, tint, fighter.cast ? now - fighter.cast.at : 0);
  }
  else if (skill === "tempest") {
    const at = { x: fighter.x, z: fighter.z };
    spinning(paint, "spin", at, JOB_SKILL_TABLE.tempest.radius[0], held, 1, "gold");
    rising(paint, "spark", "gather", at, now, 1, { art: "ember-gold", most: 9, reach: 3, up: 1.4, size: 0.28, ms: 620, seed: 21 });
  } else gather(paint, cast, fighter, tint, held, now);
};
