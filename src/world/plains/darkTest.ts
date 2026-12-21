import type { ImageSourcePropType } from "react-native";
import { WALK_SPEED } from "../../../shared/world";
import type { MonsterKind, PlainsMap } from "../../../shared/plains";
import type { SeenFighter, SeenMonster } from "../../../shared/plainsRoom";
import type { DarkField, Lamp } from "./caveLight";
import { STAND_IN_LOOK } from "./moveTimeline";
import type { FieldView } from "./usePlainsRoom";

/**
 * A dark map that exists only for tests and checks (docs/plains/plans/caverns.md, build plan, 1): no room, no gates of
 * its own, not in `PLAINS`. Its people and monsters are played from these scripts, so a screenshot or a speed reading
 * is the same every time. `src/app/e2e-plains-dark.tsx` shows it.
 */
const DARK_SCENES = ["alone", "friends", "crystal", "settings", "six"] as const;
type DarkScene = (typeof DARK_SCENES)[number];
export const darkSceneOf = (asked: string | undefined): DarkScene => DARK_SCENES.find((scene) => scene === asked) ?? "alone";

/** The map whose edges, gate and signpost the test map borrows; every scene stands well away from both. */
export const DARK_TEST_MAP: PlainsMap = "ruins3";

const CRYSTAL_REACH = 4.5;
const crystal = (id: string, x: number, z: number): Lamp => ({ id, kind: "crystal", x, z, reach: CRYSTAL_REACH });
const LAMPS: readonly Lamp[] = [crystal("a", 6.4, -1.6), crystal("b", -3.6, -3.4), crystal("c", 1.2, 5.6), crystal("d", 8.6, 5.4), crystal("e", 1.4, -5.6)];
const TREES: DarkField["trees"] = [[0.4, -2.6], [4.2, 4.6], [4.6, -4.8], [8.8, 1.6]].map(([x, z], n) => ({ id: `dark-${n}`, kind: "stalagmite", x, z }));

const LIT: Record<DarkScene, readonly string[]> = { alone: [], friends: [], crystal: ["a"], settings: ["a"], six: LAMPS.map((lamp) => lamp.id) };
/** On for as long as the scene is open. */
const ALWAYS = Number.POSITIVE_INFINITY;

/** `lampsOut`: the scene with every crystal unlit, to measure the lights against the same people in the same places. */
export const darkTestField = (scene: DarkScene, picture: ImageSourcePropType, lampsOut = false): DarkField => {
  const until = LAMPS.map((lamp) => (!lampsOut && LIT[scene].includes(lamp.id) ? ALWAYS : 0));
  return { map: DARK_TEST_MAP, picture, lamps: LAMPS, litUntil: () => until, trees: TREES };
};

const FACING = Math.PI / 2;
const fighter = (id: string, name: string, x: number, z: number): SeenFighter => ({ id, name, x, z, heading: FACING, walking: false, level: 50, exp: 0, hp: 540, swingAt: null, guardUntil: 0, lockedOn: null, portalSince: null, dead: false, look: STAND_IN_LOOK });
const monster = (id: number, kind: MonsterKind, x: number, z: number): SeenMonster => ({ id, kind, x, z, heading: -FACING, moving: false, hp: 1_000_000, hitAt: 0, bornAt: -1_000_000 });

const ME: Record<DarkScene, { x: number; z: number }> = { alone: { x: 1.6, z: 1.2 }, friends: { x: 1.2, z: 1.2 }, crystal: { x: 2.4, z: 0.6 }, settings: { x: 2.4, z: 0.6 }, six: { x: 1.6, z: 0.4 } };
const FRIEND_AT = { x: 5.2, z: 1.6 };
const HERD: readonly SeenMonster[] = [monster(1, "mummy", 3.4, 2.4), monster(2, "skeleton", 5.6, 0.8), monster(3, "mummy", -2.6, 2.8), monster(4, "skeleton", 3.8, -2.8), monster(5, "stone-golem", -2.4, -0.4)];

const WIND_UP_MS = 1200;
const HELD_AT = 0.6;
/** A stone golem winding up in the dark: its red mark, held part way so every screenshot has it. */
const windingUp = (m: SeenMonster, now: number): SeenMonster => ({ ...m, stompAt: now - WIND_UP_MS * HELD_AT });

const LAP = { x: 4.2, z: 2.4 };
/** Round an oval at a walking pace, so every light crossed on the way is crossed again each lap. */
const lapAt = (centre: { x: number; z: number }, now: number) => {
  const turn = (now / 1000) * (WALK_SPEED / ((LAP.x + LAP.z) / 2));
  return { x: centre.x + LAP.x * Math.sin(turn), z: centre.z + LAP.z * Math.cos(turn), heading: Math.atan2(LAP.x * Math.cos(turn), -LAP.z * Math.sin(turn)) };
};

export const darkTestView = (scene: DarkScene, now: number, walking: boolean): FieldView => {
  const me = { ...fighter("me", "You", ME[scene].x, ME[scene].z), ...(walking ? { ...lapAt(ME[scene], now), walking: true } : null) };
  return {
    now,
    shownAt: now,
    stalled: false,
    dim: 0,
    me,
    others: scene === "friends" ? [fighter("friend", "Sam", FRIEND_AT.x, FRIEND_AT.z)] : [],
    fightersNow: [],
    monsters: HERD.map((m) => (m.id === 5 ? windingUp(m, now) : m)),
    effects: [],
    bag: 0,
    unsavedExp: 0,
    potions: {},
    drinkReady: true,
    skills: { learned: [], jobLearned: [], readyAt: {}, rejoins: 0, charging: null, charged: null, aim: null, aimLocked: false, line: null },
  };
};
