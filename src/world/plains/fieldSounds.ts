import { isMiniKind, type FieldEvent, type MiniKind, type MonsterKind } from "../../../shared/plains";
import type { CastSkill, Job } from "../../../shared/plainsJobs";
import type { EffectName } from "../effects";

/**
 * What the field sounds like: which effect each skill, class and monster
 * plays, and which effects a batch of the room's events plays. Your own
 * swings and casts play the moment you make them (usePlainsRoom), not when
 * the room's word comes back; everything else plays as it's shown.
 */

/** Other players' sounds, beside your own at 1. */
export const OTHERS_VOLUME = 0.35;

/** How far from you, about a screen, another player's sounds are heard: they're heard only when on screen. */
export const HEAR_X = 10;
const HEAR_Z = 7;

/** A basic attack's sound, by class: a sword for anyone before they choose one. */
export const swingOf = (job: Job | undefined): EffectName => (job === "mage" ? "swing-staff" : job === "archer" ? "swing-bow" : job === "rogue" ? "swing-dagger" : "swing-sword");

/** Each skill's sound, by its family. A skill added without one fails the typecheck. */
export const SKILL_SOUND: Record<CastSkill, EffectName> = {
  // Everyone's
  heavy: "skill-strike",
  dash: "skill-rush",
  pierce: "skill-rush",
  // The Mage
  twinclaw: "skill-strike",
  tripleclaw: "skill-strike",
  clawbarrage: "skill-strike",
  fireball: "skill-fire",
  pyroblast: "skill-fire",
  meteororb: "skill-fire",
  meteorshower: "skill-fire",
  arcaneorb: "skill-arcane",
  orbexplosion: "skill-arcane-burst",
  chainreaction: "skill-arcane-chain",
  warp: "skill-blink",
  novastep: "skill-blink",
  blink: "skill-blink",
  singularity: "skill-blink",
  shockstep: "skill-blink",
  sanctuary: "skill-heal",
  guardianlight: "skill-heal",
  groupheal: "skill-heal",
  hallowedground: "skill-heal",
  lifeward: "skill-heal",
  // The Archer
  tripleshot: "skill-volley",
  doubleshot: "skill-volley",
  piercingarrow: "skill-volley",
  deadeye: "skill-volley",
  ballistabolt: "skill-volley",
  pinningshot: "skill-volley",
  scattershot: "skill-volley",
  nailingshot: "skill-volley",
  suppressingfire: "skill-volley",
  rollshot: "skill-volley",
  arrowrain: "skill-rain",
  arrowstorm: "skill-rain",
  stormwall: "skill-rain",
  fallingstar: "skill-rain",
  starfall: "skill-rain",
  hawkcompanion: "skill-hawk",
  raptor: "skill-hawk",
  scouthawk: "skill-hawk",
  skyhunter: "skill-hawk",
  eagleeye: "skill-hawk",
  // The Warrior
  staggerblow: "skill-strike",
  crushingblow: "skill-strike",
  cleave: "skill-strike",
  whirlwind: "skill-spin",
  tempest: "skill-spin",
  rush: "skill-rush",
  stunningcharge: "skill-rush",
  trample: "skill-rush",
  ironwall: "skill-shout",
  fortress: "skill-shout",
  warcry: "skill-shout",
  juggernaut: "skill-rush",
  batteringram: "skill-rush",
  thornwall: "skill-shout",
  rallyingcry: "skill-shout",
  // Leap and its upgrades land as Charge rushes in.
  leap: "skill-rush",
  earthquake: "skill-rush",
  aftershock: "skill-rush",
  guardianleap: "skill-rush",
  laststand: "skill-rush",
  // The Rogue
  flurry: "skill-strike",
  twinstab: "skill-strike",
  triplestab: "skill-strike",
  cyclone: "skill-spin",
  fanofknives: "skill-spin",
  bladestorm: "skill-spin",
  barbedvolley: "skill-volley",
  daggervolley: "skill-volley",
  assassinate: "skill-blink",
  backstab: "skill-blink",
  twinshadows: "skill-blink",
  shadowstep: "skill-blink",
  dodge: "skill-blink",
  smokescreen: "skill-blink",
  smokebomb: "skill-blink",
  // Shadow Clone and its upgrades call shadows, as Shadow Step steps through them.
  shadowclone: "skill-blink",
  twinfang: "skill-blink",
  splitshade: "skill-blink",
  shadowdance: "skill-blink",
  shadowarmy: "skill-blink",
  // Ultimates
  arcanebeam: "ultimate",
  galearrow: "ultimate",
  rage: "ultimate",
  shadowveil: "ultimate",
};

type Size = "small" | "mid" | "big";

/** How big each monster sounds when it's hurt. A monster added without one fails the typecheck. */
const MONSTER_SIZE: Record<Exclude<MonsterKind, MiniKind>, Size> = {
  "green-snail": "small",
  "blue-snail": "small",
  "red-snail": "small",
  sprout: "small",
  ladybug: "small",
  hedgehog: "small",
  "leaf-pile": "small",
  mushroom: "small",
  pinecone: "small",
  slime: "small",
  "blue-slime": "small",
  crab: "small",
  snake: "small",
  bat: "small",
  scorpion: "small",
  "glow-worm": "small",
  mole: "small",
  "pale-newt": "small",
  spiderling: "small",
  "cave-wisp": "small",
  "tunnel-rat": "small",
  "lamp-moth": "small",
  "track-cricket": "small",
  "fuse-sprite": "small",
  stump: "mid",
  "horned-mushroom": "mid",
  monkey: "mid",
  "tree-frog": "mid",
  pig: "mid",
  "ribboned-pig": "mid",
  lobster: "mid",
  deer: "mid",
  boar: "mid",
  hawk: "mid",
  skeleton: "mid",
  mummy: "mid",
  "mountain-goat": "mid",
  wolf: "mid",
  eagle: "mid",
  "snow-penguin": "mid",
  thistle: "small",
  tumbleweed: "small",
  scarab: "small",
  gargoyle: "mid",
  asp: "small",
  bagpipe: "mid",
  "canopic-jar": "small",
  jackal: "mid",
  "snow-fox": "mid",
  antlion: "mid",
  pangolin: "mid",
  "cave-toad": "mid",
  wildcat: "mid",
  marmot: "small",
  firefly: "small",
  "cave-slug": "mid",
  raccoon: "mid",
  "sky-snail": "mid",
  "ice-beetle": "mid",
  "spanner-crab": "mid",
  "sky-koi": "mid",
  squirrel: "small",
  ushabti: "small",
  ptarmigan: "small",
  "snow-yak": "mid",
  pigeon: "small",
  "mop-bucket": "mid",
  "sky-jelly": "mid",
  glowcap: "small",
  "prickly-pear": "mid",
  "quartz-tortoise": "mid",
  "dust-devil": "mid",
  stalagmite: "mid",
  haggis: "mid",
  cairn: "mid",
  snowman: "mid",
  vulture: "mid",
  "sand-worm": "mid",
  "crystal-crab": "mid",
  "boulder-bug": "mid",
  "drain-eel": "mid",
  "rust-centipede": "mid",
  "suitcase-mimic": "mid",
  "clockwork-porter": "mid",
  "cloud-lamb": "mid",
  "sky-ray": "mid",
  thunderhead: "mid",
  bull: "big",
  "stone-golem": "big",
  yeti: "big",
  "giant-snail": "big",
  "giant-monkey": "big",
  "giant-bull": "big",
  "golem-king": "big",
  "great-yeti": "big",
  "sand-wyrm": "big",
  "crystal-spider": "big",
  "runaway-engine": "big",
  "paper-dragon": "big",
  "blossom-hare": "small",
  "stray-kite": "small",
  "lantern-keeper": "mid",
  "drum-panda": "mid",
  "tile-gecko": "mid",
  "paper-parasol": "mid",
  dango: "small",
  "petal-mantis": "mid",
  "idol-slam": "big",
  "idol-sweep": "big",
  "idol-fire": "big",
  "idol-frost": "big",
  "idol-mend": "big",
  "idol-call": "big",
  "temple-idol": "big",
  "temple-idol-angry": "big",
  "cellar-kettle": "big",
  "quarry-lantern": "big",
  "quarry-lantern-blue": "big",
};

export const hurtOf = (kind: MonsterKind): EffectName => `hurt-${isMiniKind(kind) ? "big" : MONSTER_SIZE[kind]}`;

type Cue = { sound: EffectName; volume: number };

type Spot = { x: number; z: number };

type Seen = {
  /** Where a fighter is, or null if they've gone. */
  at: (fighter: string) => Spot | null;
  jobOf: (fighter: string) => Job | undefined;
  /** What kind a monster is, if it's still known. */
  kindOf: (monster: number) => MonsterKind | undefined;
  /** Whether a hit of yours showed on this monster before this batch: its kill is yours, loud. */
  hitByMe: (monster: number) => boolean;
  /** Whether the phone goes through a gate for this portal event (the room has it on the gate): an old connection's event goes nowhere, and makes no sound. */
  travels: (event: Extract<FieldEvent, { kind: "portal" }>) => boolean;
  /** Whether a hit's swing already played as its shot was loosed (`loosedCuesOf`). */
  swung: (event: FieldEvent) => boolean;
};

/** A ranged class's basic attack, whose sound plays as it's loosed, not when it lands. */
const shoots = (job: Job | undefined) => job === "archer" || job === "mage";

/**
 * Keeps one cue for each effect, at the loudest any event in the batch asked
 * for: the batch plays in one moment, so a second cue of an effect would be
 * left out (REPEAT_GAP_MS), and your hit after a mate's would play at theirs.
 */
const loudest = (cues: readonly Cue[]): Cue[] => {
  const kept = new Map<EffectName, number>();
  for (const cue of cues) kept.set(cue.sound, Math.max(cue.volume, kept.get(cue.sound) ?? 0));
  return [...kept].map(([sound, volume]) => ({ sound, volume }));
};

/**
 * The effects a batch of the room's events plays for `me`: your own at full
 * volume, another player's at OTHERS_VOLUME and only when it's about a screen
 * from you, and what happens to you (hurt, a pickup, a potion) only for you.
 * Another player's level up plays too, as theirs. Your own swings and casts
 * aren't here: they played as you made them.
 */
export const cuesOf = (events: readonly FieldEvent[], me: string, seen: Seen): Cue[] => {
  const here = seen.at(me);
  const near = (spot: Spot | null) => here !== null && spot !== null && Math.abs(spot.x - here.x) <= HEAR_X && Math.abs(spot.z - here.z) <= HEAR_Z;
  const theirs = (spot: Spot | null) => (near(spot) ? OTHERS_VOLUME : 0);
  const mineNow = new Set(events.flatMap((event) => (event.kind === "hit" && event.by === me ? [event.monster] : [])));
  const cues: Cue[] = [];
  const add = (sound: EffectName, volume: number) => {
    if (volume > 0) cues.push({ sound, volume });
  };
  for (const event of events) {
    switch (event.kind) {
      case "hit": {
        const volume = event.by === me ? 1 : theirs(event);
        // Another player's basic swing comes with its hit (an arrow's or a bolt's as it was loosed); their skills came with their cast.
        if (event.by !== me && event.skill === undefined && !seen.swung(event)) add(swingOf(seen.jobOf(event.by)), volume);
        add(event.crit ? "crit" : "hit", volume);
        const kind = seen.kindOf(event.monster);
        if (kind) add(hurtOf(kind), volume);
        break;
      }
      case "miss":
        if (event.fighter !== me) add(swingOf(seen.jobOf(event.fighter)), theirs(seen.at(event.fighter)));
        break;
      case "cast":
        if (event.fighter !== me) add(SKILL_SOUND[event.skill], theirs(event));
        break;
      case "kill":
        // Yours if a hit of yours is in it: a party's share of EXP comes from anywhere on the map.
        add("defeated", mineNow.has(event.monster) || seen.hitByMe(event.monster) ? 1 : theirs(event));
        break;
      case "hurt":
        if (event.fighter === me && (event.damage > 0 || event.blocked === undefined)) add("you-hurt", event.poison ? 0.6 : 1);
        break;
      case "died":
        if (event.fighter === me) add("you-down", 1);
        break;
      case "level":
        add("level-up", event.fighter === me ? 1 : theirs(seen.at(event.fighter)));
        break;
      case "spoil":
      case "gear":
        if (event.to === me) add("pickup", 1);
        break;
      case "drink":
        if (event.fighter === me) add("potion", 1);
        break;
      case "portal":
        if (event.fighter === me && seen.travels(event)) add("arrive", 1);
        break;
      case "boss":
        add("boss-roar", 1);
        break;
      case "temple":
        if (event.what === "boss" || event.what === "wakes" || event.what === "angry" || event.what === "shuts") add("boss-roar", 1);
        if (event.what === "won" && event.rewards[me]) add("level-up", 1);
        break;
      case "down":
        add("you-down", event.fighter === me ? 1 : theirs(seen.at(event.fighter)));
        break;
      case "revived":
        add("potion", event.fighter === me ? 1 : theirs(seen.at(event.fighter)));
        break;
      default:
        break;
    }
  }
  return loudest(cues);
};

/**
 * Another player's arrows and bolts held back for their flight (`loose`):
 * their bow or staff sounds as the shot is loosed, `wait` ms from now (the
 * room's playout wait, `waitOf`), not when it lands, and those hits are
 * `swung`.
 */
export const loosedCuesOf = (
  held: readonly FieldEvent[],
  me: string,
  seen: Pick<Seen, "at" | "jobOf"> & { waitOf: (event: FieldEvent) => number }
): { cues: (Cue & { wait: number })[]; swung: FieldEvent[] } => {
  const here = seen.at(me);
  const near = (spot: Spot | null) => here !== null && spot !== null && Math.abs(spot.x - here.x) <= HEAR_X && Math.abs(spot.z - here.z) <= HEAR_Z;
  const swung = held.filter((event) => event.kind === "hit" && event.by !== me && event.skill === undefined && shoots(seen.jobOf(event.by)));
  // Shots loosed together sound once.
  const kept = new Map<string, Cue & { wait: number }>();
  for (const event of swung) {
    if (event.kind !== "hit" || !(near(event) || near(seen.at(event.by)))) continue;
    const cue = { sound: swingOf(seen.jobOf(event.by)), volume: OTHERS_VOLUME, wait: Math.max(0, seen.waitOf(event)) };
    kept.set(`${cue.sound}@${cue.wait}`, cue);
  }
  return { cues: [...kept.values()], swung };
};

/** The field's sounds that come often, ready as it opens so the first of each plays on time. */
export const FIELD_EFFECTS: readonly EffectName[] = ["swing-sword", "swing-staff", "swing-bow", "swing-dagger", "hit", "crit", "hurt-small", "hurt-mid", "hurt-big", "defeated", "you-hurt", "pickup"];
