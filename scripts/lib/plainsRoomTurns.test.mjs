import { expect, test } from "vitest";
import { addFighter, advance, MONSTERS, newField, newFighter, STEP_MS } from "../../shared/plains";
import { deltaOf, mergeDelta, NO_KEYS } from "../../shared/plainsDelta";
import { roomReader, turnCounter } from "./plainsRoomTurns.mjs";

const START = 50_000;
const WATCHED_MS = 18_000;
const RULES = { minLeg: 0.35, takeoffMs: 400, newFlightMs: 1_000 };

const turnsIn = (kind, map, seed, everyMs) => {
  const field = newField(map, START, seed);
  addFighter(field, newFighter("me", { level: 40, exp: 0 }, { x: (seed % 7) - 3, z: -2 }, START));
  const bird = { id: 200 + seed, kind, x: field.fighters.me.x + 1, z: -2, heading: 0, moving: false, hp: MONSTERS[kind].hp, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: START, stunUntil: 0, push: null, bornAt: START - 5000 };
  Object.assign(field, { monsters: [bird], respawns: Array.from({ length: 60 }, () => Infinity), nextId: 1000, bossAt: null });
  const see = turnCounter(bird.id, RULES);
  const read = roomReader({ mergeDelta, NO_KEYS });
  const sent = { fighters: new Map(), monsters: new Map() };
  read(JSON.stringify({ t: "welcome", you: "me", now: START }));
  let turns = 0;
  let watched = 0;
  let next = START;
  while (watched < WATCHED_MS && field.now < START + 150_000) {
    advance(field, field.now + STEP_MS);
    Object.assign(field.fighters.me, { hp: 99_999, dead: null });
    field.monsters = field.monsters.filter((m) => m.id === bird.id);
    if (bird.aloftSince && !bird.move && field.now - bird.aloftSince >= RULES.takeoffMs) watched += STEP_MS;
    if (field.now < next) continue;
    next = field.now + everyMs;
    const state = read(JSON.stringify({ t: "state", d: 1, now: field.now, fighters: deltaOf(sent.fighters, Object.values(field.fighters), NO_KEYS), monsters: deltaOf(sent.monsters, field.monsters, NO_KEYS), events: [] }));
    turns = see(state);
  }
  return turns;
};

test("from the room's messages, ten a second, a bat always turns back twice in 18 s", () => {
  const turns = Array.from({ length: 40 }, (_, seed) => turnsIn("bat", "ruins1", seed, 100));
  expect(Math.min(...turns)).toBeGreaterThanOrEqual(4);
});

test("a page that draws the bat at least every 250 ms sees it turn back twice too, so the check can ask that of it", () => {
  const turns = Array.from({ length: 40 }, (_, seed) => turnsIn("bat", "ruins1", seed, 250));
  expect(Math.min(...turns)).toBeGreaterThanOrEqual(2);
});

test("a page drawing one frame in 700 ms misses most of them", () => {
  const turns = Array.from({ length: 40 }, (_, seed) => turnsIn("bat", "ruins1", seed, 700));
  expect(turns.filter((n) => n < 2).length).toBeGreaterThan(0);
});

test("an eagle circling one way round doesn't pass for a bat", () => {
  const turns = Array.from({ length: 40 }, (_, seed) => turnsIn("eagle", "mountains2", seed, 100));
  expect(turns.filter((n) => n >= 2).length).toBeLessThanOrEqual(2);
});

test("only the room's own socket is read, and nothing before its welcome", () => {
  const read = roomReader({ mergeDelta, NO_KEYS });
  expect(read("{\"type\":\"Transition\"}")).toBeNull();
  expect(read(JSON.stringify({ t: "state", now: 1, fighters: [], monsters: [] }))).toBeNull();
});
