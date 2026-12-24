import type { DungeonRefusal } from "./plainsDungeon";

export const TEMPLE_TITLE = "The Sunken Temple";
export const IDOL_NAME = "The Many-Handed Idol";

export const TEMPLE_COPY = {
  tab: "Temple",
  intro: "I know the way to The Sunken Temple. Get a party of 2 to 4 at Lv. 30 or higher for your own private run.",
  howItGoes: "Clear 3 rooms of monsters at your party's average level, rest to heal up, then face The Many-Handed Idol. Expect 10 to 15 minutes, so stock up on potions first.",
  downRule: "At 0 HP you're down. Stand next to a downed friend for 3 seconds to revive them. If all are down, the run ends. No EXP lost.",
  rewardFull: "Today's full reward is ready: your first win gives full EXP and a 1 in 2 chance of gear for each player, plus a rare chance of the Many-Handed Mask.",
  rewardLess: "Today's first win is done. Later wins give less EXP and a 1 in 10 chance of gear. Full rewards return at midnight Sydney time.",
  rewardLossNote: "A lost run does not use up today's full reward, so feel free to try again.",
  start: "Start run",
  readyBody: "Head into The Sunken Temple with your party? It takes 10 to 15 minutes.",
  readyRule: "If a friend goes down, stand next to them for 3 seconds to revive them.",
  readyYes: "I'm ready",
  readyNo: "Not now",
  waiting: "All set. Waiting on the rest of your party.",
  allReady: "Everyone is ready. Heading in now.",
  roomCleared: "Room cleared. The way opens. Going on together.",
  gather: "Gather up. The first monsters are on their way.",
  rest: "Quiet room. Catch your breath while your HP comes back.",
  boss: "The Many-Handed Idol stirs. Bring down its 6 arms.",
  bodySealed: "The body can't be hurt while any arms are still up.",
  bodyWakes: "All 6 arms are gone. The Idol wakes and moves faster.",
  bodyAngry: "The Idol is angry now. Hold steady, you're nearly there.",
  downTitle: "You're down",
  downBody: "A teammate can revive you by standing next to you for 3 seconds.",
  lostTitle: "Everyone is down",
  lostFull: "No EXP was lost, and today's full reward is still yours to claim. Try again any time.",
  lostLess: "No EXP was lost. Try again any time.",
  won: "Well done, you cleared the temple!",
  noDrop: "No gear dropped this time. Better luck next run.",
  mending: "The Mending arm heals the others.",
  toIdol: "On to The Many-Handed Idol",
  enter: "Enter now",
  leave: "Back to The Outpost",
} as const;

export const refusalCopy = ({ why, name = "Your party leader" }: DungeonRefusal) => {
  if (why === "needParty") return "You need a party of 2 to 4. Tap a player to invite them.";
  if (why === "needMore") return "Bring at least 1 more friend. You need a party of 2 to 4.";
  if (why === "needLeader") return `Ask ${name} to start the run. Only the party leader can.`;
  if (why === "needLevel") return `${name} needs to be Lv. 30 or higher to enter The Sunken Temple.`;
  if (why === "needClose") return "Your levels are too far apart. Everyone must be within 15 levels of each other.";
  return `${name} needs to be at The Outpost before you can head in.`;
};

export const readyTitle = (leader: string) => `${leader} wants to start a run`;
export const offCopy = ({ why, name }: { why: "calledOff" | "timedOut"; name: string }) =>
  why === "calledOff" ? `${name} isn't ready just now. Run called off.` : `${name} did not answer in time. Their app might need an update.`;
export const roomBanner = (n: number) => `Room ${n} of 3`;
export const roomClearedTitle = (n: number) => `Room ${n} cleared`;
export const waveCount = (wave: number, waves: number, left: number) => `Wave ${wave} of ${waves}, ${left} left`;
export const reviveHint = (name: string) => `Stand next to ${name} for 3 seconds to revive.`;
export const wonCopy = (exp: number, first: boolean) =>
  first ? `Today's full reward is yours. You earned ${exp.toLocaleString("en-AU")} EXP.` : `You earned ${exp.toLocaleString("en-AU")} EXP, a smaller reward since you already claimed today's first win.`;
