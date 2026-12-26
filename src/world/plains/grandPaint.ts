import type { Job } from "../../../shared/plainsJobs";
import type { GrandArt } from "./grandArt";
import { RISE } from "./plainsCamera";

// What makes a skill look strong, beyond its own effect: an opening round the caster, a release, and what it leaves
// behind. All of it is looks, worked out from what the room already said, and all of it lies under everyone, their names
// and HP bars, pickups and every monster's warning (GrandFx.tsx), so it can be as bright as it likes and hide nothing.

export type Spot = { x: number; z: number };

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

/** Which part of a skill a picture belongs to. When there are too many, what a skill leaves behind goes first, then the quiet light of a guard or a stance. */
export type Beat = "release" | "gather" | "aura" | "after";
export const ORDER: Record<Beat, number> = { release: 0, gather: 1, aura: 2, after: 3 };

export type Tint = "fire" | "gold" | "wind" | "shadow" | "arcane" | "storm" | "holy" | "crimson";
/** A tint on the ground. Red there is a monster's warning, and fire's orange is too near it: a red skill's ground is gold, and so is the edge of a burning one. */
export const groundOf = (tint: Tint) => (tint === "crimson" ? "gold" : tint);
const edgeOf = (tint: Tint) => (tint === "crimson" || tint === "fire" ? "gold" : tint);
/** What lies turning under someone in each tint, and the bits that fly in it. */
export const LOOK: Record<Tint, { mark: GrandArt; mote: GrandArt }> = {
  gold: { mark: "gust-gold", mote: "ember-gold" },
  crimson: { mark: "gust-gold", mote: "ember-crimson" },
  fire: { mark: "runes-fire", mote: "ember-fire" },
  arcane: { mark: "runes-arcane", mote: "ember-arcane" },
  storm: { mark: "runes-storm", mote: "ember-storm" },
  holy: { mark: "sigil-holy", mote: "gleam-holy" },
  wind: { mark: "spiral-wind", mote: "gleam-wind" },
  shadow: { mark: "knives-shadow", mote: "ember-shadow" },
};

/** The longest anything a skill leaves on the ground stays, after its last blow: a layer 3 skill's at rank 5. */
export const AFTER_MS = 2400;

/** The share of each picture's width that is its drawn circle, so a ring or a crack is exactly as wide as what was hit. */
export const RING_FILLS = 0.92;
export const CRACKS_FILL = 0.92;
export const CRATER_FILLS = 0.72;
const SWEEP_FILLS = 0.92;
export const sweepAcross = (radius: number) => across(radius, SWEEP_FILLS);
/** How far to turn a picture that points up the screen for it to point along `heading`. */
export const along = (heading: number) => Math.PI - heading;
export const across = (radius: number, fills: number) => (2 * radius) / fills;
export const ahead = (at: Spot, heading: number, far: number): Spot => ({ x: at.x + Math.sin(heading) * far, z: at.z + Math.cos(heading) * far });

export const TAU = Math.PI * 2;
export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** A number from 0 to 1 that is always the same for the same two. */
export const scatter = (a: number, b: number) => {
  const n = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

/** How wide the light over the whole field is. */
const FLASH_WIDE = 30;

/** How strongly another player's effects show beside your own, so a party doesn't blind anyone. */
const OTHERS = 0.5;
/** What to go without: 1 what skills leave behind, 2 half of what flies about too. */
export type Thin = 0 | 1 | 2;

/**
 * A skill being drawn. `layer`: 1 for a class's own skill, 2 for its upgrades, 3 for theirs and the ultimates. `rank`: 0 at
 * rank 1, 1 at rank 5. `might`: how big its light is, from both. `calm`: for someone who asked for less motion: nothing
 * flies, turns or beats, and nothing lights the whole field; each part only comes and goes.
 */
export type Cast = { id: string; mine: boolean; layer: number; rank: number; might: number; thin: Thin; calm: boolean };
export type Laid = { beat: Beat; strength: number; item: Grand };

/** The faintest that's worth drawing: a picture on its way out costs as much as a bright one. */
const SEEN = 0.04;

export const painter = (cast: Cast) => {
  const laid: Laid[] = [];
  const strength = cast.mine ? 1 : OTHERS;
  /** Nothing is drawn too faint to see. */
  const lay = (beat: Beat, name: string, item: Omit<Grand, "key">) => {
    if (beat === "after" && cast.thin > 0) return;
    if (Math.min(1, item.opacity) * strength > SEEN && item.wide > 0.02) laid.push({ beat, strength, item: { ...item, key: `${cast.id}${name}`, opacity: Math.min(1, item.opacity) * strength } });
  };
  /** How many of `most` there are: a few at rank 1, all of them at rank 5 of a layer 3 skill, fewer for someone else's and on a slow phone. */
  const many = (most: number) => Math.max(1, Math.round(most * (0.4 + 0.6 * cast.rank) * (0.7 + 0.1 * cast.layer) * (cast.mine ? 1 : 0.5) * (cast.thin > 1 ? 0.5 : 1)));
  return {
    laid,
    lay,
    many,
    moves: !cast.calm,
    /** How far something that opens has, `t` of `ms` in. */
    grow: (t: number, ms: number) => (cast.calm ? 1 : easeOut(clamp01(t / ms))),
    /** A share of a part's size that changes as it goes: `rest` of it, throughout, for less motion. */
    size: (share: number, rest = 1) => (cast.calm ? rest : share),
    /** How far something that keeps turning has. */
    spin: (turn: number) => (cast.calm ? 0 : turn),
    /** 0 to 1 and back, over and over. */
    pulse: (turn: number) => (cast.calm ? 0.5 : 0.5 + 0.5 * Math.sin(turn)),
  };
};
export type Painter = ReturnType<typeof painter>;

/** How many times as tall as it is wide each picture is, for those that aren't square (GRAND_ART's own sizes: grandArt.test.ts). */
const TALLER: readonly [RegExp, number][] = [[/^(pillar|bolt|sword)-/, 2.5], [/^(light-arrow$|fissure-)/, 3], [/^(trail|streak)-/, 4], [/^flame-/, 5 / 3], [/^(shield-|slab$|thorn$|stoop-)/, 4 / 3], [/^(banner-|meteor$)/, 2], [/^wings-/, 0.625], [/^feather$/, 1.5]];
export const tallerOf = (art: GrandArt) => TALLER.find(([arts]) => arts.test(art))?.[1] ?? 1;

/** What to draw `size` at, as a share of it, for it to stay under `most`: near all of it while it is small, and what grows still grows, only less. */
const shareUpTo = (size: number, most: number) => 1 / Math.hypot(1, size / most);

/** How much of a monster's height a cut across it may take at rank 5, and the light behind it: all of this is under the monster, so what is much smaller than it isn't seen. `under`: what lies on the ground there, which may be wider than it is tall. */
type Shares = { cut: number; light: number; under: number };
const SHARES: Shares = { cut: 1, light: 1.2, under: 1.6 };
/** A stab's and an arrow's on a small monster: thin and quick, they weren't seen at the others' size. */
const THIN_SHARES: Shares = { cut: 1.6, light: 1.75, under: 1.75 };
/** From here down a monster is small, and from here up it is as big as a boss, in units. */
const SMALL_TALL = 1.2;
const BOSS_TALL = 2.2;
/** 1 for a small monster, 0 for one as big as a boss. */
export const smallness = (tall: number) => clamp01((BOSS_TALL - tall) / (BOSS_TALL - SMALL_TALL));
/** The share of all that at rank 1. */
const FIRST_RANK = 0.8;

/**
 * The same brushes for what a skill draws on one monster `tall` units high, standing at `at`: about its
 * size at most, however strong the skill, and across its middle (Daniel, 25 Dec 2026: Claw Barrage's claws were nine times
 * a snail's height). The light over the whole field and the way there are drawn without it. `thin`: a stab or an arrow.
 */
export const onMonster = (paint: Painter, cast: Cast, at: Spot, tall: number, thin = false): Painter => {
  const whole = tall * (FIRST_RANK + (1 - FIRST_RANK) * cast.rank);
  const more = thin ? smallness(tall) : 0;
  const shareOf = (of: keyof Shares) => SHARES[of] + (THIN_SHARES[of] - SHARES[of]) * more;
  return {
    ...paint,
    lay: (beat, name, item) => {
      const { art, flat, wide, stretch = 1, high } = item;
      const size = wide * Math.max(1, tallerOf(art) * stretch);
      const share = shareOf(flat ? "under" : /^(cut|claw)-/.test(art) ? "cut" : "light");
      const out = Math.hypot(item.x - at.x, item.z - at.z);
      const centred = out < 1e-6 && !flat && !item.stands;
      const near = shareUpTo(out, (shareOf("under") * whole) / 2);
      paint.lay(beat, name, { ...item, x: at.x + (item.x - at.x) * near, z: at.z + (item.z - at.z) * near, wide: wide * shareUpTo(size, share * whole), ...(high === undefined ? {} : { high: centred ? tall / 2 / RISE : high * shareUpTo(high, tall) }) });
    },
  };
};

/** How wide something that stands along the way to a monster `tall` units high is, for it to be no taller than the light on it. */
export const besideMonster = (wide: number, art: GrandArt, tall: number) => wide * shareUpTo(wide * tallerOf(art), SHARES.light * tall);

/** The share of a picture's width from its middle to its edge, for one that lies in a circle or flies out of it. */
const HALF = 0.46;
/**
 * The same brushes for a skill that hits all round `at`, out to `radius`: the bits it throws stop at the edge of what it
 * hits, and its light stands no taller than that is wide. Its rings and marks, which end there already, are left as they are.
 */
export const inArea = (paint: Painter, at: Spot, radius: number): Painter => ({
  ...paint,
  lay: (beat, name, item) => {
    const { art, wide, stretch = 1 } = item;
    if (item.stands) return paint.lay(beat, name, art.startsWith("pillar-") ? { ...item, stretch: stretch * shareUpTo(wide * tallerOf(art) * stretch, 2 * radius) } : item);
    if (!/^(burst-|dust$|shard$|ember-|smoke-|gleam-|glyph-|feather$)/.test(art)) return paint.lay(beat, name, item);
    const reach = Math.hypot(item.x - at.x, item.z - at.z) + HALF * wide;
    const less = Math.min(1, radius / reach);
    paint.lay(beat, name, { ...item, x: at.x + (item.x - at.x) * less, z: at.z + (item.z - at.z) * less, wide: wide * less });
  },
});

/** How long what a skill leaves stays: longer for each layer and rank. */
export const staysMs = (cast: Cast) => AFTER_MS * (0.28 + 0.24 * cast.layer) * (0.6 + 0.4 * cast.rank);

/** Stones, or burning bits, thrown up and out from a blow, coming down again. */
export const stones = ({ lay, many, moves }: Painter, cast: Cast, name: string, at: Spot, t: number, reach: number, most: number, seed: number, art: "shard" | "ember-fire" = "shard") => {
  const ms = 820;
  if (!moves || t < 0 || t > ms) return;
  for (let n = 0, all = many(most); n < all; n++) {
    const u = clamp01(t / (ms * (0.65 + 0.35 * scatter(n, seed))));
    if (u >= 1) continue;
    const a = ((n + 0.6 * scatter(seed, n)) / all) * TAU;
    const out = reach * (0.45 + 0.55 * scatter(n + 3, seed)) * (1 - (1 - u) ** 2);
    lay("release", `${name}${n}`, { art, x: at.x + Math.sin(a) * out, z: at.z + Math.cos(a) * out, high: (0.9 + 0.9 * cast.might) * (0.5 + 0.5 * scatter(seed, n + 9)) * 4 * u * (1 - u), wide: (art === "shard" ? 1 : 1.7) * (0.24 + 0.16 * cast.might) * (0.7 + 0.6 * scatter(n, seed + 5)) * (1 - 0.5 * u), opacity: Math.min(1, 3 * (1 - u)), turn: 5 * (u + n) });
  }
};

/** Sparks flying out from a blow: one picture of them all, made bigger as they go. An upgrade's come twice. */
export const sparks = ({ lay, moves, grow }: Painter, cast: Cast, name: string, at: Spot, t: number, tint: Tint, reach: number, ms = 560) => {
  if (!moves) return;
  for (const n of (cast.layer > 1 || cast.rank > 0.4) && cast.thin < 2 ? [0, 1] : [0]) {
    const since = t - 110 * n;
    if (since < 0 || since > ms) continue;
    const u = since / ms;
    lay("release", `${name}${n}`, { art: `burst-${tint}`, ...at, high: 0.25 + 0.5 * u, wide: across(reach * (0.8 + 0.25 * cast.rank) * (1 - 0.3 * n) * (0.3 + 0.7 * grow(since, ms)), RING_FILLS), opacity: 1 - u * u, turn: 1.9 * n });
  }
};

/** Bits drifting up off the ground and going out, one after another, for as long as `left` (1 to 0) lasts. */
export const rising = ({ lay, many, moves }: Painter, name: string, beat: Beat, at: Spot, now: number, left: number, { art, most, reach, up, size, ms, seed }: { art: GrandArt; most: number; reach: number; up: number; size: number; ms: number; seed: number }) => {
  if (!moves || left <= 0) return;
  for (let n = 0, all = many(most); n < all; n++) {
    const u = (now / ms + scatter(n, seed)) % 1;
    const a = TAU * scatter(n + 1, seed);
    const out = reach * Math.sqrt(scatter(n + 2, seed));
    lay(beat, `${name}${n}`, { art, x: at.x + Math.sin(a) * out + 0.12 * Math.sin(now / 300 + n), z: at.z + Math.cos(a) * out, high: up * u, wide: size * (1 - 0.4 * u), opacity: left * Math.sin(Math.PI * u) });
  }
};

/** Things standing in a ring round a spot (shields, flames, slabs, pillars), those at the back first. */
export const around = ({ lay }: Painter, name: string, beat: Beat, at: Spot, { art, count, out, from = 0, wide, up = 1, opacity }: { art: GrandArt; count: number; out: number; from?: number; wide: number; /** How far each has come up out of the ground. */ up?: number; opacity: number }) => {
  Array.from({ length: count }, (_, n) => ({ n, a: from + ((n + 0.5) / count) * TAU }))
    .sort((a, b) => Math.cos(a.a) - Math.cos(b.a))
    .forEach(({ n, a }) => lay(beat, `${name}${n}`, { art, ...ahead(at, a, out), stands: true, wide, stretch: Math.max(0.05, up), opacity }));
};

/** Light over the whole field for a moment, from a blow at `at`. Only your own: it is under everyone, as all of this is. */
export const flash = ({ lay }: Painter, cast: Cast, name: string, tint: Tint, at: Spot, t: number, bright: number) => {
  if (cast.mine && !cast.calm && t >= 0 && t < 380) lay("release", name, { art: `glow-${groundOf(tint)}`, ...at, flat: true, wide: FLASH_WIDE, opacity: bright * (1 - t / 380) ** 2 });
};

type Blow = { at: Spot; radius: number; /** ms since it landed. */ t: number; tint: Tint; /** How bright its light is, for one of several close together. */ bright?: number };

/** The moment a blow lands on everyone in an area: light, a ring out to exactly what it hit, and a pillar. An upgrade's has a second ring inside, a layer 3 skill's a crown of light round it. */
export const landing = (paint: Painter, cast: Cast, name: string, { at, radius, t, tint, bright = 1 }: Blow) => {
  const { lay, grow } = paint;
  if (t < 0 || t > 900) return;
  const pop = grow(t, 260);
  const lasts = 460 + 120 * cast.layer;
  const ring = `ring-${edgeOf(tint)}` as const;
  lay("release", `${name}ring`, { art: ring, ...at, flat: true, wide: across(radius * (0.35 + 0.65 * pop), RING_FILLS), opacity: 1 - clamp01(t / lasts) ** 2 });
  if (cast.layer > 1 && t > 120) lay("release", `${name}ring2`, { art: ring, ...at, flat: true, wide: across(0.64 * radius * grow(t - 120, 300), RING_FILLS), opacity: 0.85 * (1 - clamp01((t - 120) / lasts) ** 2) });
  lay("release", `${name}glow`, { art: `glow-${groundOf(tint)}`, ...at, flat: true, wide: radius * (cast.calm ? 2.2 : 2.2 + 0.9 * cast.might) * (0.7 + 0.3 * pop), opacity: 0.95 * bright * (1 - clamp01(t / 520)) });
  const tall = clamp01(t / 90) * (1 - clamp01((t - 160) / 420));
  lay("release", `${name}pillar`, { art: `pillar-${tint}`, ...at, stands: true, wide: radius * (0.7 + 0.8 * cast.might) * (0.55 + 0.45 * paint.size(tall)), stretch: 0.55 + 0.75 * cast.might, opacity: 0.95 * bright * tall });
  // Lights standing round it: a layer 3 skill's always, and an earlier one's as it is trained, from none at rank 1 to five at rank 5.
  const crown = cast.layer > 2 ? paint.many(6) : Math.round((cast.mine ? 5 : 2) * cast.rank);
  if (crown > 0) around(paint, `${name}crown`, "release", at, { art: `pillar-${tint}`, count: crown, out: 0.74 * radius, wide: 0.42 * radius, up: 0.5 + 0.4 * cast.might, opacity: 0.8 * bright * clamp01((t - 60) / 90) * (1 - clamp01((t - 260) / 380)) });
};

/** What a blow leaves on the ground, out to `radius` of it, cooling. */
export const scar = ({ lay, grow }: Painter, cast: Cast, name: string, { art, fills, at, radius, t, turn = 0, stays = staysMs(cast) }: { art: GrandArt; fills: number; at: Spot; radius: number; t: number; turn?: number; stays?: number }) => {
  if (t < 0 || t > stays) return;
  lay(t < 600 ? "release" : "after", name, { art, ...at, flat: true, wide: across(radius * (0.6 + 0.4 * grow(t, 140)), fills), opacity: 1 - clamp01((t - 0.35 * stays) / (0.65 * stays)), turn });
};

/** The ground split from a spot out along `heading`, `long` units of it. */
export const split = ({ lay, grow }: Painter, cast: Cast, name: string, { at, heading, long, t, stays = staysMs(cast) }: { at: Spot; heading: number; long: number; t: number; stays?: number }) => {
  if (t < 0 || t > stays) return;
  const now = long * (0.3 + 0.7 * grow(t, 200));
  const wide = 0.42 + 0.3 * cast.might;
  // Its picture is three times as long as it is wide, and the split fills 0.92 of that.
  lay(t < 600 ? "release" : "after", name, { art: "fissure-gold", ...ahead(at, heading, now / 2), flat: true, wide, stretch: now / (0.92 * 3 * wide), opacity: 1 - clamp01((t - 0.35 * stays) / (0.65 * stays)), turn: along(heading) });
};

/** Feathers let go over a spot, rocking down to the ground. */
export const plumes = ({ lay, many, moves }: Painter, name: string, at: Spot, reach: number, t: number, most: number, seed: number) => {
  if (!moves || t < 0) return;
  for (let f = 0, all = many(most); f < all; f++) {
    const u = clamp01(t / (1300 + 500 * scatter(f, seed)));
    const a = TAU * scatter(f + 1, seed);
    const out = reach * (0.3 + 0.7 * easeOut(u));
    lay(t < 600 ? "release" : "after", `${name}${f}`, { art: "feather", x: at.x + Math.sin(a) * out + 0.18 * Math.sin(t / 260 + f), z: at.z + Math.cos(a) * out, high: 1.7 * (1 - u) * Math.min(1, t / 160), wide: 0.36, opacity: Math.min(1, 3 * (1 - u)), turn: 0.7 * Math.sin(t / 260 + f) + a });
  }
};

/** Dust rolling out along the ground from something heavy. */
export const dustOut = ({ lay, many, moves }: Painter, name: string, at: Spot, radius: number, t: number, most: number) => {
  const settle = clamp01(t / 900);
  if (!moves || t < 0 || settle >= 1) return;
  for (let n = 0, all = many(most); n < all; n++) {
    const a = (n / all) * TAU;
    const out = radius * (0.5 + 0.45 * easeOut(settle));
    lay("release", `${name}${n}`, { art: "dust", x: at.x + Math.sin(a) * out, z: at.z + Math.cos(a) * out, high: 0.25 + 0.4 * settle, wide: 1.1 + 0.9 * settle, opacity: 0.85 * (1 - settle), turn: a });
  }
};

/** Smoke going out from a spot, or drawn in to it (`t` running from 1 to 0). */
const smokeRing = ({ lay, many }: Painter, name: string, beat: Beat, at: Spot, out: number, opacity: number, turn: number, most: number) => {
  for (let n = 0, all = many(most); n < all; n++) {
    const a = (n / all) * TAU + turn;
    lay(beat, `${name}${n}`, { art: "smoke-shadow", ...ahead(at, a, out * (0.8 + 0.3 * scatter(n, 4))), high: 0.3, wide: 1.2, opacity });
  }
};

/** What each class does while a skill is held, longer and harder the longer it is. Each has a shape and a way of moving of its own. */
type Opening = (paint: Painter, cast: Cast, at: Spot, tint: Tint, held: number, now: number) => void;

/** The Warrior: the ground cracks out from their feet, and stones lift off it and hang there. A rage has fire standing round it. */
const cracking: Opening = (paint, cast, at, tint, held, now) => {
  const big = 1.7 + 1.9 * cast.might;
  paint.lay("gather", "crack", { art: "cracks-gold", ...at, flat: true, wide: big * (0.35 + 0.65 * paint.grow(held, 900)), opacity: 0.95 * clamp01(held / 160) });
  for (let n = 0, all = paint.many(8); n < all; n++) {
    const u = paint.grow(held - 80 * n, 620);
    if (held < 80 * n) continue;
    const a = (n / all) * TAU + 0.5 * scatter(n, 6);
    paint.lay("gather", `stone${n}`, { art: "shard", ...ahead(at, a, big * (0.24 + 0.2 * scatter(n, 8))), high: u * (0.35 + 0.75 * scatter(n, 3) + 0.06 * paint.pulse(now / 210 + n)), wide: 0.24 + 0.2 * cast.might * scatter(n, 5), opacity: clamp01((held - 80 * n) / 120), turn: paint.spin(0.6 * u + n) });
  }
  if (tint === "crimson") around(paint, "blaze", "gather", at, { art: "flame-crimson", count: 2 + cast.layer, out: 0.85, wide: 0.55 + 0.25 * cast.might, up: paint.grow(held, 700) * (0.85 + 0.25 * paint.pulse(now / 90)), opacity: 0.9 });
};
/** The Mage: a ring of their element's marks, and more of them standing in the air, lit one after another. The healer's is sunlight. */
const runes: Opening = (paint, cast, at, tint, held, now) => {
  const holy = tint === "holy";
  const big = 2 + 1.5 * cast.might;
  paint.lay("gather", "runes", { art: holy ? "rays-holy" : LOOK[tint].mark, ...at, flat: true, wide: big * (0.5 + 0.5 * paint.grow(held, 420)), opacity: clamp01(held / 160), turn: paint.spin(now / 1500) });
  if (tint !== "holy" && tint !== "fire" && tint !== "arcane" && tint !== "storm") return;
  for (let n = 0, all = 2 + paint.many(5); n < all; n++) {
    const lit = clamp01((held - 130 * n) / 160);
    const a = (n / all) * TAU + paint.spin(now / 1300);
    paint.lay("gather", `mark${n}`, { art: holy ? "gleam-holy" : `glyph-${tint}`, ...ahead(at, a, 0.42 * big), high: 0.75 + 0.14 * paint.pulse(now / 260 + n), wide: (0.42 + 0.2 * cast.might) * (1.5 - 0.5 * paint.size(lit)), opacity: lit });
  }
};
/** The Archer: wind winding in to them, tighter and tighter, feathers carried up in it. */
const winding: Opening = (paint, cast, at, _tint, held, now) => {
  const big = 2.6 + 1.7 * cast.might;
  const came = clamp01(held / 160);
  for (const n of paint.moves ? [0, 1] : [0]) {
    const u = paint.moves ? (now / 620 + n / 2) % 1 : 0.4;
    paint.lay("gather", `spiral${n}`, { art: "spiral-wind", ...at, flat: true, wide: big * (1 - 0.62 * u), opacity: came * Math.sin(Math.PI * u), turn: paint.spin(now / 260 + 3 * n) });
  }
  if (!paint.moves) return;
  for (let n = 0, all = paint.many(6); n < all; n++) {
    const u = (now / 900 + n / all) % 1;
    paint.lay("gather", `feather${n}`, { art: "feather", ...ahead(at, (n / all) * TAU + now / 330, (0.3 + 0.12 * cast.might) * big * (1 - 0.5 * u)), high: 1.7 * u, wide: 0.3 + 0.08 * cast.might, opacity: came * Math.sin(Math.PI * u), turn: now / 330 + n });
  }
};
/** The Rogue: smoke creeping in to them along the ground, and knives showing where it meets. */
const smoking: Opening = (paint, cast, at, _tint, held, now) => {
  const big = 1.9 + 1.5 * cast.might;
  paint.lay("gather", "knives", { art: "knives-shadow", ...at, flat: true, wide: big * (1.25 - 0.25 * paint.grow(held, 500)), opacity: clamp01(held / 260) });
  if (!paint.moves) return;
  for (const n of [0, 1]) {
    const u = (now / 760 + n / 2) % 1;
    smokeRing(paint, `smoke${n}-`, "gather", at, 0.85 * big * (1 - u * u), 0.9 * Math.min(1, held / 160) * Math.sin(Math.PI * u), 1.5 * u + 2 * n, 6);
  }
};
const OPENINGS: Record<Job, Opening> = { warrior: cracking, mage: runes, archer: winding, rogue: smoking };
export const gather = (paint: Painter, cast: Cast, job: Job, at: Spot, tint: Tint, held: number, now: number) => {
  paint.lay("gather", "glow", { art: `glow-${groundOf(tint)}`, ...at, flat: true, wide: 2.4 + 2 * cast.might * (0.5 + 0.5 * paint.size(clamp01(held / 700))), opacity: 0.45 + 0.4 * clamp01(held / 700) });
  OPENINGS[job](paint, cast, at, tint, held, now);
};

/** The same shapes let go as the skill goes: stones dropped, marks thrown wide, wind unwound, smoke blown out. */
const RELEASE_MS = 480;
export const letGo = (paint: Painter, cast: Cast, job: Job, at: Spot, tint: Tint, t: number) => {
  if (t < 0 || t > RELEASE_MS) return;
  const left = 1 - t / RELEASE_MS;
  const u = paint.grow(t, RELEASE_MS);
  const big = 1.7 + 1.7 * cast.might;
  paint.lay("gather", "glow", { art: `glow-${groundOf(tint)}`, ...at, flat: true, wide: 1.8 + 2 * cast.might, opacity: 0.85 * left });
  if (job === "warrior") {
    paint.lay("gather", "crack", { art: "cracks-gold", ...at, flat: true, wide: 0.85 * big * (0.6 + 0.4 * u), opacity: left });
    stones(paint, cast, "chip", at, t, 0.45 * big, 5, 41);
  } else if (job === "mage") {
    paint.lay("gather", "runes", { art: tint === "holy" ? "rays-holy" : LOOK[tint].mark, ...at, flat: true, wide: big * (0.8 + 0.7 * u), opacity: left, turn: paint.spin(0.9 * u) });
  } else if (job === "archer") {
    paint.lay("gather", "spiral0", { art: "spiral-wind", ...at, flat: true, wide: big * (0.6 + 0.9 * u), opacity: left, turn: paint.spin(-2.2 * u) });
    plumes(paint, "plume", at, 0.4 * big, t, 3, 53);
  } else {
    paint.lay("gather", "knives", { art: "knives-shadow", ...at, flat: true, wide: 0.8 * big * (0.8 + 0.4 * u), opacity: left });
    if (paint.moves) smokeRing(paint, "smoke0-", "gather", at, 0.5 * big * u, 0.85 * left, 0.5, 5);
  }
};
