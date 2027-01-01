import { describe, expect, test } from "vitest";
import { acceptClaim, HUNTING_MAPS, inBounds, isBossKind, isMiniKind, levelToEnter, MONSTERS, PLAINS, PLAINS_MAPS, questBefore, questCount, questExp, questsAfterKills, questsOn, portalAt, questTargets, saveDue, SIGNPOST_REACH, type MonsterKind, type PlainsMap, type QuestId } from "./plains";
import { INWARD } from "./plainsLayout";

const T0 = 50_000;

describe("every map", () => {
  test.each(PLAINS_MAPS.filter((map) => PLAINS[map].trees.length > 0))("%s has no tree near a gate, the start or the signpost", (map) => {
    const { trees, portals, start, signpost } = PLAINS[map];
    const from = (tree: { x: number; z: number }, spot: { x: number; z: number }) => Math.hypot(tree.x - spot.x, tree.z - spot.z);
    for (const tree of trees) {
      for (const spot of [start, ...portals]) expect(from(tree, spot), tree.id).toBeGreaterThanOrEqual(2.2);
      if (signpost) expect(from(tree, signpost), tree.id).toBeGreaterThan(SIGNPOST_REACH);
    }
  });

  const meanLevel = (id: QuestId) => questTargets(id).reduce((sum, [kind, count]) => sum + MONSTERS[kind].level * count, 0) / questCount(id);
  test.each(PLAINS_MAPS.filter((map) => questsOn(map).length > 0))("%s's quests come one after another, each asking for more and paying at least as much EXP, two or three of its own kinds a quest, climbing its levels and asking for every kind it lists (Daniel, 31 Dec 2026: \"update the quests so that it includes the new monsters in increments\")", (map) => {
    const ids = questsOn(map);
    const listed = new Set(PLAINS[map].monsters);
    expect(ids.map(questBefore)).toEqual([null, ...ids.slice(0, -1)]);
    expect(new Set(ids.flatMap((id) => questTargets(id).map(([kind]) => kind)))).toEqual(listed);
    for (const [i, id] of ids.entries()) {
      expect(questTargets(id).length, id).toBeGreaterThanOrEqual(2);
      expect(questTargets(id).length, id).toBeLessThanOrEqual(3);
      for (const [kind] of questTargets(id)) expect(listed.has(kind), `${id} ${kind}`).toBe(true);
      if (i === 0) continue;
      expect(questExp(id), id).toBeGreaterThanOrEqual(questExp(ids[i - 1]));
      expect(questCount(id), id).toBeGreaterThan(questCount(ids[i - 1]));
      expect(meanLevel(id), id).toBeGreaterThanOrEqual(meanLevel(ids[i - 1]));
    }
  });

  test("a quest counts only kills saved in its own map", () => {
    const started = { "boar-hunt": { kills: 0, acceptedAt: 0 } };
    expect(questsAfterKills(started, { boar: 3 }, undefined, "highlands1").quests).toEqual(started);
    expect(questsAfterKills(started, { boar: 3 }, undefined, "highlands2").quests["boar-hunt"]).toMatchObject({ kills: 3 });
  });

  test.each<[PlainsMap, MonsterKind, number]>([
    ["ruins3", "golem-king", 2110],
    ["mountains3", "great-yeti", 4600],
    ["desert3", "sand-wyrm", 18900],
  ])("%s: a %s kill is saved at once, and Convex takes at most its EXP, or its %i from before 10 Dec, for each kill", (map, boss, expBefore) => {
    const pending = { died: false, fled: false, levelled: false, kills: 1, killsBy: { [boss]: 1 }, spoils: {}, gear: {}, potions: {} };
    expect(saveDue(pending as Parameters<typeof saveDue>[0], T0, T0)).toBe(true);
    const saved = { level: PLAINS[map].recommended[0], exp: 0, credit: 30, creditAt: T0, batch: 0 };
    expect(acceptClaim(map, saved, { batch: 1, exp: 999_999, kills: 2, spoils: {}, died: false }, T0).gained).toBe(2 * Math.max(MONSTERS[boss].exp, expBefore));
  });
});

test("on every map the quests start on its lowest-level monster and end on its highest, never stepping back down (Daniel, 1 Jan 2027: \"the quests should start from the lowest level of that map, and end on the highest level monsters\")", () => {
  for (const map of HUNTING_MAPS) {
    const levels = [...new Set(PLAINS[map].monsters)].map((kind) => MONSTERS[kind].level);
    const [lowest, highest] = [Math.min(...levels), Math.max(...levels)];
    const ordinary = questsOn(map).filter((id) => questTargets(id).every(([kind]) => !isBossKind(kind) && !isMiniKind(kind)));
    const spans = ordinary.map((id) => questTargets(id).map(([kind]) => MONSTERS[kind].level)).map((quest) => [Math.min(...quest), Math.max(...quest)] as const);
    expect(spans[0][0], `${map} first`).toBe(lowest);
    expect(spans[spans.length - 1][1], `${map} last`).toBe(highest);
    spans.forEach(([low, high], i) => {
      if (i === 0) return;
      expect(low, `${map} quest ${i + 1}`).toBeGreaterThanOrEqual(spans[i - 1][0]);
      expect(high, `${map} quest ${i + 1}`).toBeGreaterThanOrEqual(spans[i - 1][1]);
    });
    expect(questsOn(map).slice(0, ordinary.length), map).toEqual(ordinary);
    expect(levelToEnter(map), map).toBeLessThanOrEqual(PLAINS[map].recommended[0]);
  }
});

test("walking out through a gate and pressing on against the map's edge keeps you on it, and the ground beside it stays off", () => {
  let gates = 0;
  for (const map of PLAINS_MAPS) {
    for (const gate of PLAINS[map].portals) {
      if (!gate.side) continue;
      gates++;
      const inward = INWARD[gate.side];
      const pressed = (aside: number) => inBounds({ x: gate.x - inward.x * 9 + inward.z * aside, z: gate.z - inward.z * 9 + inward.x * aside }, map);
      for (const aside of [-0.5, 0, 0.5]) expect(portalAt(map, pressed(aside))?.to, `${map} to ${gate.to}, ${aside} aside`).toBe(gate.to);
      const inside = { x: gate.x + inward.x * 0.9, z: gate.z + inward.z * 0.9 };
      expect(portalAt(map, inside), `${map} to ${gate.to}, a step inside`).toBeNull();
      const beside = { x: gate.x - inward.x * 0.5 + inward.z * 0.9, z: gate.z - inward.z * 0.5 + inward.x * 0.9 };
      expect(portalAt(map, beside), `${map} to ${gate.to}, beside`).toBeNull();
    }
  }
  expect(gates).toBeGreaterThan(70);
});
