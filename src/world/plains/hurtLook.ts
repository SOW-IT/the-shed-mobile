import { plainKind, type MonsterKind } from "../../../shared/plains";

export const HURT_MS = 200;

const PAINED_WHERE_THEY_STAND: ReadonlySet<MonsterKind> = new Set<MonsterKind>([
  "green-snail", "blue-snail", "red-snail", "giant-snail", "stump", "sprout", "ladybug", "hedgehog",
  "mushroom", "horned-mushroom", "slime", "blue-slime", "monkey", "giant-monkey", "tree-frog",
  "crab", "cloud-lamb", "sky-jelly", "cellar-kettle", "quarry-lantern", "quarry-lantern-blue", "temple-idol", "temple-idol-angry",
]);

export const showsPain = (kind: MonsterKind) => PAINED_WHERE_THEY_STAND.has(plainKind(kind));

type Loss = { kind: string; at?: number; mine?: boolean; poison?: true };

export type Hurt = { at: number; gentle: boolean };

export const latestHurt = (effects: readonly Loss[], now: number): Hurt | null => {
  let latest: Hurt | null = null;
  for (const { kind, at, mine, poison } of effects) {
    if (kind !== "damage" || mine !== true || at === undefined || at > now) continue;
    if (latest === null || at > latest.at) latest = { at, gentle: poison === true };
  }
  return latest;
};

export const sameHurt = (a: Hurt | null, b: Hurt | null) => a?.at === b?.at && a?.gentle === b?.gentle;
