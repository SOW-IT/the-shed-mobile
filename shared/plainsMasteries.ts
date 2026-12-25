import type { Job, JobSkillId } from "./plainsJobs";

export type PerkKind = "power" | "finish" | "opener" | "bossbane" | "leech" | "haste" | "mend";
type MasteryRow = { job: Job; from: JobSkillId; name: string; blurb: string; perks: Partial<Record<PerkKind, number>> };

export const MASTERY_LEVEL = 70;
export const MASTERY_SET = 14;
const FINISH_BELOW = 0.35;
const OPENER_ABOVE = 0.8;
export const LEECH_EVERY_MS = 350;
export const MEND_EVERY_MS = 5000;
export const MEND_RADIUS = 4;

const POWER = 0.03;
const HUNT = 0.06;
const BOSS = 0.04;
const LEECH = 0.004;
const HASTE = 0.02;
const MEND = 0.02;

const finisher = { power: POWER, finish: HUNT };
const opener = { power: POWER, opener: HUNT };
const bossbane = { power: POWER, bossbane: BOSS };
const leech = { power: POWER, leech: LEECH };
const haste = { power: POWER, haste: HASTE };
const mend = { power: POWER, mend: MEND };
const support = { haste: HASTE, mend: MEND };

export const MASTERIES = {
  endlessclaws: { job: "mage", from: "clawbarrage", name: "Endless Claws", blurb: "Your claws go for the wounded.", perks: finisher },
  sunfire: { job: "mage", from: "pyroblast", name: "Sunfire", blurb: "A burning first strike.", perks: opener },
  blackhole: { job: "mage", from: "singularity", name: "Black Hole", blurb: "The wormhole opens more often.", perks: haste },
  stormstep: { job: "mage", from: "shockstep", name: "Storm Step", blurb: "Blink in and heal everyone near.", perks: mend },
  holyring: { job: "mage", from: "hallowedground", name: "Holy Ring", blurb: "Laying the circle heals at once.", perks: mend },
  guardianangel: { job: "mage", from: "lifeward", name: "Guardian Angel", blurb: "A deeper heal, ready sooner.", perks: support },
  cataclysm: { job: "mage", from: "meteorshower", name: "Cataclysm", blurb: "The stars finish what's hurt.", perks: finisher },
  supernova: { job: "mage", from: "chainreaction", name: "Supernova", blurb: "The first burst is the biggest.", perks: opener },
  perfectaim: { job: "archer", from: "deadeye", name: "Perfect Aim", blurb: "Three arrows to end a fight.", perks: finisher },
  siegebolt: { job: "archer", from: "ballistabolt", name: "Siege Bolt", blurb: "A bolt made for bosses.", perks: bossbane },
  ironnail: { job: "archer", from: "nailingshot", name: "Iron Nail", blurb: "Nail a fresh monster hardest.", perks: opener },
  coveringfire: { job: "archer", from: "suppressingfire", name: "Covering Fire", blurb: "Roll back and catch your breath.", perks: mend },
  hurricane: { job: "archer", from: "stormwall", name: "Hurricane", blurb: "Every volley gives you health.", perks: leech },
  cometrain: { job: "archer", from: "starfall", name: "Comet Rain", blurb: "Great arrows, more often.", perks: haste },
  stormtalon: { job: "archer", from: "skyhunter", name: "Storm Talon", blurb: "Your hawk goes for bosses.", perks: bossbane },
  farsight: { job: "archer", from: "eagleeye", name: "Far Sight", blurb: "Your hawk comes back sooner.", perks: haste },
  hundredcuts: { job: "rogue", from: "flurry", name: "Hundred Cuts", blurb: "Each stab bites deeper into the wounded.", perks: finisher },
  silentend: { job: "rogue", from: "assassinate", name: "Silent End", blurb: "Deadliest on a fresh monster.", perks: opener },
  twilight: { job: "rogue", from: "twinshadows", name: "Twilight", blurb: "Slip away sooner, and healthier.", perks: support },
  nightfall: { job: "rogue", from: "smokescreen", name: "Nightfall", blurb: "The smoke heals everyone near.", perks: support },
  razorwind: { job: "rogue", from: "cyclone", name: "Razor Wind", blurb: "Spin through a pack and heal.", perks: leech },
  thornrain: { job: "rogue", from: "barbedvolley", name: "Thorn Rain", blurb: "Barbs that finish the wounded.", perks: finisher },
  eclipse: { job: "rogue", from: "shadowdance", name: "Eclipse", blurb: "A shadow that hunts bosses.", perks: bossbane },
  legion: { job: "rogue", from: "shadowarmy", name: "Legion", blurb: "Your shadows return sooner.", perks: haste },
  titanbreaker: { job: "warrior", from: "staggerblow", name: "Titan Breaker", blurb: "The blow bosses remember.", perks: bossbane },
  maelstrom: { job: "warrior", from: "tempest", name: "Maelstrom", blurb: "Keep spinning, keep healing.", perks: leech },
  fulltilt: { job: "warrior", from: "juggernaut", name: "Full Tilt", blurb: "Crash into fresh monsters hardest.", perks: opener },
  stampede: { job: "warrior", from: "batteringram", name: "Stampede", blurb: "Runs the wounded right over.", perks: finisher },
  livingfortress: { job: "warrior", from: "thornwall", name: "Living Fortress", blurb: "Bracing heals everyone near.", perks: mend },
  battlehymn: { job: "warrior", from: "rallyingcry", name: "Battle Hymn", blurb: "The shout heals, and comes sooner.", perks: support },
  worldender: { job: "warrior", from: "aftershock", name: "World Ender", blurb: "The ground swallows the wounded.", perks: finisher },
  neverfall: { job: "warrior", from: "laststand", name: "Never Fall", blurb: "Land beside a friend and heal them.", perks: mend },
} as const satisfies Record<string, MasteryRow>;

export type MasteryId = keyof typeof MASTERIES;
export const MASTERY_IDS = Object.keys(MASTERIES) as MasteryId[];
export const isMasteryId = (id: unknown): id is MasteryId => typeof id === "string" && Object.hasOwn(MASTERIES, id);
export const masteryRow = (id: MasteryId): MasteryRow => MASTERIES[id];
export const masteryOver = (skill: string): MasteryId | undefined => MASTERY_IDS.find((id) => MASTERIES[id].from === skill);

const perkAt = (id: MasteryId, kind: PerkKind, rank: number) => (masteryRow(id).perks[kind] ?? 0) * rank;

export type Mastered = { id: MasteryId; rank: number };

export const masteryPower = ({ id, rank }: Mastered, target: { health: number; boss: boolean }) =>
  1 +
  perkAt(id, "power", rank) +
  (target.health < FINISH_BELOW ? perkAt(id, "finish", rank) : 0) +
  (target.health > OPENER_ABOVE ? perkAt(id, "opener", rank) : 0) +
  (target.boss ? perkAt(id, "bossbane", rank) : 0);
export const masteryLeech = ({ id, rank }: Mastered) => perkAt(id, "leech", rank);
export const masteryMend = ({ id, rank }: Mastered) => perkAt(id, "mend", rank);
export const masteryCooldown = ({ id, rank }: Mastered) => 1 - perkAt(id, "haste", rank);

const PERK_WORDS: Record<PerkKind, (percent: string) => string> = {
  power: (percent) => `${percent} more damage`,
  finish: (percent) => `${percent} more again below ${Math.round(FINISH_BELOW * 100)}% health`,
  opener: (percent) => `${percent} more again above ${Math.round(OPENER_ABOVE * 100)}% health`,
  bossbane: (percent) => `${percent} more again on bosses`,
  leech: (percent) => `Its hits heal you ${percent} of your full health`,
  haste: (percent) => `${percent} shorter cooldown`,
  mend: (percent) => `Heals you and players near you ${percent} of your full health, up to every ${MEND_EVERY_MS / 1000} s`,
};
const PERK_KINDS = Object.keys(PERK_WORDS) as PerkKind[];
const perkPercent = (id: MasteryId, kind: PerkKind, rank: number) => `${Math.round(perkAt(id, kind, rank) * 1000) / 10}%`;
export const masteryLines = (id: MasteryId, rank: number, next = rank): string[] =>
  PERK_KINDS.filter((kind) => perkAt(id, kind, 1) > 0).map((kind) => PERK_WORDS[kind](rank === 0 || next === rank ? perkPercent(id, kind, next) : `${perkPercent(id, kind, rank)} → ${perkPercent(id, kind, next)}`));
