import { type FieldEvent, MONSTERS, PUDDLE_MS, SPOIL_NAMES } from "../../../shared/plains";
import { DUNGEON_COPY, roomBanner } from "../../../shared/plainsDungeonCopy";
import { GEAR, type GearId } from "../../../shared/plainsGear";
import { isPotionId } from "../../../shared/plainsPotions";
import { isDodgeSkill, isLeapSkill, isLungeStab, isWarCry, isPierceSkill, isRollSkill, isRushSkill, isStarSkill, isTeleportSkill, JOB_SKILL_TABLE, type CastSkill, type Job, type LeapSkill } from "../../../shared/plainsJobs";
import { GALE } from "../../../shared/plainsUltimates";
import { ARROW_FLIGHT_MS, FIREBALL_FLIGHT_MS, grandAfterMs } from "./grand";
import { AFTER_MS } from "./grandPaint";
import { isCalled } from "./grandSkills";
import type { ShotTime } from "./shotTiming";
import type { Effect, TrailSkill, ZoneSkill } from "./usePlainsRoom";
import { damageNumber } from "./damageNumber";

export { ARROW_FLIGHT_MS, FIREBALL_FLIGHT_MS };

const TRAILS: readonly CastSkill[] = ["dash", "pierce", "blink", "dodge", "rollshot", "twinstab", "rush"] satisfies TrailSkill[];
const ZONES: readonly CastSkill[] = ["arcaneorb", "orbexplosion", "chainreaction", "meteororb", "meteorshower", "groupheal", "arrowrain", "arrowstorm", "fallingstar", "fanofknives", "bladestorm", "daggervolley", "smokebomb", "cleave", "crushingblow", "whirlwind", "warcry", "warp", "novastep", "sanctuary", "guardianlight", "singularity", "shockstep", "hallowedground", "lifeward", "stormwall", "starfall", "cyclone", "barbedvolley", "smokescreen", "staggerblow", "rallyingcry", "leap", "earthquake", "aftershock", "guardianleap", "laststand"] satisfies ZoneSkill[];
/** Zones that last as long as the room says and are timed by its clock, so what they show keeps step with what lands. */
const TIMED_ZONES: readonly CastSkill[] = ["arcaneorb", "orbexplosion", "chainreaction", "meteororb", "meteorshower", "arrowrain", "arrowstorm", "fallingstar", "stormwall", "starfall", "bladestorm", "cyclone", "daggervolley", "barbedvolley", "smokebomb", "smokescreen", "cleave", "crushingblow", "staggerblow", "whirlwind", "warp", "sanctuary", "singularity", "hallowedground", "leap", "earthquake", "aftershock", "guardianleap", "laststand"];
/** Zones drawn round their caster as they move: the room centres each of Blade Storm's (and Cyclone's) hits on the Rogue where they are then. */
export const MOVING_ZONES: readonly CastSkill[] = ["bladestorm", "cyclone"];
/** How wide the burst is drawn where Sky Hunter's hawk dives on its monster. */
const DIVE_BURST = 0.7;
/** How long a Falling Star's strike shows after the arrow lands. */
export const STAR_BURST_MS = 450;
/** Zones that fade out after the room's time for them is up, rather than within it. */
const FADING_ZONES: readonly CastSkill[] = ["arcaneorb", "orbexplosion", "chainreaction", "arrowrain", "arrowstorm", "stormwall", "smokebomb", "smokescreen", "warp", "sanctuary", "singularity", "hallowedground"];
/** How long Nova Step's burst shows where the Mage lands. */
export const NOVA_MS = 450;
/** How long War Cry's shout shows round the Warrior: its guard lasts far longer, and is drawn on each fighter it covers. */
export const WAR_CRY_MS = 900;
const isTrail = (skill: CastSkill): skill is TrailSkill => TRAILS.includes(skill);
/** The trail a cast leaves: Blink's for its upgrades and Backstab, Roll Shot's, Dodge's and Twin Stab's for theirs. */
export const trailOf = (skill: CastSkill): TrailSkill | null =>
  isTeleportSkill(skill) ? "blink" : isRollSkill(skill) ? "rollshot" : isDodgeSkill(skill) ? "dodge" : isLungeStab(skill) ? "twinstab" : isRushSkill(skill) ? "rush" : isTrail(skill) ? skill : null;
const isZone = (skill: CastSkill): skill is ZoneSkill => ZONES.includes(skill);
/** Zones drawn on the ground, under everyone standing on them. */
const GROUND_ZONES: readonly CastSkill[] = ["cleave", "warp", "novastep", "sanctuary", "guardianlight", "singularity", "shockstep", "hallowedground", "lifeward", "leap", "earthquake", "aftershock", "guardianleap", "laststand", "meteorshower", "starfall", "meteororb", "fallingstar"];
export const isGroundZone = (skill: ZoneSkill) => GROUND_ZONES.includes(skill);
export const ZONE_MS = 600;
export const ZONE_FADE_MS = 300;

const droppedNotice = (item: GearId) => `Dropped: ${GEAR[item].name}`;

/** How long a zone is drawn: a Falling Star's `lasts` is the time until it lands (a Starfall's, until its last lands), and its strike shows after that. */
/** How long a Leap's landing ring spreads and fades, after the time in the air. */
export const LEAP_SHOCK_MS = 400;
/** A Leap's zone: the time in the air, its landing ring, and Aftershock's second after it. */
const leapLasts = (skill: LeapSkill, lasts: number) => lasts + (skill === "aftershock" ? JOB_SKILL_TABLE.aftershock.ringMs : 0) + LEAP_SHOCK_MS;
export const zoneLasts = (skill: ZoneSkill, lasts: number) => (isStarSkill(skill) ? lasts + STAR_BURST_MS : isLeapSkill(skill) ? leapLasts(skill, lasts) : FADING_ZONES.includes(skill) ? lasts + ZONE_FADE_MS : lasts);

const GALE_KEEP_MS = GALE.gatherMs + 2000;

export const keptFor = (effect: Effect, otherwise: number) =>
  effect.kind === "call" ? Math.max(otherwise, AFTER_MS) : effect.kind === "zone" ? Math.max(otherwise, zoneLasts(effect.skill, effect.lasts), effect.lasts + grandAfterMs(effect.skill)) : effect.kind === "gale" ? Math.max(otherwise, GALE_KEEP_MS) : effect.kind === "puddle" ? Math.max(otherwise, PUDDLE_MS) : effect.kind === "shot" && effect.cast === "pyroblast" ? Math.max(otherwise, FIREBALL_FLIGHT_MS + AFTER_MS) : otherwise;

/** How long its burst shows after that. */
export const FIREBALL_BURST_MS = 420;

/** The Archer's skills whose hits arrive as arrows from the bow. */
const ARROW_SKILLS: readonly CastSkill[] = ["doubleshot", "tripleshot", "piercingarrow", "rollshot", "pinningshot", "scattershot", "deadeye", "ballistabolt", "nailingshot", "suppressingfire"];

export const shotOf = (skill: CastSkill | undefined, job: Job | undefined): "claw" | "arrow" | "fireball" | null => {
  if (skill === "fireball" || skill === "pyroblast") return "fireball";
  if (skill === "twinclaw" || skill === "tripleclaw" || skill === "clawbarrage" || (skill === undefined && job === "mage")) return "claw";
  if (skill !== undefined && ARROW_SKILLS.includes(skill)) return "arrow";
  if (skill === undefined && job === "archer") return "arrow";
  return null;
};

/** How long a hit's shot is in the air before it lands: an arrow or a Fireball. A claw strikes where it is. */
export const flightMs = (event: Extract<FieldEvent, { kind: "hit" }>, job: Job | undefined) => {
  const shot = event.from === undefined ? null : shotOf(event.skill, job);
  return shot === "arrow" ? ARROW_FLIGHT_MS : shot === "fireball" ? FIREBALL_FLIGHT_MS : 0;
};

/**
 * What the room's events show. Damage numbers, HP and deaths come only from
 * here: the phone plays a hit's knockback and flash at once, but never guesses
 * its damage (Daniel, 4 Dec: "only show the number and health reduction when
 * the server calculates the dmg, but show the knockback on the client first").
 */
type ShownTimeline = { stamp: number; behind: number };

const templeBanner = ({ what, dungeon = "temple", ...event }: Extract<FieldEvent, { kind: "temple" }>): string | null => {
  const copy = DUNGEON_COPY[dungeon];
  switch (what) {
    case "chamber":
      return roomBanner("n" in event ? (event.n ?? 1) : 1, dungeon);
    case "cleared":
      return copy.roomCleared;
    case "boss":
    case "wakes":
    case "angry":
    case "shuts":
    case "opens":
      return copy[what] ?? null;
    default:
      return null;
  }
};

export const effectsOf = (
  events: readonly FieldEvent[],
  me: string,
  where: (id: string) => { x: number; z: number; job?: Job } | null,
  id: () => number,
  at: number,
  shown: ShownTimeline = { stamp: at, behind: 0 },
  timed: (event: FieldEvent) => ShotTime | undefined = () => undefined,
): Effect[] => {
  const stompShownAt = shown.stamp + shown.behind;
  const shotAt = (event: FieldEvent, by: string) => {
    const time = timed(event);
    const rolled = (event.kind === "hit" || event.kind === "shot") && event.skill !== undefined && isRollSkill(event.skill);
    const heavy = (event.kind === "shot" && isPierceSkill(event.skill)) || (event.kind === "hit" && event.skill === "pyroblast");
    // Deadeye's sure crit, its third arrow, alone: a lucky crit on the first two flies as any arrow (Fable on #1017).
    const gold = event.kind === "hit" && event.sure === true;
    const skill = event.kind === "hit" || event.kind === "shot" ? event.skill : undefined;
    return { by, at: at + (time?.wait ?? 0), ...(skill ? { cast: skill } : {}), ...(time && time.nth > 0 ? { nth: time.nth } : {}), ...(rolled ? { rolled: true as const } : {}), ...(heavy ? { heavy: true as const } : {}), ...(gold ? { gold: true as const } : {}) };
  };
  // A stomp's or a special move's hurt shows when the landing is shown, not when the batch arrives.
  const hurtAt = events.some((event) => event.kind === "stomp" || event.kind === "landed") ? stompShownAt : at;
  return events.flatMap((event): Effect[] => {
    if (event.kind === "kill") {
      const puddle: Effect[] = MONSTERS[event.monsterKind].glows ? [{ id: id(), kind: "puddle", x: event.to?.x ?? event.x, z: event.to?.z ?? event.z, at }] : [];
      const corpse: Effect[] = [{ id: id(), kind: "corpse", monster: event.monsterKind, x: event.x, z: event.z, at, of: event.monster, ...(event.level === undefined ? {} : { level: event.level }), ...(event.to ? { to: event.to, wait: event.wait ?? 0 } : {}) }, ...puddle];
      const mine = event.exp[me] ?? 0;
      return mine > 0 ? [...corpse, { id: id(), kind: "exp", amount: mine, x: event.x, z: event.z, at }] : corpse;
    }
    if (event.kind === "hit") {
      const damage: Effect = { id: id(), kind: "damage", x: event.x, z: event.z, text: event.shell ? `🛡${damageNumber(event.damage)}` : damageNumber(event.damage), at, mine: false, ...(event.crit ? { crit: true } : {}), ...(event.shell ? { shell: true as const } : {}) };
      // A Piercing Arrow (or a Ballista Bolt) is one arrow however many it hits: its `shot` draws it, and each hit only waits for it.
      const shot = event.from && !isPierceSkill(event.skill) ? shotOf(event.skill, where(event.by)?.job) : null;
      // A burn's tick comes from no shooter: small flames on the monster with its number. A Ballista Bolt's first hit
      // (`burst`) leaves a shock ring there, with its number: the hit is held until its arrow lands (CodeRabbit on #1017).
      // A torn barb (Barbed Volley) is a red tear, and a Thornwall's thorn a red flash, not a burn's flames. A move Stagger
      // Blow broke flies apart.
      const flare: Effect[] = event.torn === true ? [{ id: id(), kind: "tear", x: event.x, z: event.z, at, monster: event.monster }] : event.skill === "thornwall" ? [{ id: id(), kind: "thorn", x: event.x, z: event.z, at, monster: event.monster }] : event.staggered === true ? [{ id: id(), kind: "shatter", x: event.x, z: event.z, at, monster: event.monster }] : event.burn === true ? [{ id: id(), kind: "flare", x: event.x, z: event.z, at }] : event.dive === true ? [{ id: id(), kind: "stomp", x: event.x, z: event.z, radius: DIVE_BURST, at, cast: "skyhunter", by: event.by }] : (event.skill === "ballistabolt" || event.skill === "orbexplosion" || event.skill === "chainreaction") && event.burst !== undefined ? [{ id: id(), kind: "stomp", ...(event.burstFrom ?? { x: event.x, z: event.z }), radius: event.burst, at, cast: event.skill, by: event.by }] : [];
      return shot && event.from ? [{ id: id(), kind: "shot", shot, from: event.from, to: { x: event.x, z: event.z }, monster: event.monster, ...shotAt(event, event.by), ...(event.burst === undefined ? {} : { burst: event.burst }) }, damage] : [...flare, damage];
    }
    // A train ran it over (The Metro): its number, as a hit's, though nobody struck it.
    if (event.kind === "run-over") return [{ id: id(), kind: "damage", x: event.x, z: event.z, text: damageNumber(event.damage), at, mine: false }];
    if (event.kind === "miss" && event.from && event.to) return [{ id: id(), kind: "shot", shot: "arrow", from: event.from, to: event.to, ...shotAt(event, event.fighter) }];
    if (event.kind === "shot") return [{ id: id(), kind: "shot", shot: "arrow", from: event.from, to: event.to, ...shotAt(event, event.fighter) }];
    if (event.kind === "heal" && event.healed > 0) return [{ id: id(), kind: "heal", fighter: event.fighter, amount: event.healed, at, ...(event.rest ? { rest: true as const } : {}), ...(event.saved ? { saved: true as const } : {}) }];
    if (event.kind === "hurt") {
      const spot = where(event.fighter);
      // A shield that took the whole hit shows that, not a 0.
      const text = event.damage === 0 && (event.blocked ?? 0) > 0 ? "Blocked" : damageNumber(event.damage);
      return spot ? [{ id: id(), kind: "damage", x: spot.x, z: spot.z, text, at: hurtAt, mine: event.fighter === me, ...(event.damage === 0 ? { blocked: true as const } : {}), ...(event.poison ? { poison: true as const } : {}), ...(event.train ? { train: true as const } : {}) }] : [];
    }
    if (event.kind === "spoil" && event.to === me) {
      return [
        { id: id(), kind: "spoil", item: event.item, x: event.x, z: event.z, at },
        { id: id(), kind: "label", text: `+1 ${SPOIL_NAMES[event.item]}`, at, tone: "plain" },
      ];
    }
    if (event.kind === "gear" && Object.hasOwn(GEAR, event.item)) {
      const drop: Effect = { id: id(), kind: "drop", item: event.item, to: event.to, x: event.x, z: event.z, at };
      return event.to === me ? [drop, { id: id(), kind: "banner", text: droppedNotice(event.item), at }] : [drop];
    }
    if (event.kind === "drink" && event.healed > 0) return [{ id: id(), kind: "heal", fighter: event.fighter, amount: event.healed, at, ...(isPotionId(event.potion) ? { potion: event.potion } : {}) }];
    if (event.kind === "level") return [{ id: id(), kind: "levelup", fighter: event.fighter, level: event.level, at }];
    // Someone else's Blink (or an upgrade of it) shows its trail; your own was drawn when you pressed it.
    const trailed = event.kind === "cast" && event.fighter !== me && event.to ? trailOf(event.skill) : null;
    const trail: Effect[] = event.kind === "cast" && event.to && trailed ? [{ id: id(), kind: "trail", skill: trailed, from: { x: event.x, z: event.z }, to: event.to, heading: event.heading, at: event.at + shown.behind, cast: event.skill, caster: event.fighter }] : [];
    if (event.kind === "cast" && isZone(event.skill) && event.size !== undefined) {
      // Nova Step and Shock Step burst where the Mage lands; a wormhole, a rain or a Sanctuary where the room put it; the rest around the caster.
      const lands = event.skill === "novastep" || event.skill === "shockstep";
      const spot = lands ? (event.to ?? { x: event.x, z: event.z }) : (event.spot ?? { x: event.x, z: event.z });
      const lasts = isWarCry(event.skill) ? WAR_CRY_MS : (event.lasts ?? (lands ? NOVA_MS : ZONE_MS));
      return [...trail, { id: id(), kind: "zone", skill: event.skill, ...spot, heading: event.heading, size: event.size, lasts, at: event.fighter !== me ? event.at + shown.behind : TIMED_ZONES.includes(event.skill) ? event.at : at, ...(MOVING_ZONES.includes(event.skill) ? { by: event.fighter } : {}), ...(event.fighter !== me ? { caster: event.fighter } : {}) }];
    }
    if (event.kind === "cast" && event.skill === "galearrow" && event.fighter !== me && event.to) return [{ id: id(), kind: "gale", from: { x: event.x, z: event.z }, to: event.to, heading: event.heading, at: event.at + shown.behind, caster: event.fighter }];
    if (trail.length > 0) return trail;
    if (event.kind === "temple") {
      const text = templeBanner(event);
      return text === null ? [] : [{ id: id(), kind: "banner", text, at }];
    }
    if (event.kind === "cast" && isCalled(event.skill)) return [{ id: id(), kind: "call", skill: event.skill, x: event.x, z: event.z, at: event.fighter === me ? at : event.at + shown.behind, by: event.fighter }];
    if (event.kind === "boss") return [{ id: id(), kind: "banner", text: event.message, at }];
    if (event.kind === "landed" && event.move === "breath") return [];
    if (event.kind === "stomp" || event.kind === "landed") return [{ id: id(), kind: "stomp", x: event.x, z: event.z, radius: event.radius, at: stompShownAt }];
    return [];
  });
};
