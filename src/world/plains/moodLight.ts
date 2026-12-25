import { PLAINS, type MonsterKind, type PlainsMap, type TreeKind } from "../../../shared/plains";
import { isHawkSkill, JOB_SKILL_TABLE } from "../../../shared/plainsJobs";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { FIREBALL_BURST_MS, FIREBALL_FLIGHT_MS, ZONE_FADE_MS, zoneLasts } from "./fieldEffects";
import type { Effect, FieldView, ZoneSkill } from "./usePlainsRoom";

type Spot = { x: number; z: number };

/** What colour a light is. `moodTints` in palette.ts has the paint. */
export type MoodTint = "ember" | "arcane" | "holy" | "frost" | "heal";

/** A light on the ground of a map with a mood. `glow`: how bright, 0 to 1. `painted`: its pool is in the ground's picture already. */
export type MoodLight = Spot & { reach: number; tint: MoodTint; glow: number; painted?: true; /** The monster whose crown it is. */ crownOf?: number };

/** The pools that can be drawn at once, each always in its own colour: two Fireballs, and one of the rest with another frost for the boss. */
export const POOL_TINTS: readonly MoodTint[] = ["ember", "ember", "arcane", "holy", "heal", "frost", "frost"];

const GATE = { reach: 2.6, glow: 0.7 };
/** The monsters that give off light. `busy`: how bright while it breathes or stomps. */
export const CROWNS: Partial<Record<MonsterKind, { tint: MoodTint; reach: number; glow: number; busy: number }>> = { "great-yeti": { tint: "frost", reach: 4.2, glow: 0.62, busy: 0.85 } };
const FADE_IN_MS = 120;

const ZONE_TINTS: Partial<Record<ZoneSkill, MoodTint>> = {
  arcaneorb: "arcane", orbexplosion: "arcane", chainreaction: "arcane", warp: "arcane", novastep: "arcane", shockstep: "arcane", singularity: "arcane",
  meteororb: "ember", meteorshower: "ember", crushingblow: "ember", earthquake: "ember", aftershock: "ember", leap: "ember", warcry: "ember", rallyingcry: "ember", laststand: "ember",
  sanctuary: "holy", guardianlight: "holy", hallowedground: "holy", lifeward: "holy", guardianleap: "holy", fallingstar: "holy", starfall: "holy", arrowstorm: "holy",
  groupheal: "heal",
  stormwall: "frost", cyclone: "frost",
  cleave: "ember", whirlwind: "ember", staggerblow: "ember",
  fanofknives: "arcane", bladestorm: "arcane", daggervolley: "arcane", barbedvolley: "arcane",
  arrowrain: "holy",
};

const share = (value: number) => Math.min(1, Math.max(0, value));

const zoneLight = (zone: Extract<Effect, { kind: "zone" }>, view: FieldView, age: number): MoodLight | null => {
  const tint = ZONE_TINTS[zone.skill];
  const lasts = zoneLasts(zone.skill, zone.lasts);
  if (!tint || age < 0 || age > lasts) return null;
  const rolls = zone.skill === "arcaneorb" || zone.skill === "orbexplosion" || zone.skill === "chainreaction" ? (JOB_SKILL_TABLE[zone.skill].speed ?? 1) : 0;
  const gone = (Math.min(age, zone.lasts) / 1000) * rolls;
  const caster = zone.by === undefined ? undefined : [view.me, ...view.others].find((fighter) => fighter.id === zone.by);
  const from = caster ?? zone;
  return {
    x: from.x + Math.sin(zone.heading) * gone,
    z: from.z + Math.cos(zone.heading) * gone,
    reach: Math.min(6, zone.size + 2.4),
    tint,
    glow: 0.95 * share(age / FADE_IN_MS) * share((lasts - age) / ZONE_FADE_MS),
  };
};

/** What one effect lights, or null. */
const effectLight = (effect: Effect, view: FieldView): MoodLight | null => {
  const age = view.now - effect.at;
  if (effect.kind === "zone") return zoneLight(effect, view, age);
  if (effect.kind === "shot" && effect.shot === "fireball") {
    const big = effect.heavy ? 1.3 : 1;
    if (age < 0 || age > FIREBALL_FLIGHT_MS + FIREBALL_BURST_MS) return null;
    const flown = share(age / FIREBALL_FLIGHT_MS);
    const left = 1 - share((age - FIREBALL_FLIGHT_MS) / FIREBALL_BURST_MS);
    return {
      x: effect.from.x + (effect.to.x - effect.from.x) * flown,
      z: effect.from.z + (effect.to.z - effect.from.z) * flown,
      reach: (flown < 1 ? 3.8 : 5.4) * big,
      tint: "ember",
      glow: flown < 1 ? 1 : left * (2 - left),
    };
  }
  if (effect.kind === "shot" && (effect.heavy || effect.gold)) return age < 0 || age > 340 ? null : { ...effect.to, reach: 2.6, tint: "holy", glow: 0.8 * (1 - age / 340) };
  if (effect.kind === "shot" && effect.cast) return age < 0 || age > 300 ? null : { ...effect.to, reach: 2.2, tint: effect.shot === "claw" ? "arcane" : "holy", glow: 0.55 * (1 - age / 300) };
  if (effect.kind === "trail" && effect.cast) return age < 0 || age > 480 ? null : { ...effect.to, reach: 2.8, tint: effect.skill === "rush" ? "ember" : effect.skill === "rollshot" ? "holy" : "arcane", glow: 0.75 * (1 - age / 480) };
  if (effect.kind === "call") return age < 0 || age > 600 ? null : { x: effect.x, z: effect.z, reach: 3, tint: isHawkSkill(effect.skill) ? "holy" : "ember", glow: 0.8 * (1 - age / 600) };
  if (effect.kind === "flare") return age < 0 || age > 500 ? null : { x: effect.x, z: effect.z, reach: 1.9, tint: "ember", glow: 0.7 * (1 - age / 500) };
  if (effect.kind === "stomp") return age < 0 || age > 420 ? null : { x: effect.x, z: effect.z, reach: effect.radius + 1.4, tint: "frost", glow: 0.8 * (1 - age / 420) };
  if (effect.kind === "levelup") {
    const who = [view.me, ...view.others].find((fighter) => fighter.id === effect.fighter);
    return !who || age < 0 || age > 1200 ? null : { x: who.x, z: who.z, reach: 4, tint: "holy", glow: 1 - age / 1200 };
  }
  return null;
};

const fighterLight = (fighter: SeenFighter, now: number): MoodLight | null => {
  if (fighter.dead) return null;
  const at = { x: fighter.x, z: fighter.z };
  if (fighter.ultimate && now < fighter.ultimate.until && fighter.ultimate.skill !== "shadowveil") return { ...at, reach: 3.6, tint: fighter.ultimate.skill === "arcanebeam" ? "arcane" : "ember", glow: 0.85 };
  if (fighter.charging !== null && fighter.charging !== undefined && now >= fighter.charging) return { ...at, reach: 2.4, tint: "holy", glow: 0.6 * share((now - fighter.charging) / 500) };
  if (fighter.shieldUntil !== undefined && now < fighter.shieldUntil) return { ...at, reach: 2.2, tint: "frost", glow: 0.5 };
  return null;
};

/**
 * Every light on the map now, brightest first. `calm` (the battery saver, reduced motion, a phone falling well behind)
 * keeps only the ones that stand still: the gates, the lamps and the boss's crown, without its slow pulse.
 */
export const moodLights = (map: PlainsMap, view: FieldView, calm: boolean, lampTrees: Partial<Record<TreeKind, { reach: number; glow: number }>> = {}): MoodLight[] => {
  const gates = PLAINS[map].portals.map((gate): MoodLight => ({ x: gate.x, z: gate.z, reach: GATE.reach, tint: "ember", glow: GATE.glow, painted: true }));
  const lamps = PLAINS[map].trees.flatMap((tree): MoodLight[] => {
    const lamp = lampTrees[tree.kind];
    return lamp ? [{ x: tree.x, z: tree.z, ...lamp, tint: "ember", painted: true }] : [];
  });
  const crowns = view.monsters.flatMap((monster): MoodLight[] => {
    const crown = CROWNS[monster.kind];
    if (!crown) return [];
    const busy = monster.move?.kind === "breath" || monster.stompAt !== undefined && monster.stompAt !== null;
    return [{ x: monster.x, z: monster.z, crownOf: monster.id, reach: crown.reach, tint: crown.tint, glow: busy ? crown.busy : crown.glow + (calm ? 0 : 0.06 * Math.sin(view.now / 620)) }];
  });
  const moving = calm ? [] : [...view.effects.map((effect) => effectLight(effect, view)), ...[view.me, ...view.others].map((fighter) => fighterLight(fighter, view.now))];
  return [...gates, ...lamps, ...crowns, ...moving.filter((light): light is MoodLight => light !== null)].filter((light) => light.glow > 0.02).sort((a, b) => b.glow - a.glow);
};

/** The light each pool of `POOL_TINTS` shows, the brightest of its colour first. A gate's is in the ground's picture already. */
export const poolsOf = (lights: readonly MoodLight[]): (MoodLight | undefined)[] =>
  POOL_TINTS.map((tint, n) => lights.filter((light) => light.tint === tint && !light.painted)[POOL_TINTS.slice(0, n).filter((before) => before === tint).length]);

/** How a light falls on someone: from which side of the screen (-1 left), its colour, and how brightly in steps of a tenth. */
export type Lit = { side: -1 | 1; tint: MoodTint; glow: number };

/** The light that falls most on someone standing at `at`, or null with none near. Someone on top of a light is lit from the left, where the sun is. */
export const litBy = (lights: readonly MoodLight[], at: Spot): Lit | null => {
  let best: Lit | null = null;
  for (const light of lights) {
    const near = share(1 - Math.hypot(at.x - light.x, at.z - light.z) / (light.reach * 1.15));
    const glow = Math.round(10 * light.glow * Math.min(1, near * 1.7)) / 10;
    if (glow > (best?.glow ?? 0.1)) best = { side: light.x > at.x + 0.05 ? 1 : -1, tint: light.tint, glow };
  }
  return best;
};

/** The lights that fall on a monster: all of them but its own crown. */
export const lightsOn = (lights: readonly MoodLight[], monster: { id: number }) => lights.filter((light) => light.crownOf !== monster.id);

/** Which side of its picture something on that side of the screen is: a monster looking right is drawn mirrored. */
export const pictureSide = (side: -1 | 1, mirrored: boolean) => ((side === -1) === mirrored ? "right" : "left");

/** How much haze lies over something standing at `z`, on a map from `minZ` to `maxZ`: `most` at the back, none in the front half. */
export const hazeAt = (z: number, { minZ, maxZ }: { minZ: number; maxZ: number }, most: number) => most * share(1 - (z - minZ) / (0.55 * (maxZ - minZ)));

/** What a phone falling behind does without, in turn: nothing, the near layer of the air, then the spells' light too. Where nothing drifts, the spells' light goes first. */
export type Cut = 0 | 1 | 2;
/** How a phone's UI thread is keeping up. `behind` and `well`: for how long, in ms; `wait`: how long it must do well before anything comes back. */
export type Pace = { mean: number; behind: number; well: number; wait: number; cut: Cut; back: boolean };
export const PACE_AT_START: Pace = { mean: 16.7, behind: 0, well: 0, wait: 15_000, cut: 0, back: false };

/** How many things a map has to take away: with nothing drifting there, only the spells' light. */
export const mostCut = (air: string | null): Cut => (air === null ? 1 : 2);
/** What is left on a map after a cut. */
export const leftAfter = (cut: Cut, air: string | null) => ({ nearAir: air !== null && cut < 1, spells: cut < mostCut(air) });

const BEHIND_GAP_MS = 24;
const BEHIND_FOR_MS = 1500;
const WELL_GAP_MS = 19;
const LONGEST_WAIT_MS = 120_000;

/**
 * The pace after a frame `gap` ms after the last. Averaging under about 42 a second for a second and a half takes one
 * more thing away; over about 52 for `wait` gives one back. Each time one that came back has to go again the wait
 * doubles, so nothing comes and goes. A long gap (the app was put away) isn't counted. On the UI thread, where the
 * light's cost is: JavaScript can be on time while it isn't. `most`: how many things there are to take away.
 */
export const paceAfter = (pace: Pace, gap: number, most: Cut = 2): Pace => {
  "worklet";
  // Come from a map that had more to take away.
  if (pace.cut > most) return { ...pace, cut: most };
  if (gap <= 0 || gap > 250) return pace;
  const mean = pace.mean + (gap - pace.mean) / 20;
  const behind = mean > BEHIND_GAP_MS ? pace.behind + gap : 0;
  const well = mean < WELL_GAP_MS ? pace.well + gap : 0;
  if (behind > BEHIND_FOR_MS && pace.cut < most) return { mean, behind: 0, well: 0, wait: pace.back ? Math.min(LONGEST_WAIT_MS, pace.wait * 2) : pace.wait, cut: (pace.cut + 1) as Cut, back: false };
  if (well > pace.wait && pace.cut > 0) return { mean, behind: 0, well: 0, wait: pace.wait, cut: (pace.cut - 1) as Cut, back: true };
  return { ...pace, mean, behind, well };
};

/** The light on someone's edge: always at one strength, on one side or the other. */
export type LitEdge = Pick<Lit, "side" | "tint">;

/** How bright a light must be to come on along an edge, how dim it goes before it leaves, and how long an edge keeps one light before another may take its place. */
const EDGE = { from: 0.35, until: 0.2, holdMs: 400 };

/** The light to show on one edge as what falls on it changes. It holds, so an edge between two spells doesn't flicker from one to the other, and the crowd isn't drawn again for it. */
export const steadyEdge = () => {
  let shown: LitEdge | null = null;
  let since = 0;
  return (falling: Lit | null, now: number): LitEdge | null => {
    const same = falling !== null && shown !== null && falling.side === shown.side && falling.tint === shown.tint;
    if (same && falling.glow > EDGE.until) return shown;
    if (shown && now >= since && now - since < EDGE.holdMs) return shown;
    const next = falling && falling.glow > EDGE.from ? { side: falling.side, tint: falling.tint } : null;
    if (next || shown) since = now;
    shown = next;
    return shown;
  };
};

/** What the switch's lighting is doing on this phone just now, so whoever compares knows which they are looking at. */
export const lightNow = ({ asked, cut, everCut, air }: { asked: boolean; cut: Cut; everCut: boolean; /** What drifts there: "snow". */ air: string | null }, on: boolean) => {
  if (!on) return "Off. The map looks as it does in today's app.";
  const unlit = "spells don't light the ground";
  const clear = air === null ? null : `there is no ${air} in front of the fight`;
  const both = clear === null ? unlit : `${unlit} and ${clear}`;
  // First: while it is on nothing is timed, so what the phone went without before doesn't come back by itself.
  if (asked) return `Reduced: battery saver or reduced motion is on, so ${both}.`;
  if (cut === 1) return `Reduced: this phone fell behind, so ${clear ?? unlit}. It comes back by itself.`;
  if (cut === 2) return `Reduced: this phone fell well behind, so ${both}. Both come back by themselves.`;
  return everCut ? "Full lighting. It was reduced for a while on this visit, when the phone fell behind." : "Full lighting. It hasn't been reduced on this visit.";
};
