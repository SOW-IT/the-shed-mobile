import { plainKind, type MonsterKind } from "../../../shared/plains";

export const HURT_MS = 200;
export const EDGE_RISE_MS = 70;
export const EDGE_FADE_MS = 650;

const PAINED_WHERE_THEY_STAND: ReadonlySet<MonsterKind> = new Set<MonsterKind>([
  "green-snail", "blue-snail", "red-snail", "giant-snail", "stump", "sprout", "ladybug", "hedgehog",
  "mushroom", "horned-mushroom", "slime", "blue-slime", "monkey", "giant-monkey", "tree-frog",
  "crab", "cloud-lamb", "sky-jelly",
]);

export const showsPain = (kind: MonsterKind) => PAINED_WHERE_THEY_STAND.has(plainKind(kind));

type Loss = { kind: string; at?: number; mine?: boolean; poison?: true; blocked?: true };

export type Hurt = { at: number; gentle: boolean };

export const latestHurt = (effects: readonly Loss[], now: number): Hurt | null => {
  let latest: Hurt | null = null;
  for (const { kind, at, mine, poison, blocked } of effects) {
    if (kind !== "damage" || mine !== true || blocked || at === undefined || at > now || now - at > EDGE_RISE_MS + EDGE_FADE_MS) continue;
    const gentle = poison === true;
    if (latest === null || at > latest.at || (at === latest.at && !gentle)) latest = { at, gentle };
  }
  return latest;
};

export const sameHurt = (a: Hurt | null, b: Hurt | null) => a?.at === b?.at && a?.gentle === b?.gentle;
