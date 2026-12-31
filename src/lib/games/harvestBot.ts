import { askDrop, aimAt, canDrop, radiusOf, stepHarvest, type HarvestState } from "./harvest";
import { HARVEST } from "./harvestTuning";
import { random } from "./random";

const W = HARVEST.crate.width;
const SPOTS = 25;

const landing = (state: HarvestState, kind: number, x: number) => {
  const r = radiusOf(kind);
  let y: number = r;
  let on = -1;
  state.pieces.forEach((p, index) => {
    const dx = Math.abs(p.x - x);
    const reach = r + p.r;
    if (dx >= reach) return;
    const top = p.y + Math.sqrt(reach * reach - dx * dx);
    if (top > y) {
      y = top;
      on = index;
    }
  });
  return { y, on };
};

const worth = (state: HarvestState, kind: number, x: number) => {
  const r = radiusOf(kind);
  const { y, on } = landing(state, kind, x);
  let value = -y;
  if (on >= 0) {
    const below = state.pieces[on];
    if (below.kind === kind) value += 600;
    else if (below.kind < kind) value -= 90 * (kind - below.kind);
  }
  for (const p of state.pieces) {
    if (p.kind !== kind) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const reach = r + p.r + 10;
    if (dx * dx + dy * dy < reach * reach) value += 250;
  }
  return value;
};

const bestSpot = (state: HarvestState, kind = state.hold) => {
  const r = radiusOf(kind);
  let best = W / 2;
  let bestWorth = -Infinity;
  for (let i = 0; i < SPOTS; i++) {
    const x = r + ((W - 2 * r) * i) / (SPOTS - 1);
    const value = worth(state, kind, x);
    if (value > bestWorth) {
      bestWorth = value;
      best = x;
    }
  }
  return best;
};

const TRIES = 9;
const LOOK = 1.5;

const pileAfter = (state: HarvestState) => {
  let top = 0;
  for (const p of state.pieces) top = Math.max(top, p.y + p.r);
  return top;
};

const triedSpot = (state: HarvestState) => {
  const r = radiusOf(state.hold);
  let best = W / 2;
  let bestWorth = -Infinity;
  for (let i = 0; i < TRIES; i++) {
    const x = r + ((W - 2 * r) * i) / (TRIES - 1);
    let tried = askDrop(aimAt({ ...state, readyAt: state.time }, x));
    tried = stepHarvest(tried, LOOK);
    const value = (tried.merges - state.merges) * 40 - pileAfter(tried) - tried.pieces.length * 3 - (tried.over ? 1e6 : 0);
    if (value > bestWorth) {
      bestWorth = value;
      best = x;
    }
  }
  return best;
};

type Player = { skill: number; think: readonly [number, number]; seed: number; tries?: boolean };

export const ORDINARY: Omit<Player, "seed"> = { skill: 0.55, think: [0.9, 2.4] };

const choose = (state: HarvestState, player: Player): { x: number; wait: number } => {
  const rng = { seed: player.seed };
  const r = radiusOf(state.hold);
  const careful = random(rng) < player.skill;
  const aimed = careful ? (player.tries ? triedSpot(state) : bestSpot(state)) : r + random(rng) * (W - 2 * r);
  const wobble = (random(rng) - 0.5) * 2 * (1 - player.skill) * 30;
  const wait = player.think[0] + random(rng) * (player.think[1] - player.think[0]);
  player.seed = rng.seed;
  return { x: aimed + wobble, wait };
};

type Played = { time: number; score: number; drops: number; merges: number; goldens: number; biggest: number; most: number };

export const playOut = (start: HarvestState, player: Player, limit = 1800, frame = 1 / 60): Played => {
  let state = start;
  let plan: { at: number; x: number } | null = null;
  let most = 0;
  while (!state.over && state.time < limit) {
    if (!plan && canDrop(state)) {
      const { x, wait } = choose(state, player);
      plan = { at: state.time + wait, x };
    }
    if (plan && state.time >= plan.at) {
      state = askDrop(aimAt(state, plan.x));
      plan = null;
    }
    state = stepHarvest(state, frame);
    most = Math.max(most, state.pieces.length);
  }
  return { time: state.time, score: state.score, drops: state.drops, merges: state.merges, goldens: state.goldens, biggest: state.biggest, most };
};

const AUTO_WAIT = 0.25;

export const autoStep = (target: number) => (state: HarvestState, dt: number): HarvestState => {
  const next = stepHarvest(state, dt);
  if (!canDrop(next) || next.time < next.readyAt + AUTO_WAIT) return next;
  return askDrop(aimAt(next, next.score < target ? bestSpot(next) : W / 2));
};
