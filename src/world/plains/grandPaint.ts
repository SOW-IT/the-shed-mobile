import type { GrandArt } from "./grandArt";

// What makes a skill look strong, beyond its own effect: a gather round the caster, a release, and what it leaves behind.
// All of it is looks, worked out from what the room already said, and all of it lies under everyone, their names and HP
// bars, pickups and every monster's warning (GrandFx.tsx), so it can be as bright as it likes and hide nothing.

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
/** Each tint's sigil and the bits that fly in it. The Mage has one by element, the Warrior a red one for a rage. */
export const LOOK: Record<Tint, { sigil: GrandArt; mote: GrandArt }> = {
  gold: { sigil: "sigil-warrior", mote: "ember-gold" },
  crimson: { sigil: "sigil-crimson", mote: "ember-crimson" },
  fire: { sigil: "sigil-mage", mote: "ember-fire" },
  arcane: { sigil: "sigil-arcane", mote: "ember-arcane" },
  storm: { sigil: "sigil-arcane", mote: "ember-storm" },
  holy: { sigil: "sigil-holy", mote: "gleam-holy" },
  wind: { sigil: "sigil-archer", mote: "gleam-wind" },
  shadow: { sigil: "sigil-rogue", mote: "ember-shadow" },
};

/** How long what a skill leaves on the ground stays, after its last blow. */
export const AFTER_MS = 2200;

/** The share of each picture's width that is its drawn circle, so a ring or a crack is exactly as wide as what was hit. */
export const RING_FILLS = 0.92;
export const CRACKS_FILL = 0.92;
export const CRATER_FILLS = 0.72;
const SWEEP_FILLS = 0.92;
export const sweepAcross = (radius: number) => across(radius, SWEEP_FILLS);
/** How far to turn a picture that points up the screen for it to point along `heading`. */
export const along = (heading: number) => Math.PI - heading;
export const across = (radius: number, fills: number) => (2 * radius) / fills;

export const TAU = Math.PI * 2;
export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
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

export type Cast = { id: string; mine: boolean; might: number; rank: number; thin: Thin };
export type Laid = { beat: Beat; strength: number; item: Grand };

export const painter = (cast: Cast) => {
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
export type Painter = ReturnType<typeof painter>;

/** Bits thrown up and out from a blow, coming down again. */
export const thrown = ({ lay, many }: Painter, name: string, at: Spot, t: number, { art, most, reach, up, size, ms, seed, spin = 0 }: { art: GrandArt; most: number; reach: number; up: number; size: number; ms: number; seed: number; spin?: number }) => {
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
export const rising = ({ lay, many }: Painter, name: string, beat: Beat, at: Spot, now: number, left: number, { art, most, reach, up, size, ms, seed }: { art: GrandArt; most: number; reach: number; up: number; size: number; ms: number; seed: number }) => {
  for (let n = 0, all = many(most); n < all; n++) {
    const u = (now / ms + scatter(n, seed)) % 1;
    const a = TAU * scatter(n + 1, seed);
    const out = reach * Math.sqrt(scatter(n + 2, seed));
    lay(beat, `${name}${n}`, { art, x: at.x + Math.sin(a) * out + 0.12 * Math.sin(now / 300 + n), z: at.z + Math.cos(a) * out, high: up * u, wide: size * (1 - 0.4 * u), opacity: left * Math.sin(Math.PI * u) });
  }
};

/** Light over the whole field for a moment, from a blow at `at`. Only your own: it is under everyone, as all of this is. */
export const flash = ({ lay }: Painter, cast: Cast, name: string, art: GrandArt, at: Spot, t: number, bright: number) => {
  if (cast.mine && t >= 0 && t < 380) lay("release", name, { art, ...at, flat: true, wide: FLASH_WIDE, opacity: bright * (1 - t / 380) ** 2 });
};

type Blow = { at: Spot; radius: number; /** ms since it landed. */ t: number; seed: number; tint: Tint; /** What it leaves on the ground, and how much of that picture is its circle. */ ground?: { art: GrandArt; fills: number }; };

/** The moment a blow lands: light, a ring out to exactly what it hit, a pillar, and the ground it leaves. */
export const landing = (paint: Painter, cast: Cast, name: string, { at, radius, t, seed, tint, ground }: Blow) => {
  const { lay } = paint;
  if (t < 0) return;
  const pop = easeOut(clamp01(t / 260));
  const gone = clamp01(t / 620);
  // A red ring on the ground is a monster's warning: a red skill's edge is gold.
  const edge = tint === "crimson" ? "gold" : tint;
  lay("release", `${name}ring`, { art: `ring-${edge}`, ...at, flat: true, wide: across(radius * (0.35 + 0.65 * pop), RING_FILLS), opacity: 1 - gone ** 2 });
  lay("release", `${name}glow`, { art: `glow-${tint}`, ...at, flat: true, wide: radius * 3.2 * (0.7 + 0.3 * pop), opacity: 0.95 * (1 - clamp01(t / 480)) });
  const tall = clamp01(t / 90) * (1 - clamp01((t - 160) / 420));
  lay("release", `${name}pillar`, { art: `pillar-${tint}`, ...at, stands: true, wide: radius * (0.95 + 0.5 * cast.might) * (0.55 + 0.45 * tall), stretch: 0.8 + 0.5 * cast.might, opacity: 0.95 * tall });
  if (!ground) return;
  const cooling = 1 - clamp01((t - 700) / (AFTER_MS - 700));
  lay(t < 600 ? "release" : "after", `${name}ground`, { art: ground.art, ...at, flat: true, wide: across(radius * (0.6 + 0.4 * easeOut(clamp01(t / 140))), ground.fills), opacity: cooling, turn: TAU * scatter(seed, 4) });
};

/** The gather: the skill's sigil turning under the caster, light drawn in to them, harder the longer they hold. */
export const gather = (paint: Painter, cast: Cast, fighter: Spot, tint: Tint, held: number, now: number) => {
  const { sigil, mote } = LOOK[tint];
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
export const letGo = (paint: Painter, cast: Cast, fighter: Spot, tint: Tint, t: number) => {
  if (t < 0 || t > RELEASE_MS) return;
  const u = easeOut(t / RELEASE_MS);
  const { sigil } = LOOK[tint];
  paint.lay("gather", "sigil", { art: sigil, x: fighter.x, z: fighter.z, flat: true, wide: (1.5 + 0.9 * cast.might) * (1 + 0.7 * u), opacity: 1 - u, turn: 0.8 * u });
  paint.lay("gather", "glow", { art: `glow-${tint}`, x: fighter.x, z: fighter.z, flat: true, wide: 2.2 + 1.6 * cast.might, opacity: 0.9 * (1 - u) });
};
