import { describe, expect, it } from "vitest";
import { gateStatus, greptileCommits, isGreptile, isRabbit, loadCoverage, newestFirst, overrideFromLabels, tailReason } from "./coderabbitCoverage.mjs";

const HEAD = "a".repeat(40);
const OLD = "b".repeat(40);

const fakeGh = ({ comments = [], reviews = [], files = [], compare = {}, messages = [] }) => (args) => {
  const path = args[0] === "api" ? args.find((a) => a.startsWith("repos/")) : "";
  if (path.includes("/pulls/1/commits")) return JSON.stringify(messages);
  if (path.includes("/issues/")) return JSON.stringify(comments);
  if (path.includes("/reviews")) return JSON.stringify(reviews);
  if (path.includes("/files")) return JSON.stringify(files);
  const sha = path.match(/compare\/[^.]+\.\.\.(\w+)/)?.[1];
  if (sha && compare[sha]) return JSON.stringify(compare[sha]);
  throw new Error(`unexpected gh call: ${args.join(" ")}`);
};

const bigFiles = [{ filename: "src/app/index.tsx", status: "modified", sha: "blob-1", changes: 400 }];
const load = (gh, override = null) => loadCoverage({ gh, owner: "o", repo: "r", number: "1", head: HEAD, base: "main", override });

describe("loadCoverage", () => {
  it("owes a review on a big PR CodeRabbit hasn't reviewed", () => {
    const coverage = load(fakeGh({ files: bigFiles }));
    expect(coverage.size.big).toBe(true);
    expect(coverage.covered).toBeNull();
    expect(coverage.reviewOwed).toBe(true);
  });

  it("is covered by a review of the head", () => {
    const coverage = load(fakeGh({ files: bigFiles, reviews: [{ id: 1, login: "coderabbitai[bot]", at: "2026-11-30T00:00:00Z", commit: HEAD, body: "" }] }));
    expect(coverage.covered).toEqual({ commit: HEAD, how: "reviewed head", by: "CodeRabbit" });
    expect(coverage.reviewOwed).toBe(false);
  });

  it("is covered by Greptile's review of the head, from its review or its summary comment", () => {
    const byReview = load(fakeGh({ files: bigFiles, reviews: [{ id: 1, login: "greptile-apps[bot]", at: "2026-11-30T00:00:00Z", commit: HEAD, body: "" }] }));
    expect(byReview.covered).toEqual({ commit: HEAD, how: "reviewed head", by: "Greptile" });
    const summary = `<h2>Greptile Summary</h2>\n<sub>Reviews (1) · Last reviewed commit: ["fix: x"](https://github.com/o/r/commit/${HEAD}) · Reviewed by Greptile</sub>`;
    const byComment = load(fakeGh({ files: bigFiles, comments: [{ login: "greptile-apps[bot]", at: "2026-11-30T00:00:00Z", body: summary }] }));
    expect(byComment.covered).toEqual({ commit: HEAD, how: "reviewed head", by: "Greptile" });
    expect(byComment.reviewOwed).toBe(false);
    expect(byComment.reviewedShas).toEqual([]);
  });

  it("counts Greptile's review of the head behind ten older CodeRabbit reviews", () => {
    const older = Array.from({ length: 10 }, (_, i) => String(i).repeat(40));
    const otherFiles = [{ filename: "src/app/index.tsx", status: "modified", sha: "blob-old", changes: 400 }];
    const coverage = load(
      fakeGh({
        files: bigFiles,
        reviews: [
          ...older.map((commit, i) => ({ id: i, login: "coderabbitai[bot]", at: `2026-11-30T0${i}:00:00Z`, commit, body: "" })),
          { id: 99, login: "greptile-apps[bot]", at: "2026-11-30T12:00:00Z", commit: HEAD, body: "" },
        ],
        compare: Object.fromEntries(older.map((sha) => [sha, otherFiles])),
      }),
    );
    expect(coverage.covered).toEqual({ commit: HEAD, how: "reviewed head", by: "Greptile" });
    expect(coverage.reviewOwed).toBe(false);
  });

  it("keeps a newer Greptile review of an older commit behind ten older CodeRabbit reviews", () => {
    const older = Array.from({ length: 10 }, (_, i) => String(i).repeat(40));
    const otherFiles = [{ filename: "src/app/index.tsx", status: "modified", sha: "blob-old", changes: 400 }];
    const coverage = load(
      fakeGh({
        files: bigFiles,
        reviews: [
          ...older.map((commit, i) => ({ id: i, login: "coderabbitai[bot]", at: `2026-11-30T0${i}:00:00Z`, commit, body: "" })),
          { id: 99, login: "greptile-apps[bot]", at: "2026-11-30T12:00:00Z", commit: OLD, body: "" },
        ],
        compare: { ...Object.fromEntries(older.map((sha) => [sha, otherFiles])), [OLD]: bigFiles },
      }),
    );
    expect(coverage.covered).toEqual({ commit: OLD, how: "same app and Convex changes", by: "Greptile" });
  });

  it("orders both reviewers' commits by their latest review or summary comment", () => {
    const c = "c".repeat(40);
    const summary = `Last reviewed commit: ["x"](https://github.com/o/r/commit/${c})`;
    expect(
      newestFirst({
        shas: [HEAD, OLD, c, HEAD],
        reviews: [
          { login: "coderabbitai[bot]", at: "2026-11-30T01:00:00Z", commit: HEAD },
          { login: "greptile-apps[bot]", at: "2026-11-30T03:00:00Z", commit: OLD },
          { login: "kimchankwon", at: "2026-11-30T09:00:00Z", commit: HEAD },
        ],
        comments: [{ login: "greptile-apps[bot]", at: "2026-11-30T02:00:00Z", body: summary }],
      }),
    ).toEqual([OLD, c, HEAD]);
  });

  it("names CodeRabbit when both reviewed the same commit", () => {
    const both = load(
      fakeGh({
        files: bigFiles,
        reviews: [
          { id: 1, login: "greptile-apps[bot]", at: "2026-11-30T00:00:00Z", commit: HEAD, body: "" },
          { id: 2, login: "coderabbitai[bot]", at: "2026-11-30T01:00:00Z", commit: HEAD, body: "" },
        ],
      }),
    );
    expect(both.covered?.by).toBe("CodeRabbit");
  });

  it("is covered by a review of an earlier commit with the same app changes", () => {
    const coverage = load(
      fakeGh({
        files: bigFiles,
        reviews: [{ id: 1, login: "coderabbitai[bot]", at: "2026-11-30T00:00:00Z", commit: OLD, body: "" }],
        compare: { [OLD]: bigFiles },
      }),
    );
    expect(coverage.covered).toEqual({ commit: OLD, how: "same app and Convex changes", by: "CodeRabbit" });
  });

  it("stays covered after a small push of review fixes, and says what changed when it isn't", () => {
    const at = (sha, patch) => [{ filename: "src/app/index.tsx", status: "modified", sha, changes: 400, patch }];
    const reviews = [{ id: 1, login: "greptile-apps[bot]", at: "2026-11-30T00:00:00Z", commit: OLD, body: "" }];
    const fixes = load(fakeGh({ files: at("now", "+a\n+b\n+fix"), reviews, compare: { [OLD]: at("then", "+a\n+b") } }));
    expect(fixes.covered).toEqual({ commit: OLD, how: "small change since", lines: 1, by: "Greptile" });
    expect(fixes.nearest).toBeNull();
    expect(fixes.reviewOwed).toBe(false);

    const more = load(fakeGh({ files: at("now", undefined), reviews, compare: { [OLD]: at("then", "+a\n+b") } }));
    expect(more.covered).toBeNull();
    expect(more.nearest).toEqual({ commit: OLD, by: "Greptile", tail: { lines: 400, files: ["src/app/index.tsx"], sensitive: [] } });
    expect(more.reviewOwed).toBe(true);
  });

  it("takes only a review of the head for the Plains netcode or a revert, not an earlier commit's", () => {
    const netcode = [{ filename: "src/world/plains/usePlainsRoom.ts", status: "modified", sha: "blob-n", changes: 4, patch: "+a" }];
    const earlier = [{ id: 1, login: "greptile-apps[bot]", at: "2026-11-30T00:00:00Z", commit: OLD, body: "" }];
    const merged = load(fakeGh({ files: netcode, reviews: earlier, compare: { [OLD]: netcode } }));
    expect(merged.covered).toBeNull();
    expect(merged.reviewOwed).toBe(true);
    expect(gateStatus(merged)).toEqual({ state: "pending", description: `Needs a review of this head, not ${OLD.slice(0, 7)}: the Plains netcode (src/world/plains/usePlainsRoom.ts)` });

    const atHead = load(fakeGh({ files: netcode, reviews: [{ ...earlier[0], commit: HEAD }] }));
    expect(atHead.covered).toEqual({ commit: HEAD, how: "reviewed head", by: "Greptile" });

    const small = [{ filename: "src/app/index.tsx", status: "modified", sha: "blob-s", changes: 3 }];
    const revert = load(fakeGh({ files: small, messages: ['Revert "feat: x"\n\nThis reverts commit cc9b1585.'] }));
    expect(revert.size.reasons).toEqual(["a revert"]);
    expect(revert.reviewOwed).toBe(true);
    expect(load(fakeGh({ files: small, messages: ["feat: y"] })).reviewOwed).toBe(false);
  });

  it("stops when it can't read the PR's commits, rather than miss a revert", () => {
    const small = [{ filename: "src/app/index.tsx", status: "modified", sha: "blob-s", changes: 3 }];
    const answers = fakeGh({ files: small });
    const noCommits = (args) => {
      if (args.some((a) => a.includes("/pulls/1/commits"))) throw new Error("HTTP 502");
      return answers(args);
    };
    expect(() => load(noCommits)).toThrow("HTTP 502");
  });

  it("leaves out reviews and comments made after `until`", () => {
    const review = { id: 1, login: "coderabbitai[bot]", at: "2026-12-02T00:00:00Z", commit: HEAD, body: "" };
    const summary = { login: "greptile-apps[bot]", at: "2026-12-02T00:00:00Z", created: "2026-12-02T00:00:00Z", body: `Last reviewed commit: ["x"](https://github.com/o/r/commit/${HEAD})` };
    const gh = fakeGh({ files: bigFiles, reviews: [review], comments: [summary] });
    const at = (until) => loadCoverage({ gh, owner: "o", repo: "r", number: "1", head: HEAD, base: "main", until });
    expect(at("2026-12-01T00:00:00Z").covered).toBeNull();
    expect(at("2026-12-01T00:00:00Z").greptileShas).toEqual([]);
    expect(at("2026-12-02T00:00:00Z").covered?.how).toBe("reviewed head");
    expect(at(null).covered?.how).toBe("reviewed head");
  });

  it("has no nearest review when nothing was reviewed, or the PR isn't big", () => {
    expect(load(fakeGh({ files: bigFiles })).nearest).toBeNull();
    expect(load(fakeGh({ files: [{ filename: "src/a.ts", status: "modified", sha: "x", changes: 20 }] })).nearest).toBeNull();
  });

  it("ignores reviews by anyone else, lookalike logins included", () => {
    for (const login of ["kimchankwon", "coderabbit-helper", "not-coderabbitai", "greptile-apps-fan"]) {
      const coverage = load(fakeGh({ files: bigFiles, reviews: [{ id: 1, login, at: "2026-11-30T00:00:00Z", commit: HEAD, body: "" }] }));
      expect(coverage.reviewOwed, login).toBe(true);
    }
  });

  it("reads Greptile's logins and the commits it names, and nobody else's", () => {
    expect(isGreptile("greptile-apps[bot]")).toBe(true);
    expect(isGreptile("greptile-apps")).toBe(true);
    expect(isGreptile("greptile-apps-fan")).toBe(false);
    const body = `Last reviewed commit: ["x"](https://github.com/o/r/commit/${OLD})`;
    expect(greptileCommits({ reviews: [], comments: [{ login: "greptile-apps[bot]", body }, { login: "kimchankwon", body }] })).toEqual([OLD]);
  });

  it("takes CodeRabbit's REST and GraphQL logins", () => {
    expect(isRabbit("coderabbitai[bot]")).toBe(true);
    expect(isRabbit("coderabbitai")).toBe(true);
    expect(isRabbit("coderabbitai-fan")).toBe(false);
    expect(isRabbit(undefined)).toBe(false);
  });

  it("owes nothing on a small PR, or one labelled not-big", () => {
    expect(load(fakeGh({ files: [{ filename: "src/a.ts", status: "modified", sha: "x", changes: 20 }] })).reviewOwed).toBe(false);
    expect(load(fakeGh({ files: bigFiles }), false).reviewOwed).toBe(false);
  });
});

describe("overrideFromLabels", () => {
  it("reads the big and not-big labels", () => {
    expect(overrideFromLabels(["big"])).toBe(true);
    expect(overrideFromLabels([{ name: "not-big" }])).toBe(false);
    expect(overrideFromLabels(["deploy-order-ok"])).toBeNull();
    expect(overrideFromLabels(["big", "not-big"])).toBe(true);
  });
});

describe("gateStatus", () => {
  const size = (big, reasons = []) => ({ big, lines: 40, reasons, overridden: false });

  it("passes a PR that isn't big", () => {
    expect(gateStatus({ size: size(false), covered: null })).toEqual({ state: "success", description: "Not a big PR, no review needed (40 changed lines of app or Convex code)" });
  });

  it("waits on a big PR with no covering review", () => {
    expect(gateStatus({ size: size(true, ["the Convex schema (convex/schema.ts)"]), covered: null })).toEqual({
      state: "pending",
      description: "Big PR, waiting for a CodeRabbit or Greptile review of this head (the Convex schema (convex/schema.ts))",
    });
  });

  it("passes a big PR whose head or app changes were reviewed", () => {
    expect(gateStatus({ size: size(true, ["x"]), covered: { commit: HEAD, how: "reviewed head" } }).state).toBe("success");
    expect(gateStatus({ size: size(true, ["x"]), covered: { commit: OLD, how: "same app and Convex changes", by: "CodeRabbit" } }).description).toBe(
      "Big PR, covered by CodeRabbit's review of bbbbbbb (same app and Convex changes)",
    );
    expect(gateStatus({ size: size(true, ["x"]), covered: { commit: HEAD, how: "reviewed head", by: "Greptile" } }).description).toBe("Big PR, Greptile reviewed this head (x)");
  });

  it("passes a big PR with a small push of fixes since its review", () => {
    expect(gateStatus({ size: size(true, ["x"]), covered: { commit: OLD, how: "small change since", lines: 43, by: "Greptile" } })).toEqual({
      state: "success",
      description: "Big PR, covered by Greptile's review of bbbbbbb (43 lines changed since, nothing sensitive)",
    });
  });

  it("says what changed since the nearest review when that needs a new one", () => {
    const nearest = (tail) => ({ commit: OLD, by: "CodeRabbit", tail });
    expect(gateStatus({ size: size(true, ["x"]), covered: null, nearest: nearest({ lines: 628, files: ["src/a.ts"], sensitive: [] }) })).toEqual({
      state: "pending",
      description: "Big PR, needs a new review: 628 lines changed since CodeRabbit's review of bbbbbbb (over 100)",
    });
    expect(tailReason(nearest({ lines: 1, files: ["convex/schema.ts"], sensitive: ["the Convex schema (convex/schema.ts)"] }))).toBe(
      "1 line changed since CodeRabbit's review of bbbbbbb, in the Convex schema (convex/schema.ts)",
    );
  });

  it("keeps the description within GitHub's 140 characters", () => {
    const long = gateStatus({ size: size(true, Array.from({ length: 10 }, (_, i) => `auth or permissions (convex/somewhere${i}.ts)`)), covered: null });
    expect(long.description.length).toBe(140);
    expect(long.description.endsWith("...")).toBe(true);
  });
});
