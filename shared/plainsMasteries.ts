import type { Job, JobSkillId } from "./plainsJobs";

const PERKS = {
  power: { rank: 0.03, words: (percent: string) => `${percent} more damage` },
  finish: { rank: 0.06, words: (percent: string) => `${percent} more again below ${Math.round(FINISH_BELOW * 100)}% health` },
  opener: { rank: 0.06, words: (percent: string) => `${percent} more again above ${Math.round(OPENER_ABOVE * 100)}% health` },
  bossbane: { rank: 0.04, words: (percent: string) => `${percent} more again on bosses` },
  lone: { rank: 0.04, words: (percent: string) => `${percent} more again on a monster with no other near it` },
  pack: { rank: 0.02, words: (percent: string) => `${percent} more again for each monster beside it, up to ${PACK_MOST}` },
  burn: { rank: 0.03, words: (percent: string) => `Burns for ${percent} of the hit over ${(EMBER_TICKS * EMBER_EVERY_MS) / 1000} s` },
  splash: { rank: 0.06, words: (percent: string) => `Monsters beside it take ${percent} of the hit` },
  expose: { rank: 0.016, words: (percent: string) => `It takes ${percent} more from everyone for ${EXPOSE_MS / 1000} s` },
  leech: { rank: 0.004, words: (percent: string) => `Its hits heal you ${percent} of your full health` },
  feast: { rank: 0.012, words: (percent: string) => `A kill heals you ${percent} of your full health` },
  haste: { rank: 0.02, words: (percent: string) => `${percent} shorter cooldown` },
  mend: { rank: 0.02, words: (percent: string) => `Heals you and players near you ${percent} of your full health, up to once every ${BLESS_EVERY_MS / 1000} s` },
  shield: { rank: 0.02, words: (percent: string) => `Shields you and players near you for ${percent} of your full health for ${BLESS_MS / 1000} s` },
  guard: { rank: 0.03, words: (percent: string) => `You and players near you take ${percent} less damage for ${BLESS_MS / 1000} s` },
};
export type PerkKind = keyof typeof PERKS;
type MasteryRow = { job: Job; from: JobSkillId; name: string; blurb: string; perks: readonly PerkKind[] };

export const MASTERY_SET = 15;
const FINISH_BELOW = 0.35;
const OPENER_ABOVE = 0.8;
const PACK_MOST = 3;
export const BESIDE = 2.5;
export const LEECH_EVERY_MS = 350;
export const BLESS_EVERY_MS = 5000;
export const BLESS_MS = 5000;
export const BLESS_RADIUS = 4;
export const EMBER_TICKS = 3;
export const EMBER_EVERY_MS = 1000;
export const EXPOSE_MS = 3000;

const perks = (...kinds: PerkKind[]): readonly PerkKind[] => kinds;

export const MASTERIES = {
  emberclaws: { job: "mage", from: "clawbarrage", name: "Ember Claws", blurb: "Every claw leaves a burn.", perks: perks("power", "burn") },
  rendingclaws: { job: "mage", from: "clawbarrage", name: "Rending Claws", blurb: "Tear into the wounded.", perks: perks("power", "finish") },
  wildfire: { job: "mage", from: "pyroblast", name: "Wildfire", blurb: "The blast spreads to monsters beside it.", perks: perks("power", "splash") },
  whiteflame: { job: "mage", from: "pyroblast", name: "White Flame", blurb: "Hottest on a monster alone.", perks: perks("power", "lone") },
  eventhorizon: { job: "mage", from: "singularity", name: "Event Horizon", blurb: "What it pulls in takes more from everyone.", perks: perks("power", "expose") },
  crushinggravity: { job: "mage", from: "singularity", name: "Crushing Gravity", blurb: "The more it holds, the harder it crushes.", perks: perks("power", "pack") },
  staticshell: { job: "mage", from: "shockstep", name: "Static Shell", blurb: "Blink out wrapped in a shield.", perks: perks("power", "shield") },
  thunderclap: { job: "mage", from: "shockstep", name: "Thunderclap", blurb: "Land in a crowd and let it crack.", perks: perks("power", "pack") },
  healinglight: { job: "mage", from: "hallowedground", name: "Healing Light", blurb: "Laying the circle heals at once.", perks: perks("power", "mend") },
  judgement: { job: "mage", from: "hallowedground", name: "Judgement", blurb: "Holy ground ends what is hurt.", perks: perks("power", "finish") },
  secondbreath: { job: "mage", from: "lifeward", name: "Second Breath", blurb: "A deeper heal, ready sooner.", perks: perks("mend", "haste") },
  aegis: { job: "mage", from: "lifeward", name: "Aegis", blurb: "Everyone near takes less for a while.", perks: perks("guard", "haste") },
  fallingembers: { job: "mage", from: "meteorshower", name: "Falling Embers", blurb: "The stars leave a burn.", perks: perks("power", "burn") },
  skybreaker: { job: "mage", from: "meteorshower", name: "Skybreaker", blurb: "Stars that fall on bosses.", perks: perks("power", "bossbane") },
  criticalmass: { job: "mage", from: "chainreaction", name: "Critical Mass", blurb: "Packed monsters burst harder.", perks: perks("power", "pack") },
  soulspark: { job: "mage", from: "chainreaction", name: "Soul Spark", blurb: "Each kill gives you health.", perks: perks("power", "feast") },
  heartseeker: { job: "archer", from: "deadeye", name: "Heartseeker", blurb: "Arrows that end a fight.", perks: perks("power", "finish") },
  huntersmark: { job: "archer", from: "deadeye", name: "Hunter's Mark", blurb: "Point it out, and everyone hits harder.", perks: perks("power", "expose") },
  siegebreaker: { job: "archer", from: "ballistabolt", name: "Siege Breaker", blurb: "A bolt made for bosses.", perks: perks("power", "bossbane") },
  splinterbolt: { job: "archer", from: "ballistabolt", name: "Splinter Bolt", blurb: "Splinters keep hurting after the hit.", perks: perks("power", "burn") },
  shrapnel: { job: "archer", from: "nailingshot", name: "Shrapnel", blurb: "Pieces fly into monsters beside it.", perks: perks("power", "splash") },
  deepwound: { job: "archer", from: "nailingshot", name: "Deep Wound", blurb: "The nail keeps hurting.", perks: perks("power", "burn") },
  fieldcover: { job: "archer", from: "suppressingfire", name: "Field Cover", blurb: "Roll back behind a shield.", perks: perks("power", "shield") },
  crossfire: { job: "archer", from: "suppressingfire", name: "Crossfire", blurb: "Best shot into a crowd.", perks: perks("power", "pack") },
  lifegivingrain: { job: "archer", from: "stormwall", name: "Lifegiving Rain", blurb: "Every volley gives you health.", perks: perks("power", "leech") },
  monsoon: { job: "archer", from: "stormwall", name: "Monsoon", blurb: "The storm comes back sooner.", perks: perks("power", "haste") },
  burningsky: { job: "archer", from: "starfall", name: "Burning Sky", blurb: "Great arrows, still alight.", perks: perks("power", "burn") },
  firstlight: { job: "archer", from: "starfall", name: "First Light", blurb: "Falls hardest on the unhurt.", perks: perks("power", "opener") },
  razortalons: { job: "archer", from: "skyhunter", name: "Razor Talons", blurb: "Your hawk goes for the wounded.", perks: perks("power", "finish") },
  apexhunter: { job: "archer", from: "skyhunter", name: "Apex Hunter", blurb: "Your hawk loves a fair duel.", perks: perks("power", "lone") },
  watchfuleye: { job: "archer", from: "eagleeye", name: "Watchful Eye", blurb: "Your hawk comes back sooner.", perks: perks("power", "haste") },
  kindredwings: { job: "archer", from: "eagleeye", name: "Kindred Wings", blurb: "Calling your hawk heals everyone near.", perks: perks("power", "mend") },
  bloodletter: { job: "rogue", from: "flurry", name: "Bloodletter", blurb: "Every stab leaves a wound.", perks: perks("power", "burn") },
  relentless: { job: "rogue", from: "flurry", name: "Relentless", blurb: "No one else near? No mercy.", perks: perks("power", "lone") },
  coldopen: { job: "rogue", from: "assassinate", name: "Cold Open", blurb: "Deadliest on an unhurt monster.", perks: perks("power", "opener") },
  reaper: { job: "rogue", from: "assassinate", name: "Reaper", blurb: "Each kill gives you health.", perks: perks("power", "feast") },
  duskveil: { job: "rogue", from: "twinshadows", name: "Dusk Veil", blurb: "Step out behind a shield.", perks: perks("shield", "haste") },
  nightbreath: { job: "rogue", from: "twinshadows", name: "Night Breath", blurb: "Slip away sooner, and healthier.", perks: perks("mend", "haste") },
  shroud: { job: "rogue", from: "smokescreen", name: "Shroud", blurb: "Everyone in the smoke takes less.", perks: perks("guard", "haste") },
  healingmist: { job: "rogue", from: "smokescreen", name: "Healing Mist", blurb: "The smoke heals everyone near.", perks: perks("mend", "haste") },
  redharvest: { job: "rogue", from: "cyclone", name: "Red Harvest", blurb: "Spin through a pack and heal.", perks: perks("power", "leech") },
  whirlingblades: { job: "rogue", from: "cyclone", name: "Whirling Blades", blurb: "The bigger the pack, the deeper the cut.", perks: perks("power", "pack") },
  poisonbarbs: { job: "rogue", from: "barbedvolley", name: "Poison Barbs", blurb: "Barbs that keep hurting.", perks: perks("power", "burn") },
  openwounds: { job: "rogue", from: "barbedvolley", name: "Open Wounds", blurb: "What you barb takes more from everyone.", perks: perks("power", "expose") },
  finalact: { job: "rogue", from: "shadowdance", name: "Final Act", blurb: "Your shadow ends it.", perks: perks("power", "finish") },
  duet: { job: "rogue", from: "shadowdance", name: "Duet", blurb: "You, your shadow, and one monster.", perks: perks("power", "lone") },
  darkhost: { job: "rogue", from: "shadowarmy", name: "Dark Host", blurb: "Shadows that thrive in a crowd.", perks: perks("power", "pack") },
  endlessnight: { job: "rogue", from: "shadowarmy", name: "Endless Night", blurb: "Your shadows return sooner.", perks: perks("power", "haste") },
  giantslayer: { job: "warrior", from: "staggerblow", name: "Giant Slayer", blurb: "The blow bosses remember.", perks: perks("power", "bossbane") },
  sunder: { job: "warrior", from: "staggerblow", name: "Sunder", blurb: "Break its guard for everyone.", perks: perks("power", "expose") },
  bloodwhirl: { job: "warrior", from: "tempest", name: "Blood Whirl", blurb: "Keep spinning, keep healing.", perks: perks("power", "leech") },
  wideswings: { job: "warrior", from: "tempest", name: "Wide Swings", blurb: "Made for a crowd.", perks: perks("power", "pack") },
  unstoppable: { job: "warrior", from: "juggernaut", name: "Unstoppable", blurb: "Charge in behind a shield.", perks: perks("power", "shield") },
  firstimpact: { job: "warrior", from: "juggernaut", name: "First Impact", blurb: "Crash into the unhurt hardest.", perks: perks("power", "opener") },
  wreckingrun: { job: "warrior", from: "batteringram", name: "Wrecking Run", blurb: "More monsters, more wreckage.", perks: perks("power", "pack") },
  finishline: { job: "warrior", from: "batteringram", name: "Finish Line", blurb: "Run the wounded right over.", perks: perks("power", "finish") },
  bramble: { job: "warrior", from: "thornwall", name: "Bramble", blurb: "A crowd only hurts itself more.", perks: perks("power", "pack") },
  ironbloom: { job: "warrior", from: "thornwall", name: "Iron Bloom", blurb: "Bracing heals everyone near.", perks: perks("power", "mend") },
  warsong: { job: "warrior", from: "rallyingcry", name: "War Song", blurb: "The shout heals, and comes sooner.", perks: perks("mend", "haste") },
  shieldwall: { job: "warrior", from: "rallyingcry", name: "Shield Wall", blurb: "The shout shields everyone near.", perks: perks("shield", "haste") },
  faultline: { job: "warrior", from: "aftershock", name: "Fault Line", blurb: "The cracks keep burning.", perks: perks("power", "burn") },
  landslide: { job: "warrior", from: "aftershock", name: "Landslide", blurb: "The more it catches, the harder it falls.", perks: perks("power", "pack") },
  holdtheline: { job: "warrior", from: "laststand", name: "Hold the Line", blurb: "Land with a shield for everyone near.", perks: perks("power", "shield") },
  heroiclanding: { job: "warrior", from: "laststand", name: "Heroic Landing", blurb: "Land beside a friend and heal them.", perks: perks("power", "mend") },
} as const satisfies Record<string, MasteryRow>;

export type MasteryId = keyof typeof MASTERIES;
export const MASTERY_IDS = Object.keys(MASTERIES) as MasteryId[];
export const isMasteryId = (id: unknown): id is MasteryId => typeof id === "string" && Object.hasOwn(MASTERIES, id);
export const masteryRow = (id: MasteryId): MasteryRow => MASTERIES[id];
export const masteriesOver = (skill: string): MasteryId[] => MASTERY_IDS.filter((id) => MASTERIES[id].from === skill);

export type Mastered = { id: MasteryId; rank: number };
export const perkOf = ({ id, rank }: Mastered, kind: PerkKind) => (masteryRow(id).perks.includes(kind) ? PERKS[kind].rank * rank : 0);

export const masteryPower = (mastered: Mastered, target: { health: number; boss: boolean; beside: number }) =>
  1 +
  perkOf(mastered, "power") +
  (target.health < FINISH_BELOW ? perkOf(mastered, "finish") : 0) +
  (target.health > OPENER_ABOVE ? perkOf(mastered, "opener") : 0) +
  (target.boss ? perkOf(mastered, "bossbane") : 0) +
  (target.beside === 0 ? perkOf(mastered, "lone") : 0) +
  Math.min(PACK_MOST, target.beside) * perkOf(mastered, "pack");
export const masteryCooldown = (mastered: Mastered) => 1 - perkOf(mastered, "haste");

const perkPercent = (kind: PerkKind, rank: number) => `${Math.round(PERKS[kind].rank * rank * 1000) / 10}%`;
export const masteryLines = (id: MasteryId, rank: number, next = rank): string[] =>
  masteryRow(id).perks.map((kind) => PERKS[kind].words(rank === 0 || next === rank ? perkPercent(kind, next) : `${perkPercent(kind, rank)} → ${perkPercent(kind, next)}`));
