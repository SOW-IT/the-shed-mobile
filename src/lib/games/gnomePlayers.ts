import { HOLES, newRound, stepRound, tapHole, type GnomeState } from "./gnome";
import { random } from "./random";


export type Player = {
  reactionMs: number;
  spreadMs: number;
  nextTargetMs: number;
  sunflowerSlip: number;
  straysPerMinute: number;
  mashPerSecond: number;
};

export const PLAYERS = {
  masher: { reactionMs: 0, spreadMs: 0, nextTargetMs: 0, sunflowerSlip: 0, straysPerMinute: 0, mashPerSecond: 8 },
  fastMasher: { reactionMs: 0, spreadMs: 0, nextTargetMs: 0, sunflowerSlip: 0, straysPerMinute: 0, mashPerSecond: 16 },
  ordinary: { reactionMs: 420, spreadMs: 90, nextTargetMs: 160, sunflowerSlip: 0.08, straysPerMinute: 4, mashPerSecond: 0 },
  veryGood: { reactionMs: 275, spreadMs: 45, nextTargetMs: 90, sunflowerSlip: 0.02, straysPerMinute: 1, mashPerSecond: 0 },
} as const satisfies Record<string, Player>;

const normal = (rng: { seed: number }) => {
  const u = Math.max(1e-9, random(rng));
  const v = random(rng);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

type Planned = { at: number; hole: number };

export const playRound = (seed: number, player: Player, playerSeed = seed + 1, fps = 60): GnomeState => {
  const frameMs = 1000 / fps;
  const rng = { seed: playerSeed };
  const taps = { seed: playerSeed * 31 + 7 };
  let state = newRound(seed);
  let planned: Planned[] = [];
  let busyUntil = 0;
  const seen = new Set<number>();
  const stray = player.straysPerMinute / 60 / fps;
  const mash = player.mashPerSecond / fps;
  for (let frame = 1; !state.over; frame++) {
    const now = frame * frameMs;
    state = stepRound(state, frameMs / 1000, now);
    for (const item of state.showing) {
      if (seen.has(item.id) || item.shownAt === null) continue;
      seen.add(item.id);
      if (player.mashPerSecond > 0) continue;
      if (item.kind === "sunflower" && random(rng) >= player.sunflowerSlip) continue;
      const reaction = Math.max(150, player.reactionMs + normal(rng) * player.spreadMs);
      const at = Math.max(item.shownAt + reaction, busyUntil + player.nextTargetMs);
      busyUntil = at;
      planned.push({ at, hole: item.hole });
    }
    if (random(taps) < stray) planned.push({ at: now, hole: Math.floor(random(taps) * HOLES) });
    for (let left = mash; left > 0; left -= 1) {
      if (random(taps) < left) planned.push({ at: now - random(taps) * frameMs, hole: Math.floor(random(taps) * HOLES) });
    }
    const due = planned.filter((tap) => tap.at <= now).sort((a, b) => a.at - b.at);
    planned = planned.filter((tap) => tap.at > now);
    for (const tap of due) state = tapHole(state, tap.hole, tap.at);
  }
  return state;
};
