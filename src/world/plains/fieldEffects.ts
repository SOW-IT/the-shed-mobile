import { type FieldEvent, SPOIL_NAMES } from "../../../shared/plains";
import { GEAR } from "../../../shared/plainsGear";
import type { Effect } from "./usePlainsRoom";

/**
 * What the room's events show. Damage numbers, HP and deaths come only from
 * here: the phone plays a hit's knockback and flash at once, but never guesses
 * its damage (Daniel, 4 Dec: "only show the number and health reduction when
 * the server calculates the dmg, but show the knockback on the client first").
 */
export type ShownTimeline = { stamp: number; behind: number };

export const effectsOf = (events: readonly FieldEvent[], me: string, where: (id: string) => { x: number; z: number } | null, id: () => number, at: number, shown: ShownTimeline = { stamp: at, behind: 0 }): Effect[] => {
  const stompShownAt = shown.stamp + shown.behind;
  const hurtAt = events.some((event) => event.kind === "stomp") ? stompShownAt : at;
  return events.flatMap((event): Effect[] => {
    if (event.kind === "kill") {
      const corpse: Effect[] = [{ id: id(), kind: "corpse", monster: event.monsterKind, x: event.x, z: event.z, at, of: event.monster, ...(event.to ? { to: event.to, wait: event.wait ?? 0 } : {}) }];
      const mine = event.exp[me] ?? 0;
      return mine > 0 ? [...corpse, { id: id(), kind: "exp", amount: mine, x: event.x, z: event.z, at }] : corpse;
    }
    if (event.kind === "hit") return [{ id: id(), kind: "damage", x: event.x, z: event.z, text: `${event.damage}`, at, mine: false }];
    if (event.kind === "hurt") {
      const spot = where(event.fighter);
      return spot ? [{ id: id(), kind: "damage", x: spot.x, z: spot.z, text: `${event.damage}`, at: hurtAt, mine: event.fighter === me }] : [];
    }
    if (event.kind === "spoil" && event.to === me) {
      return [
        { id: id(), kind: "spoil", item: event.item, x: event.x, z: event.z, at },
        { id: id(), kind: "label", text: `+1 ${SPOIL_NAMES[event.item]}`, at, tone: "plain" },
      ];
    }
    if (event.kind === "gear" && Object.hasOwn(GEAR, event.item)) return [{ id: id(), kind: "drop", item: event.item, to: event.to, x: event.x, z: event.z, at }];
    if (event.kind === "drink" && event.healed > 0) return [{ id: id(), kind: "heal", fighter: event.fighter, amount: event.healed, at }];
    if (event.kind === "level") return [{ id: id(), kind: "levelup", fighter: event.fighter, level: event.level, at }];
    if (event.kind === "cast" && event.fighter !== me && event.to && event.skill !== "heavy") return [{ id: id(), kind: "trail", skill: event.skill, from: { x: event.x, z: event.z }, to: event.to, at: event.at }];
    if (event.kind === "boss") return [{ id: id(), kind: "banner", text: event.message, at }];
    if (event.kind === "stomp") return [{ id: id(), kind: "stomp", x: event.x, z: event.z, radius: event.radius, at: stompShownAt }];
    return [];
  });
};
