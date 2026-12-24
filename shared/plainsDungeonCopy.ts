import { DUNGEON_SPECS, type DungeonRefusal } from "./plainsDungeon";
import { DUNGEON_DOOR, PLACE_TITLES, type DungeonPlace } from "./world";

const SHARED = {
  downRule: "At 0 HP you're down. Stand next to a downed friend for 3 seconds to revive them. If all are down, the run ends. No EXP lost.",
  rewardLossNote: "A lost run does not use up today's full reward, so feel free to try again.",
  start: "Start run",
  readyRule: "If a friend goes down, stand next to them for 3 seconds to revive them.",
  readyYes: "I'm ready",
  readyNo: "Not now",
  waiting: "All set. Waiting on the rest of your party.",
  allReady: "Everyone is ready. Heading in now.",
  roomCleared: "Room cleared. The way opens. Going on together.",
  gather: "Gather up. The first monsters are on their way.",
  downTitle: "You're down",
  downBody: "A teammate can revive you by standing next to you for 3 seconds.",
  lostTitle: "Everyone is down",
  lostFull: "No EXP was lost, and today's full reward is still yours to claim. Try again any time.",
  lostLess: "No EXP was lost. Try again any time.",
  noDrop: "No gear dropped this time. Better luck next run.",
  enter: "Enter now",
} as const;

type DungeonWords = {
  tab: string;
  bossName: string;
  intro: string;
  howItGoes: string;
  rewardFull: string;
  rewardLess: string;
  readyBody: string;
  needParty: string;
  rest: string;
  toBoss: string;
  boss: string;
  won: string;
  leave: string;
  bodySealed?: string;
  mending?: string;
  wakes?: string;
  angry?: string;
  shuts?: string;
  opens?: string;
  lidShut?: string;
};

const WORDS: Record<DungeonPlace, DungeonWords> = {
  temple: {
    tab: "Temple",
    bossName: "The Many-Handed Idol",
    intro: "I know the way to The Sunken Temple. Get a party of 2 to 4 at Lv. 30 or higher for your own private run.",
    howItGoes: "Clear 3 rooms of monsters at your party's average level, rest to heal up, then face The Many-Handed Idol. Expect 10 to 15 minutes, so stock up on potions first.",
    rewardFull: "Today's full reward is ready: your first win gives full EXP and a 1 in 2 chance of gear for each player, plus a rare chance of the Many-Handed Mask.",
    rewardLess: "Today's first win is done. Later wins give less EXP and a 1 in 10 chance of gear. Full rewards return at midnight Sydney time.",
    readyBody: "Head into The Sunken Temple with your party? It takes 10 to 15 minutes.",
    needParty: "You need a party of 2 to 4. Tap a player to invite them.",
    rest: "Quiet room. Catch your breath while your HP comes back.",
    toBoss: "On to The Many-Handed Idol",
    boss: "The Many-Handed Idol stirs. Bring down its 6 arms.",
    won: "Well done, you cleared the temple!",
    leave: "Back to The Outpost",
    bodySealed: "The body can't be hurt while any arms are still up.",
    mending: "The Mending arm heals the others.",
    wakes: "All 6 arms are gone. The Idol wakes and moves faster.",
    angry: "The Idol is angry now. Hold steady, you're nearly there.",
  },
  cellar: {
    tab: "Cellar",
    bossName: "The Grumpy Kettle",
    intro: "I keep the key to The Café Cellar. Get a party of 2 to 4 at Lv. 10 or higher, within 15 levels of each other.",
    howItGoes: "Clear 2 rooms of mushrooms and slimes at your party's average level, rest to heal up, then face The Grumpy Kettle. Expect about 5 minutes, and pick up potions from Wilfred in The Garden first.",
    rewardFull: "Today's full reward is ready: your first win gives full EXP and a 1 in 4 chance of gear for each player. The EXP stops growing past Lv. 30.",
    rewardLess: "Today's first win is done. Later wins give less EXP and a 1 in 20 chance of gear. Full rewards return at midnight Sydney time.",
    readyBody: "Head down into The Café Cellar with your party? It takes about 5 minutes.",
    needParty: "You need a party first. Head out to The Plains and tap friends to invite them.",
    rest: "Quiet cellar room. Catch your breath while your HP comes back.",
    toBoss: "On to The Grumpy Kettle",
    boss: "The Grumpy Kettle boils. Watch for steam and sugar cubes.",
    won: "Well done, you cleared the cellar!",
    leave: "Back to The Café",
    shuts: "The lid clamps shut and slimes appear. Beat them all.",
    opens: "The lid pops open. You can hurt the kettle now.",
    lidShut: "Lid shut. Beat every slime to hurt it.",
  },
  quarry: {
    tab: "Quarry",
    bossName: "The Lamplighter",
    intro: "I know the way to The Dark Quarry. Get a party of 2 to 4 at Lv. 50 or higher, within 15 levels of each other, for your own private run.",
    howItGoes: "Clear 3 rooms of cave monsters at your party's average level, rest to heal up, then face The Lamplighter. It is harder than The Sunken Temple and takes about 10 minutes, so stock up on potions here first.",
    rewardFull: "Today's full reward is ready: your first win gives full EXP and a 1 in 2 chance of gear for each player, plus a rare chance of the Lamplighter's Coat.",
    rewardLess: "Today's first win is done. Later wins give less EXP and a 1 in 10 chance of gear. Full rewards return at midnight Sydney time.",
    readyBody: "Head into The Dark Quarry with your party? It takes about 10 minutes.",
    needParty: "You need a party of 2 to 4. Tap a player to invite them.",
    rest: "Quiet cavern. Catch your breath while your HP comes back.",
    toBoss: "On to The Lamplighter",
    boss: "The Lamplighter flares up. Watch for lit lamps and flame.",
    won: "Well done, you cleared the quarry!",
    leave: "Back to The Lantern Camp",
    angry: "Its flame turns blue and it speeds up. Hold steady, nearly there.",
    shuts: "The shutters slam closed and wisps appear. Beat them all.",
    opens: "The shutters swing open. You can hurt the lantern now.",
    lidShut: "Shutters closed. Beat every wisp to hurt it.",
  },
};

export type DungeonCopy = typeof SHARED & DungeonWords & { title: string; rooms: number };
const copyFor = (dungeon: DungeonPlace): DungeonCopy => ({ ...SHARED, ...WORDS[dungeon], title: PLACE_TITLES[dungeon], rooms: DUNGEON_SPECS[dungeon].chambers.length });
export const DUNGEON_COPY: Record<DungeonPlace, DungeonCopy> = { temple: copyFor("temple"), cellar: copyFor("cellar"), quarry: copyFor("quarry") };

export const refusalCopy = ({ why, name = "Your party leader" }: DungeonRefusal, dungeon: DungeonPlace) => {
  if (why === "needParty") return DUNGEON_COPY[dungeon].needParty;
  if (why === "needMore") return "Bring at least 1 more friend. You need a party of 2 to 4.";
  if (why === "needLeader") return `Ask ${name} to start the run. Only the party leader can.`;
  if (why === "needLevel") return `${name} needs to be Lv. ${DUNGEON_SPECS[dungeon].minLevel} or higher to enter ${PLACE_TITLES[dungeon]}.`;
  if (why === "needClose") return "Your levels are too far apart. Everyone must be within 15 levels of each other.";
  return `${name} needs to be at ${PLACE_TITLES[DUNGEON_DOOR[dungeon]]} before you can head in.`;
};

export const readyTitle = (leader: string) => `${leader} wants to start a run`;
export const offCopy = ({ why, name }: { why: "calledOff" | "timedOut"; name: string }) =>
  why === "calledOff" ? `${name} isn't ready just now. Run called off.` : `${name} did not answer in time. Their app might need an update.`;
export const roomBanner = (n: number, dungeon: DungeonPlace) => `Room ${n} of ${DUNGEON_COPY[dungeon].rooms}`;
export const roomClearedTitle = (n: number) => `Room ${n} cleared`;
export const waveCount = (wave: number, waves: number, left: number) => `Wave ${wave} of ${waves}, ${left} left`;
export const reviveHint = (name: string) => `Stand next to ${name} for 3 seconds to revive.`;
export const wonCopy = (exp: number, first: boolean) =>
  first ? `Today's full reward is yours. You earned ${exp.toLocaleString("en-AU")} EXP.` : `You earned ${exp.toLocaleString("en-AU")} EXP, a smaller reward since you already claimed today's first win.`;
