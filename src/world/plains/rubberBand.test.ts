import "../../../test/openMeadow";
import { expect, test } from "vitest";
import { STEP_MS } from "../../../shared/plains";
import { PlainsRoom, type Profile, type ServerMessage } from "../../../shared/plainsRoom";
import { randomLook } from "../../../shared/world";
import { heardOwn, moveOwn, startOwn, type Own } from "./predict";
import { withProfiles } from "./roomWire";

// One phone and the real room, joined by a line that is 150 ms each way and
// jitters by up to 50 ms on the way down (in order, like a socket). Plains QA
// on #750: with lag, stopping slid your fighter back about 42 px.
const run = async (downJitter: (n: number) => number) => {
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
      lastDown = Math.max(lastDown, clock + 150 + downJitter(down.length));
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
  const say = (message: object) => up.push({ at: clock + 150, data: JSON.stringify({ ...message, at: clock }) });
  let own: Own | null = null;
  let stick: { x: number; z: number } | null = null;
  const trail: { at: number; x: number }[] = [];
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
          trail.push({ at: clock, x: own.x });
        }
      }
    },
    walk: (on: boolean) => {
      stick = on ? { x: 1, z: 0 } : null;
      say({ t: "input", stick, attack: false });
    },
    trail,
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
