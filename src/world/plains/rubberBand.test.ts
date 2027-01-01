import "../../../test/openMeadow";
import { expect, test } from "vitest";
import { PLAINS, STEP_MS } from "../../../shared/plains";
import { PlainsRoom, type Profile, type ServerMessage } from "../../../shared/plainsRoom";
import { randomLook } from "../../../shared/world";
import { heardOwn, moveOwn, startOwn, type Own } from "./predict";
import { withProfiles } from "./roomWire";

// One phone and the real room, joined by a line that is 150 ms each way and
// jitters by up to 50 ms on the way down (in order, like a socket). Plains QA
// on #750: with lag, stopping slid your fighter back about 42 px.
const run = async (downJitter: (n: number) => number, lag = 150, upJitter: () => number = () => 0) => {
  let clock = 0;
  const ticks: (() => void)[] = [];
  const down: { at: number; message: ServerMessage }[] = [];
  const up: { at: number; data: string }[] = [];
  let lastDown = 0;
  const room = new PlainsRoom<string>("plains1", {
    now: () => clock,
    every: (_ms, tick) => ticks.push(tick),
    stop: () => undefined,
    send: (_conn, message) => {
      lastDown = Math.max(lastDown, clock + lag + downJitter(down.length));
      down.push({ at: lastDown, message });
    },
    close: () => undefined,
    verify: async () => "me",
    join: async () => ({ name: "Sweep S.", look: randomLook(() => 0.5), level: 1, exp: 0, batch: 0, spoils: {} }),
    save: async () => null,
    seed: () => 7,
  });
  room.open("phone");
  await room.message("phone", JSON.stringify({ t: "hello", token: "t" }));
  const field = room.current;
  if (!field) throw new Error("the phone never joined");
  field.monsters = [];
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  const profiles = new Map<string, Profile>();
  const say = (message: object) => up.push({ at: Math.max(up.at(-1)?.at ?? 0, clock + lag + upJitter()), data: JSON.stringify({ ...message, at: clock }) });
  let own: Own | null = null;
  let stick: { x: number; z: number } | null = null;
  const trail: { at: number; x: number; z: number }[] = [];
  return {
    until: async (end: number, act: (t: number) => void = () => undefined) => {
      for (; clock <= end; clock += 2) {
        act(clock);
        for (let next = up[0]; next && next.at <= clock; next = up[0]) {
          up.shift();
          await room.message("phone", next.data);
        }
        if (clock % STEP_MS === 0) for (const tick of ticks) tick();
        if (room.current) room.current.monsters = [];
        for (let next = down[0]; next && next.at <= clock; next = down[0]) {
          down.shift();
          const { message } = next;
          if (message.t !== "state" || "d" in message) continue;
          const me = withProfiles(message.fighters, profiles).find((f) => f.id === "me");
          if (!me) continue;
          own ??= startOwn(me, clock);
          own = heardOwn(own, me, message.ack ?? clock, clock, "plains1");
        }
        if (own && clock % 16 === 0) {
          own = moveOwn(own, { map: "plains1", stick, walkTo: null, swinging: false }, clock);
          trail.push({ at: clock, x: own.x, z: own.z });
        }
      }
    },
    place: (spot: { x: number; z: number }) => {
      if (!room.current || !own) throw new Error("the phone never joined");
      Object.assign(room.current.fighters.me, spot);
      own = { ...own, ...spot, fix: { x: 0, z: 0 }, history: [{ at: clock, ...spot }] };
      down.length = 0;
    },
    walk: (on: boolean, way = { x: 1, z: 0 }) => {
      stick = on ? way : null;
      say({ t: "input", stick, attack: false });
    },
    trail,
    own: () => own,
    room: () => room.current?.fighters.me.x ?? NaN,
  };
};

test.each([
  ["a steady line", () => 0],
  ["a jittery line", (n: number) => ((n * 37) % 100) - 50],
])("stopping on %s leaves your fighter where you let go, with no slide back", async (_name, jitter) => {
  const phone = await run(jitter);
  await phone.until(1000);
  phone.walk(true);
  const last = () => phone.trail.at(-1)?.x ?? NaN;
  const from = last();
  await phone.until(2600, (t) => {
    if (t % 200 === 0) phone.walk(true);
  });
  phone.walk(false);
  const stopped = last();
  await phone.until(4500);
  const after = phone.trail.filter((p) => p.at > 2600).map((p) => p.x);
  expect(stopped - from).toBeGreaterThan(2);
  expect(Math.min(...after)).toBeGreaterThan(stopped - 0.05);
  expect(Math.max(...after)).toBeLessThan(stopped + 0.05);
  expect(phone.room()).toBeCloseTo(last(), 1);
});

const dice = (walk: number) => {
  let seed = 1000 + walk * 7919;
  const roll = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 5; i++) roll();
  return roll;
};
const WALKED_A_FRAME = 0.3;
const SNAPPED: [number, number[]][] = [[20, [119, 456, 1106, 1330, 1335, 1517, 1852, 1863, 2279, 2745]], [60, [132, 147, 277, 776, 810, 885, 901, 1134, 1236, 1489, 1503, 1626, 2305, 2837, 2843, 2855, 2950, 2997]], [150, [145, 439, 589, 1304, 1425, 1741, 1910, 2091, 2284, 2739, 2887]]];

test.each(SNAPPED)("walking straight at a trunk with %d ms of lag never snaps you round it", async (lag, walks) => {
  const meadow = PLAINS.plains1;
  const tree = { ...meadow.trees[0], x: 0, z: 1 };
  PLAINS.plains1 = { ...meadow, trees: [tree] };
  try {
    for (const walk of walks) {
      const roll = dice(walk);
      const late = () => Math.floor(roll() * 50);
      const phone = await run(late, lag, late);
      await phone.until(1000);
      const round = roll() * Math.PI * 2;
      const start = { x: tree.x + Math.cos(round) * 1.2, z: tree.z + Math.sin(round) * 1.2 };
      phone.place(start);
      const from = phone.trail.length + 1;
      let way = { x: 0, z: 0 };
      let turnsAt = 1000;
      await phone.until(5000, (t) => {
        if (t >= turnsAt) {
          const own = phone.own() ?? start;
          const eighth = Math.round(Math.atan2(tree.z - own.z, tree.x - own.x) / (Math.PI / 4)) * (Math.PI / 4);
          way = { x: Math.cos(eighth), z: Math.sin(eighth) };
          turnsAt = t + 300 + Math.floor(roll() * 900);
          phone.walk(true, way);
        } else if (t % 100 === 0) phone.walk(true, way);
      });
      const steps = phone.trail.slice(from).map((spot, i) => Math.hypot(spot.x - phone.trail[from + i - 1].x, spot.z - phone.trail[from + i - 1].z));
      expect(Math.max(...steps), `walk ${walk}`).toBeLessThan(WALKED_A_FRAME);
    }
  } finally {
    PLAINS.plains1 = meadow;
  }
});
