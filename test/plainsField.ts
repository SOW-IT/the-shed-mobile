import { addFighter, advance, MONSTERS, newField, newFighter, STEP_MS, type Field, type FieldEvent, type Monster, type MonsterKind, type PlainsMap } from "../shared/plains";

type Spot = { x: number; z: number };

export const START = 50_000;

export const ofKind = <K extends FieldEvent["kind"]>(events: readonly FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

export const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

export const monster = (kind: MonsterKind, at: Spot, chasing: string | null = null, extra: Partial<Monster> = {}): Monster => ({
  id: 7,
  kind,
  x: at.x,
  z: at.z,
  heading: 0,
  moving: false,
  hp: MONSTERS[kind].hp,
  chasing,
  farSince: null,
  wanderTo: null,
  restUntil: START + 60_000,
  damage: {},
  hitAt: 0,
  stunUntil: 0,
  push: null,
  bornAt: START - 5000,
  ...extra,
});

const PAST_GIVEN_IDS = 100;

export const fieldAt = (level: number) => (map: PlainsMap, fighters: { id: string; at: Spot }[], monsters: Monster | Monster[] | null) => {
  const field = newField(map, START, 3);
  for (const f of fighters) addFighter(field, newFighter(f.id, { level, exp: 0 }, f.at, START));
  field.monsters = monsters ? [monsters].flat() : [];
  field.respawns = [];
  field.nextId = PAST_GIVEN_IDS;
  field.bossAt = null;
  return field;
};

export const stepTo = (field: Field, until: number) => {
  const events: FieldEvent[] = [];
  while (field.now + STEP_MS <= until) events.push(...advance(field, field.now + STEP_MS));
  return events;
};
