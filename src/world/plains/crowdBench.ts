import { HIT_AT_MS, MONSTERS, PLAINS, SWING_MS, TRAIN_PASS_MS, TRAIN_WARN_MS, type PlainsMap } from "../../../shared/plains";
import { darkTestView } from "./darkTest";
import type { SeenMonster } from "../../../shared/plainsRoom";
import type { Effect, FieldView } from "./usePlainsRoom";

// Two 6s laps after warmup, 15 swings. No room randomness, network stalls or deaths.
const LAP_MS = 6000;
const WARMUP_MS = 3000;
const SAMPLE_MS = 2 * LAP_MS;
const EPOCH = 10_000_000;
// One train per lap. Its nose reaches the tunnel after the warning, then the lane clears.
const trainAt = (elapsed: number) => {
  const phase = elapsed % LAP_MS;
  return phase < TRAIN_WARN_MS + TRAIN_PASS_MS ? { "0": EPOCH + elapsed - phase + TRAIN_WARN_MS } : undefined;
};

/** Four of the spells that light a map with a mood, over and over: two Fireballs, an Arcane Orb and a Sanctuary. */
const spellsAt = (elapsed: number, me: { x: number; z: number }): Effect[] => {
  const at = (every: number, start: number) => EPOCH + elapsed - ((elapsed - start + 10 * every) % every);
  const from = { x: me.x, z: me.z };
  return [
    { id: 1, kind: "shot", shot: "fireball", from, to: { x: me.x + 3.2, z: me.z - 0.6 }, at: at(1100, 0), by: "me", burst: 1.4 },
    { id: 2, kind: "shot", shot: "fireball", from, to: { x: me.x - 2.6, z: me.z + 1.7 }, at: at(1100, 550), by: "me", burst: 1.4, heavy: true },
    { id: 3, kind: "zone", skill: "arcaneorb", ...from, heading: -Math.PI / 2 - 0.3, size: 0.9, lasts: 1500, at: at(2400, 300) },
    { id: 4, kind: "zone", skill: "sanctuary", x: me.x + 3.6, z: me.z + 2.4, heading: 0, size: 1.8, lasts: 2600, at: at(4000, 900) },
  ];
};

/** `spells`: the fight with the map's own monsters, its boss among them, and spells that light it. */
export const crowdView = (elapsed: number, fight: boolean, map: PlainsMap = "ruins3", spells = false): FieldView => {
  const now = EPOCH + elapsed;
  const view = darkTestView("alone", now, false);
  const turn = elapsed * 2 * Math.PI / LAP_MS;
  const x = 1 + 2 * Math.sin(turn);
  const z = Math.cos(turn);
  const swing = now - elapsed % SWING_MS;
  const hit = swing + HIT_AT_MS - (now < swing + HIT_AT_MS ? SWING_MS : 0);
  const target = 1 + Math.floor(elapsed / 2400) % 4;
  const heading = fight ? target * Math.PI / 2 : Math.atan2(2 * Math.cos(turn), -Math.sin(turn));
  return {
    ...view,
    effects: spells ? spellsAt(elapsed, { x, z }) : view.effects,
    ...(map === "metro1" ? { trains: trainAt(elapsed) } : {}),
    me: { ...view.me, walking: true, x, z, heading, swingAt: fight ? swing : null, lockedOn: fight ? target : null },
    monsters: fight ? Array.from({ length: 16 }, (_, i) => {
      const kinds = PLAINS[map].monsters;
      const kind = i === 12 ? PLAINS[map].boss?.kind : kinds[i % kinds.length];
      const base = spells && kind ? { ...view.monsters[i % 4], kind } : view.monsters[i % 4];
      const angle = i < 4 ? (i + 1) * Math.PI / 2 : turn + (i - 4) * Math.PI / 6;
      const radius = i < 4 ? 1.2 : 3.2;
      const hp = MONSTERS[base.kind].hp;
      return {
        ...base, id: i + 1, moving: true, heading: angle + Math.PI,
        x: x + Math.sin(angle) * radius, z: z + Math.cos(angle) * radius,
        hp: i + 1 === target ? Math.ceil(hp / 2) : hp,
        hitAt: i + 1 === target ? hit : 0,
      };
    }) : [],
  };
};

/** `view` with nine others round the fighter: a full party, each with an edge of light of their own on a lit map. */
export const withParty = (view: FieldView): FieldView => ({
  ...view,
  others: Array.from({ length: 9 }, (_, i) => {
    const angle = (i * 2 * Math.PI) / 9;
    return { ...view.me, id: `mate${i}`, name: `Mate ${i + 1}`, x: view.me.x + 2.2 * Math.sin(angle), z: view.me.z + 2.2 * Math.cos(angle), lockedOn: null };
  }),
});

/** What `warnView` can show, each held at a moment of its own by `at=`. */
export const WARNINGS = ["stomp", "breath", "avalanche", "leap", "dive", "pickups", "gate"] as const;
type Warning = (typeof WARNINGS)[number];
/** When, in ms, each warning begins. */
const WARN_AT = 3000;

/** One of the boss's attacks, another monster's, or what a kill leaves, on a map of its own: to see that each can be read there. A Fireball bursts beside it. */
export const warnView = (elapsed: number, map: PlainsMap, warning: Warning): FieldView => {
  const now = EPOCH + elapsed;
  const at = EPOCH + WARN_AT;
  const view = darkTestView("alone", now, false);
  const boss = PLAINS[map].boss?.kind ?? "great-yeti";
  const gate = PLAINS[map].portals[0];
  const me = { ...view.me, ...(warning === "gate" ? { x: gate.x * 0.8, z: gate.z * 0.8 } : { x: 1.6, z: 1.2 }) };
  const from = { x: 5, z: 0.4 };
  const monster = (id: number, kind: SeenMonster["kind"], spot: { x: number; z: number }, over: Partial<SeenMonster> = {}): SeenMonster => ({ ...view.monsters[0], id, kind, ...spot, hp: MONSTERS[kind].hp, stompAt: undefined, ...over });
  const to = { x: me.x + 0.2, z: me.z + 0.2 };
  const attack = warning === "breath" || warning === "avalanche" || warning === "leap" ? { move: { kind: warning, at, from, to } } : warning === "stomp" ? { stompAt: at } : {};
  const drop = { x: 3.4, z: 2.6 };
  const effects: Effect[] =
    warning === "pickups"
      ? [
          { id: 1, kind: "spoil", item: "yeti-fur", ...drop, at },
          { id: 2, kind: "exp", amount: 1840, x: 0.2, z: 2.8, at },
          { id: 3, kind: "damage", x: 5, z: 0.4, text: "2104", at, mine: true, crit: true },
          { id: 4, kind: "damage", x: me.x, z: me.z, text: "118", at, mine: false },
          { id: 5, kind: "heal", fighter: "me", amount: 240, at },
          { id: 6, kind: "drop", item: "hunter-bow", to: "me", x: -1.6, z: 2.4, at },
        ]
      : [{ id: 1, kind: "shot", shot: "fireball", from: me, to: { x: from.x + 1.6, z: from.z + 1.4 }, at: now - 380, by: "me", burst: 1.4 }];
  return {
    ...view,
    me: { ...me, walking: false },
    effects,
    monsters: [
      monster(1, boss, from, attack),
      monster(2, "yeti", { x: -2.4, z: 2.4 }, warning === "stomp" ? { stompAt: at } : {}),
      monster(3, "eagle", { x: -1.6, z: -1.4 }, warning === "dive" ? { move: { kind: "dive", at, from: { x: -1.6, z: -1.4 }, to, flyers: true } } : {}),
    ],
  };
};

/** When the sample starts and ends, for the UI thread's own count of its frames. */
export const SAMPLED = { from: WARMUP_MS, to: WARMUP_MS + SAMPLE_MS };

// JS animation callbacks, not GPU presents. Record only after the field is laid out.
/** How smooth these gaps between frames are, in ms: the average, the 95th in 100 and the worst. */
export const gapsRead = (gaps: readonly number[]) => {
  if (gaps.length === 0) return { fps: 0, meanMs: 0, p95Ms: 0, worstMs: 0, over33: 0 };
  const sorted = [...gaps].sort((a, b) => a - b);
  const ms = sorted.reduce((sum, gap) => sum + gap, 0);
  return { fps: +((1000 * sorted.length) / ms).toFixed(1), meanMs: +(ms / sorted.length).toFixed(2), p95Ms: +sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(2), worstMs: +sorted[sorted.length - 1].toFixed(2), over33: sorted.filter((gap) => gap > 33.4).length };
};

export const frameSample = () => {
  const gaps: number[] = [];
  let first: number | null = null;
  let last = 0;
  return (elapsed: number) => {
    if (elapsed < WARMUP_MS) return null;
    if (first === null) first = elapsed;
    else gaps.push(elapsed - last);
    last = elapsed;
    const ms = elapsed - first;
    if (ms < SAMPLE_MS) return null;
    return gapsRead(gaps);
  };
};
