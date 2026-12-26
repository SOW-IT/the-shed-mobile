import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { evenLanes, MAX_SHARDS, parseShard, shardCount, shardScreens, worldChunk } from "./sweepShards.mjs";

describe("shardCount", () => {
  test("no routes, no shards", () => {
    expect(shardCount(0)).toBe(0);
  });

  test("a small scoped sweep stays in one job", () => {
    expect(shardCount(5)).toBe(1);
    expect(shardCount(15)).toBe(1);
  });

  test("grows with the screens and stops at the cap", () => {
    expect(shardCount(16)).toBe(2);
    expect(shardCount(40)).toBe(3);
    expect(shardCount(81)).toBe(MAX_SHARDS);
    expect(shardCount(500)).toBe(MAX_SHARDS);
  });

  test("counts screens, not routes", () => {
    expect(shardCount(30, 1)).toBe(1);
    expect(shardCount(30, 4)).toBe(2);
  });
});

describe("parseShard", () => {
  test("absent means the whole sweep", () => {
    expect(parseShard(undefined)).toBeNull();
    expect(parseShard(null)).toBeNull();
  });

  test("reads i/n", () => {
    expect(parseShard("2/4")).toEqual({ index: 2, total: 4 });
    expect(parseShard("1/1")).toEqual({ index: 1, total: 1 });
  });

  test.each(["0/4", "5/4", "1/0", "a/b", "2", "", "-1/4"])("rejects %j", (value) => {
    expect(() => parseShard(value)).toThrow(/--shard/);
  });
});

describe("shardScreens", () => {
  const roles = ["out", "leader", "staff", "admin"];
  const routes = ["/a", "/b", "/c", "/d", "/e"];
  const flatten = (groups) => groups.flatMap(({ role, routes: picked }) => picked.map((route) => `${role} ${route}`));

  test("no shard opens everything", () => {
    expect(shardScreens(roles, routes, null)).toEqual(roles.map((role) => ({ role, routes })));
  });

  test("shards split every screen exactly once, evenly", () => {
    const all = flatten(shardScreens(roles, routes, null));
    const shards = [1, 2, 3, 4].map((index) => flatten(shardScreens(roles, routes, { index, total: 4 })));
    expect(shards.flat().sort()).toEqual([...all].sort());
    expect(new Set(shards.flat()).size).toBe(all.length);
    for (const shard of shards) expect(shard.length).toBe(5);
  });

  test("each shard mixes roles and routes", () => {
    const first = shardScreens(roles, routes, { index: 1, total: 4 });
    expect(first.map(({ role }) => role)).toEqual(["out", "leader", "staff", "admin"]);
    expect(new Set(first.flatMap(({ routes: picked }) => picked)).size).toBeGreaterThan(1);
  });

  test("a route's roles go to different shards, even when the shards divide the routes", () => {
    const eight = ["/a", "/b", "/c", "/d", "/e", "/f", "/g", "/h"];
    const shards = [1, 2, 3, 4].map((index) => flatten(shardScreens(roles, eight, { index, total: 4 })));
    for (const route of eight) {
      const holding = shards.filter((shard) => shard.some((screen) => screen.endsWith(` ${route}`)));
      expect(holding.length, route).toBe(4);
    }
    for (const shard of shards) expect(shard.length).toBe(8);
  });

  test("drops a role with nothing to open", () => {
    expect(shardScreens(["out", "leader"], ["/a"], { index: 2, total: 2 })).toEqual([{ role: "leader", routes: ["/a"] }]);
  });

  test("a screen goes to the same shard whichever roles a run opens, so before and after pairs meet (verify --all-roles)", () => {
    for (let index = 1; index <= 3; index++) {
      const shard = { index, total: 3 };
      const before = shardScreens(["out", "admin"], routes, shard);
      const after = shardScreens(roles, routes, shard);
      for (const { role, routes: picked } of before) expect(after.find((pass) => pass.role === role)?.routes, `${role} in ${index}/3`).toEqual(picked);
    }
  });

  test("takes sweep.mjs's [name, email] roles as well as names", () => {
    expect(shardScreens([["admin", "a@x"]], ["/a", "/b", "/c", "/d"], { index: 1, total: 4 })).toEqual([{ role: ["admin", "a@x"], routes: ["/b"] }]);
  });

  test("one shard of one is the whole sweep", () => {
    expect(shardScreens(roles, routes, { index: 1, total: 1 })).toEqual(roles.map((role) => ({ role, routes })));
  });
});

describe("worldChunk", () => {
  test("is the file the World's screen loads", () => {
    const chunk = worldChunk(readFileSync("src/app/world.tsx", "utf8"));
    const files = readdirSync("src/world").filter((file) => chunk.test(`/src/world/${file.replace(/\.tsx?$/, "")}.bundle`));
    expect(files).toHaveLength(1);
  });

  test("follows a rename, and says so when there is nothing to follow", () => {
    expect(worldChunk('lazy(() => import("@/world/garden"))').test("/src/world/garden.bundle")).toBe(true);
    expect(() => worldChunk('import World from "@/world/garden";')).toThrow("src/app/world.tsx");
  });
});

describe("evenLanes", () => {
  const pass = (role, count) => ({ role, routes: Array.from({ length: count }, (_, i) => `/${role}/${i}`) });

  test("four roles make two lanes of about half the screens each, with every pass in one of them", () => {
    const passes = [pass("out", 34), pass("leader", 35), pass("staff", 35), pass("admin", 36)];
    const lanes = evenLanes(passes);
    expect(lanes.map((lane) => lane.reduce((sum, { routes }) => sum + routes.length, 0))).toEqual([70, 70]);
    expect(lanes.flat()).toHaveLength(4);
    expect(new Set(lanes.flat())).toEqual(new Set(passes));
  });

  test("one role is one lane, and none is none", () => {
    expect(evenLanes([pass("admin", 3)])).toEqual([[pass("admin", 3)]]);
    expect(evenLanes([])).toEqual([]);
  });
});
