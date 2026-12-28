import type Ionicons from "@expo/vector-icons/Ionicons";
import { DASH_DISTANCE, PIERCE_DISTANCE } from "../../../shared/plains";
import { cooldownOf, damageShare, type SkillId } from "../../../shared/plainsSkills";
import {
  carryOf,
  rallyOf,
  staggerOf,
  SURE_SWING_MS,
  tempestOf,
  thornsOf,
  backstabCritOf,
  barbOf,
  castPace,
  smokeScreenOf,
  stabCritOf,
  cleaveArea,
  chargeDazeMsOf,
  dazeMsOf,
  dodgeSafeMs,
  fallingStar,
  guardianLight,
  guardOf,
  healCircle,
  heldSwing,
  hushMsOf,
  ironWallOf,
  isJobSkillId,
  isHavenSkill,
  isLightSkill,
  isRainSkill,
  isOneStar,
  isOrbSkill,
  isHawkSkill,
  hawkOf,
  cloneOf,
  isCloneSkill,
  isLeapSkill,
  leapOf,
  isStarLine,
  orbOf,
  JOB_BASICS,
  JOB_SKILL_TABLE,
  jobCooldownOf,
  jobDamageShare,
  jobDistance,
  jobRadius,
  jobSplashShare,
  jobReach,
  JOBS,
  jobSkillRow,
  nailOf,
  pinMsOf,
  pyroblastBurn,
  rainVolley,
  safeSeconds,
  sanctuaryCircle,
  shadowStepOf,
  shockDazeMsOf,
  smokeMsOf,
  starfall,
  stormWall,
  wormhole,
  type CastSkill,
  type Job,
  type JobSkillId, learnedCooldownOf, type LearnedJobSkills,
  stealOf,
  stealCapOf,
  capPercent,
} from "../../../shared/plainsJobs";
import { BEAM, BEAM_TICKS, beamShare, GALE, galeShare, isUltimateId, RAGE, VEIL, type UltimateId } from "../../../shared/plainsUltimates";

export type StatKind = "hp" | "damage" | "splash" | "behind" | "heal" | "healOthers" | "guard" | "guardOthers" | "steady" | "shield" | "pin" | "stun" | "lost" | "lasts" | "safe" | "crit" | "reach" | "area" | "distance" | "speed" | "cooldown" | "burn" | "collapse" | "ward" | "knock" | "nail" | "hush" | "barb" | "again" | "pace" | "carry" | "thorns" | "rally" | "chain" | "dive" | "mark" | "copy" | "shadows" | "ring" | "taunt" | "guardFriend" | "steadyFor";

export type Stat = { kind: StatKind; value: string };

export type StatChange = { kind: StatKind; now: string | null; next: string | null };

export const STAT_ICONS: Record<StatKind, keyof typeof Ionicons.glyphMap> = {
  hp: "heart",
  damage: "flash",
  splash: "flame",
  behind: "arrow-forward",
  heal: "medkit",
  healOthers: "people",
  guard: "shield-half",
  guardOthers: "people",
  guardFriend: "person",
  steady: "lock-closed",
  steadyFor: "lock-closed",
  shield: "shield-checkmark",
  pin: "pin",
  stun: "star-half",
  lost: "eye-off",
  lasts: "hourglass",
  safe: "sparkles",
  crit: "star",
  reach: "locate",
  area: "radio-button-on",
  distance: "arrow-forward",
  speed: "speedometer",
  cooldown: "time",
  burn: "bonfire",
  collapse: "planet",
  ward: "ribbon",
  knock: "return-up-back",
  nail: "hammer",
  hush: "ban",
  barb: "add-circle",
  again: "refresh",
  pace: "walk",
  carry: "albums",
  thorns: "nuclear",
  rally: "flag",
  chain: "git-network",
  dive: "arrow-down-circle",
  mark: "eye",
  copy: "copy",
  shadows: "people",
  ring: "radio",
  taunt: "megaphone",
};

export const STAT_TAGS: Record<StatKind, string> = {
  hp: "HP",
  damage: "Dmg",
  splash: "Nearby",
  behind: "Behind",
  heal: "Heal you",
  healOthers: "Others",
  guard: "Guard",
  guardOthers: "Others",
  guardFriend: "Friend",
  steady: "Steady",
  steadyFor: "Steady",
  shield: "Shield",
  pin: "Pinned",
  stun: "Stunned",
  lost: "Lost",
  lasts: "Lasts",
  safe: "Safe",
  crit: "Crit",
  reach: "Reach",
  area: "Area",
  distance: "Move",
  speed: "Every",
  cooldown: "CD",
  burn: "Burn",
  collapse: "Collapse",
  ward: "Saved",
  knock: "Knock",
  nail: "Yours",
  hush: "No moves",
  barb: "Barb",
  again: "Kill",
  pace: "Walk",
  carry: "Carry",
  thorns: "Thorns",
  rally: "Rally",
  chain: "Chain",
  dive: "Dive",
  mark: "Mark",
  copy: "Copies",
  shadows: "Shadows",
  ring: "Ring",
  taunt: "Taunt",
};

export const STAT_NAMES: Record<StatKind, string> = {
  hp: "max HP",
  damage: "damage",
  splash: "damage to monsters nearby",
  behind: "damage to monsters behind it",
  heal: "heals you",
  healOthers: "heals others",
  guard: "less damage taken",
  guardOthers: "less damage taken by players near you",
  // Last Stand's guard is on the one friend it leapt to, and its steadiness lasts a while (CodeRabbit on #1032).
  guardFriend: "less damage taken by the one you leap to",
  steady: "knocked back",
  steadyFor: "can't be knocked back for",
  shield: "shield",
  pin: "pinned for",
  stun: "stunned for",
  lost: "chasers lose you for",
  lasts: "lasts",
  safe: "untouchable",
  crit: "critical hits",
  reach: "reach",
  area: "area",
  distance: "distance",
  speed: "attack speed",
  cooldown: "cooldown",
  burn: "burning",
  collapse: "collapse",
  ward: "saved from falling for",
  knock: "knocked back",
  nail: "more from your hits on it",
  hush: "can't start a move for",
  barb: "more on the next hit from anyone",
  again: "on a kill",
  pace: "walking pace",
  carry: "monsters carried, and each one's share",
  thorns: "back on each monster that hurts you",
  rally: "harder hits and quicker walk for players near you",
  chain: "damage round a monster a burst kills, once each",
  dive: "damage of every fourth peck, which stuns",
  mark: "more damage from everyone on a monster it marks",
  copy: "of each hit you land, at the start of its stay and at the end",
  shadows: "shadows copying your hits at once",
  ring: "damage of a second, wider ring a moment after you land",
  taunt: "monsters round the one you leap to turn on you for",
};

const percent = (share: number) => `${Math.round(share * 100)}%`;
const seconds = (ms: number) => `${ms / 1000}s`;
const units = (n: number) => n.toFixed(1);

const beginnerStats = (id: SkillId, rank: number): Stat[] => {
  const cooldown: Stat = { kind: "cooldown", value: seconds(cooldownOf(id, rank)) };
  if (id === "dash") return [{ kind: "distance", value: units(DASH_DISTANCE) }, cooldown];
  const damage: Stat = { kind: "damage", value: percent(damageShare(id, rank)) };
  if (id === "pierce") return [damage, { kind: "distance", value: units(PIERCE_DISTANCE) }, cooldown];
  return [damage, cooldown];
};

const TWO_HITS: readonly JobSkillId[] = ["twinclaw", "doubleshot", "twinstab"];

const jobSkillStats = (id: JobSkillId, rank: number): Stat[] => {
  const cooldown: Stat = { kind: "cooldown", value: seconds(jobCooldownOf(id, rank)) };
  const reach: Stat[] = jobSkillRow(id).reach && id !== "cleave" ? [{ kind: "reach", value: units(jobReach(id, rank)) }] : [];
  const steals: Stat[] = stealOf(id) > 0 ? [{ kind: "heal", value: `${capPercent(stealCapOf(id))} HP` }] : [];
  if (id === "groupheal") {
    const full = healCircle(rank, Infinity);
    return [{ kind: "heal", value: `+${full.amount}` }, { kind: "healOthers", value: `+${full.others}` }, { kind: "area", value: units(full.radius) }, cooldown];
  }
  if (id === "blink") return [{ kind: "distance", value: units(jobDistance(id, rank)) }, cooldown];
  if (id === "warp" || id === "singularity") {
    const hole = wormhole(rank, id);
    if (hole.collapse !== undefined) return [{ kind: "distance", value: units(jobDistance(id, rank)) }, { kind: "damage", value: `${hole.ticks - 1}×${percent(hole.share)}` }, { kind: "collapse", value: percent(hole.collapse) }, { kind: "area", value: units(hole.radius) }, cooldown];
    return [{ kind: "distance", value: units(jobDistance(id, rank)) }, { kind: "damage", value: `${hole.ticks}×${percent(hole.share)}` }, { kind: "area", value: units(hole.radius) }, cooldown];
  }
  if (id === "shockstep") return [{ kind: "distance", value: units(jobDistance(id, rank)) }, { kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "area", value: units(jobRadius(id, rank)) }, { kind: "stun", value: seconds(shockDazeMsOf(rank)) }, { kind: "safe", value: `${safeSeconds(id, rank)}s` }, cooldown];
  if (id === "novastep") return [{ kind: "distance", value: units(jobDistance(id, rank)) }, { kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "area", value: units(jobRadius(id, rank)) }, { kind: "safe", value: `${safeSeconds(id, rank)}s` }, cooldown];
  if (isHavenSkill(id)) {
    const circle = sanctuaryCircle(rank, id);
    const burn: Stat[] = circle.burn === undefined ? [] : [{ kind: "burn", value: `${percent(circle.burn)}/s` }];
    return [{ kind: "heal", value: `+${circle.amount}/s` }, { kind: "healOthers", value: `+${circle.others}/s` }, ...burn, { kind: "lasts", value: seconds(circle.lastsMs) }, { kind: "area", value: units(circle.radius) }, ...reach, cooldown];
  }
  if (isLightSkill(id)) {
    const light = guardianLight(rank, id);
    const ward: Stat[] = light.wardMs === undefined ? [] : [{ kind: "ward", value: `${seconds(light.wardMs)} +${percent(light.wardHeal ?? 0)}` }];
    return [{ kind: "heal", value: `+${light.amount}` }, { kind: "healOthers", value: `+${light.others}` }, { kind: "shield", value: `${light.shield} ${seconds(light.shieldMs)}` }, ...ward, { kind: "area", value: units(light.radius) }, cooldown];
  }
  if (id === "dodge") return [{ kind: "safe", value: seconds(dodgeSafeMs(rank)) }, cooldown];
  if (id === "shadowstep") return [{ kind: "safe", value: `${safeSeconds(id, rank)}s` }, { kind: "crit", value: `100% ×${JOBS.rogue.critMultiplier + shadowStepOf(rank).bonus}` }, { kind: "lasts", value: seconds(shadowStepOf(rank).ms) }, cooldown];
  if (id === "smokebomb") return [{ kind: "safe", value: `${safeSeconds(id, rank)}s` }, { kind: "lost", value: seconds(smokeMsOf(rank)) }, cooldown];
  if (id === "backstab") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "crit", value: percent(backstabCritOf(rank)) }, ...reach, cooldown];
  if (id === "bladestorm") return [{ kind: "damage", value: `3×${percent(jobDamageShare(id, rank))}` }, { kind: "area", value: units(jobRadius(id, rank)) }, cooldown];
  // The Rogue's layer 3.
  if (id === "flurry") return [{ kind: "damage", value: `5×${percent(jobDamageShare(id, rank))}` }, ...steals, cooldown];
  if (id === "assassinate") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "crit", value: percent(stabCritOf(id, rank)) }, { kind: "again", value: "Ready" }, ...reach, cooldown];
  if (id === "twinshadows") {
    const step = shadowStepOf(rank, id);
    return [{ kind: "safe", value: `${safeSeconds(id, rank)}s` }, { kind: "crit", value: `${step.stabs}× ×${Math.round((JOBS.rogue.critMultiplier + step.bonus) * 100) / 100}` }, { kind: "lasts", value: seconds(step.ms) }, cooldown];
  }
  if (id === "smokescreen") {
    const cloud = smokeScreenOf(rank);
    return [{ kind: "safe", value: `${safeSeconds(id, rank)}s` }, { kind: "lost", value: seconds(cloud.ms) }, { kind: "area", value: units(cloud.radius) }, cooldown];
  }
  if (id === "cyclone") return [{ kind: "damage", value: `${JOB_SKILL_TABLE.cyclone.hitsAtMs?.length ?? 0}×${percent(jobDamageShare(id, rank))}` }, { kind: "area", value: units(jobRadius(id, rank)) }, { kind: "pace", value: percent(castPace(id)) }, cooldown];
  if (id === "barbedvolley") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "barb", value: `+${percent(barbOf(rank).more)}` }, ...reach, cooldown];
  if (id === "ironwall") {
    const wall = ironWallOf(rank);
    return [{ kind: "guard", value: `-${percent(wall.cut)} ${seconds(wall.ms)}` }, cooldown];
  }
  if (id === "fortress") {
    const guard = guardOf(id, rank);
    return [{ kind: "guard", value: `-${percent(guard.cut)} ${seconds(guard.ms)}` }, { kind: "steady", value: "Never" }, cooldown];
  }
  if (id === "warcry") {
    const cry = guardOf(id, rank);
    return [{ kind: "guard", value: `-${percent(cry.cut)} ${seconds(cry.ms)}` }, { kind: "guardOthers", value: `-${percent(cry.others)}` }, { kind: "area", value: units(cry.radius) }, cooldown];
  }
  if (id === "crushingblow") return [{ kind: "damage", value: percent(heldSwing(id, rank, Infinity).share) }, { kind: "reach", value: units(heldSwing(id, rank, Infinity).reach) }, cooldown];
  if (id === "whirlwind") return [{ kind: "damage", value: percent(heldSwing(id, rank, Infinity).share) }, { kind: "area", value: units(heldSwing(id, rank, Infinity).reach) }, cooldown];
  if (id === "stunningcharge") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "stun", value: `${Math.round(dazeMsOf(rank) / 10) / 100}s` }, { kind: "distance", value: units(jobDistance(id, rank)) }, cooldown];
  if (id === "trample") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "distance", value: units(jobDistance(id, rank)) }, cooldown];
  if (id === "staggerblow") return [{ kind: "damage", value: percent(heldSwing(id, rank, Infinity).share) }, { kind: "hush", value: seconds(staggerOf(rank).ms) }, { kind: "reach", value: units(heldSwing(id, rank, Infinity).reach) }, cooldown];
  if (id === "tempest") {
    const spin = tempestOf(rank);
    return [{ kind: "damage", value: `${spin.hits}×${percent(spin.share)}` }, { kind: "speed", value: seconds(spin.everyMs) }, { kind: "area", value: units(spin.radius) }, { kind: "pace", value: percent(spin.pace) }, cooldown];
  }
  if (id === "juggernaut") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "stun", value: `${Math.round(dazeMsOf(rank, id) / 10) / 100}s` }, { kind: "crit", value: `Next ${seconds(SURE_SWING_MS)}` }, cooldown];
  if (id === "batteringram") {
    const carry = carryOf(rank);
    return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "carry", value: `${carry.most}×${percent(carry.share)}` }, { kind: "distance", value: units(jobDistance(id, rank)) }, cooldown];
  }
  if (id === "thornwall") {
    const guard = guardOf(id, rank);
    return [{ kind: "guard", value: `-${percent(guard.cut)} ${seconds(guard.ms)}` }, { kind: "thorns", value: percent(thornsOf(rank)) }, { kind: "steady", value: "Never" }, cooldown];
  }
  if (id === "rallyingcry") {
    const cry = guardOf(id, rank);
    return [{ kind: "guard", value: `-${percent(cry.cut)} ${seconds(cry.ms)}` }, { kind: "guardOthers", value: `-${percent(cry.others)}` }, { kind: "rally", value: `+${percent(rallyOf(rank))}` }, { kind: "area", value: units(cry.radius) }, cooldown];
  }
  if (TWO_HITS.includes(id)) return [{ kind: "damage", value: `2×${percent(jobDamageShare(id, rank))}` }, ...reach, ...steals, cooldown];
  if (id === "tripleclaw" || id === "tripleshot" || id === "triplestab") return [{ kind: "damage", value: `3×${percent(jobDamageShare(id, rank))}` }, ...reach, ...steals, cooldown];
  if (id === "clawbarrage") return [{ kind: "damage", value: `4×${percent(jobDamageShare(id, rank))}` }, ...reach, cooldown];
  if (id === "pyroblast") {
    const burn = pyroblastBurn(rank);
    return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "burn", value: `${burn.ticks}×${percent(burn.share)}` }, { kind: "splash", value: percent(jobSplashShare(id, rank)) }, { kind: "area", value: units(jobRadius(id, rank)) }, ...reach, cooldown];
  }
  // The Archer's layer 3.
  if (id === "deadeye") return [{ kind: "damage", value: `3×${percent(jobDamageShare(id, rank))}` }, { kind: "crit", value: `3rd ${percent(1)}` }, ...reach, cooldown];
  if (id === "ballistabolt") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "behind", value: percent(jobSplashShare(id, rank)) }, { kind: "knock", value: units(JOB_SKILL_TABLE.ballistabolt.knockback) }, ...reach, cooldown];
  if (id === "nailingshot") {
    const nail = nailOf(rank);
    return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "pin", value: `${Math.round(nail.ms / 10) / 100}s` }, { kind: "nail", value: `+${percent(nail.more)}` }, ...reach, cooldown];
  }
  if (id === "suppressingfire") return [{ kind: "damage", value: `${percent(jobDamageShare(id, rank))} ×${JOB_SKILL_TABLE.suppressingfire.fan}` }, { kind: "hush", value: seconds(hushMsOf(rank)) }, ...reach, cooldown];
  if (id === "stormwall") {
    const wall = stormWall(rank);
    return [{ kind: "damage", value: `${wall.ticks}×${percent(wall.share)}` }, { kind: "area", value: `${units(wall.length)}×${units(wall.depth)}` }, { kind: "knock", value: units(JOB_SKILL_TABLE.stormwall.knockback) }, ...reach, cooldown];
  }
  if (isLeapSkill(id)) {
    // The Warrior's fourth skill: the landing's ring; Earthquake's stun, Aftershock's second ring, Guardian Leap's taunt,
    // Last Stand's guard on the one leapt to and steadiness.
    const leap = leapOf(rank, id);
    return [
      { kind: "damage", value: percent(leap.share) },
      { kind: "area", value: units(leap.radius) },
      ...(leap.dazeMs > 0 ? [{ kind: "stun" as const, value: `${Math.round(leap.dazeMs / 10) / 100}s` }] : []),
      ...(leap.ring ? [{ kind: "ring" as const, value: percent(leap.ring.share) }] : []),
      ...(leap.guard ? [{ kind: "taunt" as const, value: seconds(leap.guard.tauntMs) }] : []),
      ...(leap.guard && leap.guard.wallMs > 0 ? [{ kind: "guardFriend" as const, value: `-${percent(leap.guard.cut)} ${seconds(leap.guard.wallMs)}` }, { kind: "steadyFor" as const, value: seconds(leap.guard.wallMs) }] : []),
      { kind: "reach", value: units(leap.reach) },
      cooldown,
    ];
  }
  if (isCloneSkill(id)) {
    // The Rogue's fourth skill: a share of each hit you land, rising across the shadows' stay.
    const clone = cloneOf(rank, id);
    return [{ kind: "copy", value: `${percent(clone.from)}→${percent(clone.to)}` }, ...(clone.clones > 1 ? [{ kind: "shadows" as const, value: `${clone.clones}` }] : []), ...(clone.crits ? [{ kind: "crit" as const, value: "copied" }] : []), { kind: "lasts", value: seconds(clone.ms) }, cooldown];
  }
  if (isHawkSkill(id)) {
    // The Archer's fourth skill: a peck a second on what you hit last, for as long as the hawk stays.
    const hawk = hawkOf(rank, id);
    return [
      { kind: "damage", value: `${percent(hawk.share)}/s` },
      ...(hawk.diveEvery > 0 ? [{ kind: "dive" as const, value: percent(hawk.dive) }] : []),
      ...(hawk.spot > 0 ? [{ kind: "mark" as const, value: `+${percent(hawk.spot)}` }] : []),
      { kind: "lasts", value: seconds(hawk.ms) },
      cooldown,
    ];
  }
  if (isOrbSkill(id)) {
    // The Mage's fourth skill: its hits on each monster passed, the burst round each it touches, a kill's burst.
    const orb = orbOf(rank, id);
    return [
      { kind: "damage", value: `${orb.hits}×${percent(orb.share)}` },
      ...(orb.burst > 0 ? [{ kind: "splash" as const, value: percent(orb.burst) }, { kind: "area" as const, value: units(orb.burstRadius) }] : []),
      ...(orb.chain > 0 ? [{ kind: "chain" as const, value: percent(orb.chain) }] : []),
      { kind: "distance", value: units(orb.length) },
      cooldown,
    ];
  }
  if (isStarLine(id)) {
    const fall = starfall(rank, id);
    return [{ kind: "damage", value: `${fall.stars}×${percent(fall.share)}` }, { kind: "area", value: units(fall.radius) }, ...reach, cooldown];
  }
  // Those behind the first in its line, not around it (CodeRabbit on #864).
  if (id === "piercingarrow") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "behind", value: percent(jobSplashShare(id, rank)) }, ...reach, cooldown];
  if (id === "pinningshot") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "pin", value: `${Math.round(pinMsOf(rank) / 10) / 100}s` }, ...reach, cooldown];
  if (id === "scattershot") return [{ kind: "damage", value: `${percent(jobDamageShare(id, rank))} ×${JOB_SKILL_TABLE.scattershot.fan}` }, ...reach, cooldown];
  if (isOneStar(id)) {
    const star = fallingStar(rank, id);
    return [{ kind: "damage", value: percent(star.share) }, { kind: "area", value: units(star.radius) }, ...reach, cooldown];
  }
  if (id === "fireball") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "splash", value: percent(jobSplashShare(id, rank)) }, { kind: "area", value: units(jobRadius(id, rank)) }, ...reach, cooldown];
  if (isRainSkill(id)) {
    const volley = rainVolley(rank, Infinity, id);
    return [{ kind: "damage", value: `${volley.ticks}×${percent(volley.share)}` }, { kind: "area", value: units(volley.radius) }, ...reach, cooldown];
  }
  if (id === "cleave") return [{ kind: "damage", value: percent(cleaveArea(rank, Infinity).share) }, { kind: "reach", value: units(jobReach(id, rank)) }, cooldown];
  if (id === "fanofknives") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "area", value: units(jobRadius(id, rank)) }, cooldown];
  if (id === "rush") return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, { kind: "stun", value: `${Math.round(chargeDazeMsOf(rank) / 10) / 100}s` }, { kind: "distance", value: units(jobDistance(id, rank)) }, cooldown];
  return [{ kind: "damage", value: percent(jobDamageShare(id, rank)) }, ...reach, cooldown];
};

const ultimateStats = (id: UltimateId): Stat[] => {
  if (id === "arcanebeam") return [{ kind: "damage", value: `${BEAM_TICKS}×${percent(beamShare(JOB_BASICS.mage.share, JOB_BASICS.mage.ms))}` }, { kind: "reach", value: units(BEAM.reach) }, { kind: "lasts", value: seconds(BEAM.lastsMs) }];
  if (id === "galearrow") return [{ kind: "damage", value: percent(galeShare(JOB_BASICS.archer.share)) }, { kind: "area", value: units(GALE.width) }];
  if (id === "rage") return [{ kind: "splash", value: percent(RAGE.cleave) }, { kind: "heal", value: percent(RAGE.lifesteal) }, { kind: "crit", value: `+${percent(RAGE.crit)}` }, { kind: "guard", value: `-${percent(RAGE.cut)}` }, { kind: "speed", value: `×${RAGE.swing}` }, { kind: "lasts", value: seconds(RAGE.lastsMs) }];
  return [{ kind: "safe", value: seconds(VEIL.lastsMs) }, { kind: "crit", value: percent(VEIL.crit) }, { kind: "lasts", value: seconds(VEIL.lastsMs) }];
};

export const statsOf = (id: CastSkill, rank: number): Stat[] => (isUltimateId(id) ? ultimateStats(id) : isJobSkillId(id) ? jobSkillStats(id, rank) : beginnerStats(id, rank));

export const basicStats = (job: Job): Stat[] => {
  const basic = JOB_BASICS[job];
  const spec = JOBS[job];
  const every: Stat = { kind: "speed", value: seconds(Math.round(basic.ms / spec.swingSpeed)) };
  const damage: Stat = { kind: "damage", value: percent(basic.share) };
  const crit: Stat = { kind: "crit", value: `${percent(spec.critChance)} ×${spec.critMultiplier}` };
  if (basic.shape === "stab") return [damage, crit, every];
  return [damage, { kind: "reach", value: units(basic.reach) }, crit, every];
};

export const classStats = (job: Job): Stat[] => [{ kind: "hp", value: percent(JOBS[job].hpMultiplier) }];

export const isRanged = (job: Job) => JOB_BASICS[job].shape === "ranged";

export const statChanges = (id: CastSkill, at: number, max: number, learned: LearnedJobSkills = []): StatChange[] => {
  const mastered = (rank: number) => statsOf(id, rank).map((stat) => (stat.kind === "cooldown" ? { ...stat, value: seconds(learnedCooldownOf(learned, id, rank)) } : stat));
  const now = at > 0 ? mastered(at) : [];
  const next = at < max ? mastered(at + 1) : [];
  const kinds = [...(next.length > 0 ? next : now)].map((stat) => stat.kind);
  return kinds.map((kind) => ({ kind, now: now.find((stat) => stat.kind === kind)?.value ?? null, next: next.find((stat) => stat.kind === kind)?.value ?? null }));
};

/** An upgrade's rank-1 numbers beside the top-rank numbers of the skill it comes from. */
export const upgradeChanges = (from: JobSkillId, id: JobSkillId, max: number): StatChange[] => {
  const was = statsOf(from, max);
  return statsOf(id, 1).map((stat) => ({ kind: stat.kind, now: was.find((old) => old.kind === stat.kind)?.value ?? null, next: stat.value }));
};

export const statLabel = ({ kind, value }: Stat) => `${STAT_NAMES[kind]} ${value}`;
