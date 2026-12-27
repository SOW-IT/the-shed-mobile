import type { ImageSourcePropType } from "react-native";
import { CAVE_REACH, caveOf, DIMMED_SHARE, MONSTERS, ownLightShare, PLAINS, PUDDLE_MS, type PlainsMap, type treesOf } from "../../../shared/plains";
import type { WorldSettingValue } from "../settings";
import type { MoodLight } from "./moodLight";
import type { FieldView } from "./usePlainsRoom";

type Spot = { x: number; z: number };

/** Something that stands still and lights the ground round it while it is lit: a crystal, or the daylight at a cave's mouth. */
export type Lamp = Spot & { id: string; kind: "crystal" | "daylight"; reach: number };

/** A map that is dark. `litUntil`: until when each of `lamps` is lit, in their order, on the view's clock. */
export type DarkField = {
  map: PlainsMap;
  picture: ImageSourcePropType;
  lamps: readonly Lamp[];
  litUntil: (view: FieldView) => readonly number[];
  trees: ReturnType<typeof treesOf>;
};

type CaveLight = WorldSettingValue<"plainsCaveLight">;

/** What the "Cave light" setting changes. `ground`: unlit ground's share of its own brightness. `cast`: how solid something in the dark is drawn. */
export const CAVE_LIGHT: Record<CaveLight, { ground: number; cast: number; reach: number }> = {
  normal: { ground: 0.3, cast: 0.25, reach: 3.5 },
  bright: { ground: 0.6, cast: 0.7, reach: 5.25 },
};

const FULL_TO = 0.55;

/** How bright a light is `share` of the way out to its edge. The soft edge in `light-edge.png` is drawn from this. */
export const litShare = (share: number) => {
  const t = Math.min(1, Math.max(0, (share - FULL_TO) / (1 - FULL_TO)));
  return 1 - t * t * (3 - 2 * t);
};

const FLICKER_MS = 3000;
const FLICKER_STEP_MS = 160;
const FLICKER = [0.95, 0.6, 0.85, 0.45, 0.75, 0.55] as const;
const GOING_OUT = 0.6;

/** How bright a lamp burns now, 0 to 1. It flickers for its last 3 seconds; with the battery saver it is dimmer for them, and steady. */
export const lampGlow = (until: number, now: number, calm: boolean) => {
  const left = until - now;
  if (left <= 0) return 0;
  if (left > FLICKER_MS) return 1;
  return calm ? GOING_OUT : FLICKER[Math.floor(left / FLICKER_STEP_MS) % FLICKER.length];
};

export type Light = Spot & { reach: number; glow: number };

/** How lit a spot is, 0 to 1: as lit as the brightest light there makes it, which is how the ground is drawn. */
export const lightAt = (lights: readonly Light[], at: Spot) =>
  lights.reduce((most, light) => Math.max(most, light.glow * litShare(Math.hypot(at.x - light.x, at.z - light.z) / light.reach)), 0);

/** A beaten glow-worm's puddle: how brightly it glows now, going out as a crystal does. */
export const puddleGlow = (puddle: { at: number }, now: number, calm: boolean) => lampGlow(puddle.at + PUDDLE_MS, now, calm);

/**
 * Every light on a dark map now: its lamps, each fighter's own (`reach`, the setting's, scaled by `ownLightShare`: wider
 * in a Crystal helmet, halved by the Crystal Spider's lights out), the puddles beaten glow-worms leave, and the cave
 * wisps, which are lights themselves.
 */
export const lightsOf = (field: DarkField, view: FieldView, reach: number, calm: boolean, spells: readonly Light[] = []): Light[] => {
  const until = field.litUntil(view);
  return [
    ...field.lamps.map((lamp, n) => ({ x: lamp.x, z: lamp.z, reach: lamp.reach, glow: lampGlow(until[n] ?? 0, view.now, calm) })),
    ...[view.me, ...view.others].map((fighter) => ({ x: fighter.x, z: fighter.z, reach: reach * ownLightShare(fighter, view.now), glow: 1 })),
    ...view.monsters.flatMap((monster) => {
      const light = MONSTERS[monster.kind].light;
      return light === undefined ? [] : [{ x: monster.x, z: monster.z, reach: light, glow: 1 }];
    }),
    ...spells,
    ...view.effects.flatMap((effect) => (effect.kind === "puddle" ? [{ x: effect.x, z: effect.z, reach: CAVE_REACH.puddle, glow: puddleGlow(effect, view.now, calm) }] : [])),
  ].filter((light) => light.glow > 0);
};

export const SPELL_LIGHTS = 6;
export const spellLightsOf = (lights: readonly MoodLight[], { me, now }: Pick<FieldView, "me" | "now">): Light[] => {
  const share = me.dimmedUntil !== undefined && now < me.dimmedUntil ? DIMMED_SHARE : 1;
  return lights.filter((light) => !light.painted).slice(0, SPELL_LIGHTS).map(({ x, z, reach, glow }) => ({ x, z, reach: reach * share, glow: Math.min(1, glow) }));
};

const ALWAYS = Number.POSITIVE_INFINITY;

/**
 * A map of The Caverns as the room has it (`PLAINS[map].cave`): its crystals, lit while the room says, and the daylight
 * at its mouth, always lit. Null on a map that isn't dark.
 */
export const caveFieldOf = (map: PlainsMap, picture: ImageSourcePropType): DarkField | null => {
  const cave = caveOf(map);
  if (!cave) return null;
  const lamps: Lamp[] = [
    ...cave.crystals.map((crystal): Lamp => ({ id: crystal.id, kind: "crystal", x: crystal.x, z: crystal.z, reach: CAVE_REACH.crystal })),
    ...(cave.daylight ? [{ id: `${map}-daylight`, kind: "daylight" as const, x: cave.daylight.x, z: cave.daylight.z, reach: cave.daylight.reach }] : []),
  ];
  return { map, picture, lamps, litUntil: (view) => lamps.map((lamp) => (lamp.kind === "daylight" ? ALWAYS : (view.lit?.[lamp.id] ?? 0))), trees: PLAINS[map].trees };
};

const SEEN_FROM = 0.35;
const NAMED_FROM = 0.3;
const NAMED_BY = 0.6;
const STEPS = 20;
const stepped = (value: number) => Math.round(value * STEPS) / STEPS;

/** How solid something is drawn in this much light. With the battery saver it is either seen or not, with no fade between. */
export const castOpacity = (light: number, dark: number, calm: boolean) => (calm ? (light >= SEEN_FROM ? 1 : dark) : stepped(dark + (1 - dark) * light));

/** How solid a monster's level and HP bar are drawn: they show only in light. */
export const nameOpacity = (light: number, calm: boolean) => (calm ? (light >= SEEN_FROM ? 1 : 0) : stepped(Math.min(1, Math.max(0, (light - NAMED_FROM) / (NAMED_BY - NAMED_FROM)))));
