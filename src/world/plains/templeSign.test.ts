import { describe, expect, it } from "vitest";
import { REVIVE_MS, type DungeonSeen } from "../../../shared/plainsDungeon";
import { DUNGEON_COPY, reviveHint } from "../../../shared/plainsDungeonCopy";
import { downIn, sameDown, sameSign, templeSign, templeSignSpot, type TempleView } from "./templeSign";

type Body = TempleView["me"];
const body = (id: string, extra: Partial<Body> = {}): Body => ({ id, name: id, x: 1, z: 2, dead: false, ...extra });
const NOW = 100_000;
const { temple, cellar } = DUNGEON_COPY;
const view = (dungeon: Partial<DungeonSeen> | null, me = body("Ada"), others: Body[] = [], monsters: TempleView["monsters"] = []): TempleView =>
  ({ now: NOW, me, others, monsters, ...(dungeon ? { dungeon: { stage: "chamber", chamber: 0, wave: 1, left: 0, arms: 0, awake: false, ...dungeon } } : {}) });

describe("the temple's counter", () => {
  it("shows only in the temple", () => {
    expect(templeSign(null)).toBeNull();
    expect(templeSign(view(null))).toBeNull();
  });

  it("counts a room's monsters, the rest's seconds and the idol's arms", () => {
    expect(templeSign(view({ chamber: 1, wave: 2, left: 4 }))).toMatchObject({ title: "Room 2 of 3", count: "Wave 2 of 3, 4 left" });
    expect(templeSign(view({ stage: "rest", chamber: 2, until: NOW + 12_400 }))).toMatchObject({ count: "13s", hint: temple.rest });
    expect(templeSign(view({ stage: "boss", arms: 6 }))).toMatchObject({ count: "6 arms left", hint: temple.bodySealed });
    expect(templeSign(view({ stage: "boss", arms: 1 }))).toMatchObject({ count: "1 arm left", hint: null });
    expect(templeSign(view({ stage: "boss", awake: true }))).toMatchObject({ count: null });
  });

  it("shows the woken idol's health, which its own bar can't on a phone: it stands taller than the screen", () => {
    const at = (hp: number) => templeSign(view({ stage: "boss", awake: true }, body("Ada"), [], [{ kind: "temple-idol", hp, top: 2000 }]))?.count;
    expect([at(2000), at(1240), at(3), at(0)]).toEqual(["100% health", "62% health", "1% health", null]);
  });

  it("says a room is cleared while you wait to go on, and where to after the last", () => {
    expect(templeSign(view({ stage: "onward", chamber: -1 }))).toMatchObject({ title: "Room 1 of 3", hint: temple.gather });
    expect(templeSign(view({ stage: "onward", chamber: 0 }))).toMatchObject({ title: "Room 1 cleared", hint: null });
    expect(templeSign(view({ stage: "onward", chamber: 2 }))).toMatchObject({ title: "Room 3 cleared", hint: temple.toBoss });
  });

  it("says why the arms heal while the Mending arm is up", () => {
    const hint = (kind: TempleView["monsters"][number]["kind"]) => templeSign(view({ stage: "boss", arms: 3 }, body("Ada"), [], [{ kind, hp: 5, top: 5 }]))?.hint;
    expect([hint("idol-mend"), hint("idol-slam")]).toEqual([temple.mending, null]);
  });

  it("speaks of the Cellar's own rooms, boss and lid", () => {
    expect(templeSign(view({ dungeon: "cellar", chamber: 1, wave: 2, left: 4 }))).toMatchObject({ title: "Room 2 of 2" });
    expect(templeSign(view({ dungeon: "cellar", stage: "onward", chamber: 1 }))).toMatchObject({ hint: cellar.toBoss });
    const kettle = [{ kind: "cellar-kettle" as const, hp: 700, top: 1000 }];
    expect(templeSign(view({ dungeon: "cellar", stage: "boss", awake: true, shut: true, left: 3 }, body("Ada"), [], kettle))).toMatchObject({ title: cellar.bossName, count: "3 slimes left", hint: cellar.lidShut });
    expect([2, 1].map((left) => templeSign(view({ dungeon: "quarry", stage: "boss", awake: true, shut: true, left }))?.count)).toEqual(["2 cave wisps left", "1 cave wisp left"]);
    expect(templeSign(view({ dungeon: "cellar", stage: "boss", awake: true, shut: true, left: 1 }))).toMatchObject({ count: "1 slime left" });
    expect(templeSign(view({ dungeon: "cellar", stage: "boss", awake: true }, body("Ada"), [], kettle))).toMatchObject({ count: "70% health", hint: null });
  });

  it("tells you to help a fallen teammate, but not while you're down yourself", () => {
    const fallen = body("Bo", { dead: true });
    expect(templeSign(view({ left: 2 }, body("Ada"), [fallen]))).toMatchObject({ hint: reviveHint("Bo"), down: false });
    expect(templeSign(view({ left: 2 }, body("Ada", { dead: true }), [fallen]))).toMatchObject({ hint: null, down: true });
  });

  it("is the same sign until something on it changes", () => {
    const sign = (left: number) => templeSign(view({ left }));
    expect(sameSign(sign(2), sign(2))).toBe(true);
    expect(sameSign(sign(2), sign(1))).toBe(false);
    expect(sameSign(sign(2), null)).toBe(false);
  });
});

describe("the ring under the fallen", () => {
  it("is empty until a teammate stands there, then fills over the revive time", () => {
    const share = (reviveSince?: number) => downIn(view({}, body("Ada"), [body("Bo", { dead: true, reviveSince })]), 24)[0].share;
    expect([share(), share(NOW), share(NOW - REVIVE_MS / 2), share(NOW - 2 * REVIVE_MS)]).toEqual([0, 0, 0.5, 1]);
  });

  it("goes when the run is lost, and is never drawn on another map", () => {
    const fallen = [body("Bo", { dead: true })];
    expect(downIn(view({ stage: "lost" }, body("Ada"), fallen), 24)).toEqual([]);
    expect(downIn(view(null, body("Ada"), fallen), 24)).toEqual([]);
  });

  it("redraws only when it moves or fills", () => {
    const at = (reviveSince: number) => downIn(view({}, body("Ada"), [body("Bo", { dead: true, reviveSince })]), 24);
    expect(sameDown(at(NOW - 1500), at(NOW - 1501))).toBe(true);
    expect(sameDown(at(NOW - 1500), at(NOW - 2500))).toBe(false);
  });
});

describe("where the counter goes", () => {
  it("sits under the map's name, clear of the chat log wherever that is", () => {
    const name = { left: 0, top: 130 };
    expect(templeSignSpot({ name, chat: { left: 260, width: 350, top: 10 } }).top).toBe(158);
    const under = { left: 0, width: 300, top: 162 };
    expect(templeSignSpot({ name, chat: under }).top).toBeGreaterThan(under.top + 60);
  });
});
