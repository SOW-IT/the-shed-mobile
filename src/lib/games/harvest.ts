import { random } from "./random";
import { chainBonus, GOLDEN, HARVEST, PRODUCE, PRODUCE_NAMES, PUMPKIN } from "./harvestTuning";

export type Piece = {
  id: number;
  kind: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  spin: number;
  landed: boolean;
};

export type Pop = { id: number; kind: number; x: number; y: number; at: number; points: number; chain: number };

export type HarvestState = {
  over: boolean;
  time: number;
  score: number;
  seed: number;
  pieces: Piece[];
  nextId: number;
  hold: number;
  next: number;
  aim: number;
  steer: number;
  readyAt: number;
  dropAsked: boolean;
  carry: number;
  ticks: number;
  chain: number;
  chainAt: number;
  danger: number;
  pops: Pop[];
  drops: number;
  dropped: number;
  merges: number;
  goldens: number;
  biggest: number;
};

const W = HARVEST.crate.width;
const LONG_AGO = -1000;

export const radiusOf = (kind: number) => HARVEST.radius[kind];

const deal = (rng: { seed: number }) => {
  const weights = HARVEST.deal;
  let total = 0;
  for (const weight of weights) total += weight;
  let pick = random(rng) * total;
  for (let kind = 0; kind < weights.length; kind++) {
    pick -= weights[kind];
    if (pick < 0) return kind;
  }
  return weights.length - 1;
};

const clampAim = (aim: number, kind: number) => Math.min(W - radiusOf(kind), Math.max(radiusOf(kind), aim));

export const newHarvest = (seed: number): HarvestState => {
  const rng = { seed };
  const hold = deal(rng);
  const next = deal(rng);
  return {
    over: false,
    time: 0,
    score: 0,
    seed: rng.seed,
    pieces: [],
    nextId: 1,
    hold,
    next,
    aim: W / 2,
    steer: 0,
    readyAt: 0,
    dropAsked: false,
    carry: 0,
    ticks: 0,
    chain: 0,
    chainAt: LONG_AGO,
    danger: 0,
    pops: [],
    drops: 0,
    dropped: 0,
    merges: 0,
    goldens: 0,
    biggest: HARVEST.deal.length - 1,
  };
};

export const canDrop = (state: HarvestState) => !state.over && state.time >= state.readyAt;

export const aimAt = (state: HarvestState, x: number): HarvestState => {
  if (state.over) return state;
  const aim = clampAim(x, state.hold);
  return aim === state.aim ? state : { ...state, aim };
};

export const steerTo = (state: HarvestState, steer: number): HarvestState => (state.steer === steer ? state : { ...state, steer: Math.sign(steer) });

const dropNow = (state: HarvestState) => {
  const r = radiusOf(state.hold);
  state.pieces.push({ id: state.nextId, kind: state.hold, x: clampAim(state.aim, state.hold), y: HARVEST.crate.drop, vx: 0, vy: 0, r, angle: 0, spin: 0, landed: false });
  state.nextId += 1;
  state.drops += 1;
  state.dropped += 2 ** state.hold;
  const rng = { seed: state.seed };
  state.hold = state.next;
  state.next = deal(rng);
  state.seed = rng.seed;
  state.aim = clampAim(state.aim, state.hold);
  state.readyAt = state.time + HARVEST.cooldown;
  state.dropAsked = false;
};

export const askDrop = (state: HarvestState): HarvestState => {
  if (state.over) return state;
  if (!canDrop(state)) return state.dropAsked ? state : { ...state, dropAsked: true };
  const next = { ...state, pieces: [...state.pieces] };
  dropNow(next);
  return next;
};

type Pair = { a: number; b: number; low: number };

const pairsOf = (pieces: readonly Piece[]): Pair[] => {
  const order = pieces.map((_, index) => index).sort((i, j) => pieces[i].x - pieces[i].r - (pieces[j].x - pieces[j].r) || pieces[i].id - pieces[j].id);
  const pairs: Pair[] = [];
  for (let n = 0; n < order.length; n++) {
    const a = pieces[order[n]];
    const right = a.x + a.r + HARVEST.near;
    for (let m = n + 1; m < order.length; m++) {
      const b = pieces[order[m]];
      if (b.x - b.r > right) break;
      if (Math.abs(a.y - b.y) < a.r + b.r + HARVEST.near) {
        const [first, second] = a.id < b.id ? [order[n], order[m]] : [order[m], order[n]];
        pairs.push({ a: first, b: second, low: Math.min(a.y - a.r, b.y - b.r) });
      }
    }
  }
  return pairs.sort((p, q) => p.low - q.low || pieces[p.a].id - pieces[q.a].id || pieces[p.b].id - pieces[q.b].id);
};

const separate = (a: Piece, b: Piece) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const reach = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= reach * reach) return;
  const d = Math.sqrt(d2);
  const nx = d > 1e-9 ? dx / d : 1;
  const ny = d > 1e-9 ? dy / d : 0;
  const overlap = reach - d;
  const ma = a.r * a.r;
  const mb = b.r * b.r;
  const shareA = mb / (ma + mb);
  const shareB = ma / (ma + mb);
  a.x -= nx * overlap * shareA;
  a.y -= ny * overlap * shareA;
  b.x += nx * overlap * shareB;
  b.y += ny * overlap * shareB;
};

const keepIn = (piece: Piece) => {
  if (piece.x < piece.r) piece.x = piece.r;
  else if (piece.x > W - piece.r) piece.x = W - piece.r;
  if (piece.y < piece.r) piece.y = piece.r;
};

const touching = (a: Piece, b: Piece) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const reach = a.r + b.r + HARVEST.touch;
  return dx * dx + dy * dy <= reach * reach;
};

const ROLL_SHARE = 3;

const rub = (a: Piece, b: Piece) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const tx = -dy / d;
  const ty = dx / d;
  const slip = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty + a.spin * a.r + b.spin * b.r;
  const ma = a.r * a.r;
  const mb = b.r * b.r;
  const push = (-slip * HARVEST.grip) / (ROLL_SHARE * (1 / ma + 1 / mb));
  a.vx -= (push / ma) * tx;
  a.vy -= (push / ma) * ty;
  b.vx += (push / mb) * tx;
  b.vy += (push / mb) * ty;
  a.spin += (2 * push) / (ma * a.r);
  b.spin += (2 * push) / (mb * b.r);
};

const rollOnFloor = (p: Piece) => {
  const slip = (p.vx - p.spin * p.r) * HARVEST.floorGrip;
  p.vx -= slip / ROLL_SHARE;
  p.spin += (2 * slip) / (ROLL_SHARE * p.r);
  p.vx *= 1 - HARVEST.rollDrag;
};

const rollOnWall = (p: Piece, side: 1 | -1) => {
  const slip = (p.vy - side * p.spin * p.r) * HARVEST.wallGrip;
  p.vy -= slip / ROLL_SHARE;
  p.spin += (side * 2 * slip) / (ROLL_SHARE * p.r);
};

const speedOf = (piece: Piece) => Math.sqrt(piece.vx * piece.vx + piece.vy * piece.vy);

const TURN = Math.PI * 2;

const merge = (state: HarvestState, a: Piece, b: Piece): Piece | null => {
  const made = a.kind + 1;
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2;
  state.chain = state.time - state.chainAt <= HARVEST.chain.window ? state.chain + 1 : 1;
  state.chainAt = state.time;
  const base = HARVEST.points[made];
  const points = base + chainBonus(base, state.chain);
  state.score += points;
  state.merges += 1;
  state.biggest = Math.max(state.biggest, made);
  state.pops.push({ id: state.nextId, kind: made, x, y, at: state.time, points, chain: state.chain });
  const id = state.nextId;
  state.nextId += 1;
  if (made === GOLDEN) {
    state.goldens += 1;
    return null;
  }
  const piece: Piece = { id, kind: made, x, y, vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2, r: Math.max(a.r, b.r), angle: (a.angle + b.angle) / 2, spin: (a.spin + b.spin) / 2, landed: a.landed || b.landed };
  keepIn(piece);
  return piece;
};

const physics = (pieces: Piece[]): Pair[] => {
  const h = HARVEST.tick;
  const count = pieces.length;
  const oldX = new Float64Array(count);
  const oldY = new Float64Array(count);
  const air = 1 - HARVEST.air * h;
  const resting = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const p = pieces[i];
    resting[i] = p.vx === 0 && p.vy === 0 && p.landed ? 1 : 0;
    const full = radiusOf(p.kind);
    if (p.r < full) p.r = Math.min(full, p.r + ((full - radiusOf(p.kind - 1)) / HARVEST.grow) * h);
    p.vy -= HARVEST.gravity * h;
    p.vx *= air;
    p.vy *= air;
    oldX[i] = p.x;
    oldY[i] = p.y;
    p.x += p.vx * h;
    p.y += p.vy * h;
  }

  const pairs = pairsOf(pieces);
  for (let pass = 0; pass < HARVEST.passes; pass++) {
    for (const pair of pairs) separate(pieces[pair.a], pieces[pair.b]);
    for (const p of pieces) keepIn(p);
  }

  const onGround = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const p = pieces[i];
    if (resting[i] && Math.abs(p.x - oldX[i]) < HARVEST.snap && Math.abs(p.y - oldY[i]) < HARVEST.snap) {
      p.x = oldX[i];
      p.y = oldY[i];
    }
    p.vx = (p.x - oldX[i]) / h;
    p.vy = (p.y - oldY[i]) / h;
    const speed = speedOf(p);
    if (speed > HARVEST.maxSpeed) {
      p.vx *= HARVEST.maxSpeed / speed;
      p.vy *= HARVEST.maxSpeed / speed;
    }
    if (p.y - p.r < 0.5) {
      onGround[i] = 1;
      rollOnFloor(p);
      p.landed = true;
    }
    if (p.x - p.r < 0.5) rollOnWall(p, -1);
    if (p.x + p.r > W - 0.5) rollOnWall(p, 1);
  }

  const contact = new Uint8Array(count);
  for (const pair of pairs) {
    const a = pieces[pair.a];
    const b = pieces[pair.b];
    if (!touching(a, b)) continue;
    contact[pair.a] = 1;
    contact[pair.b] = 1;
    rub(a, b);
    if (a.landed || b.landed) {
      a.landed = true;
      b.landed = true;
    }
  }

  for (let i = 0; i < count; i++) {
    const p = pieces[i];
    if (speedOf(p) < HARVEST.still) {
      p.vx = 0;
      p.vy = 0;
    }
    if (onGround[i] || contact[i]) p.spin = Math.abs(p.spin * p.r) < HARVEST.still ? 0 : p.spin * (1 - HARVEST.spinDrag);
    p.angle = (p.angle + p.spin * h) % TURN;
  }
  return pairs;
};

export const settleStep = (pieces: readonly Piece[]): Piece[] => {
  const moved = pieces.map((p) => ({ ...p }));
  physics(moved);
  return moved;
};

const tick = (state: HarvestState) => {
  state.time += HARVEST.tick;
  state.ticks += 1;
  if (state.steer !== 0) state.aim = clampAim(state.aim + state.steer * HARVEST.aimSpeed * HARVEST.tick, state.hold);
  if (state.dropAsked && state.time >= state.readyAt) dropNow(state);
  const pieces = state.pieces;
  const pairs = physics(pieces);

  const gone = new Set<number>();
  const made: Piece[] = [];
  for (const pair of pairs) {
    const a = pieces[pair.a];
    const b = pieces[pair.b];
    if (a.kind !== b.kind || a.kind > PUMPKIN || gone.has(a.id) || gone.has(b.id) || !touching(a, b)) continue;
    gone.add(a.id);
    gone.add(b.id);
    const piece = merge(state, a, b);
    if (piece) made.push(piece);
  }
  if (gone.size > 0) state.pieces = [...pieces.filter((p) => !gone.has(p.id)), ...made];

  state.danger = state.pieces.some(restsOver) ? state.danger + HARVEST.tick : 0;
  if (state.danger >= HARVEST.danger.hold) state.over = true;
  if (state.pops.length > 0 && state.time - state.pops[0].at > HARVEST.goldenShown) state.pops = state.pops.filter((pop) => state.time - pop.at <= HARVEST.goldenShown);
};

const restsOver = (p: Piece) => p.landed && p.r >= radiusOf(p.kind) && p.y + p.r > HARVEST.crate.line && speedOf(p) < HARVEST.danger.rest;

export const overflowing = (state: HarvestState): number[] => (state.danger > 0 ? state.pieces.filter(restsOver).map((p) => p.id) : []);

const copy = (state: HarvestState): HarvestState => ({ ...state, pieces: state.pieces.map((p) => ({ ...p })), pops: [...state.pops] });

export const stepHarvest = (state: HarvestState, dt: number): HarvestState => {
  if (state.over) return state;
  const next = copy(state);
  next.carry += dt;
  while (next.carry >= HARVEST.tick - 1e-9 && !next.over) {
    next.carry -= HARVEST.tick;
    tick(next);
  }
  if (next.carry < 0) next.carry = 0;
  return next;
};

const topOfPile = (state: HarvestState) => {
  let top = 0;
  for (const p of state.pieces) if (p.landed) top = Math.max(top, p.y + p.r);
  return top;
};

export const warning = (state: HarvestState): "calm" | "near" | "danger" =>
  state.danger > 0 ? "danger" : topOfPile(state) > HARVEST.crate.line - HARVEST.danger.warn ? "near" : "calm";

const withArticle = (name: string) => `${/^[AEIOU]/i.test(name) ? "an" : "a"} ${name.toLowerCase()}`;

export const overflowLine = (state: HarvestState) => {
  if (state.goldens > 0) return `The crate overflowed. You made ${state.goldens === 1 ? "a golden pumpkin" : `${state.goldens} golden pumpkins`}.`;
  const biggest = state.pieces.reduce((most, p) => Math.max(most, p.kind), 0);
  return `The crate overflowed. The biggest in it was ${withArticle(PRODUCE_NAMES[PRODUCE[biggest]])}.`;
};

export const dangerShare = (state: HarvestState) => Math.min(1, state.danger / HARVEST.danger.hold);

export const latestChain = (state: HarvestState): Pop | null => {
  for (let i = state.pops.length - 1; i >= 0; i--) {
    const pop = state.pops[i];
    if (state.time - pop.at > HARVEST.popShown) return null;
    if (pop.chain >= 2) return pop;
  }
  return null;
};
