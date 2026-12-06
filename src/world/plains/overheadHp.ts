import { maxHp } from "../../../shared/plains";
import type { SeenFighter } from "../../../shared/plainsRoom";

export const hpShare = (hp: number, top: number) => (top > 0 ? Math.max(0, Math.min(1, hp / top)) : 0);

export const fighterHpShare = (fighter: Pick<SeenFighter, "hp" | "level" | "job" | "dead">) => (fighter.dead ? null : hpShare(fighter.hp, maxHp(fighter.level, fighter.job)));
