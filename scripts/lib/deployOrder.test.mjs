import { describe, expect, it } from "vitest";
import { backendFirstFindings, describeFinding, parseDiff } from "./deployOrder.mjs";

const modified = (path, removed, added) =>
  [`diff --git a/${path} b/${path}`, `--- a/${path}`, `+++ b/${path}`, "@@ -1 +1 @@", ...removed.map((l) => `-${l}`), ...added.map((l) => `+${l}`)].join("\n");

const created = (path, added) =>
  [`diff --git a/${path} b/${path}`, "new file mode 100644", "--- /dev/null", `+++ b/${path}`, "@@ -0,0 +1 @@", ...added.map((l) => `+${l}`)].join("\n");

const deleted = (path, removed) =>
  [`diff --git a/${path} b/${path}`, "deleted file mode 100644", `--- a/${path}`, "+++ /dev/null", "@@ -1 +0,0 @@", ...removed.map((l) => `-${l}`)].join("\n");

const findingsOf = (...parts) => backendFirstFindings(parseDiff(parts.join("\n")));

describe("parseDiff", () => {
  it("keeps each file's added and removed lines and marks new files", () => {
    const files = parseDiff([modified("convex/a.ts", ["old"], ["new"]), created("src/b.ts", ["x"]), deleted("convex/c.ts", ["gone"])].join("\n"));
    expect(files).toEqual([
      { path: "convex/a.ts", created: false, added: ["new"], removed: ["old"] },
      { path: "src/b.ts", created: true, added: ["x"], removed: [] },
      { path: "convex/c.ts", created: false, added: [], removed: ["gone"] },
    ]);
  });

  it("joins the hunks of one file", () => {
    const patch = [modified("convex/a.ts", ["one"], ["two"]), "@@ -9 +9 @@", "-three", "+four"].join("\n");
    expect(parseDiff(patch)).toEqual([{ path: "convex/a.ts", created: false, added: ["two", "four"], removed: ["one", "three"] }]);
  });
});

describe("backendFirstFindings", () => {
  it("flags a new public function the app calls in the same PR (#651)", () => {
    const findings = findingsOf(
      modified("convex/gameScores.ts", [], ["export const hub = query({", "export const myPlaces = query({"]),
      modified("src/components/games/Leaderboard.tsx", [], ["  const hub = useQuery(api.gameScores.hub, {});"]),
    );
    expect(findings).toEqual([
      { kind: "function", name: "hub", module: "gameScores", file: "convex/gameScores.ts", usedIn: ["src/components/games/Leaderboard.tsx"] },
    ]);
    expect(describeFinding(findings[0])).toBe(
      "new function api.gameScores.hub (convex/gameScores.ts) is already called by src/components/games/Leaderboard.tsx",
    );
  });

  it("flags a new value added to an existing validator that the app sends (#643)", () => {
    const findings = findingsOf(
      modified("convex/gameScoreData.ts", ['  v.literal("hop")'], ['  v.literal("hop"),', '  v.literal("chase")']),
      modified("src/app/games/[game].tsx", [], ['  if (game === "chase") return <ChaseGame />;']),
    );
    expect(findings.map(describeFinding)).toEqual([
      'new value "chase" (convex/gameScoreData.ts) is already used by src/app/games/[game].tsx',
    ]);
  });

  it("isn't fooled by the same value moving in another validator", () => {
    const findings = findingsOf(
      modified("convex/presence.ts", ['  game: v.union(v.literal("crossing"), v.literal("hop")),'], ["  game: v.union(", '    v.literal("crossing"),', '    v.literal("hop"),', "  ),"]),
      modified("convex/gameScoreData.ts", [], ['  v.literal("crossing")']),
      modified("src/components/games/CrossingGame.tsx", [], ['submit("crossing", score)']),
    );
    expect(findings.map(describeFinding)).toEqual(['new value "crossing" (convex/gameScoreData.ts) is already used by src/components/games/CrossingGame.tsx']);
  });

  it("passes a value that only moved", () => {
    expect(
      findingsOf(
        modified("convex/presence.ts", ['  v.literal("crossing"),'], []),
        modified("convex/gameScoreData.ts", [], ['  v.literal("crossing"),']),
        modified("src/a.tsx", [], ['game === "crossing"']),
      ),
    ).toEqual([]);
  });

  it("passes a backend-only PR (#617)", () => {
    expect(findingsOf(modified("convex/gameScoreData.ts", [], ['  v.literal("hop")']), modified("shared/games.ts", [], ['export const SCORE_GAME_IDS = [...GAME_IDS, "hop"];']))).toEqual([]);
  });

  it("passes a client PR whose backend is already on main", () => {
    expect(findingsOf(modified("src/components/games/Leaderboard.tsx", [], ["useQuery(api.gameScores.hub, {})"]))).toEqual([]);
  });

  it("ignores internal functions, tests and generated code", () => {
    expect(
      findingsOf(
        modified("convex/games.ts", [], ["export const tick = internalMutation({"]),
        modified("convex/games.test.ts", [], ["export const hub = query({"]),
        modified("convex/_generated/api.d.ts", [], ["export const hub = query({"]),
        modified("src/a.ts", [], ["api.games.tick", "api.games.hub"]),
      ),
    ).toEqual([]);
  });

  it("treats a function moved within the PR as existing", () => {
    expect(
      findingsOf(
        deleted("convex/scores.ts", ["export const hub = query({"]),
        modified("convex/scores.ts", ["export const hub = query({"], ["export const hub = query({ args: {} ,"]),
        modified("src/a.ts", ["useQuery(api.scores.hub)"], ["useQuery(api.scores.hub, {})"]),
      ),
    ).toEqual([]);
  });

  it("skips values in a brand-new module, whose new functions already flag it", () => {
    const findings = findingsOf(
      created("convex/mahjong.ts", ["export const play = mutation({", '  seat: v.union(v.literal("empty"), v.literal("bot")),']),
      modified("src/world/mahjong/Table.tsx", [], ['useMutation(api.mahjong.play)', 'kind === "bot"']),
    );
    expect(findings.map((f) => f.kind)).toEqual(["function"]);
  });

  it("matches nested modules and string references", () => {
    const findings = findingsOf(
      modified("convex/world/pets.ts", [], ["export const feed = mutation({"]),
      modified("src/world/Pets.tsx", [], ['  usePagedQuery("world/pets:feed")']),
    );
    expect(findings.map(describeFinding)).toEqual(["new function api.world.pets.feed (convex/world/pets.ts) is already called by src/world/Pets.tsx"]);
  });

  it("doesn't take a longer name for the new one", () => {
    expect(findingsOf(modified("convex/games.ts", [], ["export const hub = query({"]), modified("src/a.ts", [], ["api.games.hubs"]))).toEqual([]);
  });
});
