import { describe, expect, test } from "vitest";
import { acceptClaim, monsterSetOf, MONSTERS, PLAINS, PLAINS_MAPS, questBefore, questExp, questsAfterKills, questsOn, questTargets, saveDue, SIGNPOST_REACH, type MonsterKind, type PlainsMap } from "./plains";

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

  const OWN_RULES: readonly PlainsMap[] = ["plains1", "plains2", "plains3", "metro4", "cloudtop"];
  test.each(PLAINS_MAPS.filter((map) => questsOn(map).length > 0 && !OWN_RULES.includes(map)))("%s's quests come one after another, each asking for more and paying more EXP, for the monsters it first had", (map) => {
    const ids = questsOn(map);
    expect(ids.map(questBefore)).toEqual([null, ...ids.slice(0, -1)]);
    for (const [i, id] of ids.entries()) {
      expect(new Set(questTargets(id).map(([kind]) => kind)), id).toEqual(new Set(PLAINS[map].monsters.filter((kind) => monsterSetOf(kind) === 0)));
      if (i === 0) continue;
      expect(questExp(id), id).toBeGreaterThan(questExp(ids[i - 1]));
      const before = new Map(questTargets(ids[i - 1]));
      for (const [kind, count] of questTargets(id)) expect(count, `${id} ${kind}`).toBeGreaterThan(before.get(kind) ?? Infinity);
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
